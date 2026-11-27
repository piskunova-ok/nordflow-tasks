-- NordFlow Tasks: функции доступа, защита полей, история и уведомления.

create or replace function app_private.is_privileged()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select current_user in ('postgres', 'supabase_admin')
    or coalesce(auth.role(), '') = 'service_role';
$$;

create or replace function app_private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active
  );
$$;

create or replace function app_private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active
  );
$$;

create or replace function app_private.is_project_participant(p_project_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and p.manager_id = p_user_id
  )
  or exists (
    select 1
    from public.project_members m
    where m.project_id = p_project_id
      and m.user_id = p_user_id
  );
$$;

create or replace function app_private.can_view_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_active_user()
    and exists (
      select 1
      from public.projects p
      where p.id = p_project_id
        and (
          app_private.is_admin()
          or p.manager_id = auth.uid()
          or exists (
            select 1
            from public.project_members m
            where m.project_id = p.id
              and m.user_id = auth.uid()
          )
        )
    );
$$;

create or replace function app_private.can_manage_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_active_user()
    and exists (
      select 1
      from public.projects p
      where p.id = p_project_id
        and (app_private.is_admin() or p.manager_id = auth.uid())
    );
$$;

create or replace function app_private.can_view_task(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select app_private.can_view_project(t.project_id)
      from public.tasks t
      where t.id = p_task_id
    ),
    false
  );
$$;

create or replace function app_private.can_manage_task(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select app_private.can_manage_project(t.project_id)
      from public.tasks t
      where t.id = p_task_id
    ),
    false
  );
$$;

create or replace function app_private.is_task_assignee(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_active_user()
    and exists (
      select 1
      from public.tasks t
      where t.id = p_task_id
        and t.assignee_id = auth.uid()
    );
$$;

create or replace function app_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, position)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'position', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create or replace function app_private.sync_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = coalesce(new.email, '')
  where id = new.id;

  return new;
end;
$$;

drop trigger if exists nordflow_on_auth_user_created on auth.users;
create trigger nordflow_on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();

drop trigger if exists nordflow_on_auth_user_email_updated on auth.users;
create trigger nordflow_on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function app_private.sync_user_email();

create or replace function app_private.protect_profile_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.id := old.id;
  new.created_at := old.created_at;

  if app_private.is_privileged() then
    return new;
  end if;

  new.email := old.email;

  if app_private.is_admin() then
    return new;
  end if;

  new.role := old.role;
  new.is_active := old.is_active;

  return new;
end;
$$;

create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function app_private.protect_profile_fields();

create or replace function app_private.protect_task_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.id := old.id;
  new.number := old.number;
  new.created_at := old.created_at;
  new.created_by := old.created_by;

  if app_private.is_privileged() or app_private.can_manage_task(old.id) then
    return new;
  end if;

  new.project_id := old.project_id;
  new.title := old.title;
  new.description := old.description;
  new.priority := old.priority;
  new.assignee_id := old.assignee_id;
  new.due_date := old.due_date;
  new.tags := old.tags;

  return new;
end;
$$;

create trigger tasks_protect_fields
  before update on public.tasks
  for each row execute function app_private.protect_task_fields();

create or replace function app_private.validate_task_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee_id is not null
     and not app_private.is_project_participant(new.project_id, new.assignee_id) then
    raise exception 'Исполнитель должен быть участником проекта'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger tasks_validate_assignee
  before insert or update of project_id, assignee_id on public.tasks
  for each row execute function app_private.validate_task_assignee();

create or replace function app_private.set_task_completion()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status = 'done' then
    if new.completed_at is null then
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;

  return new;
end;
$$;

create trigger tasks_set_completion
  before insert or update of status on public.tasks
  for each row execute function app_private.set_task_completion();

create or replace function app_private.protect_comment_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.id := old.id;
  new.task_id := old.task_id;
  new.author_id := old.author_id;
  new.created_at := old.created_at;

  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;

  return new;
end;
$$;

create trigger comments_protect_fields
  before update on public.comments
  for each row execute function app_private.protect_comment_fields();

create or replace function app_private.protect_notification_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.id := old.id;
  new.user_id := old.user_id;
  new.type := old.type;
  new.task_id := old.task_id;
  new.project_id := old.project_id;
  new.actor_id := old.actor_id;
  new.payload := old.payload;
  new.dedupe_key := old.dedupe_key;
  new.created_at := old.created_at;

  return new;
end;
$$;

create trigger notifications_protect_fields
  before update on public.notifications
  for each row execute function app_private.protect_notification_fields();

