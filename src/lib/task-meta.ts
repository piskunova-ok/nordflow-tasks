import type { ProjectStatus, TaskPriority, TaskStatus } from './data-api'

export const taskStatuses: TaskStatus[] = ['backlog', 'planned', 'in_progress', 'review', 'done']

export const taskStatusLabels: Record<TaskStatus, string> = {
  backlog: 'Очередь',
  planned: 'Запланировано',
  in_progress: 'В работе',
  review: 'Проверка',
  done: 'Готово',
}

export const taskPriorityLabels: Record<TaskPriority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  critical: 'Критичный',
}

export const projectStatusLabels: Record<ProjectStatus, string> = {
  planned: 'Запланирован',
  active: 'Активный',
  paused: 'Пауза',
  completed: 'Завершён',
  archived: 'Архив',
}

export function formatDate(value: string | null): string {
  if (!value) {
    return '—'
  }

  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function isOverdue(value: string | null): boolean {
  if (!value) {
    return false
  }
  return new Date(`${value}T23:59:59`).getTime() < Date.now()
}
