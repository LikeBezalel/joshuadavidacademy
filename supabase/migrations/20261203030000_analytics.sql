-- Admin analytics, aggregated in the database (PostgREST caps responses at
-- max_rows, so summing rows in the app would silently undercount at scale).
-- Server-only (secret key), admin actor checked, read-only.
-- Revenue = amount_total - amount_refunded, only orders in the given Stripe
-- mode (p_livemode null = all), so test purchases never inflate live numbers.
-- Months are calendar months in the ministry's time zone (America/New_York).

create function public.analytics_summary(p_actor uuid, p_livemode boolean)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_now timestamptz := now();
  v_out jsonb;
begin
  perform private.assert_admin(p_actor);
  select jsonb_build_object(
    'currency', (select o.currency from public.orders o where p_livemode is null or o.livemode = p_livemode
                  group by o.currency order by count(*) desc limit 1),
    'revenue_30', (select coalesce(sum(o.amount_total_cents - o.amount_refunded_cents), 0) from public.orders o
                    where (p_livemode is null or o.livemode = p_livemode) and o.created_at >= v_now - interval '30 days'),
    'revenue_prev', (select coalesce(sum(o.amount_total_cents - o.amount_refunded_cents), 0) from public.orders o
                    where (p_livemode is null or o.livemode = p_livemode)
                      and o.created_at >= v_now - interval '60 days' and o.created_at < v_now - interval '30 days'),
    'enrollments_30', (select count(*) from public.enrollments e where e.created_at >= v_now - interval '30 days'),
    'enrollments_prev', (select count(*) from public.enrollments e
                          where e.created_at >= v_now - interval '60 days' and e.created_at < v_now - interval '30 days'),
    'active_30', (select count(*) from public.profiles p where p.last_active_at >= v_now - interval '30 days'),
    'active_prev', (select count(*) from public.profiles p
                     where p.last_active_at >= v_now - interval '60 days' and p.last_active_at < v_now - interval '30 days'),
    'certificates_30', (select count(*) from public.certificates c where c.revoked_at is null and c.issued_at >= v_now - interval '30 days'),
    'certificates_prev', (select count(*) from public.certificates c where c.revoked_at is null
                           and c.issued_at >= v_now - interval '60 days' and c.issued_at < v_now - interval '30 days')
  ) into v_out;
  return v_out;
end $$;

create function public.analytics_monthly_revenue(p_actor uuid, p_livemode boolean, p_months integer default 12)
returns table (month text, currency text, net_cents bigint, orders bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  return query
  select to_char(date_trunc('month', o.created_at at time zone 'America/New_York'), 'YYYY-MM'),
         o.currency,
         sum(o.amount_total_cents - o.amount_refunded_cents)::bigint,
         count(*)::bigint
  from public.orders o
  where (p_livemode is null or o.livemode = p_livemode)
    and o.created_at >= date_trunc('month', (now() at time zone 'America/New_York')) at time zone 'America/New_York'
                        - make_interval(months => greatest(1, least(coalesce(p_months, 12), 36)) - 1)
  group by 1, 2
  order by 1;
end $$;

create function public.analytics_courses(p_actor uuid, p_livemode boolean)
returns table (course_id uuid, title text, status public.course_status, active bigint, purchased bigint, granted bigint, completed bigint, net_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  return query
  select c.id, c.title, c.status,
         (select count(*) from public.enrollments e where e.course_id = c.id and e.revoked_at is null),
         (select count(*) from public.enrollments e where e.course_id = c.id and e.revoked_at is null and e.source in ('purchase', 'coupon')),
         (select count(*) from public.enrollments e where e.course_id = c.id and e.revoked_at is null and e.source in ('complimentary', 'scholarship')),
         (select count(*) from public.certificates x where x.course_id = c.id and x.revoked_at is null),
         (select coalesce(sum(o.amount_total_cents - o.amount_refunded_cents), 0)::bigint from public.orders o
           where o.course_id = c.id and (p_livemode is null or o.livemode = p_livemode))
  from public.courses c
  where c.status <> 'draft'
  order by c.sort_order, c.created_at;
end $$;

-- Where students stop: per published lesson, how many students with current
-- access have completed it.
create function public.analytics_lesson_completion(p_actor uuid, p_course uuid)
returns table (lesson_id uuid, title text, lesson_position integer, completed bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  return query
  select l.id, l.title, l.position,
         (select count(*) from public.lesson_progress p
           join public.enrollments e on e.user_id = p.user_id and e.course_id = l.course_id and e.revoked_at is null
           where p.lesson_id = l.id and p.completed_at is not null)
  from public.lessons l
  where l.course_id = p_course and l.published
  order by l.position;
end $$;

revoke all on function public.analytics_summary(uuid, boolean), public.analytics_monthly_revenue(uuid, boolean, integer),
  public.analytics_courses(uuid, boolean), public.analytics_lesson_completion(uuid, uuid) from public, anon, authenticated;
grant execute on function public.analytics_summary(uuid, boolean), public.analytics_monthly_revenue(uuid, boolean, integer),
  public.analytics_courses(uuid, boolean), public.analytics_lesson_completion(uuid, uuid) to service_role;
