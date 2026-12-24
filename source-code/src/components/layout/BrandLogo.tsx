import { cn } from '../../utils/cn'

/**
 * The Healtheon brand lockup — the spa mark in a lavender→periwinkle tile with
 * the slowly spinning dashed ring, plus the "HealtheonAI / Workspace" wordmark.
 * Same shape and wordmark as before, recoloured to the royal-blue theme
 * (the wordmark keeps its own Manrope face via `font-brand`).
 */
export function BrandLogo({ subtitle = 'Workspace', className }: { subtitle?: string | null; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className="relative w-11 h-11 rounded-2xl bg-gradient-to-br from-[#e4e8fd] to-[#c7ceea] flex items-center justify-center shadow-inner shrink-0">
        <span className="material-symbols-outlined ms-fill text-[#3346d3]" aria-hidden="true">spa</span>
        <span
          className="absolute -inset-1 rounded-2xl border border-[#3346d3]/30 spin-slow"
          style={{ borderStyle: 'dashed' }}
        />
      </div>
      <div className="leading-tight">
        <p className="font-brand text-[15px] font-extrabold tracking-tight text-slate-800">
          Healtheon<span className="text-[#3346d3]">AI</span>
        </p>
        {subtitle && (
          <p className="font-brand text-[10px] font-semibold uppercase tracking-[0.18em] text-secondary">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * The client's own brand first (their logo, or their initials, and organization name from Configuration),
 * with a small "Powered by HealtheonAI" line under it.
 */
export function ClientBrand({ name, logo, className, size = 'md' }: { name: string; logo?: string; className?: string; size?: 'md' | 'lg' }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'H'
  const lg = size === 'lg'
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      {logo
        ? <img src={logo} alt={`${name} logo`} className={cn('shrink-0 rounded-xl object-contain', lg ? 'h-12 w-12' : 'h-11 w-11')} />
        : <div className={cn('grid shrink-0 place-items-center rounded-xl bg-[#3346d3] font-brand font-extrabold text-white', lg ? 'h-12 w-12 text-[17px]' : 'h-11 w-11 text-[15px]')} aria-hidden="true">{initials}</div>}
      <div className="min-w-0 leading-tight">
        <p className={cn('font-brand font-extrabold tracking-tight text-slate-800', lg ? 'text-[17px]' : 'line-clamp-2 text-[14px]')}>{name}</p>
      </div>
    </div>
  )
}

/** "Powered by HealtheonAI": shown once, in the footer of the sidebar and the sign-in page. */
export function PoweredBy({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-center gap-1 whitespace-nowrap font-brand text-[11px] font-semibold text-slate-400', className)}>
      Powered by
      <span className="material-symbols-outlined ms-fill text-[13px] text-[#3346d3]" aria-hidden="true">spa</span>
      <span className="text-slate-600">Healtheon<span className="text-[#3346d3]">AI</span></span>
    </p>
  )
}
