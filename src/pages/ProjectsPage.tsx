import { useEffect, useState, type FormEvent } from 'react'
import { Icon } from '../components/ui/Icon'
import { PageHeader } from '../components/ui/PageHeader'
import { useAuth } from '../app/providers/AuthProvider'
import {
  addComment,
  createProject,
  createTask,
  listComments,
  listProfiles,
  listProjectMembers,
  listProjects,
  listTasks,
  updateProject,
  updateTask,
  type Profile,
  type Project,
  type ProjectInput,
  type ProjectStatus,
  type Task,
  type TaskComment,
  type TaskPriority,
  type TaskStatus,
} from '../lib/data-api'
import { dataConfigError, isDataConfigured } from '../lib/neon-data'
import {
  assigneeCandidates,
  canChangeProjectManager,
  canCreateProject,
  canCreateTask,
  canManageProject,
  canUpdateTask,
  managerCandidates,
  viewerFromProfile,
} from '../lib/permissions'
import {
  formatDate,
  isOverdue,
  projectStatusLabels,
  taskPriorityLabels,
  taskStatuses,
  taskStatusLabels,
} from '../lib/task-meta'

const emptyProjectForm = {
  name: '',
  description: '',
  status: 'planned' as ProjectStatus,
  managerId: '',
  startDate: '',
  dueDate: '',
  allowMemberTaskCreation: false,
}

const emptyTaskForm = {
  title: '',
  description: '',
  status: 'backlog' as TaskStatus,
  priority: 'medium' as TaskPriority,
  assigneeId: '',
  dueDate: '',
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Не удалось выполнить операцию.'
}

