import type { AppRole, Profile, Project, Task } from './data-api'

/**
 * Client-side mirror of the PostgreSQL/RLS rules from migration 004.
 * The database remains the source of truth: these helpers only decide which
 * controls are meaningful for the current user and never replace RLS checks.
 */
export type Viewer = {
  id: string
  role: AppRole
  isActive: boolean
}

export function viewerFromProfile(profile: Profile | null | undefined): Viewer | null {
  if (!profile) {
    return null
  }

  return { id: profile.id, role: profile.role, isActive: profile.is_active }
}

/** projects_insert: an active admin, or an active manager creating their own project. */
export function canCreateProject(viewer: Viewer | null): boolean {
  return viewer !== null && viewer.isActive && (viewer.role === 'admin' || viewer.role === 'manager')
}

/** projects_protect_fields: only an administrator may change projects.manager_id. */
export function canChangeProjectManager(viewer: Viewer | null): boolean {
  return viewer !== null && viewer.isActive && viewer.role === 'admin'
}

/** projects_update / can_manage_project(): admin or the project manager. */
export function canManageProject(viewer: Viewer | null, project: Pick<Project, 'manager_id'>): boolean {
  return (
    viewer !== null &&
    viewer.isActive &&
    (viewer.role === 'admin' || project.manager_id === viewer.id)
  )
}

/** tasks_insert: project manager/admin, or any project member when the project allows it. */
export function canCreateTask(
  viewer: Viewer | null,
  project: Pick<Project, 'manager_id' | 'allow_member_task_creation'>,
): boolean {
  if (!viewer || !viewer.isActive) {
    return false
  }

  return canManageProject(viewer, project) || project.allow_member_task_creation
}

/** tasks_update: project manager/admin, or the task assignee. */
export function canUpdateTask(
  viewer: Viewer | null,
  project: Pick<Project, 'manager_id'> | null,
  task: Pick<Task, 'assignee_id'>,
): boolean {
  if (!viewer || !viewer.isActive) {
    return false
  }

  return (project !== null && canManageProject(viewer, project)) || task.assignee_id === viewer.id
}

/**
 * Manager choices for the project form: active managers and administrators.
 * A legacy manager that no longer matches those roles is kept so editing a
 * project cannot silently clear or replace them.
 */
export function managerCandidates(
  profiles: Profile[],
  currentManagerId: string | null,
): Profile[] {
  const candidates = profiles.filter(
    (profile) => profile.is_active && (profile.role === 'manager' || profile.role === 'admin'),
  )

  if (currentManagerId && !candidates.some((profile) => profile.id === currentManagerId)) {
    const current = profiles.find((profile) => profile.id === currentManagerId)
    if (current) {
      candidates.push(current)
    }
  }

  return candidates
}

/**
 * Assignee choices allowed by the tasks_protect_identity trigger:
 * active administrators, the project manager, and active project members.
 * The current assignee is kept even if their access was revoked, because the
 * trigger only validates new or changed assignments.
 */
export function assigneeCandidates(
  project: Pick<Project, 'manager_id'>,
  profiles: Profile[],
  memberIds: string[],
  currentAssigneeId: string | null,
): Profile[] {
  const candidates = profiles.filter(
    (profile) =>
      profile.is_active &&
      (profile.role === 'admin' ||
        profile.id === project.manager_id ||
        memberIds.includes(profile.id)),
  )

  if (currentAssigneeId && !candidates.some((profile) => profile.id === currentAssigneeId)) {
    const current = profiles.find((profile) => profile.id === currentAssigneeId)
    if (current) {
      candidates.push(current)
    }
  }

  return candidates
}
