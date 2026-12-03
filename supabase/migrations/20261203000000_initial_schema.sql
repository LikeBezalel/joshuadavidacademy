-- =============================================================================
-- Joshua David Academy: initial schema
-- STATUS: DRAFT FOR INDEPENDENT REVIEW. Not applied to any Supabase project yet.
--
-- Security model in one paragraph:
--   * Two application roles: 'student' and 'admin', stored in profiles.role
--     (database is the source of truth; checked on every request, so revoking
--     admin takes effect immediately). The last admin cannot be removed.
--   * RLS is enabled on every table in `public`. Students read the public
--     catalog and their own rows. Paid lesson data is gated by
--     private.can_view_lesson(). Video IDs and audio paths (lesson_media) are
--     never readable by students; the server reads them with the secret key
--     after checking access and returns only short-lived signed URLs.
--   * There are NO insert/update/delete RLS policies for admins. Admin writes go
--     through server code that re-checks the admin role, then uses the secret
--     key (service_role). Multi-step admin operations are service-role-only
--     RPCs that take p_actor, re-verify it is an admin, and write the audit log
--     in the same transaction.
--   * Student writes are limited to their own profile fields, reflections and
--     questions, plus progress/quiz/certificate RPCs that enforce the rules.
--   * Access is decided in exactly one place: private.has_course_access().
-- =============================================================================

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role         as enum ('student', 'admin');
create type public.course_status     as enum ('draft', 'published', 'archived');
create type public.video_status      as enum ('none', 'uploading', 'processing', 'ready', 'failed');
create type public.resource_kind     as enum ('study_guide', 'notes', 'other');
create type public.enrollment_source as enum ('purchase', 'coupon', 'complimentary', 'scholarship');
create type public.order_status      as enum ('paid', 'partially_refunded', 'refunded');
create type public.question_status   as enum ('open', 'answered', 'closed');
create type public.email_status      as enum ('queued', 'sending', 'sent', 'failed', 'suppressed');

create function private.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create function private.forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end $$;

-- ---------------------------------------------------------------------------
-- Profiles (one permanent account per student)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  email                 text not null unique check (email = lower(email)),
  full_name             text check (char_length(full_name) <= 120),
  -- Managed only in the database (admin management screen / first-admin
  -- bootstrap). Never taken from user metadata; students cannot update it.
  role                  public.user_role not null default 'student',
  marketing_opt_in      boolean not null default false,  -- announcements
  reminder_emails       boolean not null default true,   -- "pick up where you left off"
  signup_source         text,                            -- e.g. 'conference'
  last_active_at        timestamptz,
  last_reminder_sent_at timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index profiles_admins_idx on public.profiles (role) where role = 'admin';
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

-- The academy must always have at least one admin. Also fires when an admin's
-- auth user is deleted (cascade), so the last admin's account can't be deleted.
create function private.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    -- Serialize admin removals: two admins removing each other at the same
    -- moment would otherwise both see "another admin still exists".
    perform pg_advisory_xact_lock(hashtext('jda_admin_membership'));
  end if;
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role <> 'admin')
     and not exists (
       select 1 from public.profiles where role = 'admin' and id <> old.id
     ) then
    raise exception 'cannot_remove_last_admin' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger profiles_protect_last_admin before update of role or delete on public.profiles
  for each row execute function private.protect_last_admin();

-- ---------------------------------------------------------------------------
-- Administrative audit log (essential actions only; append-only)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id    uuid,          -- no FK: the log outlives accounts
  action      text not null, -- e.g. 'access.grant', 'admin.add', 'course.publish', 'refund.issue'
  target_type text,
  target_id   text,
  details     jsonb not null default '{}'::jsonb
);
create index audit_log_occurred_idx on public.audit_log (occurred_at desc);
create index audit_log_target_idx on public.audit_log (target_type, target_id);
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function private.forbid_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function private.forbid_change();

