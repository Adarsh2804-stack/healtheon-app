/* ===== Appeals & Denials — CLARA collaborative + clinical P2P hub ===== */
import { H } from '../helpers'
import type { WorkspaceConfig } from '../data'

function conf(v: number, color?: string): string {
  return '<div class="flex items-center gap-1.5"><div class="w-14 h-1.5 rounded-full bg-surface-container overflow-hidden"><div class="h-full rounded-full" style="width:' + (v * 100) + '%;background:' + (color || '#3346d3') + '"></div></div><span class="font-mono text-[10px] font-bold" style="color:' + (color || '#3346d3') + '">' + v.toFixed(2) + '</span></div>'
}

type QueueRow = [string, string, string, string, number, string[], string]

function queueRow(r: QueueRow): string {
  return '<tr class="border-b border-white/50 hover:bg-white/40 transition-colors">'
    + '<td class="py-1 pl-4"><div class="flex items-center gap-2 min-w-0"><div class="w-5 h-5 shrink-0 rounded-full bg-gradient-to-br from-secondary-fixed to-sky flex items-center justify-center text-[8px] font-bold text-on-secondary-fixed-variant">' + r[0].split(' ').map((s) => s[0]).join('') + '</div><p class="text-[12px] font-bold text-slate-800 leading-tight whitespace-nowrap">' + r[0] + ' <span class="text-[10.5px] font-normal text-secondary">· ' + r[6] + '</span></p></div></td>'
    + '<td class="py-1 text-[12px] text-slate-600 whitespace-nowrap">' + r[1] + '</td>'
    + '<td class="py-1"><span class="text-[11px] text-slate-600 whitespace-nowrap">' + r[2] + '</span></td>'
    + '<td class="py-1 font-manrope text-[13px] font-bold text-slate-800">' + r[3] + '</td>'
    + '<td class="py-1">' + conf(r[4], r[4] < 0.8 ? '#d97706' : '#3346d3') + '</td>'
    + '<td class="py-1 pr-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ' + r[5][1] + '">' + r[5][0] + '</span></td>'
    + '</tr>'
}

function statCard(label: string, val: string, delta: string, icon: string, color: string): string {
  return '<div class="glass rounded-2xl px-4 py-2.5 flex items-center gap-3"><span class="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center" style="background:' + color + '18"><span class="material-symbols-outlined text-[19px]" style="color:' + color + '">' + icon + '</span></span>'
    + '<div class="min-w-0"><p class="font-manrope text-[20px] font-extrabold text-slate-900 leading-none">' + val + '</p>'
    + '<p class="text-[11px] font-bold text-secondary mt-1 truncate">' + label + ' <span class="font-semibold text-emerald-600">· ' + delta + '</span></p></div></div>'
}

function p2pHub(cfg: WorkspaceConfig): string {
  const isRcm = cfg.key === 'rcm', P = cfg.payers
  return '<div class="glass rounded-2xl overflow-hidden">'
    + '<div class="flex items-center justify-between px-4 py-3 border-b border-white/50"><div class="flex items-center gap-2"><span class="material-symbols-outlined text-error text-[18px] ms-fill">stethoscope</span><span class="font-manrope text-[13px] font-bold text-slate-800">Peer-to-peer hub</span></div><span class="px-2 py-0.5 rounded-full bg-error/10 text-error text-[10px] font-bold">Human-led</span></div>'
    + '<div class="p-4">'
    + '<div class="rounded-xl bg-gradient-to-br from-blush/40 to-secondary-fixed/30 p-3 mb-3">'
    + '<div class="flex items-center justify-between mb-2"><p class="text-[12px] font-bold text-slate-800">Mendez, R. · spinal fusion</p><span class="font-mono text-[10px] font-bold text-error">in 47h</span></div>'
    + '<div class="grid grid-cols-[64px_1fr] gap-3 items-center">'
    + H.personAvatar(H.PEOPLE.drOkafor, 'w-16 h-16', 'ring-2 ring-white')
    + '<div><p class="text-[12px] font-bold text-slate-700">Dr. Okafor · Cardiology</p><p class="text-[10px] text-secondary">vs. ' + P[1] + ' medical director · ' + (isRcm ? 'Summit Ortho' : 'Heart Institute') + '</p>'
    + '<div class="flex items-center gap-1.5 mt-1.5"><span class="material-symbols-outlined text-primary text-[14px] ms-fill">task_alt</span><span class="text-[10px] font-bold text-primary">Brief ready · 12 citations</span></div></div>'
    + '</div>'
    + '</div>'
    + '<p class="text-[11px] font-bold text-secondary uppercase tracking-wide mb-2">CLARA prepped for you</p>'
    + '<div class="flex flex-col gap-1.5">'
    + ['Timeline of the clinical course & failed conservative care', 'ACC/AHA guideline citations supporting necessity', 'Rebuttal scripts for the 3 likely denial arguments', 'Comparable overturned cases at this payer'].map((t) => '<div class="flex items-start gap-2"><span class="material-symbols-outlined text-primary text-[15px] mt-px ms-fill">check_circle</span><span class="text-[11.5px] text-slate-600 leading-snug">' + t + '</span></div>').join('')
    + '</div>'
    + '<button class="w-full mt-3 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-white text-[12px] font-bold shadow-md shadow-primary/20"><span class="material-symbols-outlined text-[17px]">videocam</span>Open call brief</button>'
    + '</div></div>'
}

