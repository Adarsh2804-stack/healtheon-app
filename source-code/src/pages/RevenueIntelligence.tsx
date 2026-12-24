/* Revenue Intelligence: where the billed money is, what is stuck and what to do next.
   Every figure is worked out from the claims, remittances and denials the person can see, so nothing here is typed in.
   Read only: each insight opens the teammate that can act on it, or the RCM Pipeline when the role doesn't work there. */
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../utils/cn'
import { useMe } from '../admin/access'
import { Icon } from '../admin/ui'
import { DashCard, viewLink } from '../admin/pages/dashKit'
import type { ModuleId } from '../admin/data'
import { list as claimList, type ClaimRecord } from '../clara/claims'
import { contractRate, list as postList, type PostRecord } from '../remy/posting'
import { list as caseList } from '../victor/denials'

const BLUE = '#3346d3', MID = '#8f9bf0', LIGHT = '#a5aff5', GREY = '#c3c9dc', RED = '#c2410c'
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
const short = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 || n % 1000 === 0 ? 0 : 1)}k` : `$${Math.round(n)}`)
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0)

/** Where one claim's billed amount is now. The parts always add up to what was billed. */
interface Split { paid: number; patient: number; writeOff: number; payer: number; us: number; rejected: number }
function splitOf(c: ClaimRecord, p?: PostRecord): Split {
  const z: Split = { paid: 0, patient: 0, writeOff: 0, payer: 0, us: 0, rejected: 0 }
  if (c.status === 'rejected' || c.status === 'ch_rejected') return { ...z, rejected: c.total }
  if (c.status === 'ready' || c.status === 'approved') return { ...z, us: c.total }
  if (c.status === 'submitted' || !p || p.status === 'era_pending') return { ...z, payer: c.total }
  if (p.status === 'review') return { ...z, us: c.total }
  if (p.status === 'rejected' || !p.era) return { ...z, rejected: c.total }
  const paid = p.era.checkAmount
  const patient = sum(p.era.lines, (l) => sum(l.adj.filter((a) => a.group === 'PR'), (a) => a.amount))
  return { ...z, paid, patient, writeOff: Math.max(0, c.total - paid - patient) }
}
/** What the payer allowed below the contract rate. */
const underpaid = (p: PostRecord) => (p.era ? Math.max(0, sum(p.era.lines, (l) => l.billed * contractRate(p.payer) - l.allowed)) : 0)

interface Insight { key: string; icon: string; bad?: boolean; title: string; why: string; amount: number; to: string; open: string }

export default function RevenueIntelligence() {
  const { can } = useMe()
  const go = (to: string, m: ModuleId, name: string) => (can(m, 'view') ? { to, open: `Open ${name}` } : { to: '/pipeline', open: 'Open the RCM Pipeline' })

  const posts = new Map(postList().map((p) => [p.claimId, p]))
  const claims = claimList().map((c) => ({ c, p: posts.get(c.id), s: splitOf(c, posts.get(c.id)) }))
  const cases = caseList()
  const total = (k: keyof Split) => sum(claims, (x) => x.s[k])
  const billed = sum(claims, (x) => x.c.total)
  const paid = total('paid')
  const open = cases.filter((c) => c.status === 'review' || c.status === 'appealed')
  const risk = sum(open, (c) => c.amount)
  const winBack = sum(open, (c) => (c.amount * c.winChance) / 100)
  // open claims are expected to pay their contract rate
  const coming = sum(claims, ({ c, s, p }) => (s.payer || s.us ? p?.era?.checkAmount ?? c.total * contractRate(c.payer) : 0))
  const short835 = [...posts.values()].map((p) => ({ p, gap: underpaid(p) })).filter((x) => x.gap >= 1)
  const gap = sum(short835, (x) => x.gap)

  // denials by cause
  const causeMap = new Map<string, { amount: number; n: number; win: number }>()
  open.forEach((c) => { const m = causeMap.get(c.category) ?? { amount: 0, n: 0, win: 0 }; m.amount += c.amount; m.n++; m.win += c.winChance; causeMap.set(c.category, m) })
  const causes = [...causeMap].map(([label, m]) => ({ label, amount: m.amount, n: m.n, win: Math.round(m.win / m.n) })).sort((a, b) => b.amount - a.amount)

  // payers
  const payerRow = (name: string, names: string[]) => {
    const xs = claims.filter((x) => names.includes(x.c.payer))
    const answered = xs.filter((x) => x.c.status === 'accepted' || x.c.status === 'ch_rejected')
    return {
      name, n: xs.length, billed: sum(xs, (x) => x.c.total), paid: sum(xs, (x) => x.s.paid), open: sum(xs, (x) => x.s.payer + x.s.us), rejected: sum(xs, (x) => x.s.rejected),
      settled: sum(xs, (x) => x.s.patient + x.s.writeOff), answered: answered.length, refused: answered.filter((x) => x.c.status === 'ch_rejected').length, refusedAmount: sum(answered.filter((x) => x.c.status === 'ch_rejected'), (x) => x.c.total),
      gap: sum(short835.filter((x) => names.includes(x.p.payer)), (x) => x.gap), stopped: xs.filter((x) => x.s.rejected > 0).length,
    }
  }
  const payers = [...new Set(claims.map((x) => x.c.payer))].map((n) => payerRow(n, [n])).sort((a, b) => b.billed - a.billed)
  // the biggest payers by name, the rest together, so the page keeps its length
  const shownPayers = payers.length > 7 ? [...payers.slice(0, 6), payerRow(`${payers.length - 6} other payers`, payers.slice(6).map((p) => p.name))] : payers

  // AI insights: the biggest amounts first, each with its reason and where to act
  const toBill = claims.filter((x) => x.c.status === 'ready' || x.c.status === 'approved')
  const toPost = claims.filter((x) => x.p?.status === 'review')
  const gapPayer = [...payers].sort((a, b) => b.gap - a.gap)[0]
  const refuser = payers.filter((p) => p.answered >= 5 && p.refused > 1).sort((a, b) => b.refused / b.answered - a.refused / a.answered)[0]
  const found: (Insight | false | undefined)[] = [
    causes[0] && { key: 'cause', icon: 'gpp_bad', bad: true, title: `${causes[0].label} is the costliest denial reason`, amount: causes[0].amount,
      why: `${many(causes[0].n, 'open case')} with a ${causes[0].win}% average chance of winning. Send these appeals first.`, ...go('/victor?view=todo', 'denials', 'Victor') },
    toBill.length > 0 && { key: 'bill', icon: 'outgoing_mail', title: `${many(toBill.length, 'claim')} not yet sent to the clearinghouse`, amount: sum(toBill, (x) => x.c.total),
      why: `Payers can’t pay a claim they haven’t received. ${toBill.filter((x) => x.c.status === 'approved').length} are approved and only need Submit.`, ...go('/clara?view=todo', 'claims', 'Clara') },
    toPost.length > 0 && { key: 'post', icon: 'price_check', title: `${many(toPost.length, 'payment')} waiting to be posted`, amount: sum(toPost, (x) => x.p?.era?.checkAmount ?? 0),
      why: 'The payer has answered with an 835. A person needs to review and approve the posting.', ...go('/remy?status=review', 'payments', 'Remy') },
    gapPayer && gapPayer.gap >= 1 && { key: 'gap', icon: 'trending_down', bad: true, title: `${gapPayer.name} pays below its contract`, amount: gapPayer.gap,
      why: `${many(short835.filter((x) => x.p.payer === gapPayer.name).length, 'remittance')} allowed less than the ${Math.round(contractRate(gapPayer.name) * 100)}% contract rate.`, ...go('/remy', 'payments', 'Remy') },
    refuser && { key: 'refuse', icon: 'block', bad: true, title: `${refuser.name} has the highest rejection rate`, amount: refuser.refusedAmount,
      why: `${refuser.refused} of ${refuser.answered} answered claims came back (${pct(refuser.refused, refuser.answered)}%). Check these claims closely before submitting.`, ...go('/clara?status=ch_rejected', 'claims', 'Clara') },
  ]
  const insights = found.filter((x): x is Insight => !!x).sort((a, b) => b.amount - a.amount)

  const stats = [
    { label: 'Collected', value: usd(paid), note: `${pct(paid, billed)}% of ${usd(billed)} billed` },
    { label: 'Expected next', value: usd(coming), note: 'Open claims at their contract rate' },
    { label: 'At risk', value: usd(risk), note: `Denied claims and prior auths. Appeals could win back about ${usd(winBack)}` },
    { label: 'Paid below contract', value: usd(gap), note: many(short835.length, 'remittance') },
  ]
  const flow: FlowRow[] = [
    { label: 'Billed', note: many(claims.length, 'claim'), amount: billed, color: LIGHT, whole: true },
    { label: 'Contract write-off', note: 'Above the contracted fee', amount: total('writeOff'), color: GREY },
    { label: 'Patient share', note: 'Copay and coinsurance', amount: total('patient'), color: GREY },
    { label: 'Rejected', note: 'Claims and postings', amount: total('rejected'), color: RED },
    { label: 'With the payer', note: 'Waiting for an answer', amount: total('payer'), color: MID },
    { label: 'Waiting for us', note: 'To submit or to post', amount: total('us'), color: MID },
    { label: 'Collected', note: 'Posted to the ledger', amount: paid, color: BLUE, whole: true },
  ]

  if (!claims.length) return <p className="py-10 text-center text-[13px] text-slate-500">No claims yet. Revenue figures show up here once Clara has the first claim.</p>

  return (
    <div className="screen-enter flex flex-col gap-4 pb-6">
      <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#e9ebf3] bg-[#e9ebf3] lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="min-w-0 bg-white px-4 py-4 sm:px-5">
            <dt className="text-[13px] font-medium text-slate-600">{s.label}</dt>
            <dd className="m-0 mt-1.5 text-[22px] font-semibold leading-none text-slate-900 sm:text-[26px]">{s.value}</dd>
            <dd className="m-0 mt-2 text-[12px] leading-snug text-slate-500">{s.note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 xl:grid-cols-2">
        <DashCard title="Where the billed money is" sub="Each step takes away from what was billed, down to what was collected"><Waterfall rows={flow} /></DashCard>
        <DashCard flush title="AI insights" count={insights.length} sub="Found in your claims, remittances and denials, biggest amounts first">
          <ul className="m-0 flex flex-1 list-none flex-col p-0">
            {insights.map((x) => (
              <li key={x.key} className="flex flex-1 items-start gap-3 border-t border-[#f0f1f6] px-5 py-3 first:border-0">
                <span className={cn('mt-0.5 grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full', x.bad ? 'bg-orange-50 text-[#c2410c]' : 'bg-[#eef0fd] text-[#3346d3]')}><Icon name={x.icon} className="text-[17px]" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3"><p className="text-[13.5px] font-semibold leading-snug text-slate-900">{x.title}</p><b className="shrink-0 text-[13.5px] font-semibold tabular-nums text-slate-900">{usd(x.amount)}</b></div>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-600">{x.why}</p>
                  <Link to={x.to} className="mt-1 inline-block text-[12.5px] font-medium text-[#3346d3] hover:underline">{x.open}</Link>
                </div>
              </li>
            ))}
            {!insights.length && <li className="px-5 pb-4 text-[13px] text-slate-500">Nothing stands out right now.</li>}
          </ul>
        </DashCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <DashCard title="Billed and collected over time" sub="Running total by week of service"><Trend points={weekly(claims)} /></DashCard>
        <DashCard title="Open denials by reason" sub="Amount at risk and the average chance of winning the appeal">
          {causes.length ? (
            <ul className="m-0 flex flex-1 list-none flex-col justify-around gap-3 p-0">
              {causes.slice(0, 6).map((c) => (
                <li key={c.label}>
                  <div className="flex items-baseline justify-between gap-3 text-[13px]"><span className="min-w-0 text-slate-700">{c.label}</span><b className="shrink-0 font-semibold tabular-nums text-slate-900">{usd(c.amount)}</b></div>
                  <div className="mt-1.5 h-2.5 rounded-r-[4px] bg-[#f3f4f9]"><div className="h-full rounded-r-[4px]" style={{ width: `${(c.amount / causes[0].amount) * 100}%`, background: RED }} /></div>
                  <p className="mt-1 text-[12px] text-slate-500">{many(c.n, 'case')} · {c.win}% chance to win</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-slate-500">No open denials.</p>}
        </DashCard>
      </div>

      <DashCard flush title="Payers" sub="How much of each payer’s billed amount is collected, open or rejected" right={<Link to="/pipeline" className={viewLink}>RCM Pipeline</Link>}>
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 px-5 pb-2 text-[12px] text-slate-600">
          {[['Collected', BLUE], ['Open', MID], ['Write-off and patient share', GREY], ['Rejected', RED]].map(([l, c]) => <li key={l} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c }} />{l}</li>)}
        </ul>
        <ul className="m-0 list-none p-0">
          {shownPayers.map((p) => {
            const parts = [{ l: 'Collected', v: p.paid, c: BLUE }, { l: 'Open', v: p.open, c: MID }, { l: 'Write-off and patient share', v: p.settled, c: GREY }, { l: 'Rejected', v: p.rejected, c: RED }].filter((x) => x.v > 0)
            return (
              <li key={p.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-[#f0f1f6] px-5 py-3 md:grid-cols-[minmax(0,210px)_minmax(0,1fr)_90px_190px]">
                <p className="min-w-0 text-[13px] font-medium leading-snug text-slate-800">{p.name}<span className="block text-[12px] font-normal text-slate-500">{many(p.n, 'claim')}</span></p>
                <div className="flex h-4 gap-[2px] overflow-hidden rounded-[4px] max-md:order-3 max-md:col-span-2" role="img" aria-label={parts.map((x) => `${x.l} ${usd(x.v)}`).join(', ')}>
                  {parts.map((x) => <span key={x.l} title={`${x.l}: ${usd(x.v)}`} style={{ flexGrow: x.v, flexBasis: 0, background: x.c }} />)}
                </div>
                <p className="text-right text-[13px] font-semibold tabular-nums text-slate-900">{usd(p.billed)}<span className="block text-[12px] font-normal text-slate-500">billed</span></p>
                <p className="text-[12px] leading-snug text-slate-500 max-md:order-4 max-md:col-span-2">{pct(p.paid, p.billed)}% collected · {p.stopped} of {p.n} rejected{p.gap >= 1 && <span className="block text-[#c2410c]">{usd(p.gap)} below contract</span>}</p>
              </li>
            )
          })}
        </ul>
      </DashCard>
    </div>
  )
}

interface FlowRow { label: string; note: string; amount: number; color: string; whole?: boolean }

/** Waterfall on its side, so the names stay readable on a phone. Each bar starts where the one above it ended. */
function Waterfall({ rows }: { rows: FlowRow[] }) {
  const top = rows[0].amount || 1
  let left = top
  return (
    <ul className="m-0 flex flex-1 list-none flex-col justify-between gap-2 p-0">
      {rows.map((r) => {
        if (!r.whole) left -= r.amount
        const from = r.whole ? 0 : Math.max(0, left)
        return (
          <li key={r.label} title={`${r.label}: ${usd(r.amount)}`} className={cn('grid grid-cols-[minmax(0,112px)_minmax(0,1fr)_70px] items-center gap-3 sm:grid-cols-[minmax(0,160px)_minmax(0,1fr)_110px]', r.whole && 'font-semibold')}>
            <span className={cn('text-[13px] leading-snug', r.whole ? 'text-slate-900' : 'text-slate-700')}>{r.label}<span className="block text-[11.5px] font-normal text-slate-500">{r.note}</span></span>
            <span className="relative h-7 rounded-[4px] bg-[#f7f8fb]"><span className="absolute inset-y-0 rounded-[4px]" style={{ left: `${(from / top) * 100}%`, width: `${(r.amount / top) * 100}%`, minWidth: r.amount ? 3 : 0, background: r.color }} /></span>
            <span className="text-right text-[13px] tabular-nums text-slate-900">{r.whole || !r.amount ? '' : '−'}{usd(r.amount)}<span className="block text-[11.5px] font-normal text-slate-500">{pct(r.amount, top)}%</span></span>
          </li>
        )
      })}
    </ul>
  )
}

interface Point { label: string; billed: number; paid: number }
/** Running totals for the last 10 weeks; anything older is in the first point. */
function weekly(rows: { c: ClaimRecord; s: Split }[], n = 10): Point[] {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7 * (n - 1))
  return Array.from({ length: n }, (_, i) => {
    const from = new Date(start); from.setDate(from.getDate() + 7 * i)
    const to = new Date(from); to.setDate(to.getDate() + 7)
    const xs = rows.filter((x) => i === n - 1 || new Date(`${x.c.serviceDate}T12:00:00`) < to)
    return { label: from.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), billed: sum(xs, (x) => x.c.total), paid: sum(xs, (x) => x.s.paid) }
  })
}

const H = 250, PAD = { l: 48, r: 14, t: 10, b: 26 }
/** Two lines on one axis, drawn at the card's real width so the text never shrinks. Hover or arrow keys for exact numbers. */
function Trend({ points }: { points: Point[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(600)
  const [at, setAt] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el); setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const max = Math.max(...points.map((p) => p.billed), 1)
  const step = [1, 2, 2.5, 5, 10].map((m) => m * 10 ** Math.floor(Math.log10(max / 4))).find((s) => s * 4 >= max) ?? max
  const top = step * 4
  const x = (i: number) => PAD.l + (i / (points.length - 1)) * (w - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b)
  const line = (k: 'billed' | 'paid') => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('')
  const area = (k: 'billed' | 'paid') => `${line(k)}L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`
  const every = Math.ceil(points.length / Math.max(2, Math.floor((w - 60) / 64)))
  const h = at === null ? null : points[at]
  const pick = (cx: number) => setAt(Math.max(0, Math.min(points.length - 1, Math.round(((cx - PAD.l) / (w - PAD.l - PAD.r)) * (points.length - 1)))))
  const S = [{ k: 'billed' as const, l: 'Billed', c: LIGHT }, { k: 'paid' as const, l: 'Collected', c: BLUE }]
  return (
    <div className="min-w-0">
      <ul className="m-0 mb-2 flex list-none gap-4 p-0 text-[12px] text-slate-600">{S.map((s) => <li key={s.k} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.c }} />{s.l}</li>)}</ul>
      <div ref={box} className="relative w-full overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#3346d3]" tabIndex={0} role="img"
        aria-label={`Running total: ${usd(points[points.length - 1].billed)} billed and ${usd(points[points.length - 1].paid)} collected`}
        onPointerMove={(e) => pick(e.clientX - e.currentTarget.getBoundingClientRect().left)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); setAt((a) => Math.max(0, Math.min(points.length - 1, (a ?? points.length - 1) + d))) } }}>
        <svg width={w} height={H} className="block" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => <g key={i}><line x1={PAD.l} x2={w - PAD.r} y1={y(i * step)} y2={y(i * step)} stroke="#eceef4" /><text x={PAD.l - 8} y={y(i * step) + 4} textAnchor="end" fontSize="11" fill="#64748b">{short(i * step)}</text></g>)}
          <path d={area('billed')} fill={LIGHT} opacity="0.18" /><path d={area('paid')} fill={BLUE} opacity="0.14" />
          {S.map((s) => <path key={s.k} d={line(s.k)} fill="none" stroke={s.c} strokeWidth="2" strokeLinejoin="round" />)}
          {points.map((p, i) => (points.length - 1 - i) % every === 0 && <text key={p.label} x={x(i)} y={H - 7} textAnchor={i === points.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'} fontSize="11" fill="#64748b">{i === points.length - 1 ? 'This week' : p.label}</text>)}
          {h && at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={H - PAD.b} stroke="#94a3b8" />}
          {S.map((s) => { const i = at ?? points.length - 1; return <circle key={s.k} cx={x(i)} cy={y(points[i][s.k])} r="4.5" fill={s.c} stroke="#fff" strokeWidth="2" /> })}
        </svg>
        {h && at !== null && (
          <div className="pointer-events-none absolute top-2 z-10 w-max rounded-xl border border-[#e3e6f5] bg-white px-3 py-2 text-[12px] shadow-[0_8px_24px_-10px_rgba(31,42,138,0.35)]" style={at < points.length / 2 ? { left: x(at) + 10 } : { right: w - x(at) + 10 }}>
            <p className="font-semibold text-slate-900">Week of {h.label}</p>
            {S.map((s) => <p key={s.k} className="mt-1 flex items-center gap-2 text-slate-600"><span className="h-2 w-2 rounded-[2px]" style={{ background: s.c }} />{s.l}<b className="ml-auto pl-3 font-semibold text-slate-900">{usd(h[s.k])}</b></p>)}
          </div>
        )}
      </div>
    </div>
  )
}
