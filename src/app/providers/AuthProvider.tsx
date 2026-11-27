import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { mapAuthError } from '../../lib/auth-errors'
import { authClient } from '../../lib/neon-auth'
import type { AuthUser } from '../../lib/user'

type SignInResult = {
  error: string | null
}

type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<SignInResult>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function toAuthUser(value: unknown): AuthUser | null {
  if (!value || typeof value !== 'object') {
    return null
  }

  const record = value as Record<string, unknown>
  const id = typeof record.id === 'string' ? record.id : ''
  const email = typeof record.email === 'string' ? record.email : ''

  if (!id || !email) {
    return null
  }

  return {
    id,
    email,
    name: typeof record.name === 'string' ? record.name : null,
    image: typeof record.image === 'string' ? record.image : null,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!authClient) {
      setLoading(false)
      return
    }

    let isMounted = true

    authClient
      .getSession()
      .then((result) => {
        if (!isMounted) {
          return
        }

        setUser(toAuthUser(result.data?.user))
        setLoading(false)
      })
      .catch(() => {
        if (isMounted) {
          setUser(null)
          setLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<SignInResult> => {
    if (!authClient) {
      return { error: 'Neon Auth не настроен. Добавьте переменные окружения в .env.local.' }
    }

    const result = await authClient.signIn.email({
      email: email.trim(),
      password,
    })

    if (result.error) {
      return { error: mapAuthError(result.error.message ?? 'Sign in failed') }
    }

    const sessionResult = await authClient.getSession()
    setUser(toAuthUser(sessionResult.data?.user))

    return { error: null }
  }, [])

  const signOut = useCallback(async () => {
    if (authClient) {
      await authClient.signOut()
    }

    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, signIn, signOut }),
    [user, loading, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider.')
  }

  return context
}
