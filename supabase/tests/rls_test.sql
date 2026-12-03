-- RLS / access tests. Run against a fresh DB with supabase_stubs.sql + migrations.
-- Prints PASS/FAIL lines; the runner fails if any FAIL appears.
\set QUIET on
set client_min_messages = notice;

create function public._t(ok boolean, msg text) returns void language plpgsql as $$
begin
  if coalesce(ok, false) then raise notice 'PASS %', msg; else raise warning 'FAIL %', msg; end if;
end $$;
grant execute on function public._t(boolean, text) to anon, authenticated, service_role;

-- ---------- Seed (as superuser) ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'Admin@Ministry.org'),
  ('00000000-0000-0000-0000-000000000001', 'student1@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'student2@example.com'),
  ('00000000-0000-0000-0000-000000000003', 'student3@example.com');
update public.profiles set role = 'admin' where email = 'admin@ministry.org';

insert into public.courses (id, slug, title, description, status, price_cents) values
  ('c0000000-0000-0000-0000-000000000001', 'faith', 'Faith That Moves Mountains', 'Teaching on faith.', 'published', 4900),
  ('c0000000-0000-0000-0000-000000000002', 'draft-course', 'Unfinished Draft', 'Secret draft.', 'draft', 4900),
  ('c0000000-0000-0000-0000-000000000003', 'old-course', 'Retired Course', 'Archived.', 'archived', 2900);

insert into public.lessons (id, course_id, title, description, position, duration_seconds, is_free_preview, published) values
  ('10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Welcome', 'Intro lesson.', 0, 600, true, true),
  ('10000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'The Mustard Seed', 'Small faith, big God.', 1, 1000, false, true),
  ('10000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'Not Ready Yet', 'Unpublished.', 2, 1000, false, false),
  ('10000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000002', 'Draft Lesson', 'In a draft course.', 0, 1000, true, true),
  ('10000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000003', 'Archived Lesson', 'Old.', 0, 1000, false, true);

insert into public.lesson_media (lesson_id, bunny_video_id, video_status)
select id, 'bunny-' || right(id::text, 1), 'ready' from public.lessons;

insert into public.lesson_transcripts (lesson_id, transcript_text) values
  ('10000000-0000-0000-0000-000000000002', 'Jesus said if you have faith as a grain of mustard seed nothing shall be impossible unto you. Nebuchadnezzar was humbled.');
insert into public.lesson_resources (lesson_id, title, storage_path) values
  ('10000000-0000-0000-0000-000000000002', 'Study Guide', 'c1/l2/guide.pdf');
insert into public.reflection_questions (id, lesson_id, prompt) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'Where do you need faith this week?');

insert into public.enrollments (user_id, course_id, source) values
  ('00000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'admin'),
  ('00000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', 'purchase'),
  ('00000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'scholarship');

insert into public.reflection_responses (user_id, question_id, response) values
  ('00000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'My private journal entry.');
insert into public.questions (id, lesson_id, user_id, body, is_public) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Private question from s1', false),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Public question from s1', true);
insert into public.answers (question_id, body) values
  ('30000000-0000-0000-0000-000000000002', 'Public answer.'),
  ('30000000-0000-0000-0000-000000000001', 'Private answer.');
insert into public.certificates (user_id, course_id, certificate_number, recipient_name, course_title) values
  ('00000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', 'JDA-AAAA-BBBB', 'Student One', 'Retired Course');

select public._t((select role from public.profiles where id = '00000000-0000-0000-0000-000000000001') = 'student', 'new users default to student');
select public._t((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000aa') = 'admin@ministry.org', 'profile email lowercased');
select public._t((select status from public.questions where id = '30000000-0000-0000-0000-000000000002') = 'answered', 'answer marks question answered');

-- ---------- Anonymous visitor ----------
set role anon; set request.jwt.claims = '';
select public._t((select count(*) from public.courses) = 1, 'anon: sees only the published course');
select public._t((select count(*) from public.lessons) = 2, 'anon: sees published outline of published course only');
select public._t((select count(*) from public.lesson_media) = 0, 'anon: no lesson_media');
select public._t((select count(*) from public.lesson_transcripts) = 0, 'anon: no transcripts');
select public._t((select count(*) from public.lesson_resources) = 0, 'anon: no resources');
select public._t((select count(*) from public.enrollments) = 0, 'anon: no enrollments');
select public._t((select count(*) from public.profiles) = 0, 'anon: no profiles');
select public._t((select count(*) from public.certificates) = 0, 'anon: no certificates table access');
select public._t((select is_valid from public.verify_certificate('jda-aaaa-bbbb')), 'anon: can verify a certificate by number');
select public._t((select bool_and(locked) from public.search_catalog('mustard') where result_type = 'lesson'), 'anon: transcript search hit shows as locked');
select public._t((select count(*) from public.search_catalog('mustard') where snippet ilike '%Nebuchadnezzar%' or snippet ilike '%impossible%') = 0, 'anon: locked hit does not leak transcript text');
select public._t((select count(*) from public.search_catalog('draft')) = 0, 'anon: search never returns draft content');
do $$ begin perform public.user_has_course_access('00000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
  perform public._t(false, 'anon: cannot call user_has_course_access');
exception when insufficient_privilege then perform public._t(true, 'anon: cannot call user_has_course_access'); end $$;
reset role;

-- ---------- Student 2: signed in, owns nothing ----------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select public._t(not public.has_course_access('c0000000-0000-0000-0000-000000000001'), 's2: no access to paid course');
select public._t((select count(*) from public.profiles) = 1, 's2: reads only own profile');
select public._t((select count(*) from public.enrollments) = 0, 's2: cannot see other students enrollments');
select public._t((select count(*) from public.lesson_transcripts) = 0, 's2: cannot read locked transcript');
select public._t((select count(*) from public.lesson_resources) = 0, 's2: cannot read locked resources');
select public._t((select count(*) from public.reflection_questions) = 0, 's2: cannot read locked reflection questions');
select public._t((select count(*) from public.reflection_responses) = 0, 's2: cannot read s1 reflections');
select public._t((select count(*) from public.questions) = 0, 's2: cannot see Q&A on locked lesson (even public)');
select public._t((select count(*) from public.answers) = 0, 's2: cannot see answers on locked lesson');
select public._t((select count(*) from public.lesson_media) = 0, 's2: no lesson_media');
select public._t((select count(*) from public.courses where status = 'archived') = 0, 's2: archived course hidden');
select public._t((select count(*) from public.lesson_progress) = 0, 's2: no one else''s progress');
-- free preview lesson needs only an account
select (public.save_lesson_progress('10000000-0000-0000-0000-000000000001', 120)).last_position_seconds;
select public._t((select last_position_seconds from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000001') = 120, 's2: can save progress on free preview');
do $$ begin perform public.save_lesson_progress('10000000-0000-0000-0000-000000000002', 10);
  perform public._t(false, 's2: cannot save progress on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot save progress on locked lesson'); end $$;
do $$ begin insert into public.enrollments (user_id, course_id, source) values ('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'purchase');
  perform public._t(false, 's2: cannot self-enroll');
exception when insufficient_privilege then perform public._t(true, 's2: cannot self-enroll'); end $$;
do $$ begin update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000002';
  perform public._t(false, 's2: cannot promote self to admin');
exception when insufficient_privilege then perform public._t(true, 's2: cannot promote self to admin'); end $$;
update public.profiles set full_name = 'Student Two' where id = '00000000-0000-0000-0000-000000000002';
select public._t((select full_name from public.profiles) = 'Student Two', 's2: can update own name');
do $$ begin insert into public.questions (lesson_id, user_id, body) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'sneaky');
  perform public._t(false, 's2: cannot ask on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot ask on locked lesson'); end $$;
do $$ begin insert into public.reflection_responses (user_id, question_id, response) values ('00000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'x');
  perform public._t(false, 's2: cannot answer reflection on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot answer reflection on locked lesson'); end $$;
do $$ begin perform public.fulfill_checkout_session('cs_fake', 'pi_fake', '00000000-0000-0000-0000-000000000002', 'course', 'c0000000-0000-0000-0000-000000000001', 1, 'usd', 0, 0, 0, null, 'acct_x', false);
  perform public._t(false, 's2: cannot call fulfill_checkout_session');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call fulfill_checkout_session'); end $$;
reset role;

-- ---------- Student 1: owns faith + archived course ----------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t(public.has_course_access('c0000000-0000-0000-0000-000000000001'), 's1: has access to purchased course');
select public._t((select count(*) from public.lesson_transcripts) = 1, 's1: reads transcript of owned lesson');
select public._t((select count(*) from public.lesson_resources) = 1, 's1: reads study guide row');
select public._t((select count(*) from public.lesson_media) = 0, 's1: still never sees lesson_media (server signs embeds)');
select public._t((select count(*) from public.lessons where id = '10000000-0000-0000-0000-000000000003') = 0, 's1: unpublished lesson hidden');
select public._t((select count(*) from public.courses where status = 'archived') = 1, 's1: archived course still visible to owner');
select public._t((select count(*) from public.lessons where course_id = 'c0000000-0000-0000-0000-000000000003') = 1, 's1: archived course lessons visible to owner');
select public._t((select count(*) from public.questions) = 2, 's1: sees own private + public questions');
select public._t((select count(*) from public.answers) = 2, 's1: sees answers to own questions');
select public._t((select count(*) from public.search_catalog('Nebuchadnezzar') where not locked and snippet ilike '%Nebuchadnezzar%') = 1, 's1: search finds spoken phrase with snippet');
select (public.save_lesson_progress('10000000-0000-0000-0000-000000000002', 500)).last_position_seconds;
select public._t((select completed_at is null from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000002'), 's1: 50% watched is not complete');
select (public.save_lesson_progress('10000000-0000-0000-0000-000000000002', 905)).last_position_seconds;
select public._t((select completed_via = 'watched' from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000002'), 's1: 90% watched marks complete');
select (public.save_lesson_progress('10000000-0000-0000-0000-000000000002', 30)).last_position_seconds;
select public._t((select last_position_seconds = 30 and max_position_seconds = 905 and completed_at is not null from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000002'), 's1: rewatching keeps max + completion, updates resume point');
select (public.save_lesson_progress('10000000-0000-0000-0000-000000000002', 999999)).last_position_seconds;
select public._t((select last_position_seconds = 1000 from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000002'), 's1: position clamped to duration');
select public._t((select watched_seconds = 105 from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000002'), 's1: seeking ahead never inflates hours studied (35s cap per save)');
select (public.set_lesson_complete('10000000-0000-0000-0000-000000000001', true)).completed_via;
select public._t((select completed_via = 'manual' from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000001'), 's1: manual mark-complete works');
do $$ begin insert into public.questions (lesson_id, user_id, body, is_public) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'make me public', true);
  perform public._t(false, 's1: cannot self-publish a question');
exception when insufficient_privilege then perform public._t(true, 's1: cannot self-publish a question'); end $$;
insert into public.questions (lesson_id, user_id, body) values
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'q3'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'q4'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'q5');
do $$ begin insert into public.questions (lesson_id, user_id, body) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'q6');
  perform public._t(false, 's1: 6th question in an hour is rate-limited');
exception when raise_exception then perform public._t(true, 's1: 6th question in an hour is rate-limited'); end $$;
reset role;

-- ---------- Student 3: enrolled in faith, didn't ask ----------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003"}';
select public._t((select count(*) from public.questions) = 1, 's3: sees only the PUBLIC question on a lesson they own');
select public._t((select count(*) from public.answers) = 1, 's3: sees only the public answer');
select public._t((select count(*) from public.reflection_responses) = 0, 's3: cannot read s1 reflections');
select public.save_lesson_progress('10000000-0000-0000-0000-000000000002', p) from unnest(array[0, 15, 30, 45]) p;
select public._t((select watched_seconds = 45 from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000002'), 's3: normal playback counts toward hours studied');
select public._t((select count(*) from public.lesson_progress where user_id <> '00000000-0000-0000-0000-000000000003') = 0, 's3: cannot read s1 progress');
select public._t((select count(*) from public.certificates) = 0, 's3: cannot read s1 certificate');
reset role;

-- ---------- Admin ----------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t((select count(*) from public.courses) = 3, 'admin: sees drafts and archived');
select public._t((select count(*) from public.lesson_media) = 5, 'admin: reads lesson_media');
select public._t((select count(*) from public.reflection_responses) = 0, 'admin: reflections stay private to the student');
do $$ begin update public.courses set title = 'hacked' where slug = 'faith';
  perform public._t((select title from public.courses where slug = 'faith') <> 'hacked', 'admin: no direct writes from the browser (server code only)');
end $$;
reset role;

-- ---------- Stripe fulfillment (service role) ----------
set role service_role;
select * from public.fulfill_checkout_session('cs_1', 'pi_1', '00000000-0000-0000-0000-000000000002', 'course', 'c0000000-0000-0000-0000-000000000001', 1, 'usd', 4900, 1000, 3900, 'CONF26', 'acct_test', false);
select public._t((select created from public.fulfill_checkout_session('cs_1', 'pi_1', '00000000-0000-0000-0000-000000000002', 'course', 'c0000000-0000-0000-0000-000000000001', 1, 'usd', 4900, 1000, 3900, 'CONF26', 'acct_test', false)) = false, 'webhook replay: second fulfillment is a no-op');
select public._t((select count(*) from public.orders where stripe_checkout_session_id = 'cs_1') = 1, 'webhook replay: exactly one order');
select public._t((select count(*) from public.enrollments where user_id = '00000000-0000-0000-0000-000000000002' and revoked_at is null) = 1, 'webhook replay: exactly one enrollment');
select public._t((select source from public.enrollments where user_id = '00000000-0000-0000-0000-000000000002') = 'coupon', 'discounted purchase recorded as coupon source');
select public._t(public.user_has_course_access('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001'), 'purchase grants access');
select public._t(public.apply_order_reversal('pi_missing', 100) = 'order_not_found', 'refund before fulfillment reports order_not_found (webhook retries)');
select public._t(public.apply_order_reversal('pi_1', 500) = 'partially_refunded', 'partial refund recorded');
select public._t(public.user_has_course_access('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001'), 'partial refund keeps access');
select public._t(public.apply_order_reversal('pi_1', 3900) = 'refunded', 'full refund recorded');
select public._t(not public.user_has_course_access('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001'), 'full refund revokes access');
select public._t(public.apply_order_reversal('pi_1', 3900) = 'refunded', 'refund replay is idempotent');
-- gift: buy, redeem (server code inserts enrollment), refund revokes the recipient
select * from public.fulfill_checkout_session('cs_2', 'pi_2', '00000000-0000-0000-0000-000000000001', 'gift', 'c0000000-0000-0000-0000-000000000001', 1, 'usd', 4900, 0, 4900, null, 'acct_test', false, 'Friend@Example.com', 'Friend', 'Enjoy!', 'hash123');
insert into public.enrollments (user_id, course_id, source, gift_id)
select '00000000-0000-0000-0000-000000000002', course_id, 'gift', id from public.gifts where order_id = (select id from public.orders where stripe_checkout_session_id = 'cs_2');
select public._t(public.user_has_course_access('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001'), 'redeemed gift grants access');
select public.apply_order_reversal('pi_2', 4900);
select public._t(not public.user_has_course_access('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001'), 'refunded gift revokes recipient access');
select public._t((select recipient_email from public.gifts where order_id = (select id from public.orders where stripe_checkout_session_id = 'cs_2')) = 'friend@example.com', 'gift recipient email normalized');
reset role;

-- ---------- Orders visibility ----------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t((select count(*) from public.orders) = 0, 'admin (non-owner): cannot see revenue');
reset role;
update public.profiles set role = 'owner' where email = 'admin@ministry.org';
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t((select count(*) from public.orders) = 2, 'owner: sees all orders');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t((select count(*) from public.orders) = 1, 's1: sees only own (gift) order');
reset role;

-- reorder
select public.reorder_lessons('c0000000-0000-0000-0000-000000000001', array['10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002']::uuid[]);
select public._t((select position from public.lessons where id = '10000000-0000-0000-0000-000000000003') = 0, 'reorder_lessons swaps positions atomically');
