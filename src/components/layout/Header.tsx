import { getUserDisplayName, getUserInitials, type AuthUser } from '../../lib/user'
import { Icon } from '../ui/Icon'

type HeaderProps = {
  onMenuClick: () => void
  title: string
  subtitle: string
  user: AuthUser | null
}

export function Header({ onMenuClick, title, subtitle, user }: HeaderProps) {
  const displayName = getUserDisplayName(user)
  const initials = getUserInitials(user)

  return (
    <header className="app-header">
      <div className="app-header__left">
        <button
          aria-controls="app-sidebar"
          aria-label="Открыть меню"
          className="icon-button app-header__menu"
          onClick={onMenuClick}
          type="button"
        >
          <Icon name="menu" size={21} />
        </button>
        <div className="app-header__titles">
          <p className="app-header__subtitle">{subtitle}</p>
          <span className="app-header__title">{title}</span>
        </div>
      </div>

      <div className="app-header__right">
        <div className="header-user" title={user?.email ?? undefined}>
          <span className="avatar avatar--sm" aria-hidden="true">
            {initials}
          </span>
          <span className="header-user__meta">
            <span className="header-user__name">{displayName}</span>
            <span className="header-user__email">{user?.email ?? ''}</span>
          </span>
        </div>
      </div>
    </header>
  )
}
