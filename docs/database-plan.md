# NordFlow Tasks — план базы данных

Документ фиксирует согласованную схему перед этапом миграций. SQL на этапе 2 не создавался.

## Таблицы

| Таблица | Назначение | Ключевые поля |
|---|---|---|
| `profiles` | Профиль пользователя, глобальная роль, настройки | `id` → `auth.users`, `email`, `full_name`, `position`, `avatar_url`, `role`, `is_active`, `theme` |
| `projects` | Проект и его руководитель | `id`, `name`, `description`, `status`, `manager_id`, `start_date`, `due_date`, `allow_member_task_creation`, `created_by` |
| `project_members` | Участники проекта | `project_id`, `user_id`, `added_by`, `created_at`; PK `(project_id, user_id)` |
| `tasks` | Задачи проекта | `id`, `number`, `task_key`, `project_id`, `title`, `description`, `status`, `priority`, `assignee_id`, `created_by`, `due_date`, `tags`, `completed_at` |
| `comments` | Комментарии к задачам | `id`, `task_id`, `author_id`, `body`, `edited_at` |
| `notifications` | Внутренние уведомления | `id`, `user_id`, `type`, `task_id`, `project_id`, `actor_id`, `payload`, `is_read` |
| `task_history` | История изменений задачи | `id`, `task_id`, `changed_by`, `event`, `field_name`, `old_value`, `new_value` |
| `task_attachments` | Опционально: ссылки и файлы | `id`, `task_id`, `uploaded_by`, `kind`, `url`, `storage_path`, `file_name` |

## Перечисления

- `app_role`: `admin`, `manager`, `employee`.
- `project_status`: `planned`, `active`, `paused`, `completed`, `archived`.
- `task_status`: `backlog`, `planned`, `in_progress`, `review`, `done`.
- `task_priority`: `low`, `medium`, `high`, `critical`.
- `notification_type`: `task_assigned`, `task_due_changed`, `task_status_changed`, `task_comment`, `deadline_soon`, `task_overdue`.
- `history_event`: `created`, `updated`.

## Правила безопасности

1. **RLS включён на всех публичных таблицах.** Клиентские запросы не получают строки вне доступных проектов.
2. **Закрытая схема для SECURITY DEFINER.** Функции-помощники размещаются в отдельной схеме, недоступной для прямого вызова клиентом. Используется безопасный `search_path` и квалифицированные имена объектов.
3. **Проверка активности.** Помощники доступа проверяют `profiles.is_active`; деактивированный пользователь теряет доступ даже при действующем JWT.
4. **Защита служебных полей.** RLS работает на уровне строк, поэтому `profiles.role`, `email`, `is_active` и поля задачи `project_id`, `assignee_id`, `created_by`, `number` защищаются триггерами от прямых UPDATE.
5. **Роли проекта.** Руководитель определяется через `projects.manager_id`; глобальная роль `manager` не даёт доступа ко всем проектам.
6. **Статусы.** Сотрудник может переводить собственную задачу в любой предусмотренный статус, включая `done`. Остальные поля задачи ему недоступны.
7. **Уведомления.** Вставка уведомлений — только триггерами и RPC; клиентской INSERT-политики нет.
8. **Создание пользователей.** Только через защищённую Edge Function, которая проверяет JWT администратора и использует service_role исключительно на сервере.
9. **Ключи.** В браузере используется только publishable key. Secret/service_role не попадают в React-код, `.env.local` с секретами не коммитится.
10. **Демо-данные.** Отдельный Supabase-проект, фиксированные UUID, идемпотентный seed, без `TRUNCATE` и удаления чужих строк.

## Следующий этап

- SQL-миграции схемы, индексов и ограничений.
- RLS-политики и функции в закрытой схеме.
- Триггеры истории, уведомлений и защиты полей.
- Edge Function `admin-create-user`.
- Первый администратор и демонстрационные данные.
