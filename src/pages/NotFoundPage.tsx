import { Link } from 'react-router-dom'
import { Logo } from '../components/ui/Logo'

export function NotFoundPage() {
  return (
    <div className="not-found">
      <Logo />
      <p className="not-found__code">404</p>
      <h1>Страница не найдена</h1>
      <p>Возможно, адрес изменился или раздел ещё не подключён.</p>
      <Link className="button button--primary" to="/">
        Вернуться на главную
      </Link>
    </div>
  )
}
