-- Study reminders (SPEC: weekly at most; inactive 7+ days with an unfinished
-- course; opt-out). Run daily by /api/cron/reminders.
--
-- One reminder per student per ISO week (America/New_York), and never within
-- 7 days of the last one. "Inactive" = no lesson progress for 7 days (or, for a
-- student who never started, 7 days since access was granted). The reminder
-- points at the first unfinished lesson of the course they were most recently
-- studying. Opted-out students and addresses that bounced or complained are
-- skipped here, and again by claim_email_jobs at send time.
create function public.queue_study_reminders(p_limit integer default 500) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  v_week  text := to_char(now() at time zone 'America/New_York', 'IYYY-IW');
begin
  with cand as (
    select distinct on (p.id) p.id as user_id, p.email, c.id as course_id, nl.lesson_id
    from public.profiles p
    join public.enrollments e on e.user_id = p.id and e.revoked_at is null
    join public.courses c on c.id = e.course_id and c.status in ('published', 'archived')
    cross join lateral (
      select l.id as lesson_id
      from public.lessons l
      left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = p.id
      where l.course_id = c.id and l.published and lp.completed_at is null
      order by l.position
      limit 1
    ) nl
    left join lateral (
      select max(lp.updated_at) as studied_at
      from public.lesson_progress lp join public.lessons l on l.id = lp.lesson_id
      where lp.user_id = p.id and l.course_id = c.id
    ) s on true
    where p.reminder_emails
      and coalesce(p.last_active_at, e.created_at) < now() - interval '7 days'
      and (p.last_reminder_sent_at is null or p.last_reminder_sent_at < now() - interval '7 days')
      and not exists (select 1 from public.email_outbox b
                       where b.to_email = p.email and b.delivery_status in ('bounced', 'complained'))
    order by p.id, s.studied_at desc nulls last, e.created_at desc
  ),
  batch as (
    select * from cand limit greatest(1, least(coalesce(p_limit, 500), 5000))
  ),
  queued as (
    insert into public.email_outbox (kind, user_id, to_email, dedupe_key, payload)
    select 'study_reminder', b.user_id, b.email, 'study_reminder:' || b.user_id || ':' || v_week,
           jsonb_build_object('lesson_id', b.lesson_id, 'course_id', b.course_id)
    from batch b
    on conflict (dedupe_key) do nothing
    returning user_id
  )
  update public.profiles p set last_reminder_sent_at = now()
    from queued q where p.id = q.user_id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke all on function public.queue_study_reminders(integer) from public, anon, authenticated;
grant execute on function public.queue_study_reminders(integer) to service_role;
