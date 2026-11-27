export function mapAuthError(message: string): string {
  const normalized = message.toLowerCase()

  if (
    normalized.includes('invalid email or password') ||
    normalized.includes('invalid credentials') ||
    normalized.includes('invalid login')
  ) {
    return 'Неверная почта или пароль.'
  }

  if (normalized.includes('email not verified') || normalized.includes('email not confirmed')) {
    return 'Почта не подтверждена. Обратитесь к администратору.'
  }

  if (normalized.includes('too many requests') || normalized.includes('rate limit')) {
    return 'Слишком много попыток входа. Попробуйте позже.'
  }

  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'Не удалось связаться с Neon Auth. Проверьте подключение и настройки проекта.'
  }

  if (normalized.includes('banned') || normalized.includes('disabled')) {
    return 'Аккаунт деактивирован. Обратитесь к администратору.'
  }

  return 'Не удалось войти. Попробуйте ещё раз.'
}
