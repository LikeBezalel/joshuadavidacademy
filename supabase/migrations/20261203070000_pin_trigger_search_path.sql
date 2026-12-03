-- Pin search_path on the two trigger helpers (Supabase advisor 0011).
-- Both only use built-ins (now(), raise), so an empty path is safe.
alter function private.set_updated_at() set search_path = '';
alter function private.forbid_change() set search_path = '';
