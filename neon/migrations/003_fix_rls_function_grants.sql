-- Fix: authenticated role must be able to execute helper functions used by RLS policies.
-- Without these grants, any Data API query fails with:
--   permission denied for function is_admin (SQLSTATE 42501)
-- Idempotent: safe to re-run.

begin;

grant usage on schema app to authenticated;

grant execute on function app.current_user_id() to authenticated;
grant execute on function app.is_active_user() to authenticated;
grant execute on function app.current_role() to authenticated;
grant execute on function app.is_admin() to authenticated;
grant execute on function app.is_project_manager(uuid) to authenticated;
grant execute on function app.is_project_member(uuid) to authenticated;
grant execute on function app.can_access_project(uuid) to authenticated;
grant execute on function app.can_manage_project(uuid) to authenticated;
grant execute on function app.can_access_project_shared(text) to authenticated;

commit;
