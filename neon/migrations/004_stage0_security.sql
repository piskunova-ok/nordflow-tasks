-- NordFlow Tasks: Stage 0 security hardening.
-- Additive migration. Safe to re-run.
--
-- Confirmed issues fixed here:
--   1. profiles: any authenticated user could INSERT their own profile with role='admin'
--      (profiles_insert_self + protect_profile_fields only covered UPDATE).
--   2. projects: a manager may create an order, but must not appoint another manager
--      or spoof created_by; a project manager cannot reassign projects.manager_id.
--   3. tasks: a project member allowed to create tasks could spoof created_by and assign
--      a task to a user who has no access to the project.
--   4. notifications: an owner could rewrite type/payload/task_id instead of only is_read.
--
-- Not changed intentionally:
--   * task_history is already write-protected for authenticated by RLS (SELECT-only policy).
--   * employee/project isolation for projects, tasks and comments already works via RLS.

begin;

-- The auth schema is owned by cloud_admin and neondb_owner cannot grant USAGE on it.
-- Any SECURITY INVOKER function or RLS expression that calls auth.user_id() as
-- authenticated therefore fails or evaluates as null. Run the helpers that need it
-- as their owner instead; they only read the caller's JWT subject.
alter function app.current_user_id() security definer;
alter function app.current_user_id() set search_path = pg_catalog, public, app;

alter function app.protect_task_fields() security definer;
alter function app.protect_task_fields() set search_path = pg_catalog, public, app;

-- ---------------------------------------------------------------------------
-- 1. Profiles: no direct INSERT, and no non-employee role on INSERT.
-- ---------------------------------------------------------------------------

drop policy if exists profiles_insert_self on public.profiles;
revoke insert on public.profiles from authenticated;

create or replace function app.protect_profile_insert()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $$
begin
  -- Trusted SQL context (migrations, seed, owner). Data API callers always have a JWT.
  if auth.user_id() is null then
    return new;
  end if;

  if new.role is distinct from 'employee'::public.app_role and not app.is_admin() then
    raise exception 'Only an administrator can assign a non-employee role';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_insert on public.profiles;
create trigger profiles_protect_insert
before insert on public.profiles
for each row execute function app.protect_profile_insert();

-- ---------------------------------------------------------------------------
-- 2. Projects: manager may create own order; manager_id is admin-only to change.
-- ---------------------------------------------------------------------------

-- INSERT ... RETURNING (used by the Data API) evaluates SELECT policies on the new
-- row, and can_access_project() cannot see that row yet. Let a manager read a
-- project they own directly, so creating an order returns its row.
drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects
for select to authenticated
using (
  app.is_active_user()
  and (
    app.is_admin()
    or manager_id = app.current_user_id()
    or app.can_access_project(id)
  )
);

drop policy if exists projects_insert on public.projects;
create policy projects_insert on public.projects
for insert to authenticated
with check (
  app.is_active_user()
  and (
    app.is_admin()
    or (
      app.current_role() = 'manager'::public.app_role
      and manager_id = app.current_user_id()
      and created_by = app.current_user_id()
    )
  )
);

create or replace function app.protect_project_fields()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $$
begin
  -- Trusted SQL context (migrations, seed, owner).
  if auth.user_id() is null then
    return new;
  end if;

  if new.id is distinct from old.id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at
  then
    raise exception 'System project fields cannot be changed';
  end if;

  if new.manager_id is distinct from old.manager_id and not app.is_admin() then
    raise exception 'Only an administrator can change the project manager';
  end if;

  return new;
end;
$$;

drop trigger if exists projects_protect_fields on public.projects;
create trigger projects_protect_fields
before update on public.projects
for each row execute function app.protect_project_fields();

-- ---------------------------------------------------------------------------
-- 3. Tasks: created_by must be the caller; assignee must have project access.
-- ---------------------------------------------------------------------------

create or replace function app.protect_task_identity()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $$
declare
  caller text := auth.user_id();
begin
  -- Trusted SQL context (migrations, seed, owner).
  if caller is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.created_by is not null and new.created_by <> caller then
      raise exception 'created_by must match the current user';
    end if;
    new.created_by := coalesce(new.created_by, caller);
  end if;

  -- Validate only new/changed assignments so legacy rows can still be edited.
  if new.assignee_id is not null
    and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
  then
    if not exists (
      select 1 from public.profiles p
      where p.id = new.assignee_id and p.is_active = true
    ) then
      raise exception 'Assignee must be an active user';
    end if;

    if not (
      exists (
        select 1 from public.profiles p
        where p.id = new.assignee_id and p.role = 'admin'::public.app_role
      )
      or exists (
        select 1 from public.projects pr
        where pr.id = new.project_id and pr.manager_id = new.assignee_id
      )
      or exists (
        select 1 from public.project_members pm
        where pm.project_id = new.project_id and pm.user_id = new.assignee_id
      )
    ) then
      raise exception 'Assignee must have access to the project';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_protect_identity on public.tasks;
create trigger tasks_protect_identity
before insert or update on public.tasks
for each row execute function app.protect_task_identity();

-- ---------------------------------------------------------------------------
-- 4. Notifications: owner may change only is_read.
-- ---------------------------------------------------------------------------

create or replace function app.protect_notification_fields()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $$
begin
  -- Trusted SQL context (migrations, seed, owner).
  if auth.user_id() is null then
    return new;
  end if;

  if new.id is distinct from old.id
    or new.user_id is distinct from old.user_id
    or new.type is distinct from old.type
    or new.task_id is distinct from old.task_id
    or new.project_id is distinct from old.project_id
    or new.actor_id is distinct from old.actor_id
    or new.payload is distinct from old.payload
    or new.created_at is distinct from old.created_at
  then
    raise exception 'Only the read status of a notification can be changed';
  end if;

  return new;
end;
$$;

drop trigger if exists notifications_protect_fields on public.notifications;
create trigger notifications_protect_fields
before update on public.notifications
for each row execute function app.protect_notification_fields();

commit;
