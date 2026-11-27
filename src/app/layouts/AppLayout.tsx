import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../providers/AuthProvider'
import { Header } from '../../components/layout/Header'
import { Sidebar } from '../../components/layout/Sidebar'

const pageMeta: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Обзор', subtitle: 'Рабочее пространство' },
  '/tasks': { title: 'Мои задачи', subtitle: 'Рабочее пространство' },
  '/projects': { title: 'Проекты', subtitle: 'Рабочее пространство' },
  '/team': { title: 'Команда', subtitle: 'Рабочее пространство' },
  '/notifications': { title: 'Уведомления', subtitle: 'Аккаунт' },
  '/profile': { title: 'Профиль', subtitle: 'Аккаунт' },
  '/admin/users': { title: 'Пользователи', subtitle: 'Администрирование' },
}

export function AppLayout() {
  const { user, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const meta = pageMeta[location.pathname] ?? {
    title: 'NordFlow Tasks',
    subtitle: 'Рабочее пространство',
  }

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!mobileOpen) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
      }
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [mobileOpen])

  const handleSignOut = async () => {
    setSigningOut(true)

    try {
      await signOut()
      navigate('/login', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        onClose={() => setMobileOpen(false)}
        onSignOut={handleSignOut}
        open={mobileOpen}
        signingOut={signingOut}
        user={user}
      />

      {mobileOpen && (
        <button
          aria-label="Закрыть меню"
          className="sidebar-overlay"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}

      <div className="app-main">
        <Header
          onMenuClick={() => setMobileOpen(true)}
          subtitle={meta.subtitle}
          title={meta.title}
          user={user}
        />
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
