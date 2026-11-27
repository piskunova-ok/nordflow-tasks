-- NordFlow Tasks: базовая схема, типы, таблицы и индексы.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema extensions to authenticated, service_role;

create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated, service_role;

create type public.app_role as enum ('admin', 'manager', 'employee');
create type public.project_status as enum ('planned', 'active', 'paused', 'completed', 'archived');
create type public.task_status as enum ('backlog', 'planned', 'in_progress', 'review', 'done');
create type public.task_priority as enum ('low', 'medium', 'high', 'critical');
create type public.notification_type as enum (
  'task_assigned',
  'task_due_changed',
  'task_status_changed',
  'task_comment',
  'deadline_soon',
  'task_overdue'
);
create type public.history_event as enum ('created', 'updated');
create type public.attachment_kind as enum ('link', 'file');

create sequence public.task_number_seq start with 101 increment by 1;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  position text,
  avatar_url text,
  role public.app_role not null default 'employee',
  is_active boolean not null default true,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_length check (char_length(full_name) <= 120)
);

create unique index profiles_email_key on public.profiles (lower(email));

create table public.projects (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null,
  description text,
  status public.project_status not null default 'planned',
  manager_id uuid references public.profiles (id) on delete set null,
  start_date date,
  due_date date,
  allow_member_task_creation boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_name_length check (char_length(name) between 2 and 120),
  constraint projects_dates_order check (due_date is null or start_date is null or due_date >= start_date)
);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table public.tasks (
  id uuid primary key default extensions.gen_random_uuid(),
  number bigint not null default nextval('public.task_number_seq'::regclass),
  task_key text generated always as ('NDF-' || number::text) stored,
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null,
  description text,
  status public.task_status not null default 'backlog',
  priority public.task_priority not null default 'medium',
  assignee_id uuid references public.profiles (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  due_date date,
  tags text[] not null default '{}',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_title_length check (char_length(title) between 1 and 200),
  constraint tasks_number_key unique (number),
  constraint tasks_task_key_key unique (task_key)
);

create table public.comments (
  id uuid primary key default extensions.gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint comments_body_length check (char_length(body) between 1 and 5000)
);

create table public.notifications (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  task_id uuid references public.tasks (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  dedupe_key text unique,
  created_at timestamptz not null default now()
);

create table public.task_history (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks (id) on delete cascade,
  changed_by uuid references public.profiles (id) on delete set null,
  event public.history_event not null,
  field_name text,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create table public.task_attachments (
  id uuid primary key default extensions.gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  kind public.attachment_kind not null default 'link',
  url text,
  storage_path text,
  file_name text,
  created_at timestamptz not null default now(),
  constraint task_attachments_target check (url is not null or storage_path is not null)
);

create index projects_manager_id_idx on public.projects (manager_id);
create index project_members_user_id_idx on public.project_members (user_id);
create index tasks_project_id_idx on public.tasks (project_id);
create index tasks_assignee_id_idx on public.tasks (assignee_id);
create index tasks_status_idx on public.tasks (status);
create index tasks_due_date_idx on public.tasks (due_date);
create index comments_task_id_created_at_idx on public.comments (task_id, created_at);
create index notifications_user_id_unread_idx on public.notifications (user_id, is_read);
create index task_history_task_id_created_at_idx on public.task_history (task_id, created_at desc);
create index task_attachments_task_id_idx on public.task_attachments (task_id);

create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function app_private.set_updated_at();

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function app_private.set_updated_at();

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function app_private.set_updated_at();

create trigger comments_set_updated_at
  before update on public.comments
  for each row execute function app_private.set_updated_at();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.comments enable row level security;
alter table public.notifications enable row level security;
alter table public.task_history enable row level security;
alter table public.task_attachments enable row level security;
