import { Fragment, useState } from 'react'
import { toast } from 'sonner'
import { ACTIONS, ACTION_HELP, ACTION_LABEL, ALWAYS_ON, FULL_ACCESS_ROLES, MODULES, TEAMMATE_LABEL, TEAMMATE_MODULE, type TeammateId } from '../data'
import { changedDefaultRoles, useAdmin } from '../store'
import { useMe } from '../access'
import { Btn, Combobox, Field, Icon, Modal, Page, Panel, Pill, SearchField, inputCls, thCls } from '../ui'
import { cn } from '../../utils/cn'
import { SubTabs } from '../../components/common/SubTabs'
import { Pager, usePaged } from '../../components/common/Pager'

const GROUPS = ['My workspace', 'AI Teammates', 'Revenue Cycle', 'Administration'] as const
type Group = (typeof GROUPS)[number]

function Check({ on, disabled, onClick, label }: { on: boolean; disabled?: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      className={cn(
        'grid h-6 w-6 shrink-0 place-items-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        on ? 'bg-primary border-primary text-white' : 'bg-white border-slate-200 text-transparent hover:border-primary/60',
        disabled && 'cursor-not-allowed opacity-60 hover:border-slate-200',
      )}
    >
      <Icon name="check" className="text-[16px]" />
    </button>
  )
}

