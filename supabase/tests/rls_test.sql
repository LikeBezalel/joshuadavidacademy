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
select public._t((select count(*) from public.lesson_media) = 0, 'anon: no lesson_media');
select public._t((select count(*) from public.lesson_transcripts) = 0, 'anon: no transcripts');
select public._t((select count(*) from public.lesson_resources) = 0, 'anon: no resources');
select public._t((select count(*) from public.enrollments) = 0, 'anon: no enrollments');
select public._t((select count(*) from public.profiles) = 0, 'anon: no profiles');
select public._t((select count(*) from public.audit_log) = 0, 'anon: no audit log');
select public._t((select count(*) from public.email_outbox) = 0, 'anon: no email outbox');
select public._t((select count(*) from public.certificates) = 0, 'anon: no certificates table access');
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
select public._t((select count(*) from public.email_outbox) = 0, 'admin: outbox (contains recipient emails) is server-only');
do $$ begin update public.courses set title = 'hacked' where slug = 'faith';
  perform public._t((select title from public.courses where slug = 'faith') <> 'hacked', 'admin: no direct writes from the browser (server code only)');
end $$;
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
