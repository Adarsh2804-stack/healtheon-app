import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { isClinicianRole, relTime, type AppUser } from '../data'
import { useAdmin } from '../store'
import { useLookupLabels } from '../lookups'
import { useMe } from '../access'
import { Avatar, Btn, Combobox, Empty, Field, Kpi, Modal, Page, Panel, Pill, SearchField, TableWrap, inputCls, tdCls, thCls } from '../ui'
import { Pager, usePaged } from '../../components/common/Pager'

const STATUS_TONE = { Active: 'good', Invited: 'info', Suspended: 'bad' } as const
/** every word typed has to be there, in any order: "victor eva" finds EVA + Victor */
const matches = (q: string, text: string) => q.toLowerCase().split(/[\s,+]+/).every((w) => text.toLowerCase().includes(w))
const blank: AppUser = { id: '', name: '', email: '', roleId: '', status: 'Invited', lastActive: '', mfa: true, branchIds: [] }

export default function Users() {
  const { can, role: myRole, me } = useMe()
  const { users, roles, saveUser, setUserStatus, branches } = useAdmin()
  const invited = users.filter((u) => u.status === 'Invited').length
  const branchNames = (u: AppUser) => (u.branchIds ?? []).map((id) => branches.find((b) => b.id === id)?.name).filter(Boolean) as string[]
  const canEdit = can('users', 'edit')
  const isSuper = myRole?.id === 'superadmin'
  // Only a Super Admin manages Super Admins, and nobody can suspend or re-role themselves here.
  const canManage = (u: AppUser) => canEdit && u.id !== me?.id && (u.roleId !== 'superadmin' || isSuper)
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState<AppUser | null>(null)

  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? ''

  const rows = useMemo(() => users.filter((u) =>
    matches(q, `${u.name} ${u.email} ${roleName(u.roleId)} ${u.npi ?? ''} ${u.speciality ?? ''}`) &&
    (!role || roleName(u.roleId) === role) && (!status || u.status === status)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [users, q, role, status, roles])
  const { pageItems, pagerProps } = usePaged(rows)

  return (
    <Page
      intro="Staff who sign in. People join only by invite: each person has one role (what they can open and do) and one or more branches (whose records they see)."
      actions={canEdit ? <Btn icon="person_add" onClick={() => setEditing({ ...blank })}>Invite user</Btn> : undefined}
    >
      <div className="grid shrink-0 grid-cols-1 gap-3 lg:grid-cols-3">
        <Kpi label="Active users" value={String(users.filter((u) => u.status === 'Active').length)} icon="group" compact highlight />
        <Kpi label="Invites not accepted yet" value={String(invited)} icon="mail" tone={invited ? 'warn' : 'good'} note={invited ? 'They have not signed in yet' : 'Everyone has signed in'} compact />
        <Kpi label="Suspended" value={String(users.filter((u) => u.status === 'Suspended').length)} icon="block" tone="bad" compact />
      </div>


      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#eceef4] px-3 py-2.5">
          <SearchField value={q} onChange={setQ} placeholder="Search name, email, role or NPI" className="w-full sm:w-64" />
          <Combobox value={role} onChange={setRole} options={roles.map((r) => r.name)} allLabel="All roles" className="w-full sm:w-60" />
          <Combobox value={status} onChange={setStatus} options={['Active', 'Invited', 'Suspended']} allLabel="Any status" className="w-full sm:w-36" />
          <span className="ml-auto text-[12px] text-secondary">{rows.length} of {users.length} users</span>
        </div>
        <TableWrap>
          <table className="w-full border-collapse rt-md-5 rt-md-3 rt-sm-2 rt-sm-4">
            <thead><tr><th className={thCls}>User</th><th className={thCls}>Role</th><th className={thCls}>Branches</th><th className={thCls}>Status</th><th className={thCls}>Last active</th><th className={thCls}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {pageItems.map((u) => (
                <tr key={u.id} className="border-t border-white/70 hover:bg-white/50">
                  <td className={tdCls}><div className="flex items-center gap-2.5"><Avatar name={u.name} size="w-7 h-7" /><p className="min-w-0 truncate"><span className="font-medium text-slate-800">{u.name}</span><span className="ml-2 text-[11.5px] text-slate-400">{u.email}</span></p></div></td>
                  <td className={tdCls}>{roles.some((r) => r.id === u.roleId) ? roleName(u.roleId) : <Pill tone="bad">No role · assign one</Pill>}
                    {isClinicianRole(roles.find((r) => r.id === u.roleId)) && <span className="block text-[11.5px] text-slate-500">{u.npi ? `NPI ${u.npi} · ${u.speciality ?? 'no speciality'}` : 'NPI and speciality missing'}</span>}</td>
                  <td className={tdCls + ' text-[12.5px]'}>{branchNames(u).length ? branchNames(u).join(', ') : <Pill tone="bad">No branch</Pill>}</td>
                  <td className={tdCls}><Pill tone={STATUS_TONE[u.status]} dot>{u.status}</Pill></td>
                  <td className={tdCls + ' whitespace-nowrap text-[12px]'}>{u.status === 'Invited' ? 'Not yet signed in' : relTime(u.lastActive)}</td>
                  <td className={tdCls}>
                    {canManage(u) && (
                      <div className="flex justify-end gap-1.5">
                        <Btn size="sm" variant="ghost" icon="edit" onClick={() => setEditing(u)}>Edit</Btn>
                        {u.status === 'Suspended'
                          ? <Btn size="sm" variant="soft" onClick={() => { setUserStatus(u.id, 'Active'); toast.success(`${u.name} can sign in again`) }}>Reactivate</Btn>
                          : <Btn size="sm" variant="danger" onClick={() => { setUserStatus(u.id, 'Suspended'); toast.success(`${u.name} suspended`) }}>Suspend</Btn>}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <Empty icon="person_search" title="No users match" text="Clear a filter or search for another name." />}
        </TableWrap>
        <Pager {...pagerProps} noun="users" className="border-t border-[#eceef4] px-4 pb-2.5" />
      </Panel>

      {editing && (
        <UserForm
          user={editing}
          allowSuper={isSuper}
          onClose={() => setEditing(null)}
          onSave={(u) => {
            const isNew = !u.id
            if (isNew && users.some((x) => x.email.toLowerCase() === u.email.toLowerCase())) { toast.error('Someone already uses that email'); return }
            saveUser(isNew ? { ...u, id: 'u' + Date.now() } : u, isNew)
            toast.success(isNew ? `Invite sent to ${u.email}` : `${u.name} updated`)
            setEditing(null)
          }}
        />
      )}
    </Page>
  )
}

function UserForm({ user, allowSuper, onClose, onSave }: { user: AppUser; allowSuper: boolean; onClose: () => void; onSave: (u: AppUser) => void }) {
  const { roles: allRoles, branches } = useAdmin()
  const roles = allRoles.filter((r) => allowSuper || r.id !== 'superadmin')
  const [f, setF] = useState<AppUser>(user)
  const [err, setErr] = useState('')
  const isNew = !user.id
  const specialities = useLookupLabels('ADMIN_SPECIALITY')
  const clinician = isClinicianRole(roles.find((r) => r.id === f.roleId))
  const rName = roles.find((r) => r.id === f.roleId)?.name ?? ''

  function submit() {
    if (!f.name.trim()) return setErr('Enter the person’s full name.')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return setErr('Enter a valid work email, for example biller@healtheon.ai.')
    if (!roles.some((r) => r.id === f.roleId)) return setErr('Every user must have a role. Choose one.')
    if (clinician && !/^[12]\d{9}$/.test(f.npi ?? '')) return setErr('Enter the clinician’s NPI: 10 digits, starting with 1 or 2.')
    if (clinician && !f.speciality) return setErr('Choose the clinician’s speciality.')
    if (!(f.branchIds ?? []).length) return setErr('Pick at least one branch (HQ sees every branch).')
    onSave({ ...f, npi: clinician ? f.npi : undefined, speciality: clinician ? f.speciality : undefined, name: f.name.trim(), email: f.email.trim() })
  }

  return (
    <Modal open onClose={onClose} title={isNew ? 'Invite user' : `Edit ${user.name}`} footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn icon={isNew ? 'send' : 'save'} onClick={submit}>{isNew ? 'Send invite' : 'Save changes'}</Btn></>}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label="Full name *" htmlFor="uf-name"><input id="uf-name" className={inputCls} value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} placeholder="e.g. Olivia Grant" /></Field>
        <Field label="Work email *" htmlFor="uf-email" hint="They sign in with this email and the password Demo@123 (the same for every user)."><input id="uf-email" type="email" className={inputCls} value={f.email} onChange={(e) => setF((x) => ({ ...x, email: e.target.value }))} placeholder="role@healtheon.ai" /></Field>
        <Field label="Role *" htmlFor="uf-role" hint="Required. Every user must have a role.">
          <Combobox id="uf-role" value={rName} onChange={(v) => setF((x) => ({ ...x, roleId: roles.find((r) => r.name === v)?.id ?? '' }))} options={roles.map((r) => r.name)} placeholder="Search roles" />
        </Field>
        {clinician && <>
          <Field label="NPI *" htmlFor="uf-npi" hint="National Provider Identifier, 10 digits"><input id="uf-npi" inputMode="numeric" autoComplete="off" className={inputCls} value={f.npi ?? ''} onChange={(e) => setF((x) => ({ ...x, npi: e.target.value.replace(/\D/g, '').slice(0, 10) }))} placeholder="e.g. 1356472098" /></Field>
          <Field label="Speciality *" htmlFor="uf-spec"><Combobox id="uf-spec" value={f.speciality ?? ''} onChange={(v) => setF((x) => ({ ...x, speciality: v }))} options={specialities} placeholder="Search specialities" /></Field>
        </>}
        {!isNew && <Field label="Status" htmlFor="uf-status"><Combobox id="uf-status" value={f.status} onChange={(v) => setF((x) => ({ ...x, status: (v || 'Active') as AppUser['status'] }))} options={['Active', 'Invited', 'Suspended']} /></Field>}
        <div className="sm:col-span-2">
          <p className="mb-1 text-[12px] font-medium text-slate-600">Branches * <span className="font-normal text-slate-400">(pick one or more; HQ sees every branch)</span></p>
          <div className="flex flex-wrap gap-1.5">
            {branches.filter((b) => b.active || (f.branchIds ?? []).includes(b.id)).map((b) => {
              const on = (f.branchIds ?? []).includes(b.id)
              return (
                <button key={b.id} type="button" aria-pressed={on} onClick={() => setF((x) => ({ ...x, branchIds: on ? (x.branchIds ?? []).filter((id) => id !== b.id) : [...(x.branchIds ?? []), b.id] }))}
                  className={on ? 'inline-flex items-center gap-1 rounded-full bg-[#3346d3] px-3 py-1 text-[12.5px] font-medium text-white' : 'inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[12.5px] text-slate-600 hover:border-[#3346d3]'}>
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{on ? 'check' : 'add'}</span>{b.name}{b.kind === 'HQ' ? ' (HQ)' : ''}
                </button>
              )
            })}
          </div>
        </div>
        {f.roleId && <p className="sm:col-span-2 rounded-lg bg-[#dfe3fb]/30 px-3 py-2 text-[12px] text-[#1f2a8a]">{roles.find((r) => r.id === f.roleId)?.description}</p>}
        {err && <p className="sm:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{err}</p>}
      </form>
    </Modal>
  )
}
