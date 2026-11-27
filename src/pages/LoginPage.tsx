import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ConfigNotice } from '../components/ui/ConfigNotice'
import { Icon } from '../components/ui/Icon'
import { Logo } from '../components/ui/Logo'
import { authConfigError, isAuthConfigured } from '../lib/neon-auth'
import { useAuth } from '../app/providers/AuthProvider'

type LoginLocationState = {
  from?: string
}

const benefits = [
  'Проекты, задачи и сроки собраны в одном рабочем пространстве',
  'Понятные роли: администратор, руководитель проекта и сотрудник',
  'Доступ с компьютера, планшета и смартфона',
]

export function LoginPage() {
  const { user, signIn } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const redirectTo = (location.state as LoginLocationState | null)?.from ?? '/'

  if (user) {
    return <Navigate replace to={redirectTo} />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!isAuthConfigured) {
      return
    }

    setError(null)
    setSubmitting(true)

    try {
      const result = await signIn(email, password)

      if (result.error) {
        setError(result.error)
        return
      }

      navigate(redirectTo, { replace: true })
    } catch {
      setError('Не удалось выполнить вход. Проверьте подключение и попробуйте ещё раз.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <aside className="login-aside">
        <div className="login-aside__top">
          <Logo inverse />
          <p className="login-aside__eyebrow">Внутренний трекер задач</p>
          <h1>Рабочее пространство команды NordFlow</h1>
          <p className="login-aside__lead">
            Проекты, задачи, сроки и обсуждения — в одном спокойном и понятном интерфейсе.
          </p>
        </div>

        <ul className="login-benefits">
          {benefits.map((benefit) => (
            <li key={benefit}>
              <span className="login-benefits__icon">
                <Icon name="check" size={16} />
              </span>
              <span>{benefit}</span>
            </li>
          ))}
        </ul>

        <p className="login-aside__footer">NordFlow · цифровые продукты и автоматизация</p>
      </aside>

      <main className="login-main">
        <div className="login-mobile-brand">
          <Logo />
        </div>

        <div className="login-card">
          <div className="login-card__heading">
            <span className="badge badge--soft">Вход в систему</span>
            <h2>С возвращением</h2>
            <p>Используйте рабочую почту, которую выдал администратор NordFlow.</p>
          </div>

          {!isAuthConfigured && <ConfigNotice error={authConfigError} />}

          {error && (
            <div className="form-alert" role="alert">
              <Icon name="lock" size={18} />
              <span>{error}</span>
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit}>
            <label className="field" htmlFor="email">
              <span className="field__label">Электронная почта</span>
              <input
                autoComplete="email"
                autoFocus
                className="input"
                disabled={!isAuthConfigured}
                id="email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@nordflow.ru"
                required
                type="email"
                value={email}
              />
            </label>

            <label className="field" htmlFor="password">
              <span className="field__label">Пароль</span>
              <span className="input-with-action">
                <input
                  autoComplete="current-password"
                  className="input"
                  disabled={!isAuthConfigured}
                  id="password"
                  minLength={6}
                  name="password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Введите пароль"
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                />
                <button
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  aria-pressed={showPassword}
                  className="input-action"
                  onClick={() => setShowPassword((value) => !value)}
                  tabIndex={-1}
                  type="button"
                >
                  <Icon name={showPassword ? 'eye-off' : 'eye'} size={19} />
                </button>
              </span>
            </label>

            <button
              className="button button--primary button--block"
              disabled={!isAuthConfigured || submitting}
              type="submit"
            >
              {submitting ? 'Входим…' : 'Войти'}
            </button>
          </form>

          <p className="login-card__note">
            <Link to="/forgot-password">Забыли пароль?</Link>
          </p>

          <p className="login-card__note">
            Самостоятельная регистрация отключена. Доступ и пароль выдаёт администратор.
          </p>
        </div>

        <p className="login-footer">© 2026 NordFlow. Внутренний продукт.</p>
      </main>
    </div>
  )
}
