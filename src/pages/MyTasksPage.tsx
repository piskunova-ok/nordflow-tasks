import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/ui/Icon'
import { PageHeader } from '../components/ui/PageHeader'
import { useAuth } from '../app/providers/AuthProvider'
import { listProjects, listTasks, updateTask, type Project, type Task, type TaskPriority, type TaskStatus } from '../lib/data-api'
import { dataConfigError, isDataConfigured } from '../lib/neon-data'
import { formatDate, isOverdue, taskPriorityLabels, taskStatuses, taskStatusLabels } from '../lib/task-meta'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Не удалось загрузить задачи.'
}

export function MyTasksPage() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<TaskStatus | 'all'>('all')
  const [priority, setPriority] = useState<TaskPriority | 'all'>('all')
  const [projectId, setProjectId] = useState('all')
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isDataConfigured) {
      setLoading(false)
      return
    }

    let active = true

    Promise.all([listTasks(), listProjects()])
      .then(([nextTasks, nextProjects]) => {
        if (active) {
          setTasks(nextTasks)
          setProjects(nextProjects)
        }
      })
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

  const myTasks = useMemo(() => {
    const query = search.trim().toLowerCase()

    return tasks
      .filter((task) => task.assignee_id === user?.id)
      .filter((task) => (status === 'all' ? true : task.status === status))
      .filter((task) => (priority === 'all' ? true : task.priority === priority))
      .filter((task) => (projectId === 'all' ? true : task.project_id === projectId))
      .filter((task) => (overdueOnly ? isOverdue(task.due_date) && task.status !== 'done' : true))
      .filter((task) =>
        query
          ? task.title.toLowerCase().includes(query) || task.task_key.toLowerCase().includes(query)
          : true,
      )
      .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
  }, [tasks, user?.id, search, status, priority, projectId, overdueOnly])

  async function changeStatus(task: Task, nextStatus: TaskStatus): Promise<void> {
    if (task.status === nextStatus) {
      return
    }

    setBusy(true)
    setError(null)

    try {
      await updateTask(task.id, { status: nextStatus })
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? { ...item, status: nextStatus, completed_at: nextStatus === 'done' ? new Date().toISOString() : null } : item)),
      )
    } catch (updateError) {
      setError(messageOf(updateError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        description="Задачи, назначенные вам, с поиском и фильтрами."
        eyebrow="Рабочее пространство"
        title="Мои задачи"
      />

      {!isDataConfigured && <div className="form-alert" role="alert">{dataConfigError}</div>}
      {error && (
        <div className="form-alert" role="alert">
          <Icon name="lock" size={18} />
          <span>{error}</span>
        </div>
      )}

      <section className="panel">
        <div className="filter-bar">
          <input
            className="input"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Поиск по названию или номеру"
            value={search}
          />
          <select
            aria-label="Фильтр по статусу"
            className="input"
            onChange={(event) => setStatus(event.target.value as TaskStatus | 'all')}
            value={status}
          >
            <option value="all">Все статусы</option>
            {taskStatuses.map((item) => (
              <option key={item} value={item}>{taskStatusLabels[item]}</option>
            ))}
          </select>
          <select
            aria-label="Фильтр по приоритету"
            className="input"
            onChange={(event) => setPriority(event.target.value as TaskPriority | 'all')}
            value={priority}
          >
            <option value="all">Все приоритеты</option>
            {Object.entries(taskPriorityLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select
            aria-label="Фильтр по проекту"
            className="input"
            onChange={(event) => setProjectId(event.target.value)}
            value={projectId}
          >
            <option value="all">Все проекты</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
          <label className="checkbox-field">
            <input
              checked={overdueOnly}
              onChange={(event) => setOverdueOnly(event.target.checked)}
              type="checkbox"
            />
            <span>Только просроченные</span>
          </label>
        </div>
        <p className="panel__meta">Найдено: {myTasks.length}</p>
      </section>

      <section className="panel">
        {loading ? (
          <p className="panel__description">Загрузка задач…</p>
        ) : myTasks.length === 0 ? (
          <p className="panel__description">Задач по выбранным фильтрам нет.</p>
        ) : (
          <div className="task-list">
            {myTasks.map((task) => {
              const project = projects.find((item) => item.id === task.project_id)

              return (
                <article className="task-row" key={task.id}>
                  <div className="task-row__main">
                    <div className="task-row__top">
                      <span className="badge badge--soft">{task.task_key}</span>
                      <span className={`priority priority--${task.priority}`}>
                        {taskPriorityLabels[task.priority]}
                      </span>
                    </div>
                    <h3>{task.title}</h3>
                    <p className="task-row__meta">
                      <Icon name="folder" size={14} /> {project?.name ?? 'Проект'}
                      <span className={isOverdue(task.due_date) && task.status !== 'done' ? 'is-overdue' : ''}>
                        · Срок: {formatDate(task.due_date)}
                      </span>
                    </p>
                  </div>
                  <select
                    aria-label="Статус задачи"
                    className="input input--compact"
                    disabled={busy}
                    onChange={(event) => void changeStatus(task, event.target.value as TaskStatus)}
                    value={task.status}
                  >
                    {taskStatuses.map((item) => (
                      <option key={item} value={item}>{taskStatusLabels[item]}</option>
                    ))}
                  </select>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