create function private.audit(p_actor uuid, p_action text, p_target_type text, p_target_id text, p_details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (p_actor, p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------------
-- Platform settings (non-secret only; secrets live in env vars)
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  value      jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values
  ('quizzes_enabled', 'false'::jsonb),           -- spec: quizzes behind a flag, off by default
  ('support_email', '""'::jsonb),
  ('conference_promo_code', '""'::jsonb);

create function private.setting_enabled(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.app_settings where key = p_key), false);
$$;

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create table public.courses (
  id                     uuid primary key default gen_random_uuid(),
  slug                   text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title                  text not null check (char_length(title) between 1 and 200),
  subtitle               text,
  description            text,
  cover_image_path       text,          -- path in the PUBLIC `covers` bucket (Decision 3)
  -- Generated cover art (gradient landscape + typeset title) used when no
  -- cover image is uploaded, so every course has a consistent cover.
  cover_theme            text not null default 'gold' check (cover_theme in ('gold', 'rose', 'sage', 'olive', 'dusk')),
  trailer_bunny_video_id text,          -- trailers are public; still played through a signed embed
  price_cents            integer not null default 0 check (price_cents >= 0),
  currency               text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  -- draft: admins only. published: in catalog. archived: hidden from the
  -- catalog, but students with access keep lifetime access.
  status                 public.course_status not null default 'draft',
  is_featured            boolean not null default false,  -- shown on /conference
  sort_order             integer not null default 0,
  published_at           timestamptz,
  archived_at            timestamptz,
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

-- Stripe Product/Price per course *per Stripe account and mode*, created
-- lazily. Moving from the test account to the ministry's live account is only
-- an env var change: the first publish/checkout on the new account creates its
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
-- secret key only after checking access, then returns a signed URL.
create table public.lesson_media (
  lesson_id         uuid primary key references public.lessons (id) on delete cascade,
  bunny_video_id    text unique,
  video_status      public.video_status not null default 'none',
  video_error       text,
  upload_filename   text,
  audio_path        text,     -- path in the private `lesson-audio` bucket
  audio_duration_seconds integer check (audio_duration_seconds >= 0),
  caption_languages text[] not null default '{}',
  updated_at        timestamptz not null default now()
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

-- Private to the student. No admin policy, no admin RPC, never in search,
-- analytics, exports or email payloads.
create table public.reflection_responses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  -- restrict: a prompt students have answered can't be deleted (edit it instead)
  question_id uuid not null references public.reflection_questions (id) on delete restrict,
  response    text not null check (char_length(response) <= 10000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, question_id)
);
create trigger reflection_responses_updated_at before update on public.reflection_responses
  for each row execute function private.set_updated_at();

-- Quizzes: optional multiple-choice check per lesson. They do not gate lesson
-- or course completion (reflections remain the main feature).
create table public.quizzes (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null unique references public.lessons (id) on delete cascade,
  title        text not null default 'Check your understanding',
  pass_percent integer not null default 70 check (pass_percent between 1 and 100),
  published    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger quizzes_updated_at before update on public.quizzes
  for each row execute function private.set_updated_at();

create table public.quiz_questions (
  id          uuid primary key default gen_random_uuid(),
  quiz_id     uuid not null references public.quizzes (id) on delete cascade,
  prompt      text not null check (char_length(prompt) between 1 and 1000),
  explanation text,            -- shown only after submitting (column not granted to students)
  position    integer not null default 0
);
create index quiz_questions_quiz_idx on public.quiz_questions (quiz_id, position);

create table public.quiz_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.quiz_questions (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 500),
  is_correct  boolean not null default false,   -- answer key: column not granted to students
  position    integer not null default 0
);
create index quiz_options_question_idx on public.quiz_options (question_id, position);

-- ---------------------------------------------------------------------------
-- Money: orders are separate from access (enrollments)
-- ---------------------------------------------------------------------------
create table public.orders (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid references public.profiles (id) on delete set null,  -- purchaser (sign-in required)
  course_id                  uuid not null references public.courses (id) on delete restrict,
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
  -- Latest Stripe dispute on this payment (status as reported by Stripe).
  stripe_dispute_id          text,
  -- Values from Stripe's Dispute object (checked 2026-12-03; see docs/PLAN.md).
  dispute_status             text check (dispute_status in (
                               'warning_needs_response', 'warning_under_review', 'warning_closed',
                               'needs_response', 'under_review', 'appeal_needs_response',
                               'appeal_under_review', 'won', 'lost', 'prevented')),
  -- Set when a paid order could not grant access (e.g. the student already
  -- had access through another grant). Admins resolve (usually a refund).
  needs_review               boolean not null default false,
  review_reason              text,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id);
create index orders_course_created_idx on public.orders (course_id, created_at);
create index orders_review_idx on public.orders (created_at) where needs_review;
create trigger orders_updated_at before update on public.orders
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Access (enrollments) and learning records
-- ---------------------------------------------------------------------------
-- One ACTIVE enrollment per student per course. Revoked enrollments stay as
-- history. Learning progress is keyed by (user, lesson), not by enrollment, so
-- it survives revocation and is there again if the student re-purchases.
create table public.enrollments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  course_id      uuid not null references public.courses (id) on delete restrict,
  source         public.enrollment_source not null,
  order_id       uuid references public.orders (id) on delete set null,  -- purchase/coupon only
  granted_by     uuid references public.profiles (id) on delete set null, -- complimentary/scholarship
  note           text,
  created_at     timestamptz not null default now(),
  suspended_at   timestamptz,   -- open payment dispute (temporary)
  revoked_at     timestamptz,
  revoked_by     uuid references public.profiles (id) on delete set null,
  -- superseded: a complimentary grant replaced by the student's own purchase
  revoked_reason text check (revoked_reason in ('refund', 'dispute_lost', 'admin', 'superseded')),
  check ((order_id is not null) = (source in ('purchase', 'coupon')))
);
create unique index enrollments_one_active_idx on public.enrollments (user_id, course_id) where revoked_at is null;
create unique index enrollments_order_idx on public.enrollments (order_id) where order_id is not null;
create index enrollments_course_idx on public.enrollments (course_id);

-- A course with students can't go back to draft: drafts are hidden from
-- students, so "Unpublish to edit" would cut paying students off. Edit in
-- place, or archive it (students keep lifetime access).
create function private.protect_enrolled_course() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status <> 'draft' and new.status = 'draft'
     and exists (select 1 from public.enrollments where course_id = new.id and revoked_at is null) then
    raise exception 'course_has_students'
      using errcode = 'P0001', hint = 'Archive the course instead; students keep access.';
  end if;
  return new;
end $$;
create trigger courses_protect_enrolled before update of status on public.courses
  for each row execute function private.protect_enrolled_course();

create table public.lesson_progress (
  user_id               uuid not null references public.profiles (id) on delete cascade,
  -- restrict: a lesson with student history can't be deleted (unpublish it)
  lesson_id             uuid not null references public.lessons (id) on delete restrict,
  last_position_seconds integer not null default 0 check (last_position_seconds >= 0),
  max_position_seconds  integer not null default 0 check (max_position_seconds >= 0),
  -- Approximate time spent, for "Hours studied": each save adds the forward
  -- distance since the last save, capped at 35s (saves come every ~15s).
  watched_seconds       integer not null default 0 check (watched_seconds >= 0),
  completed_at          timestamptz,
  completed_via         text check (completed_via in ('watched', 'manual')),
  updated_at            timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

create table public.quiz_attempts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  -- restrict: a quiz (or its lesson) with student attempts can't be deleted; unpublish it
  quiz_id       uuid not null references public.quizzes (id) on delete restrict,
  answers       jsonb not null,   -- {question_id: option_id}
  score_percent integer not null check (score_percent between 0 and 100),
  passed        boolean not null,
  submitted_at  timestamptz not null default now()
);
create index quiz_attempts_user_idx on public.quiz_attempts (user_id, quiz_id, submitted_at desc);

-- Completion rule: a course is complete when every PUBLISHED lesson is
-- complete. A certificate, once issued, is permanent (unless an admin revokes
-- it); lessons added later do not affect it.
create table public.certificates (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  course_id          uuid not null references public.courses (id) on delete restrict,
  certificate_number text not null unique,  -- random, non-sequential (e.g. JDA-7K3M-Q9TX)
  recipient_name     text not null,         -- snapshot at issue time
  course_title       text not null,         -- snapshot at issue time
  issued_at          timestamptz not null default now(),
  revoked_at         timestamptz,
  revoked_reason     text,
  unique (user_id, course_id)
);

-- ---------------------------------------------------------------------------
-- Q&A
-- ---------------------------------------------------------------------------
create table public.questions (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references public.lessons (id) on delete restrict,
  user_id     uuid references public.profiles (id) on delete set null,  -- kept (anonymous) if the account is deleted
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
-- Email outbox: every transactional email is a row written in the same
-- transaction as the event that causes it (purchase, answer, refund...).
-- Sending happens later, so a failed email never blocks fulfillment.
-- dedupe_key makes enqueueing idempotent; the row id is the provider
-- Idempotency-Key, so a retried send is not delivered twice.
-- (Sign-in codes are NOT queued: Supabase Auth sends them itself through
-- Resend custom SMTP, using a code-only template exported from React Email.)
-- ---------------------------------------------------------------------------
create table public.email_outbox (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in (
                        'purchase_receipt', 'access_granted', 'refund_processed',
                        'question_received', 'answer_posted', 'course_completed',
                        'study_reminder', 'announcement')),
  user_id             uuid references public.profiles (id) on delete set null,
  to_email            text not null check (to_email = lower(to_email)),
  dedupe_key          text not null unique,
  payload             jsonb not null default '{}'::jsonb,  -- never reflections, never secrets
  status              public.email_status not null default 'queued',
  attempts            integer not null default 0,
  next_attempt_at     timestamptz not null default now(),
  locked_until        timestamptz,
  provider_message_id text unique,
  last_error          text,
  delivery_status     text check (delivery_status in ('delivered', 'delayed', 'bounced', 'complained')),
  created_at          timestamptz not null default now(),
  sent_at             timestamptz,
  updated_at          timestamptz not null default now()
);
create index email_outbox_due_idx on public.email_outbox (next_attempt_at) where status in ('queued', 'sending');
create trigger email_outbox_updated_at before update on public.email_outbox
  for each row execute function private.set_updated_at();

create function private.enqueue_email(
  p_kind text, p_user uuid, p_to text, p_dedupe_key text, p_payload jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into public.email_outbox (kind, user_id, to_email, dedupe_key, payload)
  values (p_kind, p_user, lower(p_to), p_dedupe_key, coalesce(p_payload, '{}'::jsonb))
  on conflict (dedupe_key) do nothing;
$$;

create table public.announcements (
  id              uuid primary key default gen_random_uuid(),
  subject         text not null check (char_length(subject) between 1 and 200),
  body            text not null check (char_length(body) between 1 and 20000),
  course_id       uuid references public.courses (id) on delete set null,  -- e.g. "new course" announcement
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz,
  recipient_count integer
);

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
  select exists (select 1 from public.profiles where id = p_user and role = 'admin');
$$;

-- hasAccess(): admins, or an active (not revoked, not suspended) enrollment.
create function private.has_course_access(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    private.is_admin(p_user)
    or exists (
      select 1 from public.enrollments e
      where e.user_id = p_user
        and e.course_id = p_course
        and e.revoked_at is null
        and e.suspended_at is null
    )
  );
$$;

-- Can this user watch this lesson (video, audio, resources, transcript,
-- reflections, quiz, Q&A)? Free previews still require a (free) account.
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


-- Public RPC wrappers (the `private` schema is not exposed by the Data API).
create function public.has_course_access(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_course_access(auth.uid(), p_course);
$$;

-- Server-side hasAccess(userId, courseId): secret key only.
create function public.user_has_course_access(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_course_access(p_user, p_course);
$$;

create function public.user_can_view_lesson(p_user uuid, p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_view_lesson(p_user, p_lesson);
$$;

-- Server-side admin check used by requireAdmin(). Reads the database on every
-- call, so removing an admin takes effect on their next request.
create function public.user_is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin(p_user);
$$;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles             enable row level security;
alter table public.audit_log            enable row level security;
alter table public.app_settings         enable row level security;
alter table public.courses              enable row level security;
alter table public.stripe_catalog       enable row level security;
alter table public.lessons              enable row level security;
alter table public.lesson_media         enable row level security;
alter table public.lesson_transcripts   enable row level security;
alter table public.lesson_resources     enable row level security;
alter table public.reflection_questions enable row level security;
alter table public.reflection_responses enable row level security;
alter table public.quizzes              enable row level security;
alter table public.quiz_questions       enable row level security;
alter table public.quiz_options         enable row level security;
alter table public.quiz_attempts        enable row level security;
alter table public.orders               enable row level security;
alter table public.enrollments          enable row level security;
alter table public.lesson_progress      enable row level security;
alter table public.certificates         enable row level security;
alter table public.questions            enable row level security;
alter table public.answers              enable row level security;
alter table public.email_outbox         enable row level security;
alter table public.announcements        enable row level security;
alter table public.stripe_events        enable row level security;
-- stripe_catalog, stripe_events and email_outbox intentionally have NO policies: secret key only.

-- profiles ------------------------------------------------------------------
create policy "profiles: read own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles: admins read all" on public.profiles for select to authenticated
  using (private.is_admin((select auth.uid())));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Students may only change full_name and the two email preferences (column
-- grants in the Privileges section); role and email are server-only.

-- audit log & settings --------------------------------------------------------
create policy "audit_log: admins read" on public.audit_log for select to authenticated
  using (private.is_admin((select auth.uid())));
create policy "app_settings: readable" on public.app_settings for select to anon, authenticated
  using (true);   -- non-secret by design (see table comment)

-- courses -------------------------------------------------------------------
create policy "courses: published are public" on public.courses for select to anon, authenticated
  using (status = 'published');
create policy "courses: archived courses students have access to" on public.courses for select to authenticated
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
create policy "lessons: archived courses students have access to" on public.lessons for select to authenticated
  using (
    published
    and exists (select 1 from public.courses c where c.id = course_id and c.status = 'archived')
    and private.has_course_access((select auth.uid()), course_id)
  );   -- never drafts, even for a student who was granted access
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

-- quizzes: visible with lesson access when enabled + published; answer key hidden
create policy "quizzes: with access" on public.quizzes for select to authenticated
  using (
    (published and private.setting_enabled('quizzes_enabled') and private.can_view_lesson((select auth.uid()), lesson_id))
    or private.is_admin((select auth.uid()))
  );
create policy "quiz_questions: with quiz" on public.quiz_questions for select to authenticated
  using (exists (select 1 from public.quizzes z where z.id = quiz_id));        -- quizzes RLS applies
create policy "quiz_options: with question" on public.quiz_options for select to authenticated
  using (exists (select 1 from public.quiz_questions q where q.id = question_id)); -- chained RLS
-- Column privileges (Privileges section): students never receive the answer
-- key (quiz_options.is_correct) or explanations (quiz_questions.explanation).

create policy "quiz_attempts: read own" on public.quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "quiz_attempts: admins read all" on public.quiz_attempts for select to authenticated
  using (private.is_admin((select auth.uid())));

-- orders: purchaser sees own receipts; admins see all (Decision 7) ------------
create policy "orders: read own" on public.orders for select to authenticated
  using (user_id = (select auth.uid()));
create policy "orders: admins read all" on public.orders for select to authenticated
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

create policy "announcements: admins read" on public.announcements for select to authenticated
  using (private.is_admin((select auth.uid())));

-- Rate limit: 5 questions/hour, 20/day per student, enforced in the database.
-- created_at is always set here (a client-supplied timestamp could dodge the
-- count), and a per-student lock makes parallel inserts count one at a time.
create function private.enforce_question_rate_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtextextended('question:' || coalesce(new.user_id::text, ''), 0));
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

-- New question: one email per admin. Payload carries IDs and the question text
-- (questions are visible to admins anyway), never reflections.
create function private.on_question_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_admin record;
begin
  for v_admin in select id, email from public.profiles where role = 'admin' loop
    perform private.enqueue_email('question_received', v_admin.id, v_admin.email,
      'question:' || new.id || ':' || v_admin.id,
      jsonb_build_object('question_id', new.id, 'lesson_id', new.lesson_id));
  end loop;
  return new;
end $$;
create trigger questions_notify_admins after insert on public.questions
  for each row execute function private.on_question_created();

create function private.on_answer_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.questions;
  v_email text;
begin
  update public.questions
     set status = 'answered', answered_at = coalesce(answered_at, now())
   where id = new.question_id
  returning * into v_q;
  select email into v_email from public.profiles where id = v_q.user_id;
  if v_email is not null then
    perform private.enqueue_email('answer_posted', v_q.user_id, v_email,
      'answer:' || new.id,
      jsonb_build_object('question_id', v_q.id, 'lesson_id', v_q.lesson_id, 'answer_id', new.id));
  end if;
  return new;
end $$;
create trigger answers_after_insert after insert on public.answers
  for each row execute function private.on_answer_created();

-- =============================================================================
-- Student RPCs
-- =============================================================================

-- Called by the video or audio player every ~15s and on pause/exit. One
-- position per lesson, shared by video and audio modes. Server-trusted rules:
-- access check, clamp to duration, 90% => complete (never un-completes).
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

  -- video duration, else the audio file's (audio-only lessons, video still processing)
  select coalesce(l.duration_seconds, m.audio_duration_seconds) into v_duration
    from public.lessons l left join public.lesson_media m on m.lesson_id = l.id
   where l.id = p_lesson;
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

-- Grade a quiz attempt on the server. Returns per-question correctness, the
-- correct option and the explanation (only after submitting).
create function public.submit_quiz_attempt(p_quiz uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user    uuid := auth.uid();
  v_quiz    public.quizzes;
  v_total   integer;
  v_correct integer;
  v_score   integer;
  v_results jsonb;
begin
  select * into v_quiz from public.quizzes where id = p_quiz;
  if v_user is null or v_quiz.id is null or not v_quiz.published
     or not private.setting_enabled('quizzes_enabled')
     or not private.can_view_lesson(v_user, v_quiz.lesson_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if (select count(*) from public.quiz_attempts
      where user_id = v_user and quiz_id = p_quiz and submitted_at > now() - interval '1 minute') >= 5 then
    raise exception 'quiz_rate_limited' using errcode = 'P0001';
  end if;
  -- Every question must have a valid answer, or feedback would reveal the key.
  if not exists (select 1 from public.quiz_questions where quiz_id = p_quiz)
     or exists (select 1 from public.quiz_questions q
                where q.quiz_id = p_quiz
                  and not exists (select 1 from public.quiz_options o
                                  where o.question_id = q.id and o.id::text = (p_answers ->> q.id::text))) then
    raise exception 'incomplete_attempt' using errcode = 'P0001', hint = 'Answer every question before submitting.';
  end if;

  select count(*),
         count(*) filter (where o.is_correct),
         coalesce(jsonb_agg(jsonb_build_object(
           'question_id', q.id,
           'chosen_option_id', o.id,
           'correct', coalesce(o.is_correct, false),
           'correct_option_id', (select k.id from public.quiz_options k where k.question_id = q.id and k.is_correct order by k.position limit 1),
           'explanation', q.explanation
         ) order by q.position), '[]'::jsonb)
    into v_total, v_correct, v_results
    from public.quiz_questions q
    left join public.quiz_options o
      on o.question_id = q.id and o.id::text = (p_answers ->> q.id::text)
   where q.quiz_id = p_quiz;

  v_score := case when v_total = 0 then 0 else round(100.0 * v_correct / v_total)::integer end;
  insert into public.quiz_attempts (user_id, quiz_id, answers, score_percent, passed)
  values (v_user, p_quiz, coalesce(p_answers, '{}'::jsonb), v_score, v_score >= v_quiz.pass_percent);

  return jsonb_build_object('score_percent', v_score, 'passed', v_score >= v_quiz.pass_percent, 'results', v_results);
end $$;

-- Certificate numbers: JDA-XXXX-XXXX from an alphabet without look-alike
-- characters (no 0/O, 1/I/L, U), so they can be read aloud. ~39 random bits,
-- taken from random (non-version) bytes of two v4 UUIDs.
create function private.new_certificate_number() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  v_bytes bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  v_pos   integer[] := array[0, 1, 2, 3, 4, 5, 16, 17];
  v_out   text := '';
  i       integer;
begin
  foreach i in array v_pos loop
    v_out := v_out || substr(v_alphabet, 1 + (get_byte(v_bytes, i) % 30), 1);
  end loop;
  return 'JDA-' || substr(v_out, 1, 4) || '-' || substr(v_out, 5, 4);
end $$;

-- Issue (or return) the student's certificate once every published lesson is
-- complete. Requires current access and a name on the profile.
create function public.issue_my_certificate(p_course uuid)
returns public.certificates
language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := auth.uid();
  v_name  text;
  v_email text;
  v_title text;
  v_cert  public.certificates;
  v_try   integer := 0;
begin
  if v_user is null or not private.has_course_access(v_user, p_course) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_cert from public.certificates where user_id = v_user and course_id = p_course;
  if found then
    return v_cert;
  end if;
  if exists (
    select 1 from public.lessons l
    where l.course_id = p_course and l.published
      and not exists (select 1 from public.lesson_progress p
                      where p.user_id = v_user and p.lesson_id = l.id and p.completed_at is not null)
  ) or not exists (select 1 from public.lessons l where l.course_id = p_course and l.published) then
    raise exception 'course_not_complete' using errcode = 'P0001';
  end if;
  select full_name, email into v_name, v_email from public.profiles where id = v_user;
  if coalesce(trim(v_name), '') = '' then
    raise exception 'name_required' using errcode = 'P0001', hint = 'Add your name so it can be printed on the certificate.';
  end if;
  select title into v_title from public.courses where id = p_course;

  loop   -- retry on the (astronomically rare) certificate-number collision
    begin
      insert into public.certificates (user_id, course_id, certificate_number, recipient_name, course_title)
      values (v_user, p_course, private.new_certificate_number(), trim(v_name), v_title)
      on conflict (user_id, course_id) do nothing
      returning * into v_cert;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 3 then raise; end if;
    end;
  end loop;
  if v_cert.id is null then   -- concurrent call won the race
    select * into v_cert from public.certificates where user_id = v_user and course_id = p_course;
  else
    perform private.enqueue_email('course_completed', v_user, v_email, 'certificate:' || v_cert.id,
      jsonb_build_object('certificate_id', v_cert.id, 'course_id', p_course));
  end if;
  return v_cert;
end $$;

-- Public certificate check for /verify/[number]. Returns only what's printed.
create function public.verify_certificate(p_number text)
returns table (recipient_name text, course_title text, issued_at timestamptz, is_valid boolean)
language sql stable security definer set search_path = '' as $$
  select c.recipient_name, c.course_title, c.issued_at, c.revoked_at is null
  from public.certificates c
  where c.certificate_number = upper(trim(p_number));
$$;

-- Full-text search across courses, lessons and transcripts (Decision 5).
-- A locked lesson can only MATCH and RANK on its public title/description:
-- transcript text affects neither whether it appears nor where it ranks, and
-- its snippet never comes from the transcript. Students with access search the
-- full transcript. Draft/unpublished content never appears.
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
  candidates as (
    select l.id, l.title, l.description, l.search_tsv, c.id as course_id, c.slug, c.title as course_title,
           t.transcript_text, t.transcript_tsv,
           private.can_view_lesson(auth.uid(), l.id) as can_view
    from public.lessons l
    join public.courses c on c.id = l.course_id
    left join public.lesson_transcripts t on t.lesson_id = l.id
    cross join q
    where l.published
      and (c.status = 'published'
           or (c.status = 'archived' and private.has_course_access(auth.uid(), c.id)))
      and (l.search_tsv @@ q.tsq or t.transcript_tsv @@ q.tsq)
  ),
  lesson_matches as (
    select m.*,
           (m.can_view and coalesce(m.transcript_tsv @@ q.tsq, false)) as in_transcript,
           ts_rank(m.search_tsv, q.tsq)
             + case when m.can_view then coalesce(ts_rank(m.transcript_tsv, q.tsq), 0) * 0.6 else 0 end as score
    from candidates m, q
    where m.search_tsv @@ q.tsq or (m.can_view and m.transcript_tsv @@ q.tsq)
    order by score desc
    limit greatest(1, least(coalesce(p_limit, 30), 50))
  ),
  lesson_hits (result_type, course_id, course_slug, course_title, lesson_id, lesson_title, snippet, locked, score) as (
    select 'lesson'::text, m.course_id, m.slug, m.course_title, m.id, m.title,
           case
             when m.in_transcript then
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

-- =============================================================================
-- Admin RPCs (secret key only). Server code calls requireAdmin() first; these
-- re-verify p_actor in the same transaction and write the audit log.
-- =============================================================================
create function private.assert_admin(p_actor uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin(p_actor) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
end $$;

-- First-admin bootstrap: only works while the academy has NO admin. Server
-- calls it on sign-in when the user's verified email is in ADMIN_BOOTSTRAP_EMAILS.
-- After that, the database is the only source of truth.
create function public.bootstrap_first_admin(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('jda_bootstrap_first_admin'));
  if exists (select 1 from public.profiles where role = 'admin') then
    return false;
  end if;
  update public.profiles set role = 'admin' where id = p_user;
  if not found then
    return false;
  end if;
  perform private.audit(null, 'admin.bootstrap', 'profile', p_user::text, '{}'::jsonb);
  return true;
end $$;

create function public.set_admin_role(p_actor uuid, p_target uuid, p_is_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  update public.profiles
     set role = case when p_is_admin then 'admin'::public.user_role else 'student'::public.user_role end
   where id = p_target;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  perform private.audit(p_actor, case when p_is_admin then 'admin.add' else 'admin.remove' end,
                        'profile', p_target::text, '{}'::jsonb);
end $$;

-- Complimentary / scholarship access. Returns 'granted' or 'already_has_access'.
create function public.grant_course_access(
  p_actor uuid, p_user uuid, p_course uuid, p_source public.enrollment_source, p_note text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id    uuid;
  v_email text;
begin
  perform private.assert_admin(p_actor);
  if p_source not in ('complimentary', 'scholarship') then
    raise exception 'invalid_source' using errcode = '22023';
  end if;
  insert into public.enrollments (user_id, course_id, source, granted_by, note)
  values (p_user, p_course, p_source, p_actor, p_note)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    return 'already_has_access';
  end if;
  select email into v_email from public.profiles where id = p_user;
  perform private.enqueue_email('access_granted', p_user, v_email, 'access:' || v_id,
    jsonb_build_object('enrollment_id', v_id, 'course_id', p_course));
  perform private.audit(p_actor, 'access.grant', 'enrollment', v_id::text,
    jsonb_build_object('user_id', p_user, 'course_id', p_course, 'source', p_source));
  return 'granted';
end $$;

create function public.revoke_course_access(p_actor uuid, p_enrollment uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  update public.enrollments
     set revoked_at = now(), revoked_by = p_actor, revoked_reason = 'admin',
         note = coalesce(p_note, note)
   where id = p_enrollment and revoked_at is null;
  if not found then
    raise exception 'enrollment_not_active' using errcode = 'P0002';
  end if;
  perform private.audit(p_actor, 'access.revoke', 'enrollment', p_enrollment::text,
    jsonb_build_object('note', p_note));
end $$;

create function public.revoke_certificate(p_actor uuid, p_certificate uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  update public.certificates set revoked_at = now(), revoked_reason = p_reason
   where id = p_certificate and revoked_at is null;
  if not found then
    raise exception 'certificate_not_active' using errcode = 'P0002';
  end if;
  perform private.audit(p_actor, 'certificate.revoke', 'certificate', p_certificate::text,
    jsonb_build_object('reason', p_reason));
end $$;

-- Generic audit entry for single-row admin actions done by server code
-- (publish/archive course, settings change, refund issued, transcript edit...).
create function public.log_admin_action(
  p_actor uuid, p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  perform private.audit(p_actor, p_action, p_target_type, p_target_id, p_details);
end $$;

-- Reorder a course's lessons atomically.
create function public.reorder_lessons(p_actor uuid, p_course uuid, p_lesson_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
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

-- Send an announcement to every student who opted in to announcements.
-- announcements.course_id is only a link in the email (e.g. "new course").
-- Idempotent: a second call does nothing.
create function public.queue_announcement(p_actor uuid, p_announcement uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_a     public.announcements;
  v_count integer;
begin
  perform private.assert_admin(p_actor);
  select * into v_a from public.announcements where id = p_announcement for update;
  if v_a.id is null then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if v_a.sent_at is not null then
    return v_a.recipient_count;
  end if;
  insert into public.email_outbox (kind, user_id, to_email, dedupe_key, payload)
  select 'announcement', p.id, p.email, 'announcement:' || v_a.id || ':' || p.id,
         jsonb_build_object('announcement_id', v_a.id)
  from public.profiles p
  where p.marketing_opt_in   -- every opted-in account; course_id only adds a link
  on conflict (dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  update public.announcements set sent_at = now(), recipient_count = v_count where id = v_a.id;
  perform private.audit(p_actor, 'announcement.send', 'announcement', v_a.id::text,
    jsonb_build_object('recipients', v_count));
  return v_count;
end $$;

-- =============================================================================
-- Stripe RPCs (secret key only; called from verified webhooks and the
-- reconciliation job). The handler always re-fetches the object from Stripe and
-- passes its CURRENT state, so duplicate and out-of-order events converge.
--
-- Every function that changes a student's access to a course first takes
-- private.lock_purchase(user, course), so fulfillment, refunds and disputes
-- for the same student and course run one at a time.
-- =============================================================================

create function private.lock_purchase(p_user uuid, p_course uuid) returns void
language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('purchase:' || coalesce(p_user::text, 'none') || ':' || p_course::text, 0));
$$;

-- After an order loses its enrollment (full refund, lost dispute), the student
-- may hold another paid order for the same course that never got access (a
-- duplicate purchase flagged 'already_enrolled'). Access moves to that order,
-- so a student never holds a paid, unrefunded order without access.
-- Caller holds lock_purchase(p_user, p_course). Returns true if access moved.
create function private.transfer_access_to_other_paid_order(p_user uuid, p_course uuid, p_from_order uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if p_user is null or exists (select 1 from public.enrollments
                               where user_id = p_user and course_id = p_course and revoked_at is null) then
    return false;
  end if;
  select o.* into v_order
    from public.orders o
   where o.user_id = p_user and o.course_id = p_course and o.id <> p_from_order
     and o.status in ('paid', 'partially_refunded')
     and (o.dispute_status is null or o.dispute_status in ('won', 'warning_closed', 'prevented'))
     and not exists (select 1 from public.enrollments e where e.order_id = o.id)
   order by o.created_at
   limit 1
   for update;
  if not found then
    return false;
  end if;
  insert into public.enrollments (user_id, course_id, source, order_id)
  values (p_user, p_course,
          case when v_order.amount_discount_cents > 0 then 'coupon' else 'purchase' end::public.enrollment_source,
          v_order.id);
  update public.orders set needs_review = false, review_reason = 'access_transferred' where id = v_order.id;
  perform private.audit(null, 'access.transferred', 'order', v_order.id::text,
    jsonb_build_object('from_order_id', p_from_order, 'course_id', p_course, 'user_id', p_user));
  return true;
end $$;

-- Fulfill a paid (or 100%-off) Checkout Session. Idempotent: the unique
-- constraint on orders.stripe_checkout_session_id makes a replay a no-op.
-- Money has already moved, so this never refuses a paid session:
--  * p_review_reason (e.g. 'price_mismatch' from the handler's check of
--    metadata.course_id + Product ID + amount) flags the order but still
--    grants access;
--  * an unknown user (account deleted between checkout and payment) records
--    a flagged order with no access, for an admin to refund.
create function public.fulfill_checkout_session(
  p_session_id        text,
  p_payment_intent_id text,
  p_user_id           uuid,
  p_course_id         uuid,
  p_currency          text,
  p_subtotal_cents    integer,
  p_discount_cents    integer,
  p_total_cents       integer,
  p_promotion_code    text,
  p_stripe_account_id text,
  p_livemode          boolean,
  p_review_reason     text default null
) returns table (order_id uuid, created boolean, already_enrolled boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_order  uuid;
  v_enr    uuid;
  v_email  text;
  v_source public.enrollment_source :=
    case when coalesce(p_discount_cents, 0) > 0 then 'coupon' else 'purchase' end::public.enrollment_source;
begin
  select email into v_email from public.profiles where id = p_user_id;
  perform private.lock_purchase(case when v_email is null then null else p_user_id end, p_course_id);

  insert into public.orders (
    user_id, course_id, stripe_checkout_session_id, stripe_payment_intent_id,
    stripe_account_id, livemode, currency, amount_subtotal_cents, amount_discount_cents,
    amount_total_cents, promotion_code, needs_review, review_reason
  ) values (
    case when v_email is null then null else p_user_id end, p_course_id, p_session_id, p_payment_intent_id,
    p_stripe_account_id, p_livemode, p_currency, p_subtotal_cents, coalesce(p_discount_cents, 0),
    p_total_cents, p_promotion_code,
    v_email is null or p_review_reason is not null,
    case when v_email is null then 'unknown_user' else p_review_reason end
  )
  on conflict (stripe_checkout_session_id) do nothing
  returning id into v_order;

  if v_order is null then
    select o.id into v_order from public.orders o where o.stripe_checkout_session_id = p_session_id;
    return query select v_order, false, false;
    return;
  end if;

  if v_email is null then
    perform private.audit(null, 'order.unknown_user', 'order', v_order::text,
      jsonb_build_object('session_id', p_session_id, 'user_id', p_user_id));
    return query select v_order, true, false;
    return;
  end if;

  insert into public.enrollments (user_id, course_id, source, order_id)
  values (p_user_id, p_course_id, v_source, v_order)
  on conflict do nothing
  returning id into v_enr;

  if v_enr is null then
    -- The student already has an active enrollment. Checkout refuses to start
    -- for owned courses, so this only happens in a race.
    --  * complimentary/scholarship grant: the paid enrollment replaces it, so
    --    access no longer depends on a revocable free grant.
    --  * already paid (second tab): keep the first purchase, flag this order
    --    for an admin to refund. If the first order is later refunded or lost
    --    in a dispute, access moves to this one (transfer_access_...).
    update public.enrollments e
       set revoked_at = now(), revoked_reason = 'superseded'
     where e.user_id = p_user_id and e.course_id = p_course_id and e.revoked_at is null
       and e.order_id is null and e.suspended_at is null;
    if found then
      insert into public.enrollments (user_id, course_id, source, order_id)
      values (p_user_id, p_course_id, v_source, v_order)
      returning id into v_enr;
    else
      update public.orders set needs_review = true, review_reason = 'already_enrolled' where id = v_order;
    end if;
  end if;

  perform private.enqueue_email('purchase_receipt', p_user_id, v_email, 'receipt:' || v_order,
    jsonb_build_object('order_id', v_order, 'course_id', p_course_id));
  return query select v_order, true, v_enr is null;
end $$;

-- Apply the CURRENT refunded amount of the order's charge.
--   full refund -> revoke the enrollment this order created (access moves to
--                  another paid order of the same course, if there is one)
--   partial     -> keep access
--   refund reversed/failed (amount drops below total) -> restore access if the
--   enrollment was revoked by refund and the student has no other active one.
-- Returns the order status, or 'order_not_found' (webhook returns 500, Stripe retries).
create function public.apply_refund_state(p_payment_intent_id text, p_amount_refunded_cents integer) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order  public.orders;
  v_status public.order_status;
  v_email  text;
begin
  select * into v_order from public.orders where stripe_payment_intent_id = p_payment_intent_id;
  if not found then
    return 'order_not_found';
  end if;
  perform private.lock_purchase(v_order.user_id, v_order.course_id);
  select * into v_order from public.orders where id = v_order.id for update;   -- fresh state after the lock

  v_status := case
    when p_amount_refunded_cents >= v_order.amount_total_cents and v_order.amount_total_cents > 0 then 'refunded'
    when p_amount_refunded_cents > 0 then 'partially_refunded'
    else 'paid'
  end;

  update public.orders
     set amount_refunded_cents = p_amount_refunded_cents, status = v_status,
         needs_review = case when v_status = 'refunded' then false else needs_review end
   where id = v_order.id;

  if v_status = 'refunded' then
    update public.enrollments set revoked_at = now(), revoked_reason = 'refund'
     where order_id = v_order.id and revoked_at is null;
    perform private.transfer_access_to_other_paid_order(v_order.user_id, v_order.course_id, v_order.id);
  else
    update public.enrollments e set revoked_at = null, revoked_reason = null
     where e.order_id = v_order.id and e.revoked_reason = 'refund'
       and not exists (select 1 from public.enrollments o
                       where o.user_id = e.user_id and o.course_id = e.course_id and o.revoked_at is null);
  end if;

  if p_amount_refunded_cents > v_order.amount_refunded_cents and v_order.user_id is not null then
    select email into v_email from public.profiles where id = v_order.user_id;
    perform private.enqueue_email('refund_processed', v_order.user_id, v_email,
      'refund:' || v_order.id || ':' || p_amount_refunded_cents,
      jsonb_build_object('order_id', v_order.id, 'amount_refunded_cents', p_amount_refunded_cents,
                         'full', v_status = 'refunded'));
  end if;
  return v_status::text;
end $$;

-- Apply the CURRENT status of a dispute on the order's charge.
--   open (needs_response, under_review, appeal_*, warning_needs_response,
--         warning_under_review)                     -> suspend access
--   won / warning_closed / prevented                -> lift the suspension
--   lost                                            -> revoke access (access
--                  moves to another paid order of the same course, if any)
-- ('prevented' is treated as "no chargeback"; if the merchant refunded to
-- prevent it, the refund webhook applies the refund rule separately.)
-- Stripe escalates an inquiry in place on the same dispute object, so one
-- charge normally has one dispute. If a second dispute shows up, an event for
-- one dispute never overrides another dispute that is still open: it returns
-- 'ignored_other_dispute_open' and flags the order for an admin.
-- An unknown status raises: the webhook returns 500 and alerts, rather than
-- silently guessing about access.
create function public.apply_dispute_state(p_payment_intent_id text, p_dispute_id text, p_status text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if p_status is null or p_status not in ('needs_response', 'under_review', 'warning_needs_response',
       'warning_under_review', 'warning_closed', 'appeal_needs_response', 'appeal_under_review',
       'won', 'lost', 'prevented') then
    raise exception 'unknown_dispute_status %', p_status using errcode = '22023';
  end if;
  select * into v_order from public.orders where stripe_payment_intent_id = p_payment_intent_id;
  if not found then
    return 'order_not_found';
  end if;
  perform private.lock_purchase(v_order.user_id, v_order.course_id);
  select * into v_order from public.orders where id = v_order.id for update;

  if v_order.stripe_dispute_id is not null and v_order.stripe_dispute_id <> p_dispute_id
     and v_order.dispute_status in ('needs_response', 'under_review', 'warning_needs_response',
                                    'warning_under_review', 'appeal_needs_response', 'appeal_under_review') then
    update public.orders set needs_review = true, review_reason = 'multiple_disputes' where id = v_order.id;
    return 'ignored_other_dispute_open';
  end if;

  update public.orders set stripe_dispute_id = p_dispute_id, dispute_status = p_status where id = v_order.id;

  if p_status in ('needs_response', 'under_review', 'warning_needs_response', 'warning_under_review',
                  'appeal_needs_response', 'appeal_under_review') then
    update public.enrollments set suspended_at = coalesce(suspended_at, now())
     where order_id = v_order.id and revoked_at is null;
  elsif p_status in ('won', 'warning_closed', 'prevented') then
    update public.enrollments set suspended_at = null
     where order_id = v_order.id;
  elsif p_status = 'lost' then
    update public.enrollments set suspended_at = null, revoked_at = now(), revoked_reason = 'dispute_lost'
     where order_id = v_order.id and revoked_at is null;
    perform private.transfer_access_to_other_paid_order(v_order.user_id, v_order.course_id, v_order.id);
  end if;
  return p_status;
end $$;

-- =============================================================================
-- Email worker RPCs (secret key only)
-- =============================================================================
-- Claim due jobs. Stale 'sending' rows (worker died mid-send) become claimable
-- again after their lock expires, but only until attempts reaches 8; after
-- that they are 'failed' and show in the admin email log. Preferences and the
-- recipient address are re-read from profiles at claim time, so a student who
-- changed their email or opted out isn't mailed at the old address/choice.
create function public.claim_email_jobs(p_limit integer default 20)
returns setof public.email_outbox
language plpgsql security definer set search_path = '' as $$
begin
  update public.email_outbox
     set status = 'failed', locked_until = null, last_error = 'abandoned_after_max_attempts'
   where status = 'sending' and locked_until < now() and attempts >= 8;

  update public.email_outbox o
     set status = 'suppressed', last_error = 'preference_off'
   where o.status = 'queued'
     and ((o.kind = 'announcement' and not exists (select 1 from public.profiles p where p.id = o.user_id and p.marketing_opt_in))
       or (o.kind = 'study_reminder' and not exists (select 1 from public.profiles p where p.id = o.user_id and p.reminder_emails)));

  -- Optional mail never goes to an address that bounced or marked us as spam
  -- (protects the domain's reputation, so sign-in codes keep landing).
  update public.email_outbox o
     set status = 'suppressed', last_error = 'address_bounced_or_complained'
   where o.status = 'queued' and o.kind in ('announcement', 'study_reminder')
     and exists (select 1 from public.email_outbox b
                  where b.to_email = coalesce((select p.email from public.profiles p where p.id = o.user_id), o.to_email)
                    and b.delivery_status in ('bounced', 'complained'));

  return query
  update public.email_outbox o
     set status = 'sending', attempts = o.attempts + 1, locked_until = now() + interval '2 minutes',
         to_email = coalesce((select p.email from public.profiles p where p.id = o.user_id), o.to_email)
   where o.id in (
     select id from public.email_outbox
      where (status = 'queued' and next_attempt_at <= now())
         or (status = 'sending' and locked_until < now())
      order by next_attempt_at
      limit greatest(1, least(coalesce(p_limit, 20), 100))
      for update skip locked
   )
  returning o.*;
end $$;

create function public.complete_email_job(p_id uuid, p_provider_message_id text) returns void
language sql security definer set search_path = '' as $$
  update public.email_outbox
     set status = 'sent', sent_at = now(), provider_message_id = p_provider_message_id,
         locked_until = null, last_error = null
   where id = p_id and status = 'sending';
$$;

-- Retryable failures back off exponentially (1, 2, 4 ... 60 min); after 8
-- attempts, or a permanent error, the job is 'failed' and shows in the admin
-- email log for a manual retry.
create function public.fail_email_job(p_id uuid, p_error text, p_retryable boolean) returns void
language sql security definer set search_path = '' as $$
  update public.email_outbox
     set status = case when p_retryable and attempts < 8 then 'queued'::public.email_status else 'failed'::public.email_status end,
         next_attempt_at = now() + least(interval '60 minutes', interval '1 minute' * power(2, attempts - 1)),
         locked_until = null,
         last_error = left(p_error, 200)
   where id = p_id and status = 'sending';
$$;

-- Delivery tracking from verified Resend webhooks.
create function public.record_email_delivery(p_provider_message_id text, p_delivery_status text) returns void
language sql security definer set search_path = '' as $$
  update public.email_outbox set delivery_status = p_delivery_status
   where provider_message_id = p_provider_message_id;
$$;


-- =============================================================================
-- Q&A read for students: own questions + public ones on lessons they can view,
-- with is_mine instead of the asker's id, and answers labelled (no author id).
-- p_lesson null -> only the student's own questions, all lessons (profile page).
-- =============================================================================
create function public.lesson_questions(p_lesson uuid)
returns table (
  id uuid, lesson_id uuid, body text, is_public boolean, status public.question_status,
  created_at timestamptz, answered_at timestamptz, is_mine boolean, answers jsonb
)
language sql stable security definer set search_path = '' as $$
  select q.id, q.lesson_id, q.body, q.is_public, q.status, q.created_at, q.answered_at,
         q.user_id is not distinct from (select auth.uid()) and (select auth.uid()) is not null,
         coalesce((select jsonb_agg(jsonb_build_object(
                    'id', a.id, 'author_label', a.author_label, 'body', a.body, 'created_at', a.created_at)
                    order by a.created_at)
                   from public.answers a where a.question_id = q.id), '[]'::jsonb)
    from public.questions q
   where (select auth.uid()) is not null
     and (p_lesson is null or q.lesson_id = p_lesson)
     and (q.user_id = (select auth.uid())
          or (p_lesson is not null and q.is_public and private.can_view_lesson((select auth.uid()), q.lesson_id)))
   order by q.created_at desc
   limit 200;
$$;

-- =============================================================================
-- Privileges. Supabase no longer grants anon/authenticated/service_role access
-- to new tables and functions automatically, and RLS only filters rows the
-- role can already reach. So every privilege is granted here, explicitly and
-- minimally; anything not listed is denied.
-- =============================================================================
revoke all on all tables    in schema public  from anon, authenticated;
revoke all on all functions in schema public  from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

-- Server (secret key). Bypasses RLS; used only by server code after its own checks.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Visitors and students: catalog and public settings (RLS filters rows).
grant select on public.courses, public.lessons, public.app_settings to anon, authenticated;

-- Signed-in users (RLS filters every table to their own rows / accessible lessons;
-- admin rows through private.is_admin).
grant select on
  public.profiles, public.lesson_media, public.lesson_transcripts, public.lesson_resources,
  public.reflection_questions, public.reflection_responses, public.quizzes, public.quiz_attempts,
  public.orders, public.enrollments, public.lesson_progress, public.certificates,
  public.audit_log, public.announcements
to authenticated;
-- Q&A: other students never see who asked (user_id) or which admin answered
-- (author_id). lesson_questions() returns is_mine instead. Admin screens read
-- these through the server.
grant select (id, lesson_id, body, is_public, status, answered_at, created_at) on public.questions to authenticated;
grant select (id, question_id, author_label, body, created_at, updated_at) on public.answers to authenticated;
-- Never the answer key (is_correct) or explanations: those come only from submit_quiz_attempt.
grant select (id, quiz_id, prompt, position) on public.quiz_questions to authenticated;
grant select (id, question_id, body, position) on public.quiz_options  to authenticated;

-- Student writes (everything else goes through RPCs or the server).
grant update (full_name, marketing_opt_in, reminder_emails) on public.profiles to authenticated;
grant insert (user_id, question_id, response), update (response), delete on public.reflection_responses to authenticated;
grant insert (lesson_id, user_id, body) on public.questions to authenticated;

-- Helpers used inside RLS policies (evaluated as the calling role).
grant execute on function
  private.is_admin(uuid), private.has_course_access(uuid, uuid),
  private.can_view_lesson(uuid, uuid), private.setting_enabled(text)
to anon, authenticated, service_role;

-- Student RPCs.
grant execute on function
  public.has_course_access(uuid),
  public.save_lesson_progress(uuid, integer),
  public.set_lesson_complete(uuid, boolean),
  public.submit_quiz_attempt(uuid, jsonb),
  public.issue_my_certificate(uuid)
to authenticated;

-- Q&A for one lesson (or, with p_lesson null, the student's own questions).
grant execute on function public.lesson_questions(uuid) to authenticated;

-- Public RPCs.
grant execute on function public.search_catalog(text, integer), public.verify_certificate(text) to anon, authenticated;

-- =============================================================================
-- Storage buckets. Covers are public (Decision 3). Everything else is private
-- and served via short-lived signed URLs created by the server after an access
-- check; uploads use server-issued signed upload URLs. No storage.objects
-- policies for students.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('covers',       'covers',       true,  10485760,  array['image/jpeg', 'image/png', 'image/webp']),
  ('lesson-files', 'lesson-files', false, 52428800,  array['application/pdf']),
  ('lesson-audio', 'lesson-audio', false, 524288000, array['audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/mpeg'])
on conflict (id) do nothing;
