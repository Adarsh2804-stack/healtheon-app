/**
 * HealtheonLogo — the Healtheon brand lockup: a teal EKG-pulse mark + the
 * "Healtheon" wordmark (Space Grotesk, matching the Login page) + an optional
 * module sub-label ("Coding"). No external assets.
 */
import { cn } from '../../utils/cn'

interface HealtheonLogoProps {
  /** Show the "Coding" module sub-label under the wordmark. */
  withModule?: boolean
  className?: string
}

export function HealtheonLogo({ withModule = false, className }: HealtheonLogoProps) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-to-br from-mint to-sky text-primary-dark shrink-0 ai-glow">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20C7 16 4 12.5 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3.5-3 7-8 11Z" />
        </svg>
      </div>
      <div className="min-w-0">
        <p className="leading-none tracking-tight text-foreground" style={{ fontFamily: "'Manrope', var(--font-display)", fontWeight: 800, fontSize: 17 }}>
          Healtheon<span className="text-primary">AI</span>
        </p>
        {withModule && <p className="text-[11px] text-secondary leading-snug mt-0.5">Coding workspace</p>}
      </div>
    </div>
  )
}
