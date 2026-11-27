-- NordFlow Tasks: safe, repeatable demo seed.
-- Creates 3 training projects and 27 tasks. Never deletes or overwrites existing rows.
-- Run after 001_init.sql, 002_bootstrap_first_admin.sql and 003_fix_rls_function_grants.sql.
-- Prerequisite: demo users created through the official Neon Auth sign-up endpoint
-- (emails with +demo.<role>@ ...); profiles for them are inserted here if absent.

begin;

do $$
declare
  v_admin text;
  v_manager text;
  v_employees text[];
  v_project_keys text[] := array['ndf-demo-project-1','ndf-demo-project-2','ndf-demo-project-3'];
  v_project_names text[] := array[
    'Демо: Платформа заказов',
    'Демо: Мобильное приложение',
    'Демо: Внутренняя аналитика'
  ];
  v_project_statuses text[] := array['active','active','planned'];
  v_titles text[] := array[
    'Собрать требования к форме заказа','Спроектировать схему данных заказов','Реализовать корзину',
    'Подключить расчёт доставки','Добавить историю заказов','Настроить статусы заказа',
    'Сделать экран входа','Реализовать восстановление пароля','Добавить профиль пользователя',
    'Подключить уведомления','Спроектировать навигацию','Реализовать офлайн-режим',
    'Подготовить макеты экранов','Написать API для синхронизации','Добавить кэширование данных',
    'Настроить метрики производительности','Реализовать экспорт отчёта','Добавить фильтры отчёта',
    'Построить дашборд по задачам','Подключить график выполнения','Настроить роли доступа',
    'Проверить RLS на проектах','Подготовить демо-данные','Написать краткую инструкцию',
    'Провести приёмочное тестирование','Исправить замечания по интерфейсу','Подготовить сдачу MVP'
  ];
  v_statuses text[] := array['backlog','planned','in_progress','review','done'];
  v_priorities text[] := array['low','medium','high','critical'];
  v_pid uuid;
  v_tid uuid;
  v_assignee text;
  v_due date;
  v_pid2 uuid;
  v_pid3 uuid;
  i int;
begin
  select id into v_admin
  from public.profiles where role = 'admin' order by created_at limit 1;

  if v_admin is null then
    raise exception 'Admin profile not found; run 002_bootstrap_first_admin.sql first';
  end if;

  -- Profiles for real accounts created via Neon Auth sign-up (never touch neon_auth tables).
  insert into public.profiles (id, email, full_name, role, is_active)
  select u.id::text,
         u.email,
         u.name,
         case when u.email like '%+demo.manager@%' then 'manager'::public.app_role
              else 'employee'::public.app_role end,
         true
  from neon_auth.user u
  where u.email like '%+demo.%@%'
  on conflict (id) do nothing;

  select p.id into v_manager
  from public.profiles p
  join neon_auth.user u on u.id::text = p.id
  where u.email like '%+demo.manager@%'
  limit 1;

  select coalesce(array_agg(p.id order by p.id), array[]::text[]) into v_employees
  from public.profiles p
  join neon_auth.user u on u.id::text = p.id
  where u.email like '%+demo.emp%@%';

  -- Three training projects with deterministic IDs.
  for i in 1..3 loop
    v_pid := (
      substr(md5(v_project_keys[i]),1,8) || '-' ||
      substr(md5(v_project_keys[i]),9,4) || '-' ||
      substr(md5(v_project_keys[i]),13,4) || '-' ||
      substr(md5(v_project_keys[i]),17,4) || '-' ||
      substr(md5(v_project_keys[i]),21,12)
    )::uuid;

    insert into public.projects
      (id, name, description, status, manager_id, start_date, due_date,
       allow_member_task_creation, created_by)
    values
      (v_pid, v_project_names[i], 'Учебный проект для демонстрации NordFlow Tasks.',
       v_project_statuses[i]::public.project_status,
       case when i = 2 then coalesce(v_manager, v_admin) else v_admin end,
       current_date - (i * 5), current_date + (i * 12), true, v_admin)
    on conflict (id) do nothing;
  end loop;

  v_pid2 := (
    substr(md5(v_project_keys[2]),1,8) || '-' || substr(md5(v_project_keys[2]),9,4) || '-' ||
    substr(md5(v_project_keys[2]),13,4) || '-' || substr(md5(v_project_keys[2]),17,4) || '-' ||
    substr(md5(v_project_keys[2]),21,12)
  )::uuid;
  v_pid3 := (
    substr(md5(v_project_keys[3]),1,8) || '-' || substr(md5(v_project_keys[3]),9,4) || '-' ||
    substr(md5(v_project_keys[3]),13,4) || '-' || substr(md5(v_project_keys[3]),17,4) || '-' ||
    substr(md5(v_project_keys[3]),21,12)
  )::uuid;

  -- Membership: project 1 stays closed (only admin can access it).
  if v_manager is not null then
    insert into public.project_members (project_id, user_id, added_by)
    select v_pid2, v_manager, v_admin
    on conflict do nothing;
    insert into public.project_members (project_id, user_id, added_by)
    select v_pid3, v_manager, v_admin
    on conflict do nothing;
  end if;

  if coalesce(array_length(v_employees, 1), 0) > 0 then
    insert into public.project_members (project_id, user_id, added_by)
    select v_pid2, unnest(v_employees), v_admin
    on conflict do nothing;
    insert into public.project_members (project_id, user_id, added_by)
    select v_pid3, unnest(v_employees[1:least(3, array_length(v_employees, 1))]), v_admin
    on conflict do nothing;
  end if;

  -- 27 tasks: 9 per project, mixed statuses, priorities and deadlines.
  for i in 1..27 loop
    v_pid := (
      substr(md5(v_project_keys[((i - 1) / 9) + 1]),1,8) || '-' ||
      substr(md5(v_project_keys[((i - 1) / 9) + 1]),9,4) || '-' ||
      substr(md5(v_project_keys[((i - 1) / 9) + 1]),13,4) || '-' ||
      substr(md5(v_project_keys[((i - 1) / 9) + 1]),17,4) || '-' ||
      substr(md5(v_project_keys[((i - 1) / 9) + 1]),21,12)
    )::uuid;

    v_tid := (
      substr(md5('ndf-demo-task-' || i),1,8) || '-' ||
      substr(md5('ndf-demo-task-' || i),9,4) || '-' ||
      substr(md5('ndf-demo-task-' || i),13,4) || '-' ||
      substr(md5('ndf-demo-task-' || i),17,4) || '-' ||
      substr(md5('ndf-demo-task-' || i),21,12)
    )::uuid;

    if mod(i, 4) = 0 or coalesce(array_length(v_employees, 1), 0) = 0 then
      v_assignee := v_admin;
    else
      v_assignee := v_employees[mod(i - 1, array_length(v_employees, 1)) + 1];
    end if;

    v_due := current_date + ((i * 3 - 16)::int);

    insert into public.tasks
      (id, project_id, title, description, status, priority, assignee_id,
       created_by, due_date, tags)
    values
      (v_tid, v_pid, v_titles[i], 'Учебная задача для демонстрации рабочего процесса.',
       v_statuses[mod(i - 1, 5) + 1]::public.task_status,
       v_priorities[mod(i - 1, 4) + 1]::public.task_priority,
       v_assignee, v_admin, v_due, array['демо'])
    on conflict (id) do nothing;
  end loop;
end $$;

commit;
