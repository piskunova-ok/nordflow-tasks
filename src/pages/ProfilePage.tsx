import { useAuth } from '../app/providers/AuthProvider'
import { PageHeader } from '../components/ui/PageHeader'
import { getUserDisplayName } from '../lib/user'

export function ProfilePage() {
  const { user } = useAuth()
  const displayName = getUserDisplayName(user)
  const email = user?.email ?? '—'

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Аккаунт"
        description="Данные текущей сессии Neon Auth. Расширение профиля появится после схемы БД."
        title="Профиль"
      />

      <section className="surface-grid">
        <article className="surface-card">
          <div className="surface-card__header">
            <span className="surface-card__eyebrow">Текущий пользователь</span>
            <h3>{displayName}</h3>
          </div>
          <p className="surface-card__text">
            <strong>Email:</strong> {email}
          </p>
          <div className="surface-card__footer">
            <span className="badge badge--soft">Сессия Neon Auth</span>
          </div>
        </article>

        <article className="surface-card">
          <div className="surface-card__header">
            <span className="surface-card__eyebrow">Следующие шаги</span>
            <h3>После схемы БД</h3>
          </div>
          <ul className="checklist">
            <li>Профиль с именем, должностью, аватаром, темой.</li>
            <li>Смена пароля через Neon Auth.</li>
            <li>Роли и права из таблицы `profiles` с RLS.</li>
          </ul>
        </article>
      </section>
    </div>
  )
}
