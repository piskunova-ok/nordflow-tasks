# NordFlow Tasks

Внутренний трекер проектов и задач NordFlow. Учебный MVP: React + TypeScript, реальная авторизация Neon Auth, данные через Neon Data API с PostgreSQL/RLS.

## Стек

- React 19
- TypeScript
- Vite
- React Router
- `@neondatabase/neon-js`
- CSS с переменными

## Запуск

Требуется Node.js 20.19+.

```bash
npm install
npm run dev
```

Приложение откроется на `http://localhost:5173`.

## Подключение Neon Auth

1. В Neon Console откройте проект `nordflow-tasks` → **Auth** → **Configuration**.
2. Скопируйте **Auth Base URL**.
3. Создайте `.env.local` на основе `.env.example`:

```env
VITE_NEON_AUTH_URL=https://<endpoint>.neonauth.<region>.aws.neon.tech/neondb/auth
```

4. Перезапустите dev-сервер.

Файл `.env.local` не коммитится. Секреты/ключи с правами записи в БД в клиентский код не добавляются.

Без переменной окружения приложение не падает: страница входа показывает понятное сообщение о необходимости настройки.

## База данных

Актуальные миграции находятся в `neon/migrations/`, демонстрационный seed — в `neon/seed/001_demo_seed.sql`. Старые SQL-файлы в `supabase/` оставлены только как референс. RLS включён на всех пользовательских таблицах; данные читаются и изменяются через Neon Data API под авторизованной сессией Neon Auth.

## Скрипты

| Команда | Назначение |
|---|---|
| `npm run dev` | Локальный сервер Vite |
| `npm run typecheck` | Проверка TypeScript |
| `npm run build` | TypeScript + production-сборка |
| `npm run preview` | Предпросмотр production-сборки |

## Структура

```text
src/
  app/          маршруты, провайдеры, макеты, guard
  components/   переиспользуемые UI- и layout-компоненты
  pages/        страницы и явные заглушки разделов
  lib/          Neon Auth/Data API-клиенты и утилиты
  styles/       токены и общие стили
  types/        общие типы
docs/
  database-plan.md
```

## Текущий объём

- Реальная авторизация Neon Auth (email/password), восстановление пароля, без фиктивной сессии.
- Проекты, задачи, Kanban, «Мои задачи», комментарии, метрики обзора.
- Все операции идут через Neon Data API с соблюдением RLS.
- Миграции и безопасный повторно запускаемый seed для демонстрации.

## Деплой

Для Vercel задайте переменную окружения `VITE_NEON_AUTH_URL` (значение из `.env.example`). Данные остаются в Neon; серверных секретов в клиентском бандле нет. Домен деплоя также нужно добавить в Neon Auth → Configuration → Trusted Origins, иначе вход будет отклонён (`403`). Дополнительно см. `CASE_REPORT.md`.
