import { PlaceholderPage } from '../components/ui/PlaceholderPage'

export function AdminUsersPage() {
  return (
    <PlaceholderPage
      description="Управление учётными записями NordFlow доступно только администратору."
      eyebrow="Администрирование"
      features={[
        'Список пользователей, ролей и статуса активности.',
        'Создание пользователя через защищённую Edge Function с service_role на сервере.',
        'Смена роли, почты и деактивация аккаунта.',
        'Сброс пароля без передачи секретных ключей в браузер.',
      ]}
      icon="users"
      note="Раздел будет подключён после создания схемы profiles, RLS-политик и Edge Function admin-create-user. Публичная регистрация в приложении отсутствует."
      title="Пользователи"
    />
  )
}
