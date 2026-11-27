import { Logo } from './Logo'

export function LoadingScreen({ label = 'Загрузка…' }: { label?: string }) {
  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <Logo />
      <span className="loading-screen__spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  )
}
