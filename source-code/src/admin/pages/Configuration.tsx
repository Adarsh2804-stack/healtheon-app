import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useAdmin, type SystemSettings } from '../store'
import { useMe } from '../access'
import { useLookupLabels } from '../lookups'
import { Btn, Combobox, Icon, Page, Panel, Pill, inputCls } from '../ui'
import { cn } from '../../utils/cn'
import { STATE_WORD, useIntegrations, type IntegrationState } from '../integrations'

const STATE_TONE: Record<IntegrationState, 'good' | 'warn' | 'neutral' | 'info'> = { connected: 'good', delayed: 'warn', paused: 'neutral', running: 'info' }
const ago = (at: number) => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago` }

const SECTIONS = [
  { id: 'general', label: 'General', icon: 'apartment' },
  { id: 'security', label: 'Security & sign-in', icon: 'lock' },
  { id: 'integrations', label: 'Integrations', icon: 'hub' },
] as const
type SectionId = (typeof SECTIONS)[number]['id']


function Row({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-b border-white/60 py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 sm:max-w-[55%]"><p className="text-[13px] font-semibold text-slate-800">{title}</p>{help && <p className="text-[11.5px] text-secondary">{help}</p>}</div>
      <div className="sm:w-72 flex sm:justify-end">{children}</div>
    </div>
  )
}

export default function Configuration() {
  const { can } = useMe()
  const { settings, saveSettings } = useAdmin()
  const { items: integrations, pause, resume, run, sync } = useIntegrations()
  const canEdit = can('config', 'edit')
  // dropdown lists come from Lookups
  const dateOpts = useLookupLabels('ADMIN_DATE_FORMAT')
  const curOpts = useLookupLabels('ADMIN_CURRENCY'), pwOpts = useLookupLabels('ADMIN_PASSWORD_CHANGE')
  const [draft, setDraft] = useState<SystemSettings>(settings)
  const [section, setSection] = useState<SectionId>('general')
  const set = <K extends keyof SystemSettings>(k: K, val: SystemSettings[K]) => { if (canEdit) setDraft((d) => ({ ...d, [k]: val })) }
  const changed = (Object.keys(draft) as (keyof SystemSettings)[]).filter((k) => draft[k] !== settings[k])

  return (
    <Page
      intro="Organization-wide settings. Changes apply to everyone."
      actions={canEdit ? (
        <>
          {changed.length > 0 && <Pill tone="warn" dot>{changed.length} unsaved change{changed.length === 1 ? '' : 's'}</Pill>}
          <Btn variant="ghost" disabled={!changed.length} onClick={() => setDraft(settings)}>Discard</Btn>
          <Btn icon="save" disabled={!changed.length} onClick={() => { saveSettings(draft); toast.success('Settings saved') }}>Save changes</Btn>
        </>
      ) : <Pill tone="neutral"><Icon name="visibility" className="text-[13px]" />View only</Pill>}
    >
      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="glass rounded-2xl p-2 h-fit flex lg:flex-col gap-1 overflow-x-auto">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" onClick={() => setSection(s.id)} className={cn('flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition-colors', section === s.id ? 'bg-[#dfe3fb]/50 text-[#1f2a8a]' : 'text-slate-500 hover:bg-white/70')}>
              <Icon name={s.icon} className="text-[18px]" />{s.label}
            </button>
          ))}
        </nav>

        <fieldset disabled={!canEdit} className="min-w-0">
          {section === 'general' && (
            <Panel title="General" icon="apartment">
              <Row title="Organization name" help="Shown first in the menu and on the sign-in page (Powered by HealtheonAI), and on statements and emails."><input id="cfg-org" className={inputCls} value={draft.orgName} onChange={(e) => set('orgName', e.target.value)} /></Row>
              <Row title="Organization logo" help="Optional. PNG or JPG, square works best. Without one, your initials are shown.">
                <div className="flex w-full items-center gap-2">
                  {draft.logo ? <img src={draft.logo} alt="" className="h-9 w-9 rounded-lg border border-slate-200 object-contain" /> : <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#3346d3] text-[12px] font-bold text-white">{draft.orgName.split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}</span>}
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[12.5px] font-medium text-slate-700 hover:border-[#3346d3]">
                    <Icon name="upload" className="text-[16px]" />Upload
                    <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 300_000) { toast.error('Use an image under 300 KB'); return } const rd = new FileReader(); rd.onload = () => set('logo', String(rd.result)); rd.readAsDataURL(f) }} />
                  </label>
                  {draft.logo && <Btn variant="ghost" onClick={() => set('logo', undefined)}>Remove</Btn>}
                </div>
              </Row>
              <Row title="Time zone" help="Every date and time on the platform is shown in UTC."><p className="text-[13px] font-medium text-slate-700">UTC (fixed)</p></Row>
              <Row title="Date format"><Combobox id="cfg-date" className="w-full" value={draft.dateFormat} onChange={(val) => set('dateFormat', val || draft.dateFormat)} options={dateOpts} /></Row>
              <Row title="Currency"><Combobox id="cfg-cur" className="w-full" value={draft.currency} onChange={(val) => set('currency', val || draft.currency)} options={curOpts} /></Row>
            </Panel>
          )}
          {section === 'security' && (
            <Panel title="Security & sign-in" icon="lock">
              <Row title="Password change" help="How often everyone must choose a new password."><Combobox id="cfg-pw" className="w-full" value={draft.passwordRotation} onChange={(val) => set('passwordRotation', val || draft.passwordRotation)} options={pwOpts} /></Row>
            </Panel>
          )}
          {section === 'integrations' && (
            <Panel title="Integrations" icon="hub" bodyClass="p-2">
              <p className="px-2 pb-1 text-[12px] text-secondary">Pause stops a feed sending or receiving. Run fetches new data now. Sync re-reads everything since the last good sync. Every action is logged in the Audit Log.</p>
              <ul className="divide-y divide-white/70">
                {integrations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 px-2 py-3">
                    <Icon name={i.state === 'paused' ? 'pause_circle' : i.state === 'delayed' ? 'link_off' : i.state === 'running' ? 'sync' : 'link'} className={cn('text-[20px]', i.state === 'connected' ? 'text-emerald-600' : i.state === 'delayed' ? 'text-amber-600' : i.state === 'running' ? 'animate-spin text-[#3346d3]' : 'text-slate-400')} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-slate-800">{i.name} <span className="ml-1 text-[11.5px] font-normal text-slate-400">{i.standard}</span></p>
                      <p className="text-[11.5px] text-secondary">Used by {i.teammate} · {i.every} · last sync {ago(i.lastSync)}{i.note ? ` · ${i.note}` : ''}</p>
                    </div>
                    <Pill tone={STATE_TONE[i.state]} dot>{STATE_WORD[i.state]}</Pill>
                    {canEdit && (
                      <div className="flex gap-1.5">
                        {i.state === 'paused'
                          ? <Btn size="sm" variant="soft" icon="play_arrow" onClick={() => { resume(i.id); toast.success(`${i.name} resumed`) }}>Resume</Btn>
                          : <Btn size="sm" variant="ghost" icon="pause" disabled={i.state === 'running'} onClick={() => { pause(i.id); toast.success(`${i.name} paused`) }}>Pause</Btn>}
                        <Btn size="sm" variant="ghost" icon="play_circle" disabled={i.state === 'paused' || i.state === 'running'} onClick={() => run(i.id)}>Run now</Btn>
                        <Btn size="sm" variant="ghost" icon="sync" disabled={i.state === 'paused' || i.state === 'running'} onClick={() => sync(i.id)}>Sync</Btn>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </fieldset>
      </div>
    </Page>
  )
}
