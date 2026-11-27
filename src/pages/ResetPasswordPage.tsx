import { useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ConfigNotice } from '../components/ui/ConfigNotice'
import { Icon } from '../components/ui/Icon'
import { Logo } from '../components/ui/Logo'
import { authClient, authConfigError, isAuthConfigured } from '../lib/neon-auth'
import { mapAuthError } from '../lib/auth-errors'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const urlError = searchParams.get('error')

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const tokenError = useMemo(() => {
    if (urlError) {
      return 'Ссылка для сброса пароля недействительна или устарела. Запросите новую ссылку.'
    }
    if (!token) {
      return 'Отсутствует токен сброса пароля. Откройте ссылку из письма или запросите новую.'
    }
    return null
  }, [token, urlError])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isAuthConfigured || !authClient || tokenError) return

    if (password.length < 8) {
      setError('Пароль должен содержать не менее 8 символов.')
      return
    }
    if (password !== confirm) {
      setError('Пароли не совпадают.')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      const client = authClient as unknown as {
        resetPassword: (args: {
          newPassword: string
          token: string
        }) => Promise<{ error?: { message?: string } | null }>
      }
      const result = await client.resetPassword({ newPassword: password, token })

      if (result.error) {
        setError(mapAuthError(result.error.message ?? 'Reset failed'))
        return
      }

      setDone(true)
    } catch {
      setError('Не удалось сменить пароль. Запросите новую ссылку для сброса.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <aside className="login-aside">
        <div className="login-aside__top">
          <Logo inverse />
          <p className="login-aside__eyebrow">Безопасность</p>
          <h1>Новый пароль</h1>
          <p className="login-aside__lead">
            Установите новый пароль для входа в NordFlow Tasks. Используйте надёжный пароль.
          </p>
        </div>
      </aside>

      <main className="login-main">
        <div className="login-mobile-brand">
          <Logo />
        </div>

        <div className="login-card">
          <div className="login-card__heading">
            <span className="badge badge--soft">Сброс пароля</span>
            <h2>Установка пароля</h2>
            <p>Введите новый пароль дважды.</p>
          </div>

          {!isAuthConfigured && <ConfigNotice error={authConfigError} />}

          {(error || tokenError) && (
            <div className="form-alert" role="alert">
              <Icon name="lock" size={18} />
              <span>{error ?? tokenError}</span>
            </div>
          )}

          {done ? (
            <div className="form-alert" role="status">
              <Icon name="check" size={18} />
              <span>
                Пароль обновлён. Теперь можно <Link to="/login">войти в систему</Link>.
              </span>
            </div>
          ) : (
            <form className="login-form" onSubmit={handleSubmit}>
              <label className="field" htmlFor="password">
                <span className="field__label">Новый пароль</span>
                <span className="input-with-action">
                  <input
                    autoComplete="new-password"
                    className="input"
                    disabled={!isAuthConfigured || Boolean(tokenError)}
                    id="password"
                    minLength={8}
                    name="password"
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Минимум 8 символов"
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

              <label className="field" htmlFor="confirm">
                <span className="field__label">Повторите пароль</span>
                <input
                  autoComplete="new-password"
                  className="input"
                  disabled={!isAuthConfigured || Boolean(tokenError)}
                  id="confirm"
                  minLength={8}
                  name="confirm"
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder="Повторите пароль"
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={confirm}
                />
              </label>

              <button
                className="button button--primary button--block"
                disabled={!isAuthConfigured || submitting || Boolean(tokenError)}
                type="submit"
              >
                {submitting ? 'Сохраняем…' : 'Сохранить пароль'}
              </button>
            </form>
          )}

          <p className="login-card__note">
            <Link to="/forgot-password">Запросить новую ссылку</Link>
          </p>
        </div>
      </main>
    </div>
  )
}