function rootCause(cfg: WorkspaceConfig): string {
  const P = cfg.payers
  const nodes: string[][] = [
    ['Denial received', P[1] + ' · CO-50', '#ba1a1a', 'error'],
    ['Pattern matched', '14 claims · same edit', '#d97706', 'hub'],
    ['Root cause', 'LCD-37841 silent change', '#7a4fb0', 'target'],
    ['Prescribed action', 'Batch appeal + contract dispute', '#3346d3', 'smart_toy'],
  ]
  return '<div class="glass rounded-2xl p-4">'
    + '<div class="flex items-center gap-2 mb-3"><span class="material-symbols-outlined text-primary text-[18px]">account_tree</span><span class="font-manrope text-[13px] font-bold text-slate-800">Abductive root-cause</span></div>'
    + '<div class="flex flex-col gap-0">'
    + nodes.map((n, i) => '<div class="relative pl-7 pb-4 ' + (i < nodes.length - 1 ? 'border-l-2 ml-1' : 'ml-1') + '" style="border-color:' + (i < nodes.length - 1 ? n[2] + '40' : 'transparent') + '">'
      + '<div class="absolute -left-[9px] top-0 w-4 h-4 rounded-full flex items-center justify-center" style="background:' + n[2] + '"><span class="material-symbols-outlined text-white text-[10px]">' + n[3] + '</span></div>'
      + '<p class="text-[11.5px] font-bold text-slate-800 leading-tight">' + n[0] + '</p><p class="text-[10.5px] text-secondary">' + n[1] + '</p></div>').join('')
    + '</div>'
    + '<div class="mt-1 flex items-center gap-2 px-2.5 py-2 rounded-lg bg-primary/8"><span class="material-symbols-outlined text-primary text-[15px]">bolt</span><span class="text-[11px] text-slate-700">Reasoned in <b>1.4s</b> · evidence logged by COSMOS</span></div>'
    + '</div>'
}

