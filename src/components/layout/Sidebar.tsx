import { NavLink } from 'react-router-dom'
import { getUserDisplayName, getUserInitials, type AuthUser } from '../../lib/user'
import type { NavGroup } from '../../types/navigation'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'

const navigation: NavGroup[] = [
  {
    label: 'Рабочее пространство',
    items: [
      { to: '/', label: 'Обзор', icon: 'dashboard', end: true },
      { to: '/tasks', label: 'Мои задачи', icon: 'tasks' },
      { to: '/projects', label: 'Проекты', icon: 'projects' },
      { to: '/team', label: 'Команда', icon: 'team' },
    ],
  },
  {
    label: 'Аккаунт',
    items: [
      { to: '/notifications', label: 'Уведомления', icon: 'bell' },
      { to: '/profile', label: 'Профиль', icon: 'user' },
    ],
  },
  {
    label: 'Администрирование',
    items: [{ to: '/admin/users', label: 'Пользователи', icon: 'users' }],
  },
]

type SidebarProps = {
  open: boolean
  onClose: () => void
  user: AuthUser | null
  onSignOut: () => void
  signingOut: boolean
}

export function Sidebar({ open, onClose, user, onSignOut, signingOut }: SidebarProps) {
  const displayName = getUserDisplayName(user)
  const initials = getUserInitials(user)

  return (
    <aside className={`sidebar${open ? ' sidebar--open' : ''}`} id="app-sidebar">
      <div className="sidebar__brand">
        <NavLink aria-label="NordFlow Tasks — на главную" className="sidebar__brand-link" to="/">
          <Logo />
        </NavLink>
        <button
          aria-label="Закрыть меню"
          className="icon-button sidebar__close"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <nav aria-label="Основная навигация" className="sidebar__nav">
        {navigation.map((group) => (
          <div className="sidebar__group" key={group.label}>
            <p className="sidebar__group-label">{group.label}</p>
            <div className="sidebar__links">
              {group.items.map((item) => (
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
                  end={item.end}
                  key={item.to}
                  onClick={onClose}
                  to={item.to}
                >
                  <Icon className="nav-link__icon" name={item.icon} size={19} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar-user">
          <span className="avatar avatar--sm" aria-hidden="true">
            {initials}
          </span>
          <span className="sidebar-user__meta">
            <span className="sidebar-user__name">{displayName}</span>
            <span className="sidebar-user__email" title={user?.email ?? undefined}>
              {user?.email ?? 'Сессия не загружена'}
            </span>
          </span>
          <button
            aria-label="Выйти из аккаунта"
            className="icon-button icon-button--subtle"
            disabled={signingOut}
            onClick={onSignOut}
            title="Выйти из аккаунта"
            type="button"
          >
            <Icon name="logout" size={19} />
          </button>
        </div>
        <p className="sidebar__footnote">Внутренний продукт NordFlow</p>
      </div>
    </aside>
  )
}
