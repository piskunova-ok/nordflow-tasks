export type AuthUser = {
  id: string
  email: string
  name?: string | null
  image?: string | null
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

export function getUserDisplayName(user: AuthUser | null): string {
  if (!user) {
    return 'Пользователь NordFlow'
  }

  const fullName = readString(user.name)
  if (fullName) {
    return fullName
  }

  const email = readString(user.email)
  if (!email) {
    return 'Пользователь NordFlow'
  }

  const localPart = email.split('@')[0] ?? ''
  const words = localPart.replace(/[._-]+/g, ' ').trim().split(/\s+/)

  return words
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function getUserInitials(user: AuthUser | null): string {
  const name = getUserDisplayName(user)
  const parts = name.split(/\s+/).filter(Boolean)

  if (parts.length === 0) {
    return 'NF'
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }

  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase()
}
