-- Certificate management (PLAN §3.1): admins can correct the printed name and
-- restore a certificate revoked by mistake. Both are audited. The course title
-- snapshot is never changed. Server-only (secret key), like revoke_certificate.

create function public.correct_certificate_name(p_actor uuid, p_certificate uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_new text := trim(coalesce(p_name, ''));
begin
  perform private.assert_admin(p_actor);
  if v_new = '' or length(v_new) > 120 then
    raise exception 'invalid_certificate_name' using errcode = '22023';
  end if;
  select recipient_name into v_old from public.certificates where id = p_certificate for update;
  if not found then
    raise exception 'certificate_not_found' using errcode = 'P0002';
  end if;
  if v_old = v_new then
    return;
  end if;
  update public.certificates set recipient_name = v_new where id = p_certificate;
  perform private.audit(p_actor, 'certificate.correct_name', 'certificate', p_certificate::text,
    jsonb_build_object('from', v_old, 'to', v_new));
end $$;

create function public.restore_certificate(p_actor uuid, p_certificate uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin(p_actor);
  update public.certificates set revoked_at = null, revoked_reason = null
   where id = p_certificate and revoked_at is not null;
  if not found then
    raise exception 'certificate_not_revoked' using errcode = 'P0002';
  end if;
  perform private.audit(p_actor, 'certificate.restore', 'certificate', p_certificate::text,
    jsonb_build_object('note', p_note));
end $$;

revoke all on function public.correct_certificate_name(uuid, uuid, text), public.restore_certificate(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.correct_certificate_name(uuid, uuid, text), public.restore_certificate(uuid, uuid, text)
  to service_role;
