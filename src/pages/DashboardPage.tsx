import { useEffect, useState } from 'react'
import { Icon } from '../components/ui/Icon'
import { PageHeader } from '../components/ui/PageHeader'
import { useAuth } from '../app/providers/AuthProvider'
import { listProjects, listTasks, type Project, type Task } from '../lib/data-api'
import { dataConfigError, isDataConfigured } from '../lib/neon-data'
import { formatDate, isOverdue } from '../lib/task-meta'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Не удалось загрузить данные.'
}

export function DashboardPage() {
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isDataConfigured) {
      setLoading(false)
      return
    }

    let active = true

    Promise.all([listProjects(), listTasks()])
      .then(([nextProjects, nextTasks]) => {
        if (active) {
          setProjects(nextProjects)
          setTasks(nextTasks)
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

  const openTasks = tasks.filter((task) => task.status !== 'done')
  const myTasks = tasks.filter((task) => task.assignee_id === user?.id)
  const overdue = tasks.filter((task) => isOverdue(task.due_date) && task.status !== 'done')

  return (
    <div className="page-stack">
      <PageHeader
        description="Актуальное состояние проектов и задач из Neon Data API."
        eyebrow="Обзор"
        title="Главная"
      />

      {!isDataConfigured && <div className="form-alert" role="alert">{dataConfigError}</div>}
      {error && (
        <div className="form-alert" role="alert">
          <span>{error}</span>
        </div>
      )}

      <section className="stat-grid">
        <article className="stat-card">
          <div className="stat-card__top">
            <span className="stat-card__label">Проекты</span>
          </div>
          <p className="stat-card__value">{loading ? '—' : projects.length}</p>
          <p className="stat-card__hint">Доступны по RLS</p>
        </article>
        <article className="stat-card">
          <div className="stat-card__top">
            <span className="stat-card__label">Открытые задачи</span>
          </div>
          <p className="stat-card__value">{loading ? '—' : openTasks.length}</p>
          <p className="stat-card__hint">Во всех проектах</p>
        </article>
        <article className="stat-card">
          <div className="stat-card__top">
            <span className="stat-card__label">Мои задачи</span>
          </div>
          <p className="stat-card__value">{loading ? '—' : myTasks.length}</p>
          <p className="stat-card__hint">Назначены вам</p>
        </article>
        <article className="stat-card">
          <div className="stat-card__top">
            <span className="stat-card__label">Просрочено</span>
          </div>
          <p className="stat-card__value">{loading ? '—' : overdue.length}</p>
          <p className="stat-card__hint">Требуют внимания</p>
        </article>
      </section>

      <section className="surface-grid">
        <article className="panel">
          <div className="panel__header">
            <h2>Ближайшие дедлайны</h2>
            <span className="panel__meta">{tasks.length} задач</span>
          </div>
          {loading ? (
            <p className="panel__description">Загрузка…</p>
          ) : (
            <ul className="check-list">
              {tasks
                .filter((task) => task.due_date && task.status !== 'done')
                .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
                .slice(0, 5)
                .map((task) => (
                  <li key={task.id}>
                    <span className="check-list__icon"><Icon name="clock" size={15} /></span>
                    <span>
                      <strong>{task.title}</strong>
                      <br />
                      <small>{formatDate(task.due_date)} · {task.task_key}</small>
                    </span>
                  </li>
                ))}
              {tasks.filter((task) => task.due_date && task.status !== 'done').length === 0 && (
                <li>Ближайших дедлайнов нет.</li>
              )}
            </ul>
          )}
        </article>

        <article className="panel panel--accent">
          <div className="panel__header">
            <h2>Рабочее пространство подключено</h2>
          </div>
          <p>
            Проекты и задачи читаются и изменяются через Neon Data API с соблюдением RLS. Создавайте
            проекты и ведите доску на странице «Проекты».
          </p>
          <div className="surface-card__footer">
            <span className="badge">Neon Data API</span>
            <span className="badge">RLS</span>
            <span className="badge">PostgreSQL</span>
          </div>
        </article>
      </section>
    </div>
  )
}
