import { createClient } from '@neondatabase/neon-js'
import { BetterAuthVanillaAdapter } from '@neondatabase/neon-js/auth/vanilla/adapters'

const authUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim() ?? ''

function deriveDataApiUrl(value: string): string {
  const url = new URL(value)
  const labels = url.hostname.split('.')
  const index = labels.indexOf('neonauth')

  if (index < 0) {
    throw new Error('Не удалось определить Data API URL из VITE_NEON_AUTH_URL.')
  }

  labels[index] = 'apirest'
  const basePath = url.pathname.replace(/\/auth\/?$/, '')
  const port = url.port ? `:${url.port}` : ''

  return `${url.protocol}//${labels.join('.')}${port}${basePath}/rest/v1`
}

function createDataClient() {
  if (!authUrl) {
    return null
  }

  try {
    return createClient({
      auth: { url: authUrl, adapter: BetterAuthVanillaAdapter() },
      dataApi: { url: deriveDataApiUrl(authUrl) },
    })
  } catch {
    return null
  }
}

export const dataClient = createDataClient()
export const isDataConfigured = dataClient !== null
export const dataConfigError = isDataConfigured
  ? null
  : 'Не удалось подключить Neon Data API. Проверьте VITE_NEON_AUTH_URL в .env.local.'
