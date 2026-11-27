import { Icon } from './Icon'
import { PageHeader } from './PageHeader'
import type { IconName } from '../../types/navigation'

type PlaceholderPageProps = {
  eyebrow: string
  title: string
  description: string
  icon: IconName
  features: string[]
  note?: string
}

export function PlaceholderPage({
  eyebrow,
  title,
  description,
  icon,
  features,
  note,
}: PlaceholderPageProps) {
  return (
    <>
      <PageHeader description={description} eyebrow={eyebrow} title={title} />

      <section className="placeholder-panel">
        <div className="placeholder-panel__icon">
          <Icon name={icon} size={26} />
        </div>
        <div className="placeholder-panel__copy">
          <span className="badge badge--soft">В разработке</span>
          <h2>Раздел готовится к подключению данных</h2>
          <p>
            {note ??
              'Интерфейс и логика будут добавлены на следующем этапе вместе со схемой базы данных и правилами доступа.'}
          </p>
        </div>
      </section>

      <section className="panel">
        <div className="panel__header">
          <h2>Что появится здесь</h2>
          <span className="panel__meta">План раздела</span>
        </div>
        <ol className="feature-list">
          {features.map((feature, index) => (
            <li key={feature}>
              <span className="feature-list__index">{String(index + 1).padStart(2, '0')}</span>
              <span>{feature}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
