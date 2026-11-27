import { PlaceholderPage } from '../components/ui/PlaceholderPage'

export function NotificationsPage() {
  return (
    <PlaceholderPage
      description="Внутренние уведомления по задачам и дедлайнам."
      eyebrow="Аккаунт"
      features={[
        'Уведомления о назначении, смене срока или статуса, комментарии и приближающемся дедлайне.',
        'Отметка прочитанных уведомлений и переход к задаче или проекту.',
        'Единый источник уведомлений — триггеры БД, без клиентской вставки.',
      ]}
      icon="bell"
      note="Внешние каналы (email/Telegram) в MVP не реализуются."
      title="Уведомления"
    />
  )
}
