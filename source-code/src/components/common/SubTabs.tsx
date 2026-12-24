/**
 * Sub-tabs for splitting a landing page into views so it fits on one screen.
 * Underline style in the theme's royal blue.
 *
 *   const [tab, setTab] = useState<'queue' | 'insights'>('queue')
 *   <SubTabs tabs={[{ id: 'queue', label: 'Queue', count: 12 }, …]} value={tab} onChange={setTab} />
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils/cn'

export interface SubTab<T extends string> {
  id: T
  label: ReactNode
  count?: number
}

export function SubTabs<T extends string>({
  tabs, value, onChange, right, className,
}: { tabs: SubTab<T>[]; value: T; onChange: (v: T) => void; right?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-end justify-between gap-3 border-b border-[#e6e8f0]', className)}>
      <div role="tablist" className="-mb-px flex gap-6 overflow-x-auto no-scrollbar">
        {tabs.map((t) => {
          const active = t.id === value
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.id)}
              className={cn(
                'flex items-center gap-2 whitespace-nowrap border-b-2 pb-2.5 pt-1 text-[13px] transition-colors',
                active ? 'border-[#3346d3] font-medium text-[#3346d3]' : 'border-transparent text-slate-500 hover:text-slate-800',
              )}
            >
              {t.label}
              {t.count !== undefined && (
                <span className={cn('rounded-full px-1.5 py-px text-[10.5px] font-medium', active ? 'bg-[#eef0fd] text-[#3346d3]' : 'bg-slate-100 text-slate-500')}>
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {right && <div className="pb-2">{right}</div>}
    </div>
  )
}
