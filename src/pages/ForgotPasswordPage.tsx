import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ConfigNotice } from '../components/ui/ConfigNotice'
import { Icon } from '../components/ui/Icon'
import { Logo } from '../components/ui/Logo'
import { authClient, authConfigError, isAuthConfigured } from '../lib/neon-auth'
import { mapAuthError } from '../lib/auth-errors'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isAuthConfigured || !authClient) return

    setError(null)
    setSubmitting(true)
    try {
      const redirectTo = `${window.location.origin}/reset-password`
      const client = authClient as unknown as {
        requestPasswordReset: (args: {
          email: string
          redirectTo: string
        }) => Promise<{ error?: { message?: string } | null }>
      }
      const result = await client.requestPasswordReset({
        email: email.trim(),
        redirectTo,
      })

      if (result.error) {
        setError(mapAuthError(result.error.message ?? 'Request failed'))
        return
      }

      setSent(true)
    } catch {
      setError('Не удалось отправить письмо. Проверьте настройки Neon Auth и почтового провайдера.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <aside className="login-aside">
        <div className="login-aside__top">
          <Logo inverse />
          <p className="login-aside__eyebrow">Восстановление доступа</p>
          <h1>Сброс пароля</h1>
          <p className="login-aside__lead">
            Мы отправим ссылку для установки нового пароля на указанную почту, если она зарегистрирована в Neon Auth.
          </p>
        </div>
      </aside>

      <main className="login-main">
        <div className="login-mobile-brand">
          <Logo />
        </div>

        <div className="login-card">
          <div className="login-card__heading">
            <span className="badge badge--soft">Пароль</span>
            <h2>Забыли пароль?</h2>
            <p>Укажите рабочую почту. Для отправки письма в Neon должен быть настроен email-провайдер.</p>
          </div>

          {!isAuthConfigured && <ConfigNotice error={authConfigError} />}

          {error && (
            <div className="form-alert" role="alert">
              <Icon name="lock" size={18} />
              <span>{error}</span>
            </div>
          )}

          {sent ? (
            <div className="form-alert" role="status">
              <Icon name="check" size={18} />
              <span>
                Если аккаунт с такой почтой существует, ссылка для сброса пароля отправлена. Проверьте папку «Входящие» и «Спам».
              </span>
            </div>
          ) : (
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

              <button
                className="button button--primary button--block"
                disabled={!isAuthConfigured || submitting}
                type="submit"
              >
                {submitting ? 'Отправляем…' : 'Отправить ссылку'}
              </button>
            </form>
          )}

          <p className="login-card__note">
            <Link to="/login">Вернуться ко входу</Link>
          </p>
        </div>
      </main>
    </div>
  )
}
