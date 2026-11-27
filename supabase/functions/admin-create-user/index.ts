import { createClient } from 'jsr:@supabase/supabase-js@2'

type AppRole = 'admin' | 'manager' | 'employee'

type CreateUserBody = {
  email?: unknown
  password?: unknown
  fullName?: unknown
  position?: unknown
  role?: unknown
}

const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '*')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean)

function corsHeaders(origin: string | null): Record<string, string> {
  const allowOrigin = allowedOrigins.includes('*')
    ? '*'
    : origin && allowedOrigins.includes(origin)
      ? origin
      : 'null'

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  headers: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function isAppRole(value: string): value is AppRole {
  return value === 'admin' || value === 'manager' || value === 'employee'
}

Deno.serve(async (req) => {
  const headers = corsHeaders(req.headers.get('origin'))

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Метод не поддерживается.' }, 405, headers)
  }

  const authorization = req.headers.get('Authorization')

  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Требуется авторизация.' }, 401, headers)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Edge Function не настроена.' }, 500, headers)
  }

  let body: CreateUserBody

  try {
    body = (await req.json()) as CreateUserBody
  } catch {
    return jsonResponse({ error: 'Некорректный JSON.' }, 400, headers)
  }

  const email = readString(body.email).toLowerCase()
  const password = typeof body.password === 'string' ? body.password : ''
  const fullName = readString(body.fullName)
  const position = readString(body.position)
  const role = readString(body.role)

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return jsonResponse({ error: 'Укажите корректный email.' }, 400, headers)
  }

  if (password.length < 8 || password.length > 72) {
    return jsonResponse({ error: 'Пароль должен содержать от 8 до 72 символов.' }, 400, headers)
  }

  if (fullName.length < 1 || fullName.length > 120) {
    return jsonResponse({ error: 'Укажите имя и фамилию (до 120 символов).' }, 400, headers)
  }

  if (position.length > 120) {
    return jsonResponse({ error: 'Должность должна быть короче 120 символов.' }, 400, headers)
  }

  if (!isAppRole(role)) {
    return jsonResponse({ error: 'Некорректная роль.' }, 400, headers)
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await userClient.auth.getUser()

  if (userError || !userData.user) {
    return jsonResponse({ error: 'Сессия недействительна.' }, 401, headers)
  }

  const { data: profile, error: profileError } = await userClient
    .from('profiles')
    .select('role, is_active')
    .eq('id', userData.user.id)
    .maybeSingle()

  if (
    profileError ||
    !profile ||
    profile.role !== 'admin' ||
    profile.is_active !== true
  ) {
    return jsonResponse({ error: 'Недостаточно прав.' }, 403, headers)
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      position,
    },
  })

  if (createError || !created.user) {
    return jsonResponse(
      { error: createError?.message ?? 'Не удалось создать пользователя.' },
      400,
      headers,
    )
  }

  const { error: saveError } = await adminClient.from('profiles').upsert(
    {
      id: created.user.id,
      email,
      full_name: fullName,
      position: position || null,
      role,
      is_active: true,
    },
    { onConflict: 'id' },
  )

  if (saveError) {
    await adminClient.auth.admin.deleteUser(created.user.id)
    return jsonResponse({ error: 'Не удалось сохранить профиль пользователя.' }, 500, headers)
  }

  return jsonResponse(
    {
      user: {
        id: created.user.id,
        email: created.user.email,
        role,
      },
    },
    201,
    headers,
  )
})