export default function Roles() {
  const { can } = useMe()
  const s = useAdmin()
  const { roles, users, permissions } = s
  const canEdit = can('roles', 'edit')
  const [sel, setSel] = useState(roles[0]?.id ?? '')
  const [creating, setCreating] = useState(false)
  const [resetting, setResetting] = useState(false)
  const changed = changedDefaultRoles(permissions)
  const custom = roles.filter((r) => !r.system)
  const [group, setGroup] = useState<Group>('My workspace')
  const [kind, setKind] = useState<'default' | 'created'>('default')
  const [q, setQ] = useState('')
  const words = q.toLowerCase().split(/[\s,+]+/)
  // the newest created role first; every word typed has to be in the name, in any order
  const byHand = custom.filter((r) => !r.id.startsWith('team-')).reverse()
  const inKind = kind === 'default' ? roles.filter((r) => r.system) : [...byHand, ...custom.filter((r) => r.id.startsWith('team-'))]
  const listed = inKind.filter((r) => words.every((w) => r.name.toLowerCase().includes(w)))
  const { pageItems, pagerProps, setPage } = usePaged(listed, 16)
  const role = roles.find((r) => r.id === sel) ?? roles[0]
  const perms = permissions[role.id] ?? {}
  const fullAccess = FULL_ACCESS_ROLES.includes(role.id)
  const roleLocked = fullAccess || !!role.locked
  const locked = roleLocked || !canEdit
  const worksWith = (Object.keys(TEAMMATE_MODULE) as TeammateId[]).filter((t) => (perms[TEAMMATE_MODULE[t]] ?? []).includes('view'))

  return (
    <Page
      intro="A role decides which pages people can open and where they can create and manage records."
      actions={canEdit ? <><Btn variant="ghost" icon="restart_alt" onClick={() => setResetting(true)}>Reset to default</Btn><Btn icon="add_moderator" onClick={() => setCreating(true)}>Create role</Btn></> : <Pill tone="neutral"><Icon name="visibility" className="text-[13px]" />View only</Pill>}
    >
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
        <Panel title="Roles" icon="shield_person" right={<Pill tone="teal">{roles.length}</Pill>} bodyClass="p-3">
          <SubTabs className="mb-3" tabs={[{ id: 'default', label: 'Default', count: roles.length - custom.length }, { id: 'created', label: 'Created', count: custom.length }]} value={kind} onChange={(k) => { setKind(k); setQ(''); setPage(1) }} />
          {kind === 'created' && <SearchField value={q} onChange={(x) => { setQ(x); setPage(1) }} placeholder="Search, e.g. eva victor" className="mb-2" />}
          {listed.length === 0 && <p className="px-1 py-3 text-[12.5px] text-slate-500">{custom.length ? 'No roles match.' : 'No created roles yet.'}</p>}
          <ul className="space-y-0.5">
            {pageItems.map((r) => {
              const n = users.filter((u) => u.roleId === r.id).length
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => setSel(r.id)} className={cn('w-full rounded-lg border px-3 py-1 text-left transition-colors', r.id === role.id ? 'bg-[#dfe3fb]/45 border-[#b9c2f5]' : 'bg-white/60 border-white hover:bg-white')}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="text-[12.5px] font-semibold leading-snug text-slate-800">{r.name}</span>
                        {(r.locked || FULL_ACCESS_ROLES.includes(r.id))
                          ? <span className="material-symbols-outlined text-[13px] text-slate-500" title="Locked: permissions can’t be changed">lock</span>
                          : r.system && <span className="material-symbols-outlined text-[13px] text-[#3346d3]" title="Default role">verified</span>}
                      </span>
                      <span className="shrink-0 text-[11px] text-secondary tabular-nums">{n} {n === 1 ? 'user' : 'users'}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {listed.length > 16 && <Pager {...pagerProps} noun="roles" />}
        </Panel>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="glass rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-semibold text-slate-900">{role.name}</h2>
                {roleLocked && <Pill tone="neutral"><Icon name="lock" className="text-[13px]" />{fullAccess ? 'Locked · always full access' : 'Locked'}</Pill>}
                {!roleLocked && role.system && <Pill tone="info">Default role</Pill>}
                {!roleLocked && !role.system && <Pill tone="neutral">Created role</Pill>}
                {changed.some((r) => r.id === role.id) && <Pill tone="warn">Changed from default</Pill>}
              </div>
              <p className="text-[12.5px] text-secondary">{role.description}</p>
              {worksWith.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] text-secondary">Works with:</span>
                  {worksWith.map((t) => <span key={t} className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11.5px] text-slate-700">{TEAMMATE_LABEL[t]}</span>)}
                </div>
              )}
            </div>
          </div>

          <Panel title="What this role can do" icon="admin_panel_settings" right={<span className="text-[11.5px] text-secondary">— means the action doesn’t exist for that area</span>} bodyClass="p-0">
            <SubTabs<Group> className="mx-4" tabs={GROUPS.map((g) => ({ id: g, label: g, count: MODULES.filter((m) => m.group === g).length }))} value={group} onChange={setGroup} />
            <div className="overflow-x-auto p-2">
              <table className="w-full min-w-[420px] border-collapse">
                <thead><tr><th className={thCls}>Area</th>{ACTIONS.map((a) => <th key={a} className={thCls + ' text-center'} title={ACTION_HELP[a]}>{ACTION_LABEL[a]}</th>)}</tr></thead>
                <tbody>
                  {[group].map((g) => (
                    <Fragment key={g}>
                      {MODULES.filter((m) => m.group === g).map((m) => (
                        <tr key={m.id} className="border-t border-white/70">
                          <td className="px-3 py-1 text-[12.5px] text-slate-700">
                            <span className="flex items-center gap-2"><Icon name={m.icon} className="text-[17px] text-secondary" />{m.label}
                              {ALWAYS_ON.includes(m.id) && <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-500" title="Every role has this: it can’t be switched off"><Icon name="lock" className="text-[11px]" />Always on</span>}
                            </span>
                          </td>
                          {ACTIONS.map((a) => (
                            <td key={a} className="px-3 py-1">
                              <div className="flex justify-center">
                                {m.actions.includes(a) ? (
                                  <Check on={ALWAYS_ON.includes(m.id) || (perms[m.id] ?? []).includes(a)} disabled={locked || ALWAYS_ON.includes(m.id)} onClick={() => s.togglePerm(role.id, m.id, a)} label={`${ACTION_LABEL[a]} on ${m.label} for ${role.name}`} />
                                ) : <span className="text-slate-300">—</span>}
                              </div>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-white/60 px-4 py-2.5">
              {ACTIONS.map((a) => <span key={a} className="text-[11px] text-secondary"><b className="text-slate-600">{ACTION_LABEL[a]}</b>: {ACTION_HELP[a]}</span>)}
            </div>
          </Panel>

        </div>
      </div>

      {resetting && (
        <Modal open onClose={() => setResetting(false)} title="Reset default roles?" footer={<><Btn variant="ghost" onClick={() => setResetting(false)}>{changed.length ? 'Cancel' : 'Close'}</Btn>
          {changed.length > 0 && <Btn icon="restart_alt" onClick={() => { s.resetDefaultRoles(); setResetting(false); toast.success('Default roles are back to their original permissions') }}>Reset to default</Btn>}</>}>
          <div className="grid gap-3 text-[13px] leading-relaxed text-slate-600">
            {changed.length === 0 ? <p>All default roles already have their original permissions. There is nothing to reset.</p> : (
              <>
                <p>These default roles go back to their original permissions:</p>
                <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">{changed.map((r) => <li key={r.id}><Pill tone="warn">{r.name}</Pill></li>)}</ul>
              </>
            )}
            <p>{custom.length ? <>The <b className="font-medium text-slate-800">{custom.length} created {custom.length === 1 ? 'role stays exactly as it is' : 'roles stay exactly as they are'}</b>.</> : 'Roles you create are never reset.'} Users keep their roles.</p>
          </div>
        </Modal>
      )}

      {creating && (
        <RoleForm
          onClose={() => setCreating(false)}
          onSave={(name, description, copyFrom) => {
            const id = 'r' + Date.now()
            s.addRole({ id, name, description, system: false }, copyFrom || undefined)
            setSel(id)
            setKind('created'); setQ(''); setPage(1)
            setCreating(false)
            toast.success(`${name} role created`)
          }}
        />
      )}
    </Page>
  )
}

function RoleForm({ onClose, onSave }: { onClose: () => void; onSave: (n: string, d: string, copy: string) => void }) {
  const { roles } = useAdmin()
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [copy, setCopy] = useState('')
  const [err, setErr] = useState('')
  const submit = () => {
    if (!name.trim()) return setErr('Enter a role name.')
    if (roles.some((r) => r.name.toLowerCase() === name.trim().toLowerCase())) return setErr('A role with this name already exists.')
    onSave(name.trim(), desc.trim() || 'No description yet.', roles.find((r) => r.name === copy)?.id ?? '')
  }
  return (
    <Modal open onClose={onClose} title="Create role" footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn icon="add" onClick={submit}>Create role</Btn></>}>
      <div className="grid gap-3">
        <Field label="Role name" htmlFor="rf-name"><input id="rf-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Coding Auditor" /></Field>
        <Field label="Description" htmlFor="rf-desc"><textarea id="rf-desc" rows={2} className={inputCls} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What people with this role do" /></Field>
        <Field label="Start from an existing role" htmlFor="rf-copy" hint="Copies its permissions. You can change them after.">
          <Combobox id="rf-copy" value={copy} onChange={setCopy} options={roles.filter((r) => r.id !== 'superadmin').map((r) => r.name)} allLabel="Start empty (Dashboard and Tasks are always included)" />
        </Field>
        {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{err}</p>}
      </div>
    </Modal>
  )
}
