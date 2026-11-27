type ConfigNoticeProps = {
  error?: string | null
}

export function ConfigNotice({ error }: ConfigNoticeProps) {
  return (
    <div className="config-notice" role="status">
      <div className="config-notice__icon" aria-hidden="true">
        !
      </div>
      <div>
        <strong>Подключение Neon Auth не настроено.</strong>
        <p>
          {error ??
            'Создайте файл .env.local, добавьте URL Neon Auth, затем перезапустите dev-сервер.'}
        </p>
        <p className="config-notice__hint">
          Нужна переменная <code>VITE_NEON_AUTH_URL</code>. После изменения перезапустите dev-сервер.
        </p>
      </div>
    </div>
  )
}
