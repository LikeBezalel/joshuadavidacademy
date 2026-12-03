-- =============================================================================
-- Joshua David Academy: initial schema
-- STATUS: DRAFT FOR REVIEW. Not applied to any Supabase project yet.
--
-- Security model in one paragraph:
--   * RLS is enabled on every table in `public`.
--   * Students can read the public catalog, and their own rows. Paid lesson data
--     is gated by private.can_view_lesson(). Video IDs and audio paths
--     (lesson_media) are never readable by students at all: the server reads
--     them with the secret key *after* checking access, and only hands back a
--     short-lived signed embed URL.
--   * There are NO insert/update/delete policies for admins. Every admin write
--     goes through role-checked server code using the secret key. Student
--     writes are limited to their own reflections, questions and (via RPC)
--     progress.
--   * Access is decided in exactly one place: private.has_course_access().
-- =============================================================================

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role         as enum ('student', 'admin', 'owner');
create type public.course_status     as enum ('draft', 'published', 'archived');
create type public.video_status      as enum ('none', 'uploading', 'processing', 'ready', 'failed');
create type public.resource_kind     as enum ('study_guide', 'notes', 'other');
create type public.enrollment_source as enum ('purchase', 'coupon', 'gift', 'scholarship', 'group', 'admin', 'membership');
create type public.order_kind        as enum ('course', 'gift', 'group_license');
create type public.order_status      as enum ('paid', 'partially_refunded', 'refunded', 'disputed');
create type public.question_status   as enum ('open', 'answered', 'closed');

