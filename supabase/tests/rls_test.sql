-- Access, RLS, payment and admin tests. Run against a fresh DB with
-- supabase_stubs.sql + migrations (see run.sh). Each check prints PASS or FAIL;
-- the runner fails if any FAIL or ERROR appears.
\set QUIET on
set client_min_messages = notice;

create function public._t(ok boolean, msg text) returns void language plpgsql as $$
begin
  if coalesce(ok, false) then raise notice 'PASS %', msg; else raise warning 'FAIL %', msg; end if;
end $$;
grant execute on function public._t(boolean, text) to anon, authenticated, service_role;
-- true when the current role has no privilege to run the statement at all
create function public._denied(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege then
  return true;
end $$;
grant execute on function public._denied(text) to anon, authenticated, service_role;

-- ids
\set admin  '''00000000-0000-0000-0000-0000000000aa'''
\set s1     '''00000000-0000-0000-0000-000000000001'''
\set s2     '''00000000-0000-0000-0000-000000000002'''
\set s3     '''00000000-0000-0000-0000-000000000003'''
\set faith  '''c0000000-0000-0000-0000-000000000001'''
\set draft  '''c0000000-0000-0000-0000-000000000002'''
\set old    '''c0000000-0000-0000-0000-000000000003'''
\set hope   '''c0000000-0000-0000-0000-000000000004'''
\set L1     '''10000000-0000-0000-0000-000000000001'''
\set L2     '''10000000-0000-0000-0000-000000000002'''
\set L3     '''10000000-0000-0000-0000-000000000003'''
\set L5     '''10000000-0000-0000-0000-000000000005'''
\set L6     '''10000000-0000-0000-0000-000000000006'''

-- =============================================================================
-- Seed (as superuser) + first-admin bootstrap
-- =============================================================================
insert into auth.users (id, email) values
  (:admin, 'Admin@Ministry.org'),
  (:s1, 'student1@example.com'),
  (:s2, 'student2@example.com'),
  (:s3, 'student3@example.com');

select public._t((select role from public.profiles where id = :s1) = 'student', 'new users default to student');
select public._t((select email from public.profiles where id = :admin) = 'admin@ministry.org', 'profile email lowercased');

set role service_role;
select public._t(public.bootstrap_first_admin(:admin), 'bootstrap: first admin created when none exist');
select public._t(not public.bootstrap_first_admin(:s1), 'bootstrap: refused once an admin exists (env cannot keep overriding)');
select public._t((select role from public.profiles where id = :s1) = 'student', 'bootstrap: second call changed nothing');
reset role;
select public._t((select count(*) from public.audit_log where action = 'admin.bootstrap') = 1, 'bootstrap: audited');

insert into public.courses (id, slug, title, description, status, price_cents) values
  (:faith, 'faith', 'Faith That Moves Mountains', 'Teaching on faith.', 'published', 4900),
  (:draft, 'draft-course', 'Unfinished Draft', 'Secret draft.', 'draft', 4900),
  (:old, 'old-course', 'Retired Course', 'Archived.', 'archived', 2900),
  (:hope, 'hope', 'Living Hope', 'Teaching on hope.', 'published', 2900);

insert into public.lessons (id, course_id, title, description, position, duration_seconds, is_free_preview, published) values
  (:L1, :faith, 'Welcome', 'Intro lesson.', 0, 600, true, true),
  (:L2, :faith, 'The Mustard Seed', 'Small faith, big God.', 1, 1000, false, true),
  (:L3, :faith, 'Not Ready Yet', 'Unpublished.', 2, 1000, false, false),
  ('10000000-0000-0000-0000-000000000004', :draft, 'Draft Lesson', 'In a draft course.', 0, 1000, true, true),
  (:L5, :old, 'Archived Lesson', 'Old covenant teaching.', 0, 1000, false, true),
  (:L6, :hope, 'An Anchor for the Soul', 'Hope that holds.', 0, 1000, false, true);

insert into public.lesson_media (lesson_id, bunny_video_id, video_status)
select id, 'bunny-' || right(id::text, 1), 'ready' from public.lessons;

insert into public.lesson_transcripts (lesson_id, transcript_text) values
  (:L2, 'Jesus said if you have faith as a grain of mustard seed nothing shall be impossible unto you. Mustard, mustard. Nebuchadnezzar was humbled.'),
  (:L5, 'Melchizedek the priest of the most high God.');
insert into public.lesson_resources (lesson_id, title, storage_path) values (:L2, 'Study Guide', 'c1/l2/guide.pdf');
insert into public.reflection_questions (id, lesson_id, prompt) values
  ('20000000-0000-0000-0000-000000000001', :L2, 'Where do you need faith this week?');

insert into public.quizzes (id, lesson_id, published) values ('40000000-0000-0000-0000-000000000001', :L2, true);
insert into public.quiz_questions (id, quiz_id, prompt, explanation) values
  ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Faith is compared to a grain of...', 'Matthew 17:20.');
insert into public.quiz_options (id, question_id, body, is_correct, position) values
  ('42000000-0000-0000-0000-000000000001', '41000000-0000-0000-0000-000000000001', 'Mustard seed', true, 0),
  ('42000000-0000-0000-0000-000000000002', '41000000-0000-0000-0000-000000000001', 'Sand', false, 1);

-- complimentary/scholarship access as seed rows (purchases go through fulfillment below)
insert into public.enrollments (user_id, course_id, source, granted_by) values
  (:s1, :faith, 'complimentary', :admin),
  (:s1, :old, 'scholarship', :admin),
  (:s3, :faith, 'scholarship', :admin);

insert into public.reflection_responses (user_id, question_id, response) values
  (:s1, '20000000-0000-0000-0000-000000000001', 'My private journal entry.');
insert into public.questions (id, lesson_id, user_id, body, is_public) values
  ('30000000-0000-0000-0000-000000000001', :L2, :s1, 'Private question from s1', false),
  ('30000000-0000-0000-0000-000000000002', :L2, :s1, 'Public question from s1', true);
insert into public.answers (id, question_id, body) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Public answer.'),
  ('31000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'Private answer.');
insert into public.certificates (user_id, course_id, certificate_number, recipient_name, course_title) values
  (:s1, :old, 'JDA-AAAA-BBBB', 'Student One', 'Retired Course');

select public._t((select status from public.questions where id = '30000000-0000-0000-0000-000000000002') = 'answered', 'answer marks question answered');
select public._t((select count(*) from public.email_outbox where kind = 'question_received') = 2, 'outbox: each new question queues an email to the admin');
select public._t((select count(*) from public.email_outbox where kind = 'answer_posted' and user_id = :s1) = 2, 'outbox: each answer queues an email to the asker');

-- expected search score for the locked lesson = title/description rank only
select ts_rank(search_tsv, websearch_to_tsquery('english', 'mustard')) as exp_locked_score from public.lessons where id = :L2 \gset

-- =============================================================================
-- Anonymous visitor
-- =============================================================================
set role anon; set request.jwt.claims = '';
select public._t((select count(*) from public.courses) = 2, 'anon: sees only published courses');
select public._t((select count(*) from public.lessons) = 3, 'anon: sees published outline of published courses only');
select public._t(public._denied('select 1 from public.lesson_media'), 'anon: no privilege on lesson_media');
select public._t(public._denied('select 1 from public.lesson_transcripts'), 'anon: no privilege on lesson_transcripts');
select public._t(public._denied('select 1 from public.lesson_resources'), 'anon: no privilege on lesson_resources');
select public._t(public._denied('select 1 from public.enrollments'), 'anon: no privilege on enrollments');
select public._t(public._denied('select 1 from public.profiles'), 'anon: no privilege on profiles');
select public._t(public._denied('select 1 from public.audit_log'), 'anon: no privilege on audit_log');
select public._t(public._denied('select 1 from public.email_outbox'), 'anon: no privilege on email_outbox');
select public._t(public._denied('select 1 from public.certificates'), 'anon: no privilege on certificates');
select public._t((select count(*) from public.app_settings) = 3, 'anon: non-secret settings readable');
select public._t((select is_valid from public.verify_certificate('jda-aaaa-bbbb')), 'anon: can verify a certificate by number');
select public._t((select bool_and(locked) from public.search_catalog('mustard') where result_type = 'lesson'), 'anon: lesson matched by title shows as locked');
select public._t((select count(*) from public.search_catalog('mustard') where snippet ilike '%grain%' or snippet ilike '%impossible%') = 0, 'anon: locked hit snippet never comes from the transcript');
select public._t((select count(*) from public.search_catalog('Nebuchadnezzar')) = 0, 'anon: word only in a locked transcript returns NO result (no existence leak)');
select public._t((select abs(score - :exp_locked_score) < 1e-6 from public.search_catalog('mustard') where lesson_id = :L2), 'anon: locked lesson rank ignores transcript (no ranking leak)');
select public._t((select count(*) from public.search_catalog('draft')) = 0, 'anon: search never returns draft content');
select public._t((select count(*) from public.search_catalog('Melchizedek')) = 0, 'anon: archived course content not searchable');
do $$ begin perform public.user_has_course_access('00000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
  perform public._t(false, 'anon: cannot call user_has_course_access');
exception when insufficient_privilege then perform public._t(true, 'anon: cannot call user_has_course_access'); end $$;
do $$ begin perform public.save_lesson_progress('10000000-0000-0000-0000-000000000001', 10);
  perform public._t(false, 'anon: free preview still needs an account');
exception when insufficient_privilege then perform public._t(true, 'anon: free preview still needs an account'); end $$;
reset role;

-- =============================================================================
-- Student 2: signed in, owns nothing yet
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select public._t(not public.has_course_access('c0000000-0000-0000-0000-000000000001'), 's2: no access to paid course');
select public._t((select count(*) from public.profiles) = 1, 's2: reads only own profile');
select public._t((select count(*) from public.enrollments) = 0, 's2: cannot see other students enrollments');
select public._t((select count(*) from public.orders) = 0, 's2: cannot see other students orders');
select public._t((select count(*) from public.lesson_transcripts) = 0, 's2: cannot read locked transcript');
select public._t((select count(*) from public.lesson_resources) = 0, 's2: cannot read locked resources');
select public._t((select count(*) from public.reflection_questions) = 0, 's2: cannot read locked reflection questions');
select public._t((select count(*) from public.reflection_responses) = 0, 's2: cannot read s1 reflections');
select public._t((select count(*) from public.questions) = 0, 's2: cannot see Q&A on locked lesson (even public)');
select public._t((select count(*) from public.answers) = 0, 's2: cannot see answers on locked lesson');
select public._t((select count(*) from public.lesson_media) = 0, 's2: no lesson_media');
select public._t((select count(*) from public.quizzes) = 0, 's2: no quiz on locked lesson');
select public._t((select count(*) from public.audit_log) = 0, 's2: no audit log');
select public._t((select count(*) from public.courses where status = 'archived') = 0, 's2: archived course hidden');
select public._t((select count(*) from public.lesson_progress) = 0, 's2: no one else''s progress');
select public._t((select count(*) from public.search_catalog('Nebuchadnezzar')) = 0, 's2: locked transcript not searchable when signed in either');
select (public.save_lesson_progress(:L1, 120)).last_position_seconds;
select public._t((select last_position_seconds from public.lesson_progress where lesson_id = :L1) = 120, 's2: free preview works with a free account');
do $$ begin perform public.save_lesson_progress('10000000-0000-0000-0000-000000000002', 10);
  perform public._t(false, 's2: cannot save progress on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot save progress on locked lesson'); end $$;
do $$ begin insert into public.enrollments (user_id, course_id, source, granted_by) values ('00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'complimentary', '00000000-0000-0000-0000-000000000002');
  perform public._t(false, 's2: cannot self-enroll');
exception when insufficient_privilege then perform public._t(true, 's2: cannot self-enroll'); end $$;
do $$ begin update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000002';
  perform public._t(false, 's2: cannot promote self to admin (column not granted)');
exception when insufficient_privilege then perform public._t(true, 's2: cannot promote self to admin (column not granted)'); end $$;
do $$ begin update public.profiles set email = 'x@evil.test' where id = '00000000-0000-0000-0000-000000000002';
  perform public._t(false, 's2: cannot change profile email directly');
exception when insufficient_privilege then perform public._t(true, 's2: cannot change profile email directly'); end $$;
update public.profiles set full_name = 'Student Two', marketing_opt_in = true where id = :s2;
select public._t((select full_name from public.profiles) = 'Student Two', 's2: can update own name and email preferences');
do $$ begin insert into public.questions (lesson_id, user_id, body) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'sneaky');
  perform public._t(false, 's2: cannot ask on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot ask on locked lesson'); end $$;
do $$ begin insert into public.reflection_responses (user_id, question_id, response) values ('00000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'x');
  perform public._t(false, 's2: cannot answer reflection on locked lesson');
exception when insufficient_privilege then perform public._t(true, 's2: cannot answer reflection on locked lesson'); end $$;
do $$ begin perform public.fulfill_checkout_session('cs_fake', 'pi_fake', '00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'usd', 0, 0, 0, null, 'acct_x', false);
  perform public._t(false, 's2: cannot call fulfill_checkout_session');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call fulfill_checkout_session'); end $$;
do $$ begin perform public.set_admin_role('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', true);
  perform public._t(false, 's2: cannot call set_admin_role');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call set_admin_role'); end $$;
do $$ begin perform public.bootstrap_first_admin('00000000-0000-0000-0000-000000000002');
  perform public._t(false, 's2: cannot call bootstrap_first_admin');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call bootstrap_first_admin'); end $$;
do $$ begin perform public.grant_course_access('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'complimentary');
  perform public._t(false, 's2: cannot call grant_course_access');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call grant_course_access'); end $$;
do $$ begin perform public.apply_dispute_state('pi_x', 'dp_x', 'won');
  perform public._t(false, 's2: cannot call apply_dispute_state');
exception when insufficient_privilege then perform public._t(true, 's2: cannot call apply_dispute_state'); end $$;
reset role;

-- =============================================================================
-- Student 1: complimentary faith + scholarship on the archived course
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t(public.has_course_access('c0000000-0000-0000-0000-000000000001'), 's1: has access via complimentary grant');
select public._t((select count(*) from public.lesson_transcripts) = 2, 's1: reads transcripts of owned lessons (incl. archived course)');
select public._t((select count(*) from public.lesson_resources) = 1, 's1: reads study guide row');
select public._t((select count(*) from public.lesson_media) = 0, 's1: still never sees lesson_media (server signs URLs)');
select public._t((select count(*) from public.lessons where id = '10000000-0000-0000-0000-000000000003') = 0, 's1: unpublished lesson hidden');
select public._t((select count(*) from public.courses where status = 'archived') = 1, 's1: archived course still visible to its student');
select public._t((select count(*) from public.lessons where course_id = 'c0000000-0000-0000-0000-000000000003') = 1, 's1: archived course lessons visible to its student');
select public._t((select count(*) from public.questions) = 2, 's1: sees own private + public questions');
select public._t((select count(*) from public.answers) = 2, 's1: sees answers to own questions');
select public._t((select count(*) from public.search_catalog('Nebuchadnezzar') where not locked and snippet ilike '%Nebuchadnezzar%') = 1, 's1: transcript search finds spoken phrase with snippet');
select public._t((select score > :exp_locked_score from public.search_catalog('mustard') where lesson_id = :L2), 's1: transcript boosts rank only for a student with access');
select public._t((select count(*) from public.search_catalog('Melchizedek') where not locked) = 1, 's1: archived course transcript searchable by its student');
-- quizzes are off by default
select public._t((select count(*) from public.quizzes) = 0, 's1: quizzes hidden while the quizzes_enabled flag is off');
do $$ begin perform public.submit_quiz_attempt('40000000-0000-0000-0000-000000000001', '{}'::jsonb);
  perform public._t(false, 's1: cannot submit a quiz while the flag is off');
exception when insufficient_privilege then perform public._t(true, 's1: cannot submit a quiz while the flag is off'); end $$;
-- progress
select (public.save_lesson_progress(:L2, 500)).last_position_seconds;
select public._t((select completed_at is null from public.lesson_progress where lesson_id = :L2), 's1: 50% watched is not complete');
select (public.save_lesson_progress(:L2, 905)).last_position_seconds;
select public._t((select completed_via = 'watched' from public.lesson_progress where lesson_id = :L2), 's1: 90% watched marks complete');
select (public.save_lesson_progress(:L2, 30)).last_position_seconds;
select public._t((select last_position_seconds = 30 and max_position_seconds = 905 and completed_at is not null from public.lesson_progress where lesson_id = :L2), 's1: rewatching keeps max + completion, updates resume point');
select (public.save_lesson_progress(:L2, 999999)).last_position_seconds;
select public._t((select last_position_seconds = 1000 from public.lesson_progress where lesson_id = :L2), 's1: position clamped to duration');
select public._t((select watched_seconds = 105 from public.lesson_progress where lesson_id = :L2), 's1: seeking ahead never inflates hours studied (35s cap per save)');
-- certificate
do $$ begin perform public.issue_my_certificate('c0000000-0000-0000-0000-000000000001');
  perform public._t(false, 's1: no certificate before every published lesson is complete');
exception when raise_exception then perform public._t(sqlerrm = 'course_not_complete', 's1: no certificate before every published lesson is complete'); end $$;
select (public.set_lesson_complete(:L1, true)).completed_via;
select public._t((select completed_via = 'manual' from public.lesson_progress where lesson_id = :L1), 's1: manual mark-complete works');
do $$ begin perform public.issue_my_certificate('c0000000-0000-0000-0000-000000000001');
  perform public._t(false, 's1: certificate needs a name');
exception when raise_exception then perform public._t(sqlerrm = 'name_required', 's1: certificate needs a name'); end $$;
update public.profiles set full_name = 'Student One' where id = :s1;
select (public.issue_my_certificate(:faith)).certificate_number like 'JDA-%' as cert_ok \gset
select public._t(:'cert_ok'::boolean, 's1: certificate issued when complete (unpublished lesson ignored)');
select public._t((public.issue_my_certificate(:faith)).id = (select id from public.certificates where course_id = :faith), 's1: re-issuing returns the same certificate');
-- questions
do $$ begin insert into public.questions (lesson_id, user_id, body, is_public) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'make me public', true);
  perform public._t(false, 's1: cannot self-publish a question');
exception when insufficient_privilege then perform public._t(true, 's1: cannot self-publish a question'); end $$;
insert into public.questions (lesson_id, user_id, body) values (:L2, :s1, 'q3'), (:L2, :s1, 'q4'), (:L2, :s1, 'q5');
do $$ begin insert into public.questions (lesson_id, user_id, body) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'q6');
  perform public._t(false, 's1: 6th question in an hour is rate-limited');
exception when raise_exception then perform public._t(true, 's1: 6th question in an hour is rate-limited'); end $$;
reset role;
select public._t((select count(*) from public.email_outbox where kind = 'course_completed' and user_id = :s1) = 1, 'outbox: exactly one completion email per certificate');

-- quizzes switched on
update public.app_settings set value = 'true' where key = 'quizzes_enabled';
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t((select count(*) from public.quizzes) = 1 and (select count(*) from public.quiz_options) = 2, 's1: sees quiz and options once enabled');
do $$ begin perform (select bool_or(is_correct) from public.quiz_options);
  perform public._t(false, 's1: answer key column is not readable');
exception when insufficient_privilege then perform public._t(true, 's1: answer key column is not readable'); end $$;
do $$ begin perform (select explanation from public.quiz_questions limit 1);
  perform public._t(false, 's1: explanations hidden until submission');
exception when insufficient_privilege then perform public._t(true, 's1: explanations hidden until submission'); end $$;
select public._t((public.submit_quiz_attempt('40000000-0000-0000-0000-000000000001',
  '{"41000000-0000-0000-0000-000000000001":"42000000-0000-0000-0000-000000000001"}'::jsonb) ->> 'passed')::boolean, 's1: correct answer graded on the server and passes');
select public._t((public.submit_quiz_attempt('40000000-0000-0000-0000-000000000001',
  '{"41000000-0000-0000-0000-000000000001":"42000000-0000-0000-0000-000000000002"}'::jsonb) ->> 'score_percent')::int = 0, 's1: wrong answer scores 0');
select public._t((select count(*) from public.quiz_attempts) = 2, 's1: attempts recorded');
reset role;

-- =============================================================================
-- Student 3: enrolled in faith, didn't ask
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003"}';
select public._t((select count(*) from public.questions) = 1, 's3: sees only the PUBLIC question on a lesson they own');
select public._t((select count(*) from public.answers) = 1, 's3: sees only the public answer');
select public._t((select count(*) from public.reflection_responses) = 0, 's3: cannot read s1 reflections');
select public._t((select count(*) from public.quiz_attempts) = 0, 's3: cannot read s1 quiz attempts');
select public.save_lesson_progress(:L2, p) from unnest(array[0, 15, 30, 45]) p;
select public._t((select watched_seconds = 45 from public.lesson_progress where lesson_id = :L2), 's3: normal playback counts toward hours studied');
select public._t((select count(*) from public.lesson_progress where user_id <> :s3) = 0, 's3: cannot read s1 progress');
select public._t((select count(*) from public.certificates) = 0, 's3: cannot read s1 certificates');
reset role;

-- =============================================================================
-- Admin (browser session, publishable key)
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t((select count(*) from public.courses) = 4, 'admin: sees drafts and archived');
select public._t((select count(*) from public.lesson_media) = 6, 'admin: reads lesson_media');
select public._t((select count(*) from public.reflection_responses) = 0, 'admin: reflections stay private to the student');
select public._t((select count(*) from public.audit_log) >= 1, 'admin: reads audit log');
select public._t(public._denied('select 1 from public.email_outbox'), 'admin: outbox (contains recipient emails) is server-only (no privilege)');
select public._t(public._denied('update public.courses set title = ''hacked'' where slug = ''faith'''), 'admin: no direct writes from the browser (server code only; no privilege)');
reset role;

-- =============================================================================
-- Admin management (service role; server calls requireAdmin() first)
-- =============================================================================
set role service_role;
select public.set_admin_role(:admin, :s2, true);
select public._t(public.user_is_admin(:s2), 'admins: an admin can add an admin');
do $$ begin perform public.set_admin_role('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', true);
  perform public._t(false, 'admins: a student cannot make anyone admin (actor re-checked in the DB)');
exception when insufficient_privilege then perform public._t(true, 'admins: a student cannot make anyone admin (actor re-checked in the DB)'); end $$;
select public.set_admin_role(:s2, :admin, false);
select public._t(not public.user_is_admin(:admin), 'admins: all admins are equal (new admin removed the original one)');
do $$ begin perform public.set_admin_role('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', false);
  perform public._t(false, 'admins: the last admin cannot be removed');
exception when raise_exception then perform public._t(sqlerrm = 'cannot_remove_last_admin', 'admins: the last admin cannot be removed'); end $$;
reset role;
do $$ begin delete from auth.users where id = '00000000-0000-0000-0000-000000000002';
  perform public._t(false, 'admins: the last admin''s account cannot be deleted');
exception when raise_exception then perform public._t(true, 'admins: the last admin''s account cannot be deleted'); end $$;
set role service_role;
select public.set_admin_role(:s2, :admin, true);
select public.set_admin_role(:admin, :s2, false);
select public._t(not public.user_is_admin(:s2), 'admins: removal takes effect immediately (next DB check)');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select public._t((select count(*) from public.profiles) = 1 and (select count(*) from public.courses) = 2, 'admins: removed admin is back to student visibility on the next query');
reset role;
select public._t((select count(*) from public.audit_log where action in ('admin.add', 'admin.remove')) = 4, 'admins: every role change audited');
do $$ begin update public.audit_log set action = 'x';
  perform public._t(false, 'audit log is append-only (update)');
exception when insufficient_privilege then perform public._t(true, 'audit log is append-only (update)'); end $$;
do $$ begin delete from public.audit_log;
  perform public._t(false, 'audit log is append-only (delete)');
exception when insufficient_privilege then perform public._t(true, 'audit log is append-only (delete)'); end $$;

-- =============================================================================
-- Purchases, refunds, repurchase (service role, called from verified webhooks)
-- =============================================================================
set role service_role;
select * from public.fulfill_checkout_session('cs_1', 'pi_1', :s2, :faith, 'usd', 4900, 1000, 3900, 'CONF26', 'acct_test', false);
select public._t((select created from public.fulfill_checkout_session('cs_1', 'pi_1', :s2, :faith, 'usd', 4900, 1000, 3900, 'CONF26', 'acct_test', false)) = false, 'webhook replay: second fulfillment is a no-op');
select public._t((select count(*) from public.orders where stripe_checkout_session_id = 'cs_1') = 1, 'webhook replay: exactly one order');
select public._t((select count(*) from public.enrollments where user_id = :s2 and revoked_at is null) = 1, 'webhook replay: exactly one enrollment');
select public._t((select count(*) from public.email_outbox where kind = 'purchase_receipt' and user_id = :s2) = 1, 'webhook replay: exactly one receipt email queued');
select public._t((select source from public.enrollments where user_id = :s2) = 'coupon', 'discounted purchase recorded as coupon source');
select public._t(public.user_has_course_access(:s2, :faith), 'purchase grants access');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select (public.save_lesson_progress(:L2, 300)).last_position_seconds;
reset role;
set role service_role;
select public._t(public.apply_refund_state('pi_missing', 100) = 'order_not_found', 'refund before fulfillment reports order_not_found (webhook retries)');
select public._t(public.apply_refund_state('pi_1', 500) = 'partially_refunded', 'partial refund recorded');
select public._t(public.user_has_course_access(:s2, :faith), 'partial refund keeps access');
select public._t(public.apply_refund_state('pi_1', 3900) = 'refunded', 'full refund recorded');
select public._t(not public.user_has_course_access(:s2, :faith), 'full refund revokes access');
select public._t(not public.user_can_view_lesson(:s2, :L2), 'full refund: paid lesson no longer viewable');
select public._t(public.apply_refund_state('pi_1', 3900) = 'refunded', 'refund replay is idempotent');
select public._t((select count(*) from public.email_outbox where kind = 'refund_processed' and user_id = :s2) = 2, 'one refund email per refund amount (partial + full), none on replay');
select public._t((select last_position_seconds from public.lesson_progress where user_id = :s2 and lesson_id = :L2) = 300, 'refund keeps learning progress');
select public._t(public.apply_refund_state('pi_1', 0) = 'paid', 'refund reversed by Stripe (amount back to 0) recorded');
select public._t(public.user_has_course_access(:s2, :faith), 'refund reversal restores access');
select public.apply_refund_state('pi_1', 3900);
select * from public.fulfill_checkout_session('cs_1b', 'pi_1b', :s2, :faith, 'usd', 4900, 0, 4900, null, 'acct_test', false);
select public._t(public.user_has_course_access(:s2, :faith), 'repurchase after refund grants access again');
select public._t((select last_position_seconds from public.lesson_progress where user_id = :s2 and lesson_id = :L2) = 300, 'repurchase: previous progress is restored');
select public._t((select count(*) from public.enrollments where user_id = :s2 and course_id = :faith) = 2
             and (select count(*) from public.enrollments where user_id = :s2 and course_id = :faith and revoked_at is null) = 1, 'repurchase: history kept, one active enrollment');
select public.apply_refund_state('pi_1', 0);
select public._t((select count(*) from public.enrollments where user_id = :s2 and course_id = :faith and revoked_at is null) = 1, 'late refund reversal on the OLD order never creates a second active enrollment');

-- =============================================================================
-- Disputes: open suspends, won restores, lost revokes
-- =============================================================================
select * from public.fulfill_checkout_session('cs_3', 'pi_3', :s1, :hope, 'usd', 2900, 0, 2900, null, 'acct_test', false);
select public._t(public.apply_dispute_state('pi_nope', 'dp_0', 'needs_response') = 'order_not_found', 'dispute before fulfillment reports order_not_found');
select public.apply_dispute_state('pi_3', 'dp_1', 'needs_response');
select public._t(not public.user_has_course_access(:s1, :hope), 'open dispute suspends access');
select public._t((select suspended_at is not null and revoked_at is null from public.enrollments where user_id = :s1 and course_id = :hope), 'suspension is not a revocation');
select public.apply_dispute_state('pi_3', 'dp_1', 'under_review');
select public.apply_dispute_state('pi_3', 'dp_1', 'won');
select public._t(public.user_has_course_access(:s1, :hope), 'won dispute restores access');
select * from public.fulfill_checkout_session('cs_4', 'pi_4', :s3, :hope, 'usd', 2900, 0, 2900, null, 'acct_test', false);
select public.apply_dispute_state('pi_4', 'dp_2', 'needs_response');
select public.apply_dispute_state('pi_4', 'dp_2', 'lost');
select public._t(not public.user_has_course_access(:s3, :hope)
             and (select revoked_reason from public.enrollments where user_id = :s3 and course_id = :hope) = 'dispute_lost', 'lost dispute revokes access');
select public.apply_dispute_state('pi_4', 'dp_2', 'lost');
select public._t((select count(*) from public.enrollments where user_id = :s3 and course_id = :hope) = 1, 'dispute replay is idempotent');
select public.apply_dispute_state('pi_3', 'dp_3', 'warning_needs_response');
select public._t(not public.user_has_course_access(:s1, :hope), 'inquiry (warning_*) suspends access');
select public.apply_dispute_state('pi_3', 'dp_3', 'warning_closed');
select public._t(public.user_has_course_access(:s1, :hope), 'inquiry closed restores access');
select public.apply_dispute_state('pi_3', 'dp_4', 'appeal_needs_response');
select public._t(not public.user_has_course_access(:s1, :hope), 'dispute under appeal keeps access suspended');
select public.apply_dispute_state('pi_3', 'dp_4', 'prevented');
select public._t(public.user_has_course_access(:s1, :hope), 'prevented dispute restores access');
do $$ begin perform public.apply_dispute_state('pi_3', 'dp_3', 'bogus');
  perform public._t(false, 'unknown dispute status is rejected');
exception when invalid_parameter_value then perform public._t(true, 'unknown dispute status is rejected'); end $$;

-- =============================================================================
-- Complimentary access vs. purchase; duplicates; admin grant/revoke
-- =============================================================================
select public._t(public.grant_course_access(:admin, :s2, :hope, 'complimentary', 'conference guest') = 'granted', 'admin grants complimentary access');
select public._t(public.grant_course_access(:admin, :s2, :hope, 'complimentary') = 'already_has_access', 'granting twice is a no-op');
select public._t((select count(*) from public.audit_log where action = 'access.grant') = 1, 'grant audited once');
do $$ begin perform public.grant_course_access('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', 'purchase');
  perform public._t(false, 'admin cannot fabricate a purchase enrollment');
exception when invalid_parameter_value then perform public._t(true, 'admin cannot fabricate a purchase enrollment'); end $$;
-- student was granted access while already in checkout (race): purchase replaces the free grant
select * from public.fulfill_checkout_session('cs_5', 'pi_5', :s2, :hope, 'usd', 2900, 0, 2900, null, 'acct_test', false);
select public._t((select source from public.enrollments where user_id = :s2 and course_id = :hope and revoked_at is null) = 'purchase', 'purchase supersedes a complimentary grant');
select public._t((select not needs_review from public.orders where stripe_checkout_session_id = 'cs_5'), 'superseding purchase is not flagged for review');
select public._t((select revoked_reason from public.enrollments where user_id = :s2 and course_id = :hope and source = 'complimentary') = 'superseded', 'free grant kept as history (superseded)');
-- second tab: a second paid checkout for an owned course
select * from public.fulfill_checkout_session('cs_6', 'pi_6', :s2, :hope, 'usd', 2900, 0, 2900, null, 'acct_test', false);
select public._t((select needs_review and review_reason = 'already_enrolled' from public.orders where stripe_checkout_session_id = 'cs_6'), 'duplicate paid purchase flagged needs_review');
select public._t((select count(*) from public.enrollments where user_id = :s2 and course_id = :hope and revoked_at is null) = 1, 'duplicate purchase: course still appears once');
select public.apply_refund_state('pi_6', 2900);
select public._t(public.user_has_course_access(:s2, :hope), 'refunding the duplicate order does not remove access from the first');
-- admin revoke
select public.revoke_course_access(:admin, (select id from public.enrollments where user_id = :s2 and course_id = :hope and revoked_at is null), 'test');
select public._t(not public.user_has_course_access(:s2, :hope), 'admin revoke removes access');
select public._t((select count(*) from public.audit_log where action = 'access.revoke') = 1, 'revoke audited');
reset role;

-- =============================================================================
-- Orders visibility (Decision 7: every admin sees financial info)
-- =============================================================================
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t((select count(*) from public.orders) = 6, 'admin: sees all orders');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t((select count(*) from public.orders) = 1, 's1: sees only own orders');
select public._t((select count(*) from public.enrollments) = 3, 's1: sees own enrollments only');
reset role;

-- =============================================================================
-- Email outbox: dedupe, claim/lock, retry, preferences
-- =============================================================================
set role service_role;
insert into public.announcements (id, subject, body, created_by) values ('50000000-0000-0000-0000-000000000001', 'New course', 'Living Hope is here.', :admin);
select public._t(public.queue_announcement(:admin, '50000000-0000-0000-0000-000000000001') = 1, 'announcement goes to opted-in students only');
select public._t(public.queue_announcement(:admin, '50000000-0000-0000-0000-000000000001') = 1
             and (select count(*) from public.email_outbox where kind = 'announcement') = 1, 'sending an announcement twice queues nothing new');
reset role;
update public.profiles set marketing_opt_in = false where id = :s2;  -- opts out before the worker runs
set role service_role;
select count(*) as claimed from public.claim_email_jobs(100) \gset
select public._t(:'claimed'::int > 0, 'worker claims due emails');
select public._t((select status from public.email_outbox where kind = 'announcement') = 'suppressed', 'preference re-checked at send time (opt-out suppresses)');
select public._t((select count(*) from public.claim_email_jobs(100)) = 0, 'claimed jobs are locked from a second worker');
select id as retry_job from public.email_outbox where dedupe_key = 'receipt:' || (select id from public.orders where stripe_checkout_session_id = 'cs_1') \gset
select public.fail_email_job(:'retry_job', 'resend 500', true);
select public._t((select status = 'queued' and next_attempt_at > now() and attempts = 1 from public.email_outbox where id = :'retry_job'), 'retryable failure is re-queued with backoff');
select public.complete_email_job(id, 'msg_' || left(id::text, 8)) from public.email_outbox where status = 'sending';
select public._t((select count(*) from public.email_outbox where status = 'sent') = :'claimed'::int - 1, 'completed jobs marked sent');
reset role;
select public._t((select count(*) from public.email_outbox where kind = 'purchase_receipt' and user_id = :s2)
               = (select count(*) from public.orders where user_id = :s2)
             and (select count(distinct dedupe_key) from public.email_outbox) = (select count(*) from public.email_outbox), 'dedupe keys are unique (no duplicate emails)');

-- =============================================================================
-- Data safety
-- =============================================================================
do $$ begin delete from public.lessons where id = '10000000-0000-0000-0000-000000000002';
  perform public._t(false, 'a lesson with student progress cannot be deleted (unpublish instead)');
exception when foreign_key_violation then perform public._t(true, 'a lesson with student progress cannot be deleted (unpublish instead)'); end $$;
do $$ begin delete from public.reflection_questions where id = '20000000-0000-0000-0000-000000000001';
  perform public._t(false, 'an answered reflection prompt cannot be deleted');
exception when foreign_key_violation then perform public._t(true, 'an answered reflection prompt cannot be deleted'); end $$;
do $$ begin insert into public.enrollments (user_id, course_id, source) values ('00000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'purchase');
  perform public._t(false, 'a purchase enrollment must reference an order');
exception when check_violation then perform public._t(true, 'a purchase enrollment must reference an order'); end $$;
-- lesson added after a certificate does not affect it
insert into public.lessons (course_id, title, position, published) values (:faith, 'Bonus', 9, true);
select public._t((select revoked_at is null from public.certificates where user_id = :s1 and course_id = :faith), 'new lesson after completion leaves the certificate valid');

set role service_role;
select public.reorder_lessons(:admin, :faith, (select array_agg(id order by case when id = :L3 then -1 else position end) from public.lessons where course_id = :faith));
select public._t((select position from public.lessons where id = :L3) = 0, 'reorder_lessons reorders atomically');
do $$ begin perform public.reorder_lessons('00000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', array[]::uuid[]);
  perform public._t(false, 'reorder requires an admin actor');
exception when insufficient_privilege then perform public._t(true, 'reorder requires an admin actor'); end $$;
reset role;

-- =============================================================================
-- Fixes from the independent review (finding IDs in brackets)
-- =============================================================================
\set s4    '''00000000-0000-0000-0000-000000000004'''
\set s5    '''00000000-0000-0000-0000-000000000005'''
\set s6    '''00000000-0000-0000-0000-000000000006'''
\set s7    '''00000000-0000-0000-0000-000000000007'''
\set grace '''c0000000-0000-0000-0000-000000000005'''
\set empty '''c0000000-0000-0000-0000-000000000006'''
\set G1    '''10000000-0000-0000-0000-000000000011'''
\set G2    '''10000000-0000-0000-0000-000000000012'''
\set G3    '''10000000-0000-0000-0000-000000000013'''
\set GQ    '''40000000-0000-0000-0000-000000000011'''
insert into auth.users (id, email) values
  (:s4, 'student4@example.com'), (:s5, 'student5@example.com'),
  (:s6, 'student6@example.com'), (:s7, 'student7@example.com');
insert into public.courses (id, slug, title, status, price_cents) values
  (:grace, 'grace', 'Amazing Grace', 'published', 3900),
  (:empty, 'empty', 'No Students Yet', 'published', 1900);
insert into public.lessons (id, course_id, title, position, duration_seconds, published) values
  (:G1, :grace, 'Grace One', 0, 1000, true),
  (:G2, :grace, 'Audio Only', 1, null, true),
  (:G3, :grace, 'Still Processing', 2, null, true);
insert into public.lesson_media (lesson_id, audio_duration_seconds) values (:G2, 1000);
insert into public.quizzes (id, lesson_id, published) values (:GQ, :G1, true);
insert into public.quiz_questions (id, quiz_id, prompt, explanation, position) values
  ('41000000-0000-0000-0000-000000000011', :GQ, 'Q one', 'Because one.', 0),
  ('41000000-0000-0000-0000-000000000012', :GQ, 'Q two', 'Because two.', 1);
insert into public.quiz_options (id, question_id, body, is_correct, position) values
  ('42000000-0000-0000-0000-000000000011', '41000000-0000-0000-0000-000000000011', 'right', true, 0),
  ('42000000-0000-0000-0000-000000000012', '41000000-0000-0000-0000-000000000011', 'wrong', false, 1),
  ('42000000-0000-0000-0000-000000000013', '41000000-0000-0000-0000-000000000012', 'right', true, 0),
  ('42000000-0000-0000-0000-000000000014', '41000000-0000-0000-0000-000000000012', 'wrong', false, 1);
insert into public.enrollments (user_id, course_id, source, granted_by) values
  (:s4, :grace, 'complimentary', :admin),
  (:s5, :draft, 'complimentary', :admin);
update public.app_settings set value = 'true' where key = 'quizzes_enabled';

-- [DB-01 / TEST-01] privilege inventory: exactly the intended grants exist -----
select public._t((select string_agg(table_name || ':' || privilege_type, ',' order by table_name, privilege_type)
                    from information_schema.role_table_grants
                   where grantee = 'anon' and table_schema = 'public')
                 = 'app_settings:SELECT,courses:SELECT,lessons:SELECT', '[DB-01] anon: SELECT on courses, lessons, app_settings only');
select public._t((select string_agg(table_name || ':' || privilege_type, ',' order by table_name, privilege_type)
                    from information_schema.role_table_grants
                   where grantee = 'authenticated' and table_schema = 'public' and privilege_type <> 'SELECT')
                 = 'reflection_responses:DELETE', '[DB-01] authenticated: no table-wide write privilege except deleting own reflections');
select public._t((select string_agg(table_name || '.' || column_name || ':' || privilege_type, ',' order by table_name, privilege_type, column_name)
                    from information_schema.column_privileges
                   where grantee = 'authenticated' and table_schema = 'public' and privilege_type <> 'SELECT')
                 = 'profiles.full_name:UPDATE,profiles.marketing_opt_in:UPDATE,profiles.reminder_emails:UPDATE,'
                   'questions.body:INSERT,questions.lesson_id:INSERT,questions.user_id:INSERT,'
                   'reflection_responses.question_id:INSERT,reflection_responses.response:INSERT,reflection_responses.user_id:INSERT,'
                   'reflection_responses.response:UPDATE', '[DB-01] authenticated: column write grants are exactly the student-editable columns');
select public._t(not exists (select 1 from information_schema.role_table_grants
                              where grantee = 'authenticated' and table_schema = 'public'
                                and table_name in ('email_outbox', 'stripe_events', 'stripe_catalog', 'quiz_options', 'quiz_questions')),
                 '[DB-01] authenticated: no table-wide access to outbox, Stripe tables or the quiz answer key');
select public._t((select string_agg(p.proname, ',' order by p.proname) from pg_proc p
                   where p.pronamespace = 'public'::regnamespace and p.proname not like '\_%'
                     and has_function_privilege('anon', p.oid, 'execute'))
                 = 'search_catalog,verify_certificate', '[DB-01] anon can execute only search_catalog and verify_certificate');
select public._t((select string_agg(p.proname, ',' order by p.proname) from pg_proc p
                   where p.pronamespace = 'public'::regnamespace and p.proname not like '\_%'
                     and has_function_privilege('authenticated', p.oid, 'execute'))
                 = 'has_course_access,issue_my_certificate,lesson_questions,save_lesson_progress,search_catalog,set_lesson_complete,submit_quiz_attempt,verify_certificate',
                 '[DB-01] authenticated can execute only the student RPCs');
select public._t((select count(*) from pg_proc p where p.pronamespace = 'private'::regnamespace
                     and has_function_privilege('authenticated', p.oid, 'execute')) = 4,
                 '[DB-01] only the 4 RLS helpers in private are executable by API roles');
select public._t(not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace
                              and c.relkind = 'r' and not c.relrowsecurity),
                 '[DB-01] every public table has RLS enabled');
select public._t((select bool_and(has_function_privilege('service_role', p.oid, 'execute'))
                    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like '\_%'),
                 '[DB-01] server (service_role) can execute every public RPC');

-- [DB-03] a grantee of a DRAFT course never sees its lessons --------------------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005"}';
select public._t((select count(*) from public.lessons where course_id = 'c0000000-0000-0000-0000-000000000002') = 0, '[DB-03] grantee of a draft course does not see its lessons');
select public._t((select count(*) from public.courses where id = 'c0000000-0000-0000-0000-000000000002') = 0, '[DB-03] ...consistent with the course row being hidden');
reset role;

-- [SEC-01] questions: created_at can't be spoofed --------------------------------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004"}';
select public._t(public._denied('insert into public.questions (lesson_id, user_id, body, created_at) values (''10000000-0000-0000-0000-000000000011'', ''00000000-0000-0000-0000-000000000004'', ''old'', ''2000-01-01'')'),
                 '[SEC-01] student cannot set questions.created_at (no column privilege)');
reset role;
set role service_role;
insert into public.questions (id, lesson_id, user_id, body, created_at) values
  ('30000000-0000-0000-0000-000000000011', :G1, :s4, 'backdated', '2000-01-01');
select public._t((select created_at > now() - interval '1 minute' from public.questions where id = '30000000-0000-0000-0000-000000000011'), '[SEC-01] created_at is always set by the database (backdating ignored)');
reset role;

-- [SEC-02] quiz: no answer key without a complete attempt -------------------------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004"}';
do $$ begin perform public.submit_quiz_attempt('40000000-0000-0000-0000-000000000011', '{}'::jsonb);
  perform public._t(false, '[SEC-02] empty quiz submission is rejected');
exception when raise_exception then perform public._t(sqlerrm = 'incomplete_attempt', '[SEC-02] empty quiz submission is rejected'); end $$;
do $$ begin perform public.submit_quiz_attempt('40000000-0000-0000-0000-000000000011', '{"41000000-0000-0000-0000-000000000011":"42000000-0000-0000-0000-000000000011"}'::jsonb);
  perform public._t(false, '[SEC-02] partial quiz submission is rejected');
exception when raise_exception then perform public._t(sqlerrm = 'incomplete_attempt', '[SEC-02] partial quiz submission is rejected'); end $$;
do $$ begin perform public.submit_quiz_attempt('40000000-0000-0000-0000-000000000011',
    '{"41000000-0000-0000-0000-000000000011":"42000000-0000-0000-0000-000000000011","41000000-0000-0000-0000-000000000012":"42000000-0000-0000-0000-000000000011"}'::jsonb);
  perform public._t(false, '[SEC-02] an option from another question does not count as an answer');
exception when raise_exception then perform public._t(sqlerrm = 'incomplete_attempt', '[SEC-02] an option from another question does not count as an answer'); end $$;
select public._t((select count(*) from public.quiz_attempts where quiz_id = :GQ) = 0, '[SEC-02] rejected submissions record nothing');
select public._t((public.submit_quiz_attempt(:GQ,
    '{"41000000-0000-0000-0000-000000000011":"42000000-0000-0000-0000-000000000011","41000000-0000-0000-0000-000000000012":"42000000-0000-0000-0000-000000000014"}'::jsonb) ->> 'score_percent')::int = 50,
    '[SEC-02] a complete submission is scored');

-- [DB-06] audio-only / still-processing lessons ---------------------------------
select (public.save_lesson_progress(:G2, 999999)).last_position_seconds;
select public._t((select last_position_seconds = 1000 and completed_via = 'watched' from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000012'),
                 '[DB-06] audio-only lesson: position clamped to audio length and auto-completes at 90%');
select (public.save_lesson_progress(:G3, 500)).last_position_seconds;
select public._t((select last_position_seconds = 500 and completed_at is null from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000013'),
                 '[DB-06] no known duration: position saved, no auto-complete');
select (public.set_lesson_complete(:G3, true)).completed_via;
select public._t((select completed_via = 'manual' from public.lesson_progress where lesson_id = '10000000-0000-0000-0000-000000000013'), '[DB-06] ...manual completion still works');
reset role;

-- [DB-02] a course with students can't go back to draft -------------------------
set role service_role;
do $$ begin update public.courses set status = 'draft' where id = 'c0000000-0000-0000-0000-000000000005';
  perform public._t(false, '[DB-02] published -> draft blocked while students have access');
exception when raise_exception then perform public._t(sqlerrm = 'course_has_students', '[DB-02] published -> draft blocked while students have access'); end $$;
update public.courses set status = 'draft' where id = :empty;
select public._t((select status from public.courses where id = :empty) = 'draft', '[DB-02] a course without students can still go back to draft');
update public.courses set status = 'archived' where id = :grace;
select public._t(public.user_can_view_lesson(:s4, :G1), '[DB-02] archiving keeps student access');
update public.courses set status = 'published' where id = :grace;
reset role;

-- [DB-04] quiz attempts are history: deleting the lesson/quiz is blocked ----------
do $$ begin delete from public.lessons where id = '10000000-0000-0000-0000-000000000011';
  perform public._t(false, '[DB-04] a lesson whose quiz has attempts cannot be deleted');
exception when foreign_key_violation then perform public._t(true, '[DB-04] a lesson whose quiz has attempts cannot be deleted'); end $$;
do $$ begin delete from public.quizzes where id = '40000000-0000-0000-0000-000000000011';
  perform public._t(false, '[DB-04] a quiz with attempts cannot be deleted');
exception when foreign_key_violation then perform public._t(true, '[DB-04] a quiz with attempts cannot be deleted'); end $$;

-- [DB-05] certificate numbers -----------------------------------------------------
select public._t((select count(distinct n) = 5000 and bool_and(n ~ '^JDA-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$')
                    from (select private.new_certificate_number() as n from generate_series(1, 5000)) x),
                 '[DB-05] 5,000 numbers: all unique, readable alphabet, JDA-XXXX-XXXX');
select public._t((select certificate_number ~ '^JDA-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$' from public.certificates where user_id = :s1 and course_id = :faith),
                 '[DB-05] issued certificate uses the new format');
select public._t((select count(distinct substr(private.new_certificate_number(), 10, 1)) from generate_series(1, 500)) > 20,
                 '[DB-05] second block varies (no fixed UUID version digit)');

-- [DOC-01c] revoking a certificate that doesn't exist ------------------------------
set role service_role;
select count(*) as audit_before from public.audit_log \gset
do $$ begin perform public.revoke_certificate('00000000-0000-0000-0000-0000000000aa', gen_random_uuid(), 'typo');
  perform public._t(false, '[DOC-01] revoking an unknown certificate raises');
exception when no_data_found then perform public._t(true, '[DOC-01] revoking an unknown certificate raises'); end $$;
select public._t((select count(*) from public.audit_log) = :'audit_before'::int, '[DOC-01] ...and writes no audit entry');

-- [PAY-02 / ADV-6] duplicate purchase, first refunded -> access moves to the second
select * from public.fulfill_checkout_session('cs_g1', 'pi_g1', :s6, :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false);
select * from public.fulfill_checkout_session('cs_g2', 'pi_g2', :s6, :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false);
select public._t((select review_reason = 'already_enrolled' from public.orders where stripe_checkout_session_id = 'cs_g2'), '[PAY-02] second tab purchase flagged');
select public.apply_refund_state('pi_g1', 3900);
select public._t(public.user_has_course_access(:s6, :grace)
             and (select o.stripe_checkout_session_id from public.enrollments e join public.orders o on o.id = e.order_id
                   where e.user_id = :s6 and e.course_id = :grace and e.revoked_at is null) = 'cs_g2',
                 '[PAY-02] refunding the first order moves access to the second paid order');
select public._t((select not needs_review and review_reason = 'access_transferred' from public.orders where stripe_checkout_session_id = 'cs_g2'), '[PAY-02] ...and clears its review flag');
select public._t((select count(*) from public.audit_log where action = 'access.transferred') = 1, '[PAY-02] ...audited');
select public.apply_refund_state('pi_g2', 3900);
select public._t(not public.user_has_course_access(:s6, :grace)
             and not exists (select 1 from public.enrollments where user_id = :s6 and course_id = :grace and revoked_at is null),
                 '[PAY-02] both orders refunded -> no access');
select public.apply_refund_state('pi_g1', 3900);
select public._t(not public.user_has_course_access(:s6, :grace), '[PAY-02] refund replay does not resurrect access');

-- [PAY-02 / ADV-7] buy again while a dispute is open; dispute lost -> access via the new order
select * from public.fulfill_checkout_session('cs_d1', 'pi_d1', :s7, :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false);
select public.apply_dispute_state('pi_d1', 'dp_d1', 'needs_response');
select * from public.fulfill_checkout_session('cs_d2', 'pi_d2', :s7, :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false);
select public._t(not public.user_has_course_access(:s7, :grace), '[PAY-02] (open dispute keeps the course suspended meanwhile)');
select public.apply_dispute_state('pi_d1', 'dp_d1', 'lost');
select public._t(public.user_has_course_access(:s7, :grace), '[PAY-02] lost dispute moves access to the other paid order');

-- [PAY-06] a second dispute never overrides one that is still open -----------------
select public.apply_dispute_state('pi_d2', 'dp_x', 'needs_response');
select public._t(public.apply_dispute_state('pi_d2', 'dp_y', 'won') = 'ignored_other_dispute_open', '[PAY-06] event for another dispute ignored while one is open');
select public._t(not public.user_has_course_access(:s7, :grace)
             and (select needs_review and review_reason = 'multiple_disputes' and stripe_dispute_id = 'dp_x' from public.orders where stripe_checkout_session_id = 'cs_d2'),
                 '[PAY-06] ...access stays suspended and the order is flagged');
select public.apply_dispute_state('pi_d2', 'dp_x', 'won');
select public._t(public.user_has_course_access(:s7, :grace), '[PAY-06] the open dispute still controls access (won restores)');

-- [PAY-05] the account was deleted between checkout and payment ---------------------
select public._t((select created and not already_enrolled
                    from public.fulfill_checkout_session('cs_ghost', 'pi_ghost', gen_random_uuid(), :grace, 'usd', 3900, 0, 3900, null, 'acct_test', false)),
                 '[PAY-05] unknown user: fulfillment does not raise (webhook returns 200)');
select public._t((select user_id is null and needs_review and review_reason = 'unknown_user' from public.orders where stripe_checkout_session_id = 'cs_ghost'),
                 '[PAY-05] ...order recorded and flagged for an admin refund');
select public._t((select count(*) from public.email_outbox where dedupe_key = 'receipt:' || (select id from public.orders where stripe_checkout_session_id = 'cs_ghost')) = 0,
                 '[PAY-05] ...no email to a deleted account');
select public.apply_refund_state('pi_ghost', 3900);
select public._t((select status = 'refunded' and not needs_review from public.orders where stripe_checkout_session_id = 'cs_ghost'),
                 '[PAY-05] refunding it clears the review flag');

-- [PAY-01] identity/price mismatch: flag, never withhold access ----------------------
select * from public.fulfill_checkout_session('cs_pm', 'pi_pm', :s5, :grace, 'usd', 2900, 0, 2900, null, 'acct_test', false, 'price_mismatch');
select public._t(public.user_has_course_access(:s5, :grace)
             and (select needs_review and review_reason = 'price_mismatch' from public.orders where stripe_checkout_session_id = 'cs_pm'),
                 '[PAY-01] paid session with a mismatched price still grants access, flagged for review');

-- [EMAIL-01 / EMAIL-02] outbox worker ----------------------------------------------
reset role;
update public.email_outbox set status = 'sent' where status in ('queued', 'sending');
insert into public.email_outbox (id, kind, user_id, to_email, dedupe_key, status, attempts, locked_until) values
  ('60000000-0000-0000-0000-000000000001', 'purchase_receipt', :s4, 'x@example.com', 'test:stuck8', 'sending', 8, now() - interval '1 minute'),
  ('60000000-0000-0000-0000-000000000002', 'purchase_receipt', :s4, 'x@example.com', 'test:stuck3', 'sending', 3, now() - interval '1 minute');
insert into public.email_outbox (id, kind, user_id, to_email, dedupe_key) values
  ('60000000-0000-0000-0000-000000000003', 'purchase_receipt', :s4, 'old-address@example.com', 'test:moved');
set role service_role;
select count(*) as reclaimed from public.claim_email_jobs(100) \gset
select public._t((select status = 'failed' and last_error = 'abandoned_after_max_attempts' from public.email_outbox where id = '60000000-0000-0000-0000-000000000001'),
                 '[EMAIL-01] a job that crashed the worker 8 times is failed, not reclaimed forever');
select public._t((select status = 'sending' and attempts = 4 from public.email_outbox where id = '60000000-0000-0000-0000-000000000002') and :'reclaimed'::int = 2,
                 '[EMAIL-01] a stale job under the cap is reclaimed');
select public._t((select to_email from public.email_outbox where id = '60000000-0000-0000-0000-000000000003') = 'student4@example.com',
                 '[EMAIL-02] recipient address is re-read from the profile at send time');
update public.email_outbox set provider_message_id = 'msg_bounce', status = 'sent' where id = '60000000-0000-0000-0000-000000000003';
select public.record_email_delivery('msg_bounce', 'bounced');
insert into public.email_outbox (id, kind, user_id, to_email, dedupe_key) values
  ('60000000-0000-0000-0000-000000000004', 'study_reminder', :s4, 'student4@example.com', 'test:reminder-after-bounce'),
  ('60000000-0000-0000-0000-000000000005', 'refund_processed', :s4, 'student4@example.com', 'test:transactional-after-bounce');
select count(*) from public.claim_email_jobs(100);
select public._t((select status = 'suppressed' and last_error = 'address_bounced_or_complained' from public.email_outbox where id = '60000000-0000-0000-0000-000000000004'),
                 '[EMAIL-02] reminders/announcements skip an address that bounced');
select public._t((select status = 'sending' from public.email_outbox where id = '60000000-0000-0000-0000-000000000005'),
                 '[EMAIL-02] transactional email (receipt, refund) is still attempted');
reset role;

-- [SEC-03] Q&A without student identifiers -------------------------------------
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003"}';
select public._t(public._denied('select user_id from public.questions'), '[SEC-03] students cannot read questions.user_id');
select public._t(public._denied('select author_id from public.answers'), '[SEC-03] students cannot read answers.author_id');
select public._t((select count(*) from public.lesson_questions('10000000-0000-0000-0000-000000000002')) = 1
             and (select not is_mine and is_public from public.lesson_questions('10000000-0000-0000-0000-000000000002')),
                 '[SEC-03] another student sees the public question, marked not mine');
select public._t((select jsonb_array_length(answers) = 1 and not (answers -> 0 ? 'author_id')
                    from public.lesson_questions('10000000-0000-0000-0000-000000000002')),
                 '[SEC-03] answers come with a label, no author id');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public._t((select count(*) filter (where is_mine) = count(*) and count(*) >= 5 from public.lesson_questions(null)),
                 '[SEC-03] lesson_questions(null) returns only my own questions, all marked mine');
select public._t((select count(*) filter (where not is_mine) from public.lesson_questions('10000000-0000-0000-0000-000000000002')) = 0,
                 '[SEC-03] my own private and public questions are marked mine');
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005"}';
select public._t((select count(*) from public.lesson_questions('10000000-0000-0000-0000-000000000002')) = 0,
                 '[SEC-03] no public questions for a lesson the student cannot view');
reset role;
set role anon; set request.jwt.claims = '';
select public._t(public._denied('select * from public.lesson_questions(null)'), '[SEC-03] anon cannot call lesson_questions');
reset role;

-- [CERT-ADMIN] correct name / restore (server-only, admin actor, audited) -----
select id as cert_id from public.certificates where user_id = :s1 and course_id = :faith \gset
select public.correct_certificate_name(:admin, :'cert_id', '  Mary Anne Tester ');
select public._t((select recipient_name = 'Mary Anne Tester' from public.certificates where id = :'cert_id'), '[CERT-ADMIN] admin corrects the printed name (trimmed)');
select public._t((select count(*) = 1 from public.audit_log where action = 'certificate.correct_name' and target_id = :'cert_id'), '[CERT-ADMIN] name correction is audited');
do $$ begin perform public.correct_certificate_name('00000000-0000-0000-0000-000000000002', (select id from public.certificates limit 1), 'X');
  perform public._t(false, '[CERT-ADMIN] a non-admin actor cannot correct a name');
exception when insufficient_privilege then perform public._t(true, '[CERT-ADMIN] a non-admin actor cannot correct a name'); end $$;
do $$ begin perform public.correct_certificate_name('00000000-0000-0000-0000-0000000000aa', (select id from public.certificates limit 1), '   ');
  perform public._t(false, '[CERT-ADMIN] blank name refused');
exception when invalid_parameter_value then perform public._t(true, '[CERT-ADMIN] blank name refused'); end $$;
do $$ begin perform public.restore_certificate('00000000-0000-0000-0000-0000000000aa', (select id from public.certificates where revoked_at is null limit 1), null);
  perform public._t(false, '[CERT-ADMIN] restoring an active certificate is an error');
exception when no_data_found then perform public._t(true, '[CERT-ADMIN] restoring an active certificate is an error'); end $$;
select public.revoke_certificate(:admin, :'cert_id', 'test');
select public.restore_certificate(:admin, :'cert_id', 'revoked by mistake');
select public._t((select revoked_at is null and revoked_reason is null from public.certificates where id = :'cert_id')
             and (select is_valid from public.verify_certificate((select certificate_number from public.certificates where id = :'cert_id'))),
                 '[CERT-ADMIN] restore makes the certificate valid again (and audited)');
select public._t((select count(*) = 1 from public.audit_log where action = 'certificate.restore' and target_id = :'cert_id'), '[CERT-ADMIN] restore is audited');
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t(public._denied('select public.correct_certificate_name(''00000000-0000-0000-0000-0000000000aa'', gen_random_uuid(), ''x'')'), '[CERT-ADMIN] not callable from the browser, even by an admin');
select public._t(public._denied('select public.restore_certificate(''00000000-0000-0000-0000-0000000000aa'', gen_random_uuid(), null)'), '[CERT-ADMIN] restore not callable from the browser');
reset role;

-- [ANALYTICS] admin-only aggregates -----------------------------------------------
select public._t((public.analytics_summary(:admin, null) ? 'revenue_30') and (public.analytics_summary(:admin, null) ->> 'certificates_30')::int >= 0,
                 '[ANALYTICS] admin gets the summary');
do $$ begin perform public.analytics_summary('00000000-0000-0000-0000-000000000002', null);
  perform public._t(false, '[ANALYTICS] a non-admin actor is refused');
exception when insufficient_privilege then perform public._t(true, '[ANALYTICS] a non-admin actor is refused'); end $$;
select public._t((select count(*) from public.analytics_courses(:admin, null) where status = 'draft') = 0, '[ANALYTICS] drafts are excluded from course stats');
select public._t((select bool_and(completed <= (select count(*) from public.enrollments e where e.course_id = :faith and e.revoked_at is null))
                    from public.analytics_lesson_completion(:admin, :faith)),
                 '[ANALYTICS] lesson completion counts only students with current access');
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t(public._denied('select public.analytics_summary(''00000000-0000-0000-0000-0000000000aa'', null)'), '[ANALYTICS] not callable from the browser');
reset role;

-- [REMINDERS] weekly study reminders ------------------------------------------------
update public.profiles set last_active_at = now(), last_reminder_sent_at = null;
update public.profiles set last_active_at = now() - interval '10 days' where id in (:s3, :s1);
update public.profiles set reminder_emails = false where id = :s1;
select public.queue_study_reminders();
select public._t((select count(*) = 1 from public.email_outbox o
                   join public.lessons l on l.id = (o.payload->>'lesson_id')::uuid
                  where o.kind = 'study_reminder' and o.user_id = :s3 and l.course_id = :faith and l.published
                    and not exists (select 1 from public.lesson_progress lp where lp.user_id = :s3 and lp.lesson_id = l.id and lp.completed_at is not null)),
                 '[REMINDERS] an inactive student gets one reminder for an unfinished lesson they can study');
select public._t(public.queue_study_reminders() = 0
                 and (select count(*) = 1 from public.email_outbox where kind = 'study_reminder' and user_id = :s3),
                 '[REMINDERS] at most one a week (running again queues nothing)');
select public._t(not exists (select 1 from public.email_outbox where kind = 'study_reminder' and user_id = :s1),
                 '[REMINDERS] opted-out students get none');
select public._t(not exists (select 1 from public.email_outbox where kind = 'study_reminder' and user_id = :s2),
                 '[REMINDERS] recently active students get none');
update public.profiles set reminder_emails = true where id = :s1;
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t(public._denied('select public.queue_study_reminders()'), '[REMINDERS] not callable from the browser');
reset role;

-- [QUIZ-ADMIN] quiz builder saves atomically and validates -------------------------
select public.save_quiz(:admin, :L3, '{"title":"Check","pass_percent":60,"published":true,"questions":[
  {"prompt":"Q one","explanation":"Because.","options":[{"body":"A","is_correct":true},{"body":"B","is_correct":false}]},
  {"prompt":"Q two","options":[{"body":"C","is_correct":false},{"body":"D","is_correct":true},{"body":"E","is_correct":false}]}]}'::jsonb) as quiz_l3 \gset
select public._t((select count(*) from public.quiz_questions where quiz_id = :'quiz_l3') = 2
                 and (select count(*) from public.quiz_options o join public.quiz_questions q on q.id = o.question_id where q.quiz_id = :'quiz_l3') = 5
                 and (select pass_percent = 60 and published from public.quizzes where id = :'quiz_l3'),
                 '[QUIZ-ADMIN] a new quiz is saved with its questions and answers');
select q.id as q1, (select o.id from public.quiz_options o where o.question_id = q.id and o.is_correct) as o1
  from public.quiz_questions q where q.quiz_id = :'quiz_l3' and q.position = 1 \gset
select public.save_quiz(:admin, :L3, jsonb_build_object('published', true, 'questions', jsonb_build_array(
  jsonb_build_object('id', :'q1', 'prompt', 'Q one, reworded', 'options', jsonb_build_array(
    jsonb_build_object('id', :'o1', 'body', 'A', 'is_correct', true), jsonb_build_object('body', 'F', 'is_correct', false))))));
select public._t((select count(*) from public.quiz_questions where quiz_id = :'quiz_l3') = 1
                 and exists (select 1 from public.quiz_questions where id = :'q1' and prompt = 'Q one, reworded')
                 and exists (select 1 from public.quiz_options where id = :'o1' and is_correct),
                 '[QUIZ-ADMIN] re-saving keeps existing ids and removes what was left out');
do $$ begin
  perform public.save_quiz('00000000-0000-0000-0000-0000000000aa', '10000000-0000-0000-0000-000000000003', '{"published":true,"questions":[
    {"prompt":"Q","options":[{"body":"A","is_correct":true},{"body":"B","is_correct":true}]}]}'::jsonb);
  perform public._t(false, '[QUIZ-ADMIN] a question needs exactly one correct answer');
exception when invalid_parameter_value then perform public._t(sqlerrm = 'quiz_question_correct', '[QUIZ-ADMIN] a question needs exactly one correct answer'); end $$;
select public._t((select count(*) from public.quiz_questions where quiz_id = :'quiz_l3') = 1, '[QUIZ-ADMIN] a refused save changes nothing');
do $$ begin
  perform public.save_quiz('00000000-0000-0000-0000-0000000000aa', '10000000-0000-0000-0000-000000000003', '{"published":true,"questions":[]}'::jsonb);
  perform public._t(false, '[QUIZ-ADMIN] an empty quiz cannot be published');
exception when invalid_parameter_value then perform public._t(sqlerrm = 'quiz_empty', '[QUIZ-ADMIN] an empty quiz cannot be published'); end $$;
do $$ begin
  perform public.delete_quiz('00000000-0000-0000-0000-0000000000aa', '10000000-0000-0000-0000-000000000002');
  perform public._t(false, '[QUIZ-ADMIN] a quiz students have taken cannot be deleted');
exception when raise_exception then perform public._t(sqlerrm = 'quiz_has_attempts', '[QUIZ-ADMIN] a quiz students have taken cannot be deleted'); end $$;
select public.delete_quiz(:admin, :L3);
select public._t(not exists (select 1 from public.quizzes where lesson_id = :L3)
                 and exists (select 1 from public.audit_log where target_id = :'quiz_l3' and action = 'quiz.delete'),
                 '[QUIZ-ADMIN] an untaken quiz can be deleted (audited)');
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000aa"}';
select public._t(public._denied('select public.save_quiz(''00000000-0000-0000-0000-0000000000aa'', gen_random_uuid(), ''{}'')'), '[QUIZ-ADMIN] not callable from the browser');
reset role;

-- [IDENTITY] course colour and book artwork ----------------------------------------
select public._t((select brand_color is null and cover_spine_path is null and cover_back_path is null from public.courses where id = :faith),
                 '[IDENTITY] new columns default to null (colour derived from the cover theme)');
do $$ begin
  begin
    update public.courses set brand_color = 'maroon' where slug = 'faith';
    perform public._t(false, '[IDENTITY] brand_color must be #rrggbb');
  exception when check_violation then
    perform public._t(true, '[IDENTITY] brand_color must be #rrggbb');
  end;
end $$;
update public.courses set brand_color = '#52241a' where id = :faith;
set role anon;
select public._t((select brand_color = '#52241a' from public.courses where id = :faith), '[IDENTITY] anon can read the colour of a published course');
select public._t(public._denied('update public.courses set brand_color = ''#000000'' where slug = ''faith'''), '[IDENTITY] browser roles cannot change it');
reset role;
