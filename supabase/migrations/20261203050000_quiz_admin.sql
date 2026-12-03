-- Quiz builder: save a lesson's whole quiz in one transaction, so a student
-- never sees a half-edited quiz (e.g. a question with no correct answer, which
-- submit_quiz_attempt would grade as always wrong).
--
-- p_quiz = {title, pass_percent, published, questions: [{id?, prompt,
-- explanation?, options: [{id?, body, is_correct}]}]}. Existing ids are kept
-- (so past attempts' answers still point at the same options); anything left
-- out is deleted. Rules: up to 50 questions; 2-6 answers each; exactly one
-- correct answer; a published quiz has at least one question. Admin-only,
-- service_role only, audited.
create function public.save_quiz(p_actor uuid, p_lesson uuid, p_quiz jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_quiz      uuid;
  v_q         jsonb;
  v_o         jsonb;
  v_qid       uuid;
  v_oid       uuid;
  v_keep_q    uuid[] := '{}';
  v_keep_o    uuid[];
  v_pos       integer := 0;
  v_opos      integer;
  v_text      text;
  v_published boolean := coalesce((p_quiz ->> 'published')::boolean, false);
  v_pass      integer := coalesce((p_quiz ->> 'pass_percent')::integer, 70);
  v_title     text := left(nullif(btrim(p_quiz ->> 'title'), ''), 200);
begin
  perform private.assert_admin(p_actor);
  if not exists (select 1 from public.lessons where id = p_lesson) then
    raise exception 'lesson_not_found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_quiz -> 'questions') is distinct from 'array' or jsonb_array_length(p_quiz -> 'questions') > 50 then
    raise exception 'quiz_too_many_questions' using errcode = '22023';
  end if;
  if v_published and jsonb_array_length(p_quiz -> 'questions') = 0 then
    raise exception 'quiz_empty' using errcode = '22023';
  end if;
  if v_pass not between 1 and 100 then
    raise exception 'quiz_pass_percent' using errcode = '22023';
  end if;

  insert into public.quizzes (lesson_id, title, pass_percent, published)
  values (p_lesson, coalesce(v_title, 'Check your understanding'), v_pass, v_published)
  on conflict (lesson_id) do update
    set title = excluded.title, pass_percent = excluded.pass_percent, published = excluded.published
  returning id into v_quiz;

  for v_q in select value from jsonb_array_elements(p_quiz -> 'questions') loop
    v_pos := v_pos + 1;
    v_text := btrim(coalesce(v_q ->> 'prompt', ''));
    if char_length(v_text) not between 1 and 1000 then
      raise exception 'quiz_question_prompt' using errcode = '22023', detail = v_pos::text;
    end if;
    if jsonb_typeof(v_q -> 'options') is distinct from 'array' or jsonb_array_length(v_q -> 'options') not between 2 and 6 then
      raise exception 'quiz_question_options' using errcode = '22023', detail = v_pos::text;
    end if;
    if (select count(*) from jsonb_array_elements(v_q -> 'options') o where coalesce((o ->> 'is_correct')::boolean, false)) <> 1 then
      raise exception 'quiz_question_correct' using errcode = '22023', detail = v_pos::text;
    end if;

    v_qid := nullif(v_q ->> 'id', '')::uuid;
    if v_qid is not null and exists (select 1 from public.quiz_questions where id = v_qid and quiz_id = v_quiz) then
      update public.quiz_questions
         set prompt = v_text, explanation = left(nullif(btrim(v_q ->> 'explanation'), ''), 2000), position = v_pos
       where id = v_qid;
    else
      insert into public.quiz_questions (quiz_id, prompt, explanation, position)
      values (v_quiz, v_text, left(nullif(btrim(v_q ->> 'explanation'), ''), 2000), v_pos)
      returning id into v_qid;
    end if;
    v_keep_q := v_keep_q || v_qid;

    v_keep_o := '{}';
    v_opos := 0;
    for v_o in select value from jsonb_array_elements(v_q -> 'options') loop
      v_opos := v_opos + 1;
      v_text := btrim(coalesce(v_o ->> 'body', ''));
      if char_length(v_text) not between 1 and 500 then
        raise exception 'quiz_option_body' using errcode = '22023', detail = v_pos::text;
      end if;
      v_oid := nullif(v_o ->> 'id', '')::uuid;
      if v_oid is not null and exists (select 1 from public.quiz_options where id = v_oid and question_id = v_qid) then
        update public.quiz_options
           set body = v_text, is_correct = coalesce((v_o ->> 'is_correct')::boolean, false), position = v_opos
         where id = v_oid;
      else
        insert into public.quiz_options (question_id, body, is_correct, position)
        values (v_qid, v_text, coalesce((v_o ->> 'is_correct')::boolean, false), v_opos)
        returning id into v_oid;
      end if;
      v_keep_o := v_keep_o || v_oid;
    end loop;
    delete from public.quiz_options where question_id = v_qid and id <> all (v_keep_o);
  end loop;
  delete from public.quiz_questions where quiz_id = v_quiz and id <> all (v_keep_q);

  perform private.audit(p_actor, 'quiz.save', 'quiz', v_quiz::text,
    jsonb_build_object('lesson_id', p_lesson, 'questions', v_pos, 'published', v_published));
  return v_quiz;
end $$;

-- Delete a quiz that no student has taken (attempts restrict; unpublish instead).
create function public.delete_quiz(p_actor uuid, p_lesson uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_quiz uuid;
begin
  perform private.assert_admin(p_actor);
  select id into v_quiz from public.quizzes where lesson_id = p_lesson for update;
  if v_quiz is null then
    return;
  end if;
  if exists (select 1 from public.quiz_attempts where quiz_id = v_quiz) then
    raise exception 'quiz_has_attempts' using errcode = 'P0001';
  end if;
  delete from public.quizzes where id = v_quiz;
  perform private.audit(p_actor, 'quiz.delete', 'quiz', v_quiz::text, jsonb_build_object('lesson_id', p_lesson));
end $$;

revoke all on function public.save_quiz(uuid, uuid, jsonb), public.delete_quiz(uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_quiz(uuid, uuid, jsonb), public.delete_quiz(uuid, uuid) to service_role;
