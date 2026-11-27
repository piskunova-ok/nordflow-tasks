-- NordFlow Tasks: Neon PostgreSQL schema + RLS (Managed Better Auth / Data API)
-- Assumes Neon Auth is enabled and auth.user_id() is available.

begin;

create schema if not exists app;

-- Enums
do $$ begin create type public.app_role as enum ('admin','manager','employee'); exception when duplicate_object then null; end $$;
do $$ begin create type public.project_status as enum ('planned','active','paused','completed','archived'); exception when duplicate_object then null; end $$;
do $$ begin create type public.task_status as enum ('backlog','planned','in_progress','review','done'); exception when duplicate_object then null; end $$;
do $$ begin create type public.task_priority as enum ('low','medium','high','critical'); exception when duplicate_object then null; end $$;
do $$ begin create type public.notification_type as enum ('task_assigned','task_status_changed','task_due_changed','task_comment','task_due_soon','task_overdue'); exception when duplicate_object then null; end $$;

-- Updated at helper
create or replace function app.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Profiles
create table if not exists public.profiles (
  id text primary key,
  email text unique,
  full_name text,
  position text,
  avatar_url text,
  role public.app_role not null default 'employee',
  is_active boolean not null default true,
  theme text not null default 'light',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_theme_check check (theme in ('light','dark'))
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function app.set_updated_at();

-- Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  status public.project_status not null default 'planned',
  manager_id text references public.profiles(id) on delete set null,
  start_date date,
  due_date date,
  allow_member_task_creation boolean not null default false,
  created_by text references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
before update on public.projects
for each row execute function app.set_updated_at();

-- Project members
create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  added_by text references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

-- Tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  task_key text generated always as ('NDF-' || number::text) stored unique,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text,
  status public.task_status not null default 'backlog',
  priority public.task_priority not null default 'medium',
  assignee_id text references public.profiles(id) on delete set null,
  created_by text references public.profiles(id) on delete set null,
  due_date date,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists tasks_project_id_idx on public.tasks(project_id);
create index if not exists tasks_assignee_id_idx on public.tasks(assignee_id);
create index if not exists tasks_status_idx on public.tasks(status);
create index if not exists tasks_due_date_idx on public.tasks(due_date);

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function app.set_updated_at();

-- Comments
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id text not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists comments_task_id_idx on public.comments(task_id);

drop trigger if exists comments_set_updated_at on public.comments;
create trigger comments_set_updated_at
before update on public.comments
for each row execute function app.set_updated_at();

-- Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,
  type public.notification_type not null,
  task_id uuid references public.tasks(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  actor_id text references public.profiles(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_id_idx on public.notifications(user_id, is_read, created_at desc);

-- Task history
create table if not exists public.task_history (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  changed_by text references public.profiles(id) on delete set null,
  field_name text not null,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create index if not exists task_history_task_id_idx on public.task_history(task_id, created_at desc);

-- Helper functions (SECURITY DEFINER, restricted)
create or replace function app.current_user_id()
returns text
language sql
stable
as $$ select auth.user_id() $$;

create or replace function app.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public, app
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.user_id() and p.is_active = true
  );
$$;

create or replace function app.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = public, app
as $$
  select p.role from public.profiles p
  where p.id = auth.user_id() and p.is_active = true
  limit 1;
$$;

create or replace function app.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, app
as $$ select app.current_role() = 'admin'::public.app_role $$;

create or replace function app.is_project_manager(project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, app
as $$
  select exists (
    select 1 from public.projects pr
    where pr.id = project and pr.manager_id = auth.user_id()
  );
$$;

create or replace function app.is_project_member(project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, app
as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = project and pm.user_id = auth.user_id()
  );
$$;

create or replace function app.can_access_project(project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, app
as $$
  select app.is_admin() or app.is_project_manager(project) or app.is_project_member(project);
$$;

create or replace function app.can_manage_project(project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, app
as $$
  select app.is_admin() or app.is_project_manager(project);
$$;

-- Profile bootstrap for existing Neon Auth user (self only)
create or replace function app.ensure_profile()
returns public.profiles
language plpgsql
security definer
set search_path = public, app, neon_auth
as $$
declare
  uid text;
  u record;
  p public.profiles;
begin
  uid := auth.user_id();
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select id, email, name into u from neon_auth.user where id::text = uid;
  if not found then
    raise exception 'Neon Auth user not found';
  end if;

  insert into public.profiles (id, email, full_name)
  values (uid, u.email, u.name)
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(public.profiles.full_name, excluded.full_name)
  returning * into p;

  return p;
end;
$$;

-- Safe admin assignment: only existing admin can promote a specific user
create or replace function app.promote_user_to_admin(target_user_id text)
returns void
language plpgsql
security definer
set search_path = public, app
as $$
begin
  if not app.is_admin() then
    raise exception 'Only admin can promote users';
  end if;

  update public.profiles
  set role = 'admin', updated_at = now()
  where id = target_user_id;
end;
$$;

revoke all on function app.promote_user_to_admin(text) from public;
-- execute grants handled in Grants section at end of migration

-- Protect sensitive profile fields from self-update
create or replace function app.protect_profile_fields()
returns trigger
language plpgsql
as $$
begin
  if app.is_admin() then
    return new;
  end if;

  if new.id <> old.id
    or new.role is distinct from old.role
    or new.is_active is distinct from old.is_active
    or new.email is distinct from old.email
  then
    raise exception 'Insufficient permissions to change protected profile fields';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields
before update on public.profiles
for each row execute function app.protect_profile_fields();

-- Protect task system fields
create or replace function app.protect_task_fields()
returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id
    or new.number <> old.number
    or new.task_key <> old.task_key
    or new.project_id <> old.project_id
    or new.created_by is distinct from old.created_by
    or new.created_at <> old.created_at
  then
    raise exception 'System task fields cannot be changed';
  end if;

  if tg_op = 'UPDATE' and not app.can_manage_project(old.project_id) then
    if new.assignee_id is distinct from old.assignee_id
      or new.title is distinct from old.title
      or new.description is distinct from old.description
      or new.priority is distinct from old.priority
      or new.due_date is distinct from old.due_date
      or new.tags is distinct from old.tags
    then
      raise exception 'Only project manager/admin can change task details';
    end if;

    if new.status is distinct from old.status and old.assignee_id is distinct from auth.user_id() then
      raise exception 'Only assignee can change task status';
    end if;
  end if;

  if new.status = 'done' and old.status <> 'done' then
    new.completed_at = now();
  elsif new.status <> 'done' then
    new.completed_at = null;
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_protect_fields on public.tasks;
create trigger tasks_protect_fields
before update on public.tasks
for each row execute function app.protect_task_fields();

-- Task history + notifications
create or replace function app.log_task_changes()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $$
declare
  actor text := auth.user_id();
begin
  if tg_op = 'INSERT' then
    insert into public.task_history(task_id, changed_by, field_name, old_value, new_value)
    values (new.id, actor, 'created', null, new.status::text);

    if new.assignee_id is not null then
      insert into public.notifications(user_id, type, task_id, project_id, actor_id, payload)
      values (new.assignee_id, 'task_assigned', new.id, new.project_id, actor, jsonb_build_object('title', new.title));
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.task_history(task_id, changed_by, field_name, old_value, new_value)
    values (new.id, actor, 'status', old.status::text, new.status::text);
    if new.assignee_id is not null and new.assignee_id <> coalesce(actor,'') then
      insert into public.notifications(user_id, type, task_id, project_id, actor_id, payload)
      values (new.assignee_id, 'task_status_changed', new.id, new.project_id, actor,
        jsonb_build_object('old', old.status, 'new', new.status));
    end if;
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    insert into public.task_history(task_id, changed_by, field_name, old_value, new_value)
    values (new.id, actor, 'assignee_id', old.assignee_id, new.assignee_id);
    if new.assignee_id is not null then
      insert into public.notifications(user_id, type, task_id, project_id, actor_id, payload)
      values (new.assignee_id, 'task_assigned', new.id, new.project_id, actor, jsonb_build_object('title', new.title));
    end if;
  end if;

  if new.due_date is distinct from old.due_date then
    insert into public.task_history(task_id, changed_by, field_name, old_value, new_value)
    values (new.id, actor, 'due_date', old.due_date::text, new.due_date::text);
    if new.assignee_id is not null and new.assignee_id <> coalesce(actor,'') then
      insert into public.notifications(user_id, type, task_id, project_id, actor_id, payload)
      values (new.assignee_id, 'task_due_changed', new.id, new.project_id, actor,
        jsonb_build_object('old', old.due_date, 'new', new.due_date));
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_log_changes on public.tasks;
create trigger tasks_log_changes
after insert or update on public.tasks
for each row execute function app.log_task_changes();

create or replace function app.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = public, app
as $$
declare
  t record;
begin
  select id, project_id, assignee_id, title into t from public.tasks where id = new.task_id;
  if t.assignee_id is not null and t.assignee_id <> new.author_id then
    insert into public.notifications(user_id, type, task_id, project_id, actor_id, payload)
    values (t.assignee_id, 'task_comment', t.id, t.project_id, new.author_id, jsonb_build_object('title', t.title));
  end if;
  return new;
end;
$$;

drop trigger if exists comments_notify on public.comments;
create trigger comments_notify
after insert on public.comments
for each row execute function app.notify_on_comment();

-- Helper for profile visibility: shared project membership
create or replace function app.can_access_project_shared(target_user text)
returns boolean
language sql
stable
security definer
set search_path = public, app
as $$
  select exists (
    select 1
    from public.project_members pm1
    join public.project_members pm2 on pm1.project_id = pm2.project_id
    where pm1.user_id = auth.user_id() and pm2.user_id = target_user
  )
  or exists (
    select 1
    from public.projects pr
    join public.project_members pm on pm.project_id = pr.id
    where pr.manager_id = auth.user_id() and pm.user_id = target_user
  )
  or exists (
    select 1
    from public.projects pr
    join public.project_members pm on pm.project_id = pr.id
    where pm.user_id = auth.user_id() and pr.manager_id = target_user
  );
$$;

-- RLS
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.comments enable row level security;
alter table public.notifications enable row level security;
alter table public.task_history enable row level security;

-- PROFILES policies
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
for select to authenticated
using (
  id = auth.user_id()
  or app.is_admin()
  or (app.is_active_user() and app.can_access_project_shared(id))
);

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
for insert to authenticated
with check (id = auth.user_id());

drop policy if exists profiles_update_self_or_admin on public.profiles;
create policy profiles_update_self_or_admin on public.profiles
for update to authenticated
using (app.is_active_user() and (app.is_admin() or id = auth.user_id()))
with check (app.is_active_user() and (app.is_admin() or id = auth.user_id()));

-- PROJECTS policies
drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects
for select to authenticated
using (app.is_active_user() and app.can_access_project(id));

drop policy if exists projects_insert on public.projects;
create policy projects_insert on public.projects
for insert to authenticated
with check (app.is_active_user() and (app.is_admin() or app.current_role() = 'manager'));

drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects
for update to authenticated
using (app.is_active_user() and app.can_manage_project(id))
with check (app.is_active_user() and app.can_manage_project(id));

drop policy if exists projects_delete on public.projects;
create policy projects_delete on public.projects
for delete to authenticated
using (app.is_active_user() and app.is_admin());

-- PROJECT MEMBERS policies
drop policy if exists project_members_select on public.project_members;
create policy project_members_select on public.project_members
for select to authenticated
using (app.is_active_user() and app.can_access_project(project_id));

drop policy if exists project_members_insert on public.project_members;
create policy project_members_insert on public.project_members
for insert to authenticated
with check (app.is_active_user() and app.can_manage_project(project_id));

drop policy if exists project_members_delete on public.project_members;
create policy project_members_delete on public.project_members
for delete to authenticated
using (app.is_active_user() and app.can_manage_project(project_id));

-- TASKS policies
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks
for select to authenticated
using (app.is_active_user() and app.can_access_project(project_id));

drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks
for insert to authenticated
with check (
  app.is_active_user()
  and app.can_access_project(project_id)
  and (
    app.can_manage_project(project_id)
    or exists (
      select 1 from public.projects p
      where p.id = project_id and p.allow_member_task_creation = true
    )
  )
);

drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks
for update to authenticated
using (
  app.is_active_user()
  and (
    app.can_manage_project(project_id)
    or assignee_id = auth.user_id()
  )
)
with check (
  app.is_active_user()
  and (
    app.can_manage_project(project_id)
    or assignee_id = auth.user_id()
  )
);

drop policy if exists tasks_delete on public.tasks;
create policy tasks_delete on public.tasks
for delete to authenticated
using (app.is_active_user() and app.can_manage_project(project_id));

-- COMMENTS policies
drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments
for select to authenticated
using (
  app.is_active_user()
  and exists (select 1 from public.tasks t where t.id = task_id and app.can_access_project(t.project_id))
);

drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments
for insert to authenticated
with check (
  app.is_active_user()
  and author_id = auth.user_id()
  and exists (select 1 from public.tasks t where t.id = task_id and app.can_access_project(t.project_id))
);

drop policy if exists comments_update on public.comments;
create policy comments_update on public.comments
for update to authenticated
using (app.is_active_user() and author_id = auth.user_id())
with check (app.is_active_user() and author_id = auth.user_id());

drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments
for delete to authenticated
using (app.is_active_user() and (author_id = auth.user_id() or app.is_admin()));

-- NOTIFICATIONS policies
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
for select to authenticated
using (app.is_active_user() and user_id = auth.user_id());

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
for update to authenticated
using (app.is_active_user() and user_id = auth.user_id())
with check (app.is_active_user() and user_id = auth.user_id());

-- TASK HISTORY policies
drop policy if exists task_history_select on public.task_history;
create policy task_history_select on public.task_history
for select to authenticated
using (
  app.is_active_user()
  and exists (select 1 from public.tasks t where t.id = task_id and app.can_access_project(t.project_id))
);

-- Grants
grant usage on schema app to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Only user-facing functions; trigger/internal helpers have no direct execute grant for authenticated.
revoke execute on all functions in schema app from public, authenticated;
-- RLS policies call these helpers, so authenticated must be able to execute them.
grant execute on function app.current_user_id() to authenticated;
grant execute on function app.is_active_user() to authenticated;
grant execute on function app.current_role() to authenticated;
grant execute on function app.is_admin() to authenticated;
grant execute on function app.is_project_manager(uuid) to authenticated;
grant execute on function app.is_project_member(uuid) to authenticated;
grant execute on function app.can_access_project(uuid) to authenticated;
grant execute on function app.can_manage_project(uuid) to authenticated;
grant execute on function app.can_access_project_shared(text) to authenticated;
grant execute on function app.ensure_profile() to authenticated;
grant execute on function app.promote_user_to_admin(text) to authenticated;

commit;