export function appeals(cfg: WorkspaceConfig): string {
  const isRcm = cfg.key === 'rcm', P = cfg.payers
  const S: Record<string, string[]> = {
    auto: ['Auto-filed', 'bg-primary-container/60 text-on-primary-container'],
    review: ['Your review', 'bg-amber-100 text-amber-700'],
    p2p: ['P2P needed', 'bg-error/10 text-error'],
    won: ['Overturned', 'bg-emerald-100 text-emerald-700'],
  }
  const more = (site: string[]): QueueRow[] => [
    ['Okafor, L.', P[2], 'Coding mismatch · modifier 59', '$6,420', 0.91, S.auto, site[0] + ' · 20610'],
    ['Brooks, K.', P[1], 'Med necessity · cardiac MRI', '$9,870', 0.74, S.p2p, site[1] + ' · 75561'],
    ['Silva, P.', P[0], 'Duplicate claim', '$740', 0.98, S.won, site[2] + ' · 99213'],
    ['Hughes, E.', P[3], 'Out-of-network provider', '$15,300', 0.82, S.review, site[3] + ' · 64483'],
    ['Kim, S.', P[1], 'Missing documentation', '$2,260', 0.94, S.auto, site[0] + ' · 71046'],
    ['Wallace, B.', P[2], 'Level of care · inpatient', '$31,500', 0.69, S.p2p, site[1] + ' · DRG 291'],
    ['Ortiz, F.', P[0], 'Frequency limit exceeded', '$1,150', 0.95, S.auto, site[2] + ' · 97110'],
    ['Lin, H.', P[3], 'Bundling edit · injection', '$880', 0.9, S.won, site[3] + ' · 96372'],
  ]
  const rows: QueueRow[] = isRcm ? [
    ['Mendez, R.', P[1], 'Med necessity · spinal fusion', '$84,200', 0.71, S.p2p, 'Summit Ortho · DRG 460'],
    ['Patel, A.', P[0], 'Med necessity · stress echo', '$3,400', 0.96, S.auto, 'Harbor Health · 93350'],
    ['Cole, J.', P[2], 'Bundling edit · arthroscopy', '$12,650', 0.93, S.auto, 'Summit Ortho · 29881'],
    ['Nguyen, T.', P[1], 'No prior auth on file', '$22,100', 0.68, S.review, 'Plains Medical · 27447'],
    ['Foster, D.', P[3], 'Experimental · device', '$48,900', 0.88, S.review, 'Vantage Surgical · C1767'],
    ['Reyes, M.', P[0], 'Untimely filing rebuttal', '$1,980', 0.97, S.won, 'Harbor Health · 99214'],
    ...more(['Harbor Health', 'Summit Ortho', 'Plains Medical', 'Vantage Surgical']),
  ] : [
    ['Mendez, R.', P[1], 'Med necessity · spinal fusion', '$84,200', 0.71, S.p2p, 'Heart Institute · DRG 460'],
    ['Patel, A.', P[0], 'Med necessity · stress echo', '$3,400', 0.96, S.auto, 'Lakeside · 93350'],
    ['Cole, J.', P[2], 'Bundling edit · arthroscopy', '$12,650', 0.93, S.auto, 'Cedar Ridge · 29881'],
    ['Nguyen, T.', P[1], 'No prior auth on file', '$22,100', 0.68, S.review, 'Heart Institute · 27447'],
    ['Foster, D.', P[3], 'Experimental · device', '$48,900', 0.88, S.review, 'Cedar Ridge · C1767'],
    ['Reyes, M.', P[0], 'Untimely filing rebuttal', '$1,980', 0.97, S.won, 'Lakeside · 99214'],
    ...more(['Lakeside', 'Heart Institute', 'Cedar Ridge', 'Lakeside']),
  ]

  return ''
    + '<section class="flex flex-wrap items-end justify-end gap-4 mb-3">'
    + '<div class="flex items-center gap-2">' + H.modeBadge('copilot') + '<span class="px-3 py-1.5 rounded-full bg-white/60 border border-white/70 text-[11px] font-bold text-secondary">Abductive root-cause engine</span></div>'
    + '</section>'

    + '<section class="grid grid-cols-2 lg:grid-cols-4 gap-gutter mb-4">'
    + statCard('Recovered this month', cfg.roi.recovered, cfg.roi.recoveredDelta, 'savings', '#3346d3')
    + statCard('Appeals auto-filed', isRcm ? '1,284' : '342', 'no human touch', 'send', '#3f465d')
    + statCard('Overturn rate', isRcm ? '78.4%' : '81.2%', '+6.1 vs industry', 'trending_up', '#566246')
    + statCard('Awaiting you', isRcm ? '53' : '9', 'review or sign', 'how_to_reg', '#a23f6b')
    + '</section>'

    + '<div data-subtabs-bar></div>'
    /* QUEUE */
    + '<div data-subtab="Appeal worklist" data-subtab-count="' + rows.length + '" class="glass rounded-2xl overflow-hidden [&>[data-paginate-wrap]+div]:px-5">'
    + '<div class="flex items-center justify-between px-5 py-2 border-b border-white/50">'
    + '<div class="flex items-center gap-2"><span class="material-symbols-outlined text-primary text-[20px]">gavel</span><span class="font-manrope text-[14px] font-bold text-slate-800">Appeal worklist</span></div>'
    + '<div class="flex items-center gap-1.5">'
    + ['All', 'P2P needed', 'Your review'].map((t, i) => '<button class="px-2.5 py-1 rounded-full text-[11px] font-bold ' + (i === 0 ? 'bg-primary text-white' : 'bg-white/60 text-secondary border border-white/70') + '">' + t + '</button>').join('')
    + '</div>'
    + '</div>'
    + '<div class="overflow-x-auto" data-paginate-wrap><table class="w-full min-w-[720px] text-left"><thead><tr class="text-[10px] font-bold uppercase tracking-wide text-secondary"><th class="py-2 pl-4 font-bold">Patient</th><th class="font-bold">Payer</th><th class="font-bold">Denial reason</th><th class="font-bold">At risk</th><th class="font-bold">Confidence</th><th class="font-bold pr-4">Status</th></tr></thead>'
    + '<tbody data-paginate data-paginate-noun="appeals">' + rows.map(queueRow).join('') + '</tbody></table></div>'
    + '<div class="h-3"></div>'
    + '</div>'

    /* P2P HUB + ROOT CAUSE */
    + '<div data-subtab="Peer-to-peer & root cause" class="grid grid-cols-1 lg:grid-cols-2 gap-gutter items-start">'
    + p2pHub(cfg)
    + rootCause(cfg)
    + '</div>'
}