create or replace function app_private.log_task_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  if tg_op = 'INSERT' then
    insert into public.task_history (task_id, changed_by, event)
    values (new.id, coalesce(auth.uid(), new.created_by), 'created');
    return null;
  end if;

  v_actor := coalesce(auth.uid(), new.created_by);

  if new.title is distinct from old.title then
    insert into public.task_history (task_id, changed_by, event, field_name, old_value, new_value)
    values (new.id, v_actor, 'updated', 'title', old.title, new.title);
  end if;

  if new.description is distinct from old.description then
    insert into public.task_history (task_id, changed_by, event, field_name, old_value, new_value)
    values (new.id, v_actor, 'updated', 'description', old.description, new.description);
  end if;

  if new.status is distinct from old.status then
    insert into public.task_history (task_id, changed_by, event, field_name, old_value, new_value)
    values (new.id, v_actor, 'updated', 'status', old.status::text, new.status::text);
  end if;

  if new.priority is distinct from old.priority then
    insert into public.task_history (task_id, changed_by, event, field_name, old_value, new_value)
    values (new.id, v_actor, 'updated', 'priority', old.priority::text, new.priority::text);
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    insert into public.task_history (task_id, changed_by, event, field_name, old_value, new_value)
    values (new.id, v_actor, 'updated', 'assignee_id', old.assignee_id::text, new.assignee_id::text);
  end if;

  if new.due_date is distinct from old.due_date then
    insert into public.task_history (task_id, changed_by, event, field_name, old_value, new_value)
    values (new.id, v_actor, 'updated', 'due_date', old.due_date::text, new.due_date::text);
  end if;

  return null;
end;
$$;

create trigger tasks_log_history
  after insert or update on public.tasks
  for each row execute function app_private.log_task_history();

create or replace function app_private.notify_task_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee_id is not null
     and new.assignee_id is distinct from new.created_by then
    insert into public.notifications (user_id, type, task_id, project_id, actor_id, payload)
    values (
      new.assignee_id,
      'task_assigned',
      new.id,
      new.project_id,
      new.created_by,
      jsonb_build_object('task_key', new.task_key, 'title', new.title)
    );
  end if;

  return null;
end;
$$;

create trigger tasks_notify_assigned
  after insert on public.tasks
  for each row execute function app_private.notify_task_assigned();

create or replace function app_private.notify_task_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee_id is not null
     and new.assignee_id is distinct from old.assignee_id then
    insert into public.notifications (user_id, type, task_id, project_id, actor_id, payload)
    values (
      new.assignee_id,
      'task_assigned',
      new.id,
      new.project_id,
      coalesce(auth.uid(), new.created_by),
      jsonb_build_object('task_key', new.task_key, 'title', new.title)
    );
  end if;

  if new.assignee_id is not null
     and new.due_date is distinct from old.due_date then
    insert into public.notifications (user_id, type, task_id, project_id, actor_id, payload)
    values (
      new.assignee_id,
      'task_due_changed',
      new.id,
      new.project_id,
      coalesce(auth.uid(), new.created_by),
      jsonb_build_object('task_key', new.task_key, 'title', new.title, 'due_date', new.due_date)
    );
  end if;

  if new.assignee_id is not null
     and new.status is distinct from old.status
     and new.assignee_id is distinct from auth.uid() then
    insert into public.notifications (user_id, type, task_id, project_id, actor_id, payload)
    values (
      new.assignee_id,
      'task_status_changed',
      new.id,
      new.project_id,
      coalesce(auth.uid(), new.created_by),
      jsonb_build_object('task_key', new.task_key, 'title', new.title, 'status', new.status)
    );
  end if;

  return null;
end;
$$;

create trigger tasks_notify_changes
  after update on public.tasks
  for each row execute function app_private.notify_task_changes();

create or replace function app_private.notify_task_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks%rowtype;
begin
  select * into v_task from public.tasks where id = new.task_id;

  if v_task.assignee_id is not null
     and v_task.assignee_id is distinct from new.author_id then
    insert into public.notifications (user_id, type, task_id, project_id, actor_id, payload)
    values (
      v_task.assignee_id,
      'task_comment',
      v_task.id,
      v_task.project_id,
      new.author_id,
      jsonb_build_object('task_key', v_task.task_key, 'title', v_task.title, 'comment_id', new.id)
    );
  end if;

  return null;
end;
$$;

create trigger comments_notify
  after insert on public.comments
  for each row execute function app_private.notify_task_comment();

create or replace function public.sync_my_deadline_notifications()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, task_id, project_id, payload, dedupe_key)
  select
    t.assignee_id,
    'task_overdue',
    t.id,
    t.project_id,
    jsonb_build_object('task_key', t.task_key, 'title', t.title, 'due_date', t.due_date),
    'overdue:' || t.id::text || ':' || t.due_date::text
  from public.tasks t
  where t.assignee_id = auth.uid()
    and app_private.is_active_user()
    and t.status <> 'done'
    and t.due_date < current_date
  on conflict (dedupe_key) do nothing;

  insert into public.notifications (user_id, type, task_id, project_id, payload, dedupe_key)
  select
    t.assignee_id,
    'deadline_soon',
    t.id,
    t.project_id,
    jsonb_build_object('task_key', t.task_key, 'title', t.title, 'due_date', t.due_date),
    'soon:' || t.id::text || ':' || t.due_date::text
  from public.tasks t
  where t.assignee_id = auth.uid()
    and app_private.is_active_user()
    and t.status <> 'done'
    and t.due_date >= current_date
    and t.due_date <= current_date + 3
  on conflict (dedupe_key) do nothing;
$$;

comment on function public.sync_my_deadline_notifications() is
  'Создаёт уведомления о близких и просроченных дедлайнах только для текущего пользователя.';

revoke all on function public.sync_my_deadline_notifications() from public;
grant execute on function public.sync_my_deadline_notifications() to authenticated;

revoke all on all functions in schema app_private from public;
grant execute on all functions in schema app_private to authenticated, service_role;
