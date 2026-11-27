-- NordFlow Tasks: RLS-политики и права доступа.

create policy profiles_select on public.profiles
  for select to authenticated
  using (app_private.is_active_user());

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() and app_private.is_active_user())
  with check (id = auth.uid() and app_private.is_active_user());

create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (app_private.is_admin())
  with check (app_private.is_admin());

create policy projects_select on public.projects
  for select to authenticated
  using (app_private.can_view_project(id));

create policy projects_insert_admin on public.projects
  for insert to authenticated
  with check (app_private.is_admin());

create policy projects_update_admin on public.projects
  for update to authenticated
  using (app_private.is_admin())
  with check (app_private.is_admin());

create policy projects_delete_admin on public.projects
  for delete to authenticated
  using (app_private.is_admin());

create policy project_members_select on public.project_members
  for select to authenticated
  using (app_private.can_view_project(project_id));

create policy project_members_insert_managers on public.project_members
  for insert to authenticated
  with check (
    app_private.can_manage_project(project_id)
    and exists (
      select 1
      from public.profiles p
      where p.id = user_id
        and p.is_active
    )
  );

create policy project_members_delete_managers on public.project_members
  for delete to authenticated
  using (app_private.can_manage_project(project_id));

create policy tasks_select on public.tasks
  for select to authenticated
  using (app_private.can_view_project(project_id));

create policy tasks_insert on public.tasks
  for insert to authenticated
  with check (
    app_private.can_view_project(project_id)
    and created_by = auth.uid()
    and (
      app_private.can_manage_project(project_id)
      or exists (
        select 1
        from public.projects p
        where p.id = project_id
          and p.allow_member_task_creation
      )
    )
  );

create policy tasks_update on public.tasks
  for update to authenticated
  using (app_private.can_manage_task(id) or app_private.is_task_assignee(id))
  with check (app_private.can_manage_task(id) or app_private.is_task_assignee(id));

create policy tasks_delete_managers on public.tasks
  for delete to authenticated
  using (app_private.can_manage_task(id));

create policy comments_select on public.comments
  for select to authenticated
  using (app_private.can_view_task(task_id));

create policy comments_insert on public.comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and app_private.can_view_task(task_id)
  );

create policy comments_update_own on public.comments
  for update to authenticated
  using (author_id = auth.uid() and app_private.is_active_user())
  with check (author_id = auth.uid() and app_private.is_active_user());

create policy comments_delete on public.comments
  for delete to authenticated
  using (
    (author_id = auth.uid() and app_private.is_active_user())
    or app_private.is_admin()
  );

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = auth.uid() and app_private.is_active_user());

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = auth.uid() and app_private.is_active_user())
  with check (user_id = auth.uid() and app_private.is_active_user());

create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (user_id = auth.uid() and app_private.is_active_user());

create policy task_history_select on public.task_history
  for select to authenticated
  using (app_private.can_view_task(task_id));

create policy task_attachments_select on public.task_attachments
  for select to authenticated
  using (app_private.can_view_task(task_id));

create policy task_attachments_insert on public.task_attachments
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and app_private.can_view_task(task_id)
  );

create policy task_attachments_update on public.task_attachments
  for update to authenticated
  using (
    (uploaded_by = auth.uid() and app_private.is_active_user())
    or app_private.can_manage_task(task_id)
  )
  with check (
    (uploaded_by = auth.uid() and app_private.is_active_user())
    or app_private.can_manage_task(task_id)
  );

create policy task_attachments_delete on public.task_attachments
  for delete to authenticated
  using (
    (uploaded_by = auth.uid() and app_private.is_active_user())
    or app_private.can_manage_task(task_id)
  );

grant usage, select on sequence public.task_number_seq to authenticated, service_role;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.project_members to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.comments to authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
grant select on public.task_history to authenticated;
grant select, insert, update, delete on public.task_attachments to authenticated;

revoke all on public.profiles from anon;
revoke all on public.projects from anon;
revoke all on public.project_members from anon;
revoke all on public.tasks from anon;
revoke all on public.comments from anon;
revoke all on public.notifications from anon;
revoke all on public.task_history from anon;
revoke all on public.task_attachments from anon;
