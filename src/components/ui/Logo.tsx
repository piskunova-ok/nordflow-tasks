import { useId } from 'react'

type LogoProps = {
  inverse?: boolean
  compact?: boolean
}

export function Logo({ inverse = false, compact = false }: LogoProps) {
  const gradientId = useId().replace(/:/g, '')

  return (
    <span className={`logo${inverse ? ' logo--inverse' : ''}`}>
      <svg
        aria-hidden="true"
        className="logo__mark"
        fill="none"
        height="38"
        viewBox="0 0 48 48"
        width="38"
      >
        <defs>
          <linearGradient id={gradientId} x1="6" x2="42" y1="6" y2="42">
            <stop stopColor="#6366F1" />
            <stop offset="1" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <rect fill={`url(#${gradientId})`} height="48" rx="13" width="48" />
        <path d="M14 33V15H19.5L28.5 27.5V15H34V33H28.5L19.5 20.5V33H14Z" fill="white" />
      </svg>
      {!compact && (
        <span className="logo__text">
          <span className="logo__name">NordFlow</span>
          <span className="logo__product">Tasks</span>
        </span>
      )}
    </span>
  )
}