create function private.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  email                 text not null unique check (email = lower(email)),
  full_name             text check (char_length(full_name) <= 120),
  -- Role is NEVER taken from user metadata. It is synced server-side from the
  -- ADMIN_EMAILS / OWNER_EMAILS env vars on every sign-in.
  role                  public.user_role not null default 'student',
  marketing_opt_in      boolean not null default false,  -- "new course" announcements
  reminder_emails       boolean not null default true,   -- "pick up where you left off"
  signup_source         text,                            -- e.g. 'conference'
  last_active_at        timestamptz,
  last_reminder_sent_at timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, signup_source)
  values (
    new.id,
    lower(new.email),
    nullif(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    nullif(left(new.raw_user_meta_data ->> 'signup_source', 40), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end $$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create table public.courses (
  id                     uuid primary key default gen_random_uuid(),
  slug                   text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title                  text not null check (char_length(title) between 1 and 200),
  subtitle               text,
  description            text,
  cover_image_path       text,          -- path in the `covers` bucket
  trailer_bunny_video_id text,          -- trailers are public marketing; still played via signed embed
  price_cents            integer not null default 0 check (price_cents >= 0),
  currency               text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  -- draft: admins only. published: in catalog. archived: hidden from catalog,
  -- but people who already own it keep lifetime access.
  status                 public.course_status not null default 'draft',
  is_featured            boolean not null default false,  -- shown on /conference
  -- Generated cover art (painterly gradient landscape + typeset title) so every
  -- course has a consistent cover on day one. An uploaded cover_image_path overrides it.
  cover_theme            text not null default 'gold' check (cover_theme in ('gold', 'rose', 'sage', 'olive', 'dusk')),
  sort_order             integer not null default 0,
  published_at           timestamptz,
  search_tsv             tsvector generated always as (
                           setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A') ||
                           setweight(to_tsvector('english'::regconfig, coalesce(subtitle, '')), 'B') ||
                           setweight(to_tsvector('english'::regconfig, coalesce(description, '')), 'C')
                         ) stored,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index courses_search_idx on public.courses using gin (search_tsv);
create index courses_catalog_idx on public.courses (status, sort_order);
create trigger courses_updated_at before update on public.courses
  for each row execute function private.set_updated_at();

-- Stripe Product/Price per course *per Stripe account and mode*, created lazily.
-- Moving from the test account to the ministry's live account is then only an
-- env var change: the first publish/checkout on the new account creates its
-- own Product/Price. (Prices are immutable in Stripe; a price change creates a
-- new Price and archives the old one.)
create table public.stripe_catalog (
  course_id         uuid not null references public.courses (id) on delete cascade,
  stripe_account_id text not null,
  livemode          boolean not null,
  stripe_product_id text not null,
  stripe_price_id   text not null,
  unit_amount       integer not null,
  currency          text not null,
  updated_at        timestamptz not null default now(),
  primary key (course_id, stripe_account_id, livemode)
);

-- Lesson *outline*: safe to show on public course pages.
create table public.lessons (
  id               uuid primary key default gen_random_uuid(),
  course_id        uuid not null references public.courses (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 200),
  description      text,
  position         integer not null check (position >= 0),
  duration_seconds integer check (duration_seconds >= 0),
  is_free_preview  boolean not null default false,
  published        boolean not null default false,
  search_tsv       tsvector generated always as (
                     setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A') ||
                     setweight(to_tsvector('english'::regconfig, coalesce(description, '')), 'B')
                   ) stored,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- deferrable so a whole course can be reordered in one transaction
  constraint lessons_course_position_key unique (course_id, position) deferrable initially deferred
);
create index lessons_search_idx on public.lessons using gin (search_tsv);
create trigger lessons_updated_at before update on public.lessons
  for each row execute function private.set_updated_at();

-- Lesson *media*: never readable by students. Server code reads this with the
-- secret key only after checking access, then returns a signed embed URL.
create table public.lesson_media (
  lesson_id        uuid primary key references public.lessons (id) on delete cascade,
  bunny_video_id   text unique,
  video_status     public.video_status not null default 'none',
  video_error      text,
  upload_filename  text,
  audio_path       text,     -- path in the `lesson-audio` bucket
  caption_languages text[] not null default '{}',
  updated_at       timestamptz not null default now()
);
create trigger lesson_media_updated_at before update on public.lesson_media
  for each row execute function private.set_updated_at();

-- Transcripts: readable by anyone who can watch the lesson.
create table public.lesson_transcripts (
  lesson_id       uuid primary key references public.lessons (id) on delete cascade,
  transcript_text text not null default '',
  -- 'edited' blocks a later Bunny caption webhook from overwriting fixes
  -- (Bible names come through wrong).
  source          text not null default 'bunny' check (source in ('bunny', 'edited')),
  edited_by       uuid references public.profiles (id) on delete set null,
  edited_at       timestamptz,
  transcript_tsv  tsvector generated always as (
                    to_tsvector('english'::regconfig, coalesce(transcript_text, ''))
                  ) stored,
  updated_at      timestamptz not null default now()
);
create index lesson_transcripts_tsv_idx on public.lesson_transcripts using gin (transcript_tsv);
create trigger lesson_transcripts_updated_at before update on public.lesson_transcripts
  for each row execute function private.set_updated_at();

create table public.lesson_resources (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null references public.lessons (id) on delete cascade,
  title        text not null,
  storage_path text not null unique,   -- path in the private `lesson-files` bucket
  kind         public.resource_kind not null default 'study_guide',
  size_bytes   bigint,
  position     integer not null default 0,
  created_at   timestamptz not null default now()
);
create index lesson_resources_lesson_idx on public.lesson_resources (lesson_id, position);

create table public.reflection_questions (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.lessons (id) on delete cascade,
  prompt     text not null check (char_length(prompt) between 1 and 1000),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index reflection_questions_lesson_idx on public.reflection_questions (lesson_id, position);

create table public.reflection_responses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  question_id uuid not null references public.reflection_questions (id) on delete cascade,
  response    text not null check (char_length(response) <= 10000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, question_id)
);
create trigger reflection_responses_updated_at before update on public.reflection_responses
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Money: orders are separate from access (enrollments)
-- ---------------------------------------------------------------------------
create table public.orders (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid references public.profiles (id) on delete set null,  -- purchaser
  kind                       public.order_kind not null,
  course_id                  uuid not null references public.courses (id) on delete restrict,
  quantity                   integer not null default 1 check (quantity > 0),          -- seats for group licenses
  stripe_checkout_session_id text not null unique,   -- idempotency key for fulfillment
  stripe_payment_intent_id   text unique,            -- null for 100%-off coupons
  stripe_account_id          text not null,
  livemode                   boolean not null,
  currency                   text not null,
  amount_subtotal_cents      integer not null check (amount_subtotal_cents >= 0),
  amount_discount_cents      integer not null default 0 check (amount_discount_cents >= 0),
  amount_total_cents         integer not null check (amount_total_cents >= 0),
  amount_refunded_cents      integer not null default 0 check (amount_refunded_cents >= 0),
  promotion_code             text,
  status                     public.order_status not null default 'paid',
  receipt_sent_at            timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id);
create index orders_course_created_idx on public.orders (course_id, created_at);
create trigger orders_updated_at before update on public.orders
  for each row execute function private.set_updated_at();

create table public.gifts (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null unique references public.orders (id) on delete restrict,
  purchaser_id     uuid references public.profiles (id) on delete set null,
  course_id        uuid not null references public.courses (id) on delete restrict,
  recipient_email  text not null check (recipient_email = lower(recipient_email)),
  recipient_name   text,
  message          text check (char_length(message) <= 500),
  -- Only a SHA-256 hash of the redeem code is stored. "Resend gift email"
  -- rotates the code.
  redeem_code_hash text not null unique,
  notified_at      timestamptz,   -- gift email sent (retried by webhook if null)
  redeemed_by      uuid references public.profiles (id) on delete set null,
  redeemed_at      timestamptz,
  revoked_at       timestamptz,
  created_at       timestamptz not null default now()
);
create index gifts_purchaser_idx on public.gifts (purchaser_id);

-- Phase 3, defined now so enrollments can reference it.
create table public.group_licenses (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid unique references public.orders (id) on delete restrict,
  purchaser_id uuid references public.profiles (id) on delete set null,
  course_id    uuid not null references public.courses (id) on delete restrict,
  name         text,                   -- e.g. "Grace Fellowship small groups"
  seats        integer not null check (seats > 0),
  join_code    text not null unique,   -- shareable; can be regenerated by the buyer
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);

create table public.group_license_members (
  license_id uuid not null references public.group_licenses (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  removed_at timestamptz,
  primary key (license_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
create table public.enrollments (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  course_id        uuid not null references public.courses (id) on delete restrict,
  source           public.enrollment_source not null,
  order_id         uuid references public.orders (id) on delete set null,
  gift_id          uuid references public.gifts (id) on delete set null,
  group_license_id uuid references public.group_licenses (id) on delete set null,
  granted_by       uuid references public.profiles (id) on delete set null,
  note             text,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz,   -- null = lifetime. Lets a membership be added later.
  revoked_at       timestamptz,
  revoked_by       uuid references public.profiles (id) on delete set null,
  revoked_reason   text
);
-- At most one *active* enrollment per student per course.
create unique index enrollments_one_active_idx on public.enrollments (user_id, course_id) where revoked_at is null;
create unique index enrollments_order_idx on public.enrollments (order_id) where order_id is not null;
create index enrollments_course_idx on public.enrollments (course_id);

create table public.lesson_progress (
  user_id               uuid not null references public.profiles (id) on delete cascade,
  lesson_id             uuid not null references public.lessons (id) on delete cascade,
  last_position_seconds integer not null default 0 check (last_position_seconds >= 0),
  max_position_seconds  integer not null default 0 check (max_position_seconds >= 0),
  completed_at          timestamptz,
  completed_via         text check (completed_via in ('watched', 'manual')),
  -- Approximate time spent, for "Hours studied". Each save adds the forward
  -- distance since the last save, capped at 35s (saves come every ~15s), so
  -- seeking ahead never counts as studying.
  watched_seconds       integer not null default 0 check (watched_seconds >= 0),
  updated_at            timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

create table public.certificates (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  course_id          uuid not null references public.courses (id) on delete restrict,
  certificate_number text not null unique,  -- random, non-sequential (e.g. JDA-7K3M-Q9TX)
  recipient_name     text not null,         -- snapshot at issue time
  course_title       text not null,         -- snapshot at issue time
  issued_at          timestamptz not null default now(),
  revoked_at         timestamptz,
  unique (user_id, course_id)
);

-- ---------------------------------------------------------------------------
-- Q&A
-- ---------------------------------------------------------------------------
create table public.questions (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references public.lessons (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 4000),
  is_public   boolean not null default false,   -- public Q&A never shows the asker's name
  status      public.question_status not null default 'open',
  answered_at timestamptz,
  created_at  timestamptz not null default now()
);
create index questions_inbox_idx on public.questions (status, created_at);
create index questions_lesson_idx on public.questions (lesson_id);
create index questions_user_idx on public.questions (user_id, created_at);

create table public.answers (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.questions (id) on delete cascade,
  author_id    uuid references public.profiles (id) on delete set null,
  author_label text not null default 'Ministry Team',   -- what students see
  body         text not null check (char_length(body) between 1 and 10000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index answers_question_idx on public.answers (question_id);
create trigger answers_updated_at before update on public.answers
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Webhook idempotency
-- ---------------------------------------------------------------------------
create table public.stripe_events (
  id           text primary key,   -- Stripe event ID
  type         text not null,
  livemode     boolean not null,
  processed_at timestamptz not null default now()
);

-- =============================================================================
-- Access helpers (the ONE place access is decided)
-- =============================================================================
create function private.is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = p_user and role in ('admin', 'owner')
  );
$$;

create function private.is_owner(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and role = 'owner');
$$;

-- hasAccess(). A future all-access membership adds one more `or exists (...)`
-- branch here; nothing else changes.
create function private.has_course_access(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    private.is_admin(p_user)
    or exists (
      select 1 from public.enrollments e
      where e.user_id = p_user
        and e.course_id = p_course
        and e.revoked_at is null
        and (e.expires_at is null or e.expires_at > now())
    )
  );
$$;

-- Can this user watch this lesson (video, resources, transcript, reflections, Q&A)?
-- Free previews still require a (free) account: that is the email capture.
create function private.can_view_lesson(p_user uuid, p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and exists (
    select 1
    from public.lessons l
    join public.courses c on c.id = l.course_id
    where l.id = p_lesson
      and (
        private.is_admin(p_user)
        or (
          l.published
          and (
            (c.status = 'published' and l.is_free_preview)
            or (c.status in ('published', 'archived') and private.has_course_access(p_user, c.id))
          )
        )
      )
  );
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.is_admin(uuid),
  private.is_owner(uuid),
  private.has_course_access(uuid, uuid),
  private.can_view_lesson(uuid, uuid)
to anon, authenticated, service_role;

-- Public RPC wrappers (the `private` schema is not exposed by the Data API).
create function public.has_course_access(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_course_access(auth.uid(), p_course);
$$;
revoke all on function public.has_course_access(uuid) from public, anon;
grant execute on function public.has_course_access(uuid) to authenticated;

-- Server-side hasAccess(userId, courseId): secret key only.
create function public.user_has_course_access(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_course_access(p_user, p_course);
$$;
revoke all on function public.user_has_course_access(uuid, uuid) from public, anon, authenticated;
grant execute on function public.user_has_course_access(uuid, uuid) to service_role;

create function public.user_can_view_lesson(p_user uuid, p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_view_lesson(p_user, p_lesson);
$$;
revoke all on function public.user_can_view_lesson(uuid, uuid) from public, anon, authenticated;
grant execute on function public.user_can_view_lesson(uuid, uuid) to service_role;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles              enable row level security;
alter table public.courses               enable row level security;
alter table public.stripe_catalog        enable row level security;
alter table public.lessons               enable row level security;
alter table public.lesson_media          enable row level security;
alter table public.lesson_transcripts    enable row level security;
alter table public.lesson_resources      enable row level security;
alter table public.reflection_questions  enable row level security;
alter table public.reflection_responses  enable row level security;
alter table public.orders                enable row level security;
alter table public.gifts                 enable row level security;
alter table public.group_licenses        enable row level security;
alter table public.group_license_members enable row level security;
alter table public.enrollments           enable row level security;
alter table public.lesson_progress       enable row level security;
alter table public.certificates          enable row level security;
alter table public.questions             enable row level security;
alter table public.answers               enable row level security;
alter table public.stripe_events         enable row level security;
-- stripe_catalog and stripe_events intentionally have NO policies: secret key only.

-- profiles ------------------------------------------------------------------
create policy "profiles: read own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles: admins read all" on public.profiles for select to authenticated
  using (private.is_admin((select auth.uid())));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Students may only change these columns (role, email, etc. are server-only).
revoke update on public.profiles from authenticated, anon;
grant update (full_name, marketing_opt_in, reminder_emails) on public.profiles to authenticated;

-- courses -------------------------------------------------------------------
create policy "courses: published are public" on public.courses for select to anon, authenticated
  using (status = 'published');
create policy "courses: owners of archived courses" on public.courses for select to authenticated
  using (status = 'archived' and private.has_course_access((select auth.uid()), id));
create policy "courses: admins read all" on public.courses for select to authenticated
  using (private.is_admin((select auth.uid())));

-- lessons (outline only) ----------------------------------------------------
create policy "lessons: published outline is public" on public.lessons for select to anon, authenticated
  using (
    published and exists (
      select 1 from public.courses c where c.id = course_id and c.status = 'published'
    )
  );
create policy "lessons: owners of archived courses" on public.lessons for select to authenticated
  using (published and private.has_course_access((select auth.uid()), course_id));
create policy "lessons: admins read all" on public.lessons for select to authenticated
  using (private.is_admin((select auth.uid())));

-- lesson_media: admins only. Students never see video IDs or audio paths.
create policy "lesson_media: admins read" on public.lesson_media for select to authenticated
  using (private.is_admin((select auth.uid())));

-- lesson content gated by can_view_lesson -----------------------------------
create policy "lesson_transcripts: with access" on public.lesson_transcripts for select to authenticated
  using (private.can_view_lesson((select auth.uid()), lesson_id));
create policy "lesson_resources: with access" on public.lesson_resources for select to authenticated
  using (private.can_view_lesson((select auth.uid()), lesson_id));
create policy "reflection_questions: with access" on public.reflection_questions for select to authenticated
  using (private.can_view_lesson((select auth.uid()), lesson_id));

-- reflection_responses: private to the student (admins cannot read them) ------
create policy "reflection_responses: read own" on public.reflection_responses for select to authenticated
  using (user_id = (select auth.uid()));
create policy "reflection_responses: insert own" on public.reflection_responses for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.can_view_lesson(
      (select auth.uid()),
      (select q.lesson_id from public.reflection_questions q where q.id = question_id)
    )
  );
create policy "reflection_responses: update own" on public.reflection_responses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and private.can_view_lesson(
      (select auth.uid()),
      (select q.lesson_id from public.reflection_questions q where q.id = question_id)
    )
  );
create policy "reflection_responses: delete own" on public.reflection_responses for delete to authenticated
  using (user_id = (select auth.uid()));

-- orders: purchaser sees own receipts; only the owner sees revenue ------------
create policy "orders: read own" on public.orders for select to authenticated
  using (user_id = (select auth.uid()));
create policy "orders: owner reads all" on public.orders for select to authenticated
  using (private.is_owner((select auth.uid())));

-- gifts ---------------------------------------------------------------------
create policy "gifts: purchaser or redeemer" on public.gifts for select to authenticated
  using (purchaser_id = (select auth.uid()) or redeemed_by = (select auth.uid()));
create policy "gifts: admins read all" on public.gifts for select to authenticated
  using (private.is_admin((select auth.uid())));

-- group licenses (Phase 3) --------------------------------------------------
create policy "group_licenses: purchaser" on public.group_licenses for select to authenticated
  using (purchaser_id = (select auth.uid()));
create policy "group_licenses: admins read all" on public.group_licenses for select to authenticated
  using (private.is_admin((select auth.uid())));
create policy "group_license_members: self" on public.group_license_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "group_license_members: license purchaser" on public.group_license_members for select to authenticated
  using (exists (
    select 1 from public.group_licenses g
    where g.id = license_id and g.purchaser_id = (select auth.uid())
  ));
create policy "group_license_members: admins read all" on public.group_license_members for select to authenticated
  using (private.is_admin((select auth.uid())));

-- enrollments, progress, certificates: own rows; admins read all -------------
create policy "enrollments: read own" on public.enrollments for select to authenticated
  using (user_id = (select auth.uid()));
create policy "enrollments: admins read all" on public.enrollments for select to authenticated
  using (private.is_admin((select auth.uid())));

create policy "lesson_progress: read own" on public.lesson_progress for select to authenticated
  using (user_id = (select auth.uid()));
create policy "lesson_progress: admins read all" on public.lesson_progress for select to authenticated
  using (private.is_admin((select auth.uid())));
-- Progress writes go through save_lesson_progress() / set_lesson_complete().

create policy "certificates: read own" on public.certificates for select to authenticated
  using (user_id = (select auth.uid()));
create policy "certificates: admins read all" on public.certificates for select to authenticated
  using (private.is_admin((select auth.uid())));
-- Public verification goes through verify_certificate(), never the table.

-- questions & answers -------------------------------------------------------
create policy "questions: read own" on public.questions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "questions: public ones on lessons I can view" on public.questions for select to authenticated
  using (is_public and private.can_view_lesson((select auth.uid()), lesson_id));
create policy "questions: admins read all" on public.questions for select to authenticated
  using (private.is_admin((select auth.uid())));
create policy "questions: ask on lessons I can view" on public.questions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and is_public = false
    and status = 'open'
    and private.can_view_lesson((select auth.uid()), lesson_id)
  );

-- An answer is visible exactly when its question is (questions RLS applies here).
create policy "answers: visible with question" on public.answers for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id));

-- Rate limit: 5 questions/hour, 20/day per student, enforced in the database.
create function private.enforce_question_rate_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.questions
      where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.questions
      where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'question_rate_limited'
      using errcode = 'P0001', hint = 'Please wait a little while before asking another question.';
  end if;
  return new;
end $$;
create trigger questions_rate_limit before insert on public.questions
  for each row execute function private.enforce_question_rate_limit();

create function private.mark_question_answered() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.questions
     set status = 'answered', answered_at = coalesce(answered_at, now())
   where id = new.question_id;
  return new;
end $$;
create trigger answers_mark_answered after insert on public.answers
  for each row execute function private.mark_question_answered();

-- =============================================================================
-- RPCs
-- =============================================================================

-- Called by the player every ~15s and on pause/exit. Server-trusted rules:
-- access check, clamp to duration, 90% watched => complete (never un-completes).
create function public.save_lesson_progress(p_lesson uuid, p_position_seconds integer)
returns public.lesson_progress
language plpgsql security definer set search_path = '' as $$
declare
  v_user     uuid := auth.uid();
  v_duration integer;
  v_pos      integer;
  v_row      public.lesson_progress;
begin
  if v_user is null or not private.can_view_lesson(v_user, p_lesson) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select duration_seconds into v_duration from public.lessons where id = p_lesson;
  v_pos := greatest(0, coalesce(p_position_seconds, 0));
  if v_duration is not null then
    v_pos := least(v_pos, v_duration);
  end if;

  insert into public.lesson_progress as lp (user_id, lesson_id, last_position_seconds, max_position_seconds, watched_seconds)
  values (v_user, p_lesson, v_pos, v_pos, least(v_pos, 35))
  on conflict (user_id, lesson_id) do update
    set last_position_seconds = excluded.last_position_seconds,
        max_position_seconds  = greatest(lp.max_position_seconds, excluded.max_position_seconds),
        watched_seconds       = lp.watched_seconds
                                + least(greatest(excluded.last_position_seconds - lp.last_position_seconds, 0), 35),
        updated_at            = now()
  returning * into v_row;

  if v_row.completed_at is null and v_duration > 0
     and v_row.max_position_seconds >= ceil(v_duration * 0.9) then
    update public.lesson_progress
       set completed_at = now(), completed_via = 'watched'
     where user_id = v_user and lesson_id = p_lesson
    returning * into v_row;
  end if;

  update public.profiles set last_active_at = now() where id = v_user;
  return v_row;
end $$;
revoke all on function public.save_lesson_progress(uuid, integer) from public, anon;
grant execute on function public.save_lesson_progress(uuid, integer) to authenticated;

create function public.set_lesson_complete(p_lesson uuid, p_complete boolean)
returns public.lesson_progress
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_row  public.lesson_progress;
begin
  if v_user is null or not private.can_view_lesson(v_user, p_lesson) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  insert into public.lesson_progress as lp (user_id, lesson_id, completed_at, completed_via)
  values (v_user, p_lesson,
          case when p_complete then now() end,
          case when p_complete then 'manual' end)
  on conflict (user_id, lesson_id) do update
    set completed_at  = case when p_complete then coalesce(lp.completed_at, now()) end,
        completed_via = case when p_complete then coalesce(lp.completed_via, 'manual') end,
        updated_at    = now()
  returning * into v_row;

  update public.profiles set last_active_at = now() where id = v_user;
  return v_row;
end $$;
revoke all on function public.set_lesson_complete(uuid, boolean) from public, anon;
grant execute on function public.set_lesson_complete(uuid, boolean) to authenticated;

-- Public certificate check for /verify/[number]. Returns only what's printed.
create function public.verify_certificate(p_number text)
returns table (recipient_name text, course_title text, issued_at timestamptz, is_valid boolean)
language sql stable security definer set search_path = '' as $$
  select c.recipient_name, c.course_title, c.issued_at, c.revoked_at is null
  from public.certificates c
  where c.certificate_number = upper(trim(p_number));
$$;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- Full-text search across courses, lessons and transcripts.
-- Locked lessons are returned (so they can link to the course page) but their
-- transcript snippet is withheld; the snippet comes from the lesson description.
create function public.search_catalog(p_query text, p_limit integer default 30)
returns table (
  result_type  text,
  course_id    uuid,
  course_slug  text,
  course_title text,
  lesson_id    uuid,
  lesson_title text,
  snippet      text,
  locked       boolean,
  score        real
)
language sql stable security definer set search_path = '' as $$
  with q as (
    select websearch_to_tsquery('english'::regconfig, left(coalesce(p_query, ''), 200)) as tsq
  ),
  course_hits (result_type, course_id, course_slug, course_title, lesson_id, lesson_title, snippet, locked, score) as (
    select 'course'::text, c.id, c.slug, c.title, null::uuid, null::text,
           ts_headline('english'::regconfig, coalesce(c.subtitle, '') || ' ' || coalesce(c.description, ''), q.tsq,
                       'MaxWords=30, MinWords=12, MaxFragments=1'),
           false,
           ts_rank(c.search_tsv, q.tsq) * 1.5
    from public.courses c, q
    where c.status = 'published' and c.search_tsv @@ q.tsq
  ),
  lesson_matches as (
    select l.id, l.title, l.description, c.id as course_id, c.slug, c.title as course_title,
           t.transcript_text,
           coalesce(t.transcript_tsv @@ q.tsq, false) as in_transcript,
           ts_rank(l.search_tsv, q.tsq) + coalesce(ts_rank(t.transcript_tsv, q.tsq), 0) * 0.6 as score,
           private.can_view_lesson(auth.uid(), l.id) as can_view
    from public.lessons l
    join public.courses c on c.id = l.course_id
    left join public.lesson_transcripts t on t.lesson_id = l.id
    cross join q
    where l.published and c.status = 'published'
      and (l.search_tsv @@ q.tsq or t.transcript_tsv @@ q.tsq)
    order by score desc
    limit greatest(1, least(coalesce(p_limit, 30), 50))
  ),
  lesson_hits (result_type, course_id, course_slug, course_title, lesson_id, lesson_title, snippet, locked, score) as (
    select 'lesson'::text, m.course_id, m.slug, m.course_title, m.id, m.title,
           case
             when m.can_view and m.in_transcript then
               ts_headline('english'::regconfig, m.transcript_text, q.tsq,
                           'MaxWords=30, MinWords=12, MaxFragments=1')
             else
               ts_headline('english'::regconfig, coalesce(m.description, m.title), q.tsq,
                           'MaxWords=30, MinWords=12, MaxFragments=1')
           end,
           not m.can_view,
           m.score
    from lesson_matches m, q
  )
  select * from (
    select * from course_hits
    union all
    select * from lesson_hits
  ) r
  order by r.score desc
  limit greatest(1, least(coalesce(p_limit, 30), 50));
$$;
grant execute on function public.search_catalog(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Secret-key-only RPCs (called from role-checked server code / webhooks)
-- ---------------------------------------------------------------------------

-- Reorder a course's lessons atomically.
create function public.reorder_lessons(p_course uuid, p_lesson_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.lessons where course_id = p_course) <> coalesce(array_length(p_lesson_ids, 1), 0)
     or exists (select 1 from unnest(p_lesson_ids) x(id)
                where not exists (select 1 from public.lessons l where l.id = x.id and l.course_id = p_course)) then
    raise exception 'lesson list does not match course';
  end if;
  update public.lessons l
     set position = o.ord - 1
    from unnest(p_lesson_ids) with ordinality as o(id, ord)
   where l.id = o.id;
end $$;
revoke all on function public.reorder_lessons(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_lessons(uuid, uuid[]) to service_role;

-- Fulfill a Stripe Checkout Session. Idempotent: the unique constraint on
-- orders.stripe_checkout_session_id makes a replayed webhook a no-op.
-- Returns created=false on replay.
create function public.fulfill_checkout_session(
  p_session_id          text,
  p_payment_intent_id   text,
  p_user_id             uuid,
  p_kind                public.order_kind,
  p_course_id           uuid,
  p_quantity            integer,
  p_currency            text,
  p_subtotal_cents      integer,
  p_discount_cents      integer,
  p_total_cents         integer,
  p_promotion_code      text,
  p_stripe_account_id   text,
  p_livemode            boolean,
  p_gift_recipient_email text default null,
  p_gift_recipient_name  text default null,
  p_gift_message         text default null,
  p_gift_code_hash       text default null,
  p_group_join_code      text default null
) returns table (order_id uuid, created boolean, already_enrolled boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_order    uuid;
  v_enrolled boolean := false;
  v_rows     integer;
begin
  insert into public.orders (
    user_id, kind, course_id, quantity, stripe_checkout_session_id, stripe_payment_intent_id,
    stripe_account_id, livemode, currency, amount_subtotal_cents, amount_discount_cents,
    amount_total_cents, promotion_code
  ) values (
    p_user_id, p_kind, p_course_id, coalesce(p_quantity, 1), p_session_id, p_payment_intent_id,
    p_stripe_account_id, p_livemode, p_currency, p_subtotal_cents, coalesce(p_discount_cents, 0),
    p_total_cents, p_promotion_code
  )
  on conflict (stripe_checkout_session_id) do nothing
  returning id into v_order;

  if v_order is null then
    select o.id into v_order from public.orders o where o.stripe_checkout_session_id = p_session_id;
    return query select v_order, false, false;
    return;
  end if;

  if p_kind = 'course' then
    insert into public.enrollments (user_id, course_id, source, order_id)
    values (p_user_id, p_course_id,
            case when coalesce(p_discount_cents, 0) > 0 then 'coupon' else 'purchase' end::public.enrollment_source,
            v_order)
    on conflict do nothing;   -- already actively enrolled (e.g. scholarship); order kept for review/refund
    get diagnostics v_rows = row_count;
    v_enrolled := v_rows = 0;

  elsif p_kind = 'gift' then
    insert into public.gifts (order_id, purchaser_id, course_id, recipient_email, recipient_name, message, redeem_code_hash)
    values (v_order, p_user_id, p_course_id, lower(trim(p_gift_recipient_email)),
            p_gift_recipient_name, p_gift_message, p_gift_code_hash);

  elsif p_kind = 'group_license' then
    insert into public.group_licenses (order_id, purchaser_id, course_id, seats, join_code)
    values (v_order, p_user_id, p_course_id, coalesce(p_quantity, 1), p_group_join_code);
  end if;

  return query select v_order, true, v_enrolled;
end $$;
revoke all on function public.fulfill_checkout_session(text, text, uuid, public.order_kind, uuid, integer, text, integer, integer, integer, text, text, boolean, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.fulfill_checkout_session(text, text, uuid, public.order_kind, uuid, integer, text, integer, integer, integer, text, text, boolean, text, text, text, text, text) to service_role;

-- Apply a refund or dispute. Idempotent (sets absolute values).
-- Policy (pending confirmation): a FULL refund or an opened dispute revokes
-- access from everything the order granted (the buyer's enrollment, a redeemed
-- gift, group seats). A partial refund keeps access.
-- Returns 'order_not_found' so the webhook can 500 and let Stripe retry if the
-- refund arrives before fulfillment finished.
create function public.apply_order_reversal(
  p_payment_intent_id     text,
  p_amount_refunded_cents integer,
  p_disputed              boolean default false
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order  public.orders;
  v_status public.order_status;
  v_revoke boolean;
  v_reason text;
begin
  select * into v_order from public.orders where stripe_payment_intent_id = p_payment_intent_id for update;
  if not found then
    return 'order_not_found';
  end if;

  v_status := case
    when p_disputed then 'disputed'
    when p_amount_refunded_cents >= v_order.amount_total_cents then 'refunded'
    when p_amount_refunded_cents > 0 then 'partially_refunded'
    else v_order.status
  end;
  v_revoke := v_status in ('refunded', 'disputed');
  v_reason := case when p_disputed then 'dispute' else 'refund' end;

  update public.orders
     set amount_refunded_cents = greatest(amount_refunded_cents, coalesce(p_amount_refunded_cents, 0)),
         status = v_status
   where id = v_order.id;

  if v_revoke then
    update public.enrollments e
       set revoked_at = now(), revoked_reason = v_reason
     where e.revoked_at is null
       and (
         e.order_id = v_order.id
         or e.gift_id in (select g.id from public.gifts g where g.order_id = v_order.id)
         or e.group_license_id in (select gl.id from public.group_licenses gl where gl.order_id = v_order.id)
       );
    update public.gifts set revoked_at = coalesce(revoked_at, now()) where order_id = v_order.id;
    update public.group_licenses set revoked_at = coalesce(revoked_at, now()) where order_id = v_order.id;
  end if;

  return v_status::text;
end $$;
revoke all on function public.apply_order_reversal(text, integer, boolean) from public, anon, authenticated;
grant execute on function public.apply_order_reversal(text, integer, boolean) to service_role;

-- =============================================================================
-- Storage buckets (all files served via short-lived signed URLs created by the
-- server after an access check; no storage.objects policies for students).
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  -- PENDING DECISION: covers are public marketing images (catalog, Open Graph
  -- share cards). Signed URLs would expire inside cached pages and break link
  -- previews. If you want this private too, flip to false.
  ('covers',       'covers',       true,  10485760,  array['image/jpeg', 'image/png', 'image/webp']),
  ('lesson-files', 'lesson-files', false, 52428800,  array['application/pdf']),
  ('lesson-audio', 'lesson-audio', false, 524288000, array['audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/mpeg'])
on conflict (id) do nothing;