export function ProjectsPage() {
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [projectFormOpen, setProjectFormOpen] = useState(false)
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null)
  const [projectForm, setProjectForm] = useState(emptyProjectForm)
  const [taskFormOpen, setTaskFormOpen] = useState(false)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [taskForm, setTaskForm] = useState(emptyTaskForm)
  const [projectMemberIds, setProjectMemberIds] = useState<string[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [comments, setComments] = useState<TaskComment[]>([])
  const [commentText, setCommentText] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function reload(): Promise<void> {
    const [nextProjects, nextProfiles, nextTasks] = await Promise.all([
      listProjects(),
      listProfiles(),
      listTasks(),
    ])
    setProjects(nextProjects)
    setProfiles(nextProfiles)
    setTasks(nextTasks)
  }

  useEffect(() => {
    if (!isDataConfigured) {
      setLoading(false)
      return
    }

    let active = true

    reload()
      .catch((loadError: unknown) => {
        if (active) {
          setError(messageOf(loadError))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null
  const boardTasks = tasks.filter((task) => task.project_id === selectedProjectId)
  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null

  // Role always comes from the current user's row in public.profiles (Neon),
  // never from client-side input. Unknown/missing profile means least privilege.
  const currentProfile = user ? profiles.find((profile) => profile.id === user.id) ?? null : null
  const viewer = viewerFromProfile(currentProfile)
  const mayCreateProject = canCreateProject(viewer)
  const mayPickManager = canChangeProjectManager(viewer)
  const mayCreateTask = selectedProject !== null && canCreateTask(viewer, selectedProject)
  const mayUpdateSelectedTask = (task: Task): boolean =>
    selectedProject !== null && canUpdateTask(viewer, selectedProject, task)

  function profileLabel(id: string | null): string {
    if (!id) {
      return 'Не назначен'
    }
    const profile = profiles.find((item) => item.id === id)
    return profile?.full_name || profile?.email || 'Участник'
  }

  function openProjectForm(project?: Project): void {
    setError(null)
    setEditingProjectId(project?.id ?? null)
    setProjectForm(
      project
        ? {
            name: project.name,
            description: project.description ?? '',
            status: project.status,
            managerId: project.manager_id ?? '',
            startDate: project.start_date ?? '',
            dueDate: project.due_date ?? '',
            allowMemberTaskCreation: project.allow_member_task_creation,
          }
        : { ...emptyProjectForm, managerId: user?.id ?? '' },
    )
    setProjectFormOpen(true)
  }

  async function openTaskForm(task?: Task): Promise<void> {
    if (!selectedProjectId) {
      return
    }

    setError(null)
    setEditingTaskId(task?.id ?? null)
    setTaskForm(
      task
        ? {
            title: task.title,
            description: task.description ?? '',
            status: task.status,
            priority: task.priority,
            assigneeId: task.assignee_id ?? '',
            dueDate: task.due_date ?? '',
          }
        : emptyTaskForm,
    )
    setTaskFormOpen(true)
    setProjectMemberIds([])
    setMembersLoading(true)

    try {
      setProjectMemberIds(await listProjectMembers(selectedProjectId))
    } catch (loadError) {
      setError(messageOf(loadError))
    } finally {
      setMembersLoading(false)
    }
  }

  async function saveProject(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!user) {
      return
    }

    const editedProject = editingProjectId
      ? projects.find((project) => project.id === editingProjectId) ?? null
      : null
    const maySave = editingProjectId
      ? editedProject !== null && canManageProject(viewer, editedProject)
      : mayCreateProject

    if (!maySave) {
      setError('Недостаточно прав для этого действия.')
      return
    }

    setBusy(true)
    setError(null)

    const values = {
      name: projectForm.name.trim(),
      description: projectForm.description.trim() || null,
      status: projectForm.status,
      start_date: projectForm.startDate || null,
      due_date: projectForm.dueDate || null,
      allow_member_task_creation: projectForm.allowMemberTaskCreation,
    }

    try {
      if (editingProjectId) {
        const patch: Partial<ProjectInput> = { ...values }
        // Only an administrator may touch manager_id; for everyone else the
        // column is omitted so protect_project_fields never sees a change.
        if (mayPickManager) {
          patch.manager_id = projectForm.managerId || null
        }
        await updateProject(editingProjectId, patch)
      } else {
        // projects_insert requires manager_id = created_by = current user
        // for a manager; an administrator may appoint someone else.
        const managerId = mayPickManager ? projectForm.managerId || user.id : user.id
        await createProject({ ...values, manager_id: managerId, created_by: user.id })
      }
      setProjectFormOpen(false)
      setEditingProjectId(null)
      await reload()
    } catch (saveError) {
      setError(messageOf(saveError))
    } finally {
      setBusy(false)
    }
  }

  async function saveTask(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!user || !selectedProjectId || !selectedProject) {
      return
    }

    const editedTask = editingTaskId
      ? tasks.find((task) => task.id === editingTaskId) ?? null
      : null
    const maySave = editingTaskId
      ? editedTask !== null && mayUpdateSelectedTask(editedTask)
      : canCreateTask(viewer, selectedProject)

    if (!maySave) {
      setError('Недостаточно прав для этого действия.')
      return
    }

    setBusy(true)
    setError(null)

    const values = {
      title: taskForm.title.trim(),
      description: taskForm.description.trim() || null,
      status: taskForm.status,
      priority: taskForm.priority,
      assignee_id: taskForm.assigneeId || null,
      due_date: taskForm.dueDate || null,
    }

    try {
      if (editingTaskId) {
        await updateTask(editingTaskId, values)
      } else {
        await createTask({ ...values, project_id: selectedProjectId, created_by: user.id })
      }
      setTaskFormOpen(false)
      setEditingTaskId(null)
      await reload()
    } catch (saveError) {
      setError(messageOf(saveError))
    } finally {
      setBusy(false)
    }
  }

  async function changeTaskStatus(task: Task, status: TaskStatus): Promise<void> {
    if (task.status === status || !mayUpdateSelectedTask(task)) {
      return
    }

    setBusy(true)
    setError(null)

    try {
      await updateTask(task.id, { status })
      await reload()
    } catch (updateError) {
      setError(messageOf(updateError))
    } finally {
      setBusy(false)
    }
  }

  async function openComments(taskId: string): Promise<void> {
    setSelectedTaskId(taskId)
    setError(null)

    try {
      setComments(await listComments(taskId))
    } catch (loadError) {
      setError(messageOf(loadError))
    }
  }

  async function submitComment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!selectedTaskId || !user || !commentText.trim()) {
      return
    }

    setBusy(true)
    setError(null)

    try {
      await addComment(selectedTaskId, user.id, commentText.trim())
      setCommentText('')
      setComments(await listComments(selectedTaskId))
    } catch (saveError) {
      setError(messageOf(saveError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        actions={
          <div className="data-toolbar">
            {selectedProject ? (
              <>
                <button
                  className="button button--secondary"
                  onClick={() => {
                    setSelectedProjectId(null)
                    setSelectedTaskId(null)
                    setTaskFormOpen(false)
                  }}
                  type="button"
                >
                  К проектам
                </button>
                {mayCreateTask && (
                  <button
                    className="button button--primary"
                    onClick={() => void openTaskForm()}
                    type="button"
                  >
                    Новая задача
                  </button>
                )}
              </>
            ) : (
              mayCreateProject && (
                <button className="button button--primary" onClick={() => openProjectForm()} type="button">
                  Новый проект
                </button>
              )
            )}
          </div>
        }
        description="Проекты, доски задач и обсуждения в одном рабочем пространстве."
        eyebrow="Рабочее пространство"
        title="Проекты"
      />

      {!isDataConfigured && <div className="form-alert" role="alert">{dataConfigError}</div>}
      {error && (
        <div className="form-alert" role="alert">
          <Icon name="lock" size={18} />
          <span>{error}</span>
        </div>
      )}
      {loading && <div className="panel">Загрузка данных…</div>}

      {projectFormOpen && (
        <section className="panel">
          <div className="panel__header">
            <h2>{editingProjectId ? 'Редактировать проект' : 'Новый проект'}</h2>
            <span className="panel__meta">PostgreSQL · RLS</span>
          </div>
          <form className="inline-form" onSubmit={saveProject}>
            <label className="field">
              <span className="field__label">Название</span>
              <input
                className="input"
                onChange={(event) => setProjectForm({ ...projectForm, name: event.target.value })}
                required
                value={projectForm.name}
              />
            </label>
            <label className="field">
              <span className="field__label">Описание</span>
              <textarea
                className="input"
                onChange={(event) => setProjectForm({ ...projectForm, description: event.target.value })}
                rows={2}
                value={projectForm.description}
              />
            </label>
            <div className="form-row">
              <label className="field">
                <span className="field__label">Статус</span>
                <select
                  className="input"
                  onChange={(event) =>
                    setProjectForm({ ...projectForm, status: event.target.value as ProjectStatus })
                  }
                  value={projectForm.status}
                >
                  {Object.entries(projectStatusLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field__label">Руководитель</span>
                {mayPickManager ? (
                  <select
                    className="input"
                    onChange={(event) => setProjectForm({ ...projectForm, managerId: event.target.value })}
                    value={projectForm.managerId}
                  >
                    <option value="">Не назначен</option>
                    {managerCandidates(profiles, projectForm.managerId || null).map((profile) => (
                      <option key={profile.id} value={profile.id}>
                        {profile.full_name || profile.email}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select className="input" disabled value={user?.id ?? ''}>
                    <option value={user?.id ?? ''}>{profileLabel(user?.id ?? null)}</option>
                  </select>
                )}
              </label>
              <label className="field">
                <span className="field__label">Начало</span>
                <input
                  className="input"
                  onChange={(event) => setProjectForm({ ...projectForm, startDate: event.target.value })}
                  type="date"
                  value={projectForm.startDate}
                />
              </label>
              <label className="field">
                <span className="field__label">Дедлайн</span>
                <input
                  className="input"
                  onChange={(event) => setProjectForm({ ...projectForm, dueDate: event.target.value })}
                  type="date"
                  value={projectForm.dueDate}
                />
              </label>
            </div>
            <label className="checkbox-field">
              <input
                checked={projectForm.allowMemberTaskCreation}
                onChange={(event) =>
                  setProjectForm({ ...projectForm, allowMemberTaskCreation: event.target.checked })
                }
                type="checkbox"
              />
              <span>Участники могут создавать задачи</span>
            </label>
            <div className="form-actions">
              <button className="button button--primary" disabled={busy} type="submit">
                {busy ? 'Сохраняем…' : 'Сохранить'}
              </button>
              <button
                className="button button--secondary"
                onClick={() => setProjectFormOpen(false)}
                type="button"
              >
                Отмена
              </button>
            </div>
          </form>
        </section>
      )}

      {taskFormOpen && selectedProject && (
        <section className="panel">
          <div className="panel__header">
            <h2>{editingTaskId ? 'Редактировать задачу' : 'Новая задача'}</h2>
            <span className="panel__meta">{selectedProject.name}</span>
          </div>
          <form className="inline-form" onSubmit={saveTask}>
            <label className="field">
              <span className="field__label">Название</span>
              <input
                className="input"
                onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })}
                required
                value={taskForm.title}
              />
            </label>
            <label className="field">
              <span className="field__label">Описание</span>
              <textarea
                className="input"
                onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })}
                rows={2}
                value={taskForm.description}
              />
            </label>
            <div className="form-row">
              <label className="field">
                <span className="field__label">Исполнитель</span>
                <select
                  className="input"
                  disabled={membersLoading}
                  onChange={(event) => setTaskForm({ ...taskForm, assigneeId: event.target.value })}
                  value={taskForm.assigneeId}
                >
                  <option value="">Не назначен</option>
                  {assigneeCandidates(
                    selectedProject,
                    profiles,
                    projectMemberIds,
                    taskForm.assigneeId || null,
                  ).map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.full_name || profile.email}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field__label">Статус</span>
                <select
                  className="input"
                  onChange={(event) => setTaskForm({ ...taskForm, status: event.target.value as TaskStatus })}
                  value={taskForm.status}
                >
                  {taskStatuses.map((status) => (
                    <option key={status} value={status}>{taskStatusLabels[status]}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field__label">Приоритет</span>
                <select
                  className="input"
                  onChange={(event) =>
                    setTaskForm({ ...taskForm, priority: event.target.value as TaskPriority })
                  }
                  value={taskForm.priority}
                >
                  {Object.entries(taskPriorityLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field__label">Дедлайн</span>
                <input
                  className="input"
                  onChange={(event) => setTaskForm({ ...taskForm, dueDate: event.target.value })}
                  type="date"
                  value={taskForm.dueDate}
                />
              </label>
            </div>
            <div className="form-actions">
              <button className="button button--primary" disabled={busy} type="submit">
                {busy ? 'Сохраняем…' : 'Сохранить'}
              </button>
              <button
                className="button button--secondary"
                onClick={() => setTaskFormOpen(false)}
                type="button"
              >
                Отмена
              </button>
            </div>
          </form>
        </section>
      )}

      {!loading && !selectedProject && (
        <section className="project-grid">
          {projects.length === 0 ? (
            <div className="panel">Проектов пока нет. Создайте первый проект.</div>
          ) : (
            projects.map((project) => {
              const projectTasks = tasks.filter((task) => task.project_id === project.id)
              const openCount = projectTasks.filter((task) => task.status !== 'done').length

              return (
                <article className="project-card" key={project.id}>
                  <div className="project-card__top">
                    <span className="badge badge--soft">{projectStatusLabels[project.status]}</span>
                    {canManageProject(viewer, project) && (
                      <button
                        className="button button--secondary button--small"
                        onClick={() => openProjectForm(project)}
                        type="button"
                      >
                        Изменить
                      </button>
                    )}
                  </div>
                  <h3>{project.name}</h3>
                  <p className="project-card__description">{project.description || 'Описание не добавлено.'}</p>
                  <div className="project-card__meta">
                    <span><Icon name="user" size={15} /> {profileLabel(project.manager_id)}</span>
                    <span><Icon name="clock" size={15} /> {formatDate(project.due_date)}</span>
                    <span>{openCount} открытых задач</span>
                  </div>
                  <button
                    className="button button--primary button--block"
                    onClick={() => setSelectedProjectId(project.id)}
                    type="button"
                  >
                    Открыть доску
                  </button>
                </article>
              )
            })
          )}
        </section>
      )}

      {!loading && selectedProject && (
        <>
          <section className="board" aria-label={`Доска проекта ${selectedProject.name}`}>
            {taskStatuses.map((status) => {
              const columnTasks = boardTasks.filter((task) => task.status === status)

              return (
                <div
                  className="board-column"
                  key={status}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    const taskId = event.dataTransfer.getData('text/plain')
                    const task = tasks.find((item) => item.id === taskId)
                    if (task) {
                      void changeTaskStatus(task, status)
                    }
                  }}
                >
                  <div className="board-column__header">
                    <h3>{taskStatusLabels[status]}</h3>
                    <span>{columnTasks.length}</span>
                  </div>
                  <div className="board-column__body">
                    {columnTasks.length === 0 ? (
                      <p className="board-empty">Перетащите задачу сюда</p>
                    ) : (
                      columnTasks.map((task) => {
                        const mayEditTask = mayUpdateSelectedTask(task)

                        return (
                          <article
                            className="task-card"
                            draggable={mayEditTask}
                            key={task.id}
                            onClick={() => void openComments(task.id)}
                            onDragStart={
                              mayEditTask
                                ? (event) => event.dataTransfer.setData('text/plain', task.id)
                                : undefined
                            }
                          >
                            <div className="task-card__top">
                              <span className="badge badge--soft">{task.task_key}</span>
                              <span className={`priority priority--${task.priority}`}>
                                {taskPriorityLabels[task.priority]}
                              </span>
                            </div>
                            <h4>{task.title}</h4>
                            <p className="task-card__meta">
                              <Icon name="user" size={14} /> {profileLabel(task.assignee_id)}
                            </p>
                            <p className={`task-card__meta${isOverdue(task.due_date) && task.status !== 'done' ? ' is-overdue' : ''}`}>
                              <Icon name="clock" size={14} /> {formatDate(task.due_date)}
                            </p>
                            <select
                              aria-label="Статус задачи"
                              className="input input--compact"
                              disabled={busy || !mayEditTask}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) => void changeTaskStatus(task, event.target.value as TaskStatus)}
                              value={task.status}
                            >
                              {taskStatuses.map((item) => (
                                <option key={item} value={item}>{taskStatusLabels[item]}</option>
                              ))}
                            </select>
                            {mayEditTask && (
                              <button
                                className="button button--secondary button--small button--block"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  void openTaskForm(task)
                                }}
                                type="button"
                              >
                                Изменить
                              </button>
                            )}
                          </article>
                        )
                      })
                    )}
                  </div>
                </div>
              )
            })}
          </section>

          {selectedTask && (
            <section className="panel">
              <div className="panel__header">
                <h2>Комментарии: {selectedTask.title}</h2>
                <span className="panel__meta">{comments.length}</span>
              </div>
              <div className="comment-list">
                {comments.length === 0 ? (
                  <p className="panel__description">Комментариев пока нет.</p>
                ) : (
                  comments.map((comment) => (
                    <article className="comment-item" key={comment.id}>
                      <div className="comment-item__meta">
                        <strong>{profileLabel(comment.author_id)}</strong>
                        <span>{new Date(comment.created_at).toLocaleString('ru-RU')}</span>
                      </div>
                      <p>{comment.body}</p>
                    </article>
                  ))
                )}
              </div>
              <form className="comment-form" onSubmit={submitComment}>
                <input
                  className="input"
                  onChange={(event) => setCommentText(event.target.value)}
                  placeholder="Написать комментарий…"
                  required
                  value={commentText}
                />
                <button className="button button--primary" disabled={busy || !commentText.trim()} type="submit">
                  Отправить
                </button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  )
}
