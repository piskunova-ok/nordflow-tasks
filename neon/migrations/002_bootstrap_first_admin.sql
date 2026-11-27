-- Bootstrap first NordFlow admin for an existing Neon Auth user.
-- Run AFTER 001_init.sql and AFTER the user has logged in at least once (or run ensure_profile manually in trusted context).
-- Replace the email before execution. Do NOT auto-run in production.

begin;

do $$
declare
  target_email text := 'REPLACE_WITH_FIRST_ADMIN_EMAIL';
  target_id text;
begin
  if target_email = 'REPLACE_WITH_FIRST_ADMIN_EMAIL' then
    raise exception 'Set target_email before running this migration';
  end if;

  select id::text into target_id from neon_auth.user where lower(email) = lower(target_email) limit 1;
  if target_id is null then
    raise exception 'Neon Auth user with email % not found', target_email;
  end if;

  insert into public.profiles (id, email, full_name, role, is_active)
  select u.id::text, u.email, u.name, 'admin'::public.app_role, true
  from neon_auth.user u
  where u.id::text = target_id
  on conflict (id) do update
    set role = 'admin', is_active = true, email = excluded.email;

end $$;

commit;
