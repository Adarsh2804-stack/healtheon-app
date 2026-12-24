/* EVA · IPA plans (admins only): which IPA each provider group bills through, and the plans each
   IPA is contracted for. On every plan EVA checks it shows "IPA contracted plan: Yes / No". */
import { useRef, useState } from 'react'
import { Icon, Page, Panel } from '../admin/ui'
import { useMe } from '../admin/access'
import { Pager, usePaged } from '../components/common/Pager'
import { cn } from '../utils/cn'
import { EvaNav } from './EvaNav'
import { PROVIDER_GROUPS } from './frontdesk'
import { addPlan, loadIpa, plansFromRows, removePlan, replacePlans, setGroupIpa } from './ipa'
import { Btn } from './kit'
import { readSheet } from './sheet'
import { Dropdown, ErrorBox, fieldCls } from './ui'

export default function IpaPlans() {
  const { me } = useMe()
  const who = me?.name ?? 'admin'
  const [s, setS] = useState(loadIpa)
  const [ipaName, setIpaName] = useState(() => loadIpa().ipas[0]?.name ?? '')
  const [find, setFind] = useState('')
  const [hp, setHp] = useState('')
  const [prod, setProd] = useState('')
  const [newIpa, setNewIpa] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const newFileRef = useRef<HTMLInputElement>(null)

  const ipa = s.ipas.find((i) => i.name === ipaName)
  const usedBy = PROVIDER_GROUPS.filter((g) => s.groupIpa[g.npi] === ipaName).map((g) => g.name)
  const plans = (ipa?.plans ?? []).map((p, idx) => ({ ...p, idx }))
    .filter((p) => !find.trim() || `${p.healthplan} ${p.product}`.toLowerCase().includes(find.trim().toLowerCase()))
  const { pageItems, pagerProps } = usePaged(plans, 5)
  const groups = usePaged(PROVIDER_GROUPS, 6)

  async function upload(file: File | undefined, name: string) {
    if (!file || !name.trim()) return
    try {
      const list = plansFromRows(await readSheet(file))
      setS(replacePlans(s, name.trim().toUpperCase(), list, who, file.name))
      setIpaName(name.trim().toUpperCase())
      setNewIpa('')
      setMsg({ ok: true, text: `${file.name}: ${list.length} plans loaded for ${name.trim().toUpperCase()}. The old list was replaced.` })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Couldn\'t read that file.' })
    }
  }

  const th = 'px-3 py-2 text-left text-[12px] font-medium text-slate-500'
  return (
    <Page flow>
      <EvaNav />
      <p className="shrink-0 text-[12.5px] leading-snug text-slate-500">
        On every plan EVA checks it shows <b className="font-semibold text-emerald-700">IPA contracted plan: Yes</b> when the plan is on the group's IPA list and <b className="font-semibold text-red-700">No</b> when it isn't. It doesn't change EVA's answer.
      </p>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Panel title="Provider groups" bodyClass="flex flex-col">
          <p className="-mt-1 mb-2 text-[12px] text-slate-500">Which IPA each group bills through. A group with no IPA shows no IPA rows on its checks.</p>
          <div className="overflow-x-auto"><table className="w-full border-collapse text-[12.5px]">
            <thead className="bg-slate-50"><tr><th className={th}>Provider group</th><th className={th}>NPI</th><th className={cn(th, 'w-[170px]')}>IPA</th></tr></thead>
            <tbody>
              {groups.pageItems.map((g) => (
                <tr key={g.npi} className="border-b border-slate-100 last:border-0">
                  <td className="px-3 py-1.5"><div className="font-medium text-slate-800">{g.name}</div><div className="text-[11px] text-slate-500">{g.specialty}</div></td>
                  <td className="px-3 py-1.5 text-[12px] text-slate-600">{g.npi}</td>
                  <td className="px-3 py-1.5">
                    <Dropdown value={s.groupIpa[g.npi] ?? ''} onChange={(v) => setS(setGroupIpa(s, g.npi, v))}
                      options={[{ value: '', label: 'No IPA' }, ...s.ipas.map((i) => ({ value: i.name, label: i.name }))]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <Pager {...groups.pagerProps} noun="groups" />
        </Panel>

        <Panel title="Contracted plans" bodyClass="flex flex-col gap-2.5">
          <p className="-mt-1 text-[11.5px] leading-snug text-slate-500">One Excel file per IPA, with the columns <b className="font-semibold">Healthplan Name</b> and <b className="font-semibold">Product Names</b>. A new file replaces that IPA's whole list.</p>
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="flex w-[230px] flex-col gap-1">
              <span className="text-[12.5px] font-medium text-slate-700">IPA</span>
              <Dropdown value={ipaName} onChange={(v) => { setIpaName(v); setFind(''); setMsg(null) }} options={s.ipas.map((i) => ({ value: i.name, label: `${i.name} (${i.plans.length} plans)` }))} />
            </div>
            <input ref={fileRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { upload(e.target.files?.[0], ipaName); e.target.value = '' }} />
            <Btn variant="ghost" onClick={() => fileRef.current?.click()} disabled={!ipa}>Upload new file (.xlsx)</Btn>
            <div className="relative ml-auto">
              <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400" />
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a plan" className={cn(fieldCls, 'w-48 pl-8')} />
            </div>
          </div>
          {ipa && (
            <p className="truncate text-[11.5px] text-slate-500" title={`Billed through by: ${usedBy.join(', ') || 'no provider group yet'}\nLast change: ${ipa.change}`}>
              {ipa.plans.length} plans · billed through by {usedBy.length ? `${usedBy.length} provider group${usedBy.length === 1 ? '' : 's'}` : 'no provider group yet'} · last change: {ipa.change}
            </p>
          )}
          {msg && (msg.ok
            ? <div className="rounded-md bg-emerald-50 px-3 py-2 text-[12.5px] text-emerald-800">{msg.text}</div>
            : <ErrorBox>{msg.text}</ErrorBox>)}

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full border-collapse text-[12.5px]">
              <thead className="sticky top-0 bg-slate-50"><tr><th className={th}>Healthplan name</th><th className={th}>Product names</th><th className={cn(th, 'text-right')}>Remove</th></tr></thead>
              <tbody>
                {pageItems.length === 0 && <tr><td colSpan={3} className="px-3 py-6 text-center text-slate-500">{find ? 'No plan matches.' : 'No plans yet. Upload a file or add one below.'}</td></tr>}
                {pageItems.map((p) => (
                  <tr key={`${p.idx}-${p.product}`} className="border-t border-slate-100">
                    <td className="px-3 py-1.5 text-slate-800">{p.healthplan}</td>
                    <td className="px-3 py-1.5 text-slate-700">{p.product}</td>
                    <td className="px-3 py-1.5 text-right">
                      <button type="button" onClick={() => setS(removePlan(s, ipaName, p.idx, who))} className="text-[12.5px] text-slate-500 hover:text-red-600 hover:underline">Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...pagerProps} noun="plans" />

          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
            e.preventDefault()
            if (!hp.trim() || !prod.trim() || !ipa) return
            setS(addPlan(s, ipaName, { healthplan: hp.trim(), product: prod.trim() }, who)); setHp(''); setProd('')
          }}>
            <input value={hp} onChange={(e) => setHp(e.target.value)} placeholder="Healthplan name" aria-label="Healthplan name" className={cn(fieldCls, 'min-w-[160px] flex-1')} />
            <input value={prod} onChange={(e) => setProd(e.target.value)} placeholder="Product names" aria-label="Product names" className={cn(fieldCls, 'min-w-[160px] flex-1')} />
            <Btn type="submit" disabled={!hp.trim() || !prod.trim() || !ipa}>Add plan</Btn>
          </form>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
            <span className="text-[12.5px] font-medium text-slate-700">Add another IPA</span>
            <input value={newIpa} onChange={(e) => setNewIpa(e.target.value)} placeholder="IPA name" aria-label="New IPA name" className={cn(fieldCls, 'w-48')} />
            <input ref={newFileRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { upload(e.target.files?.[0], newIpa); e.target.value = '' }} />
            <Btn variant="ghost" disabled={!newIpa.trim()} onClick={() => newFileRef.current?.click()}>Upload its first file</Btn>
            <span className="text-[11.5px] text-slate-500">its first file creates it</span>
          </div>
        </Panel>
      </div>
    </Page>
  )
}
