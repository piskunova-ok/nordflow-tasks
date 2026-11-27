import { BetterAuthVanillaAdapter } from '@neondatabase/neon-js/auth/vanilla/adapters'
import { createAuthClient } from '@neondatabase/neon-js/auth'

const neonAuthUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim() ?? ''

function resolveConfigError(): string | null {
  if (!neonAuthUrl) {
    return 'Не задан VITE_NEON_AUTH_URL. Создайте файл .env.local на основе .env.example.'
  }

  try {
    const parsedUrl = new URL(neonAuthUrl)
    const isLocal =
      parsedUrl.protocol === 'http:' &&
      (parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1')

    if (parsedUrl.protocol !== 'https:' && !isLocal) {
      return 'VITE_NEON_AUTH_URL должен использовать HTTPS. Для локальной разработки допускается localhost.'
    }

    if (!parsedUrl.pathname.includes('/neondb/auth')) {
      return 'VITE_NEON_AUTH_URL должен указывать на endpoint Neon Auth вида .../neondb/auth.'
    }
  } catch {
    return 'VITE_NEON_AUTH_URL имеет неверный формат. Укажите полный URL Neon Auth.'
  }

  return null
}

let client: ReturnType<typeof createAuthClient> | null = null
let configError = resolveConfigError()

if (!configError) {
  try {
    client = createAuthClient(neonAuthUrl, { adapter: BetterAuthVanillaAdapter() })
  } catch {
    configError = 'Не удалось инициализировать клиент Neon Auth. Проверьте значения в .env.local.'
  }
}

export const authClient = client
export const isAuthConfigured = client !== null
export const authConfigError = configError
