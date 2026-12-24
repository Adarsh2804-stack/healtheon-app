/* Organization: the HQ and its branches. Administrators add and edit branches and map people to them
   (a person can work in more than one). People mapped to the HQ see every branch; people mapped to
   branches see only those branches' records, on every page and in every Ask chat. */
import { useState } from 'react'
import { toast } from 'sonner'
import { type Branch } from '../data'
import { useAdmin } from '../store'
import { useMe } from '../access'
import { Avatar, Btn, Empty, Field, Icon, Modal, Page, Panel, Pill, inputCls, tdCls, thCls } from '../ui'
import { cn } from '../../utils/cn'

const blank: Branch = { id: '', name: '', code: '', kind: 'Branch', city: '', address: '', active: true }

export default function Organization() {
  const { can } = useMe()
  const canEdit = can('config', 'edit')
  const { branches, users, roles, saveBranch, setBranchPeople } = useAdmin()
  const [editing, setEditing] = useState<Branch | null>(null)
  const [people, setPeople] = useState<Branch | null>(null)
  const hq = branches.find((b) => b.kind === 'HQ')
  const list = branches.filter((b) => b.kind === 'Branch')
  const members = (id: string) => users.filter((u) => (u.branchIds ?? []).includes(id))
  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? ''

  const Card = ({ b }: { b: Branch }) => {
    const m = members(b.id)
    return (
      <tr className="border-t border-white/70 align-top">
        <td className={tdCls}>
          <p className="font-semibold text-slate-800">{b.name} <span className="ml-1 font-mono text-[11.5px] font-normal text-slate-400">{b.code}</span></p>
          <p className="text-[12px] text-slate-500">{b.address || b.city}</p>
        </td>
        <td className={tdCls}><Pill tone={b.kind === 'HQ' ? 'info' : 'neutral'}>{b.kind === 'HQ' ? 'HQ · sees all branches' : 'Branch'}</Pill></td>
        <td className={tdCls}>
          {m.length === 0 ? <span className="text-[12.5px] text-slate-400">No one yet</span> : (
            <div className="flex flex-wrap gap-1.5">
              {m.slice(0, 6).map((u) => <span key={u.id} title={`${u.email} · ${roleName(u.roleId)}`} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-0.5 pl-0.5 pr-2 text-[12px] text-slate-700"><Avatar name={u.name} size="w-5 h-5" />{u.name}</span>)}
              {m.length > 6 && <span className="text-[12px] text-slate-500">+{m.length - 6} more</span>}
            </div>
          )}
        </td>
        <td className={tdCls}><Pill tone={b.active ? 'good' : 'bad'} dot>{b.active ? 'Active' : 'Inactive'}</Pill></td>
        <td className={tdCls}>
          {canEdit && (
            <div className="flex justify-end gap-1.5">
              <Btn size="sm" variant="ghost" icon="group" onClick={() => setPeople(b)}>People</Btn>
              <Btn size="sm" variant="ghost" icon="edit" onClick={() => setEditing(b)}>Edit</Btn>
              {b.kind === 'Branch' && <Btn size="sm" variant={b.active ? 'danger' : 'soft'} onClick={() => { saveBranch({ ...b, active: !b.active }, false); toast.success(`${b.name} ${b.active ? 'deactivated' : 'reactivated'}`) }}>{b.active ? 'Deactivate' : 'Reactivate'}</Btn>}
            </div>
          )}
        </td>
      </tr>
    )
  }

  return (
    <Page
      intro="Your HQ and branches. Map people to the branches they work in: people at the HQ see every branch, people at a branch see only that branch's records."
      actions={canEdit ? <Btn icon="add_business" onClick={() => setEditing({ ...blank })}>Add branch</Btn> : undefined}
    >
      <Panel bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse rt-md-2 rt-sm-3">
            <thead><tr><th className={thCls}>Location</th><th className={thCls}>Type</th><th className={thCls}>People</th><th className={thCls}>Status</th><th className={thCls}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {hq && <Card b={hq} />}
              {list.map((b) => <Card key={b.id} b={b} />)}
            </tbody>
          </table>
          {!hq && list.length === 0 && <Empty icon="apartment" title="No locations yet" text="Add your HQ first, then its branches." />}
        </div>
      </Panel>

      {editing && <BranchForm branch={editing} hasHq={!!hq} codes={branches.filter((b) => b.id !== editing.id).map((b) => b.code.toUpperCase())}
        onClose={() => setEditing(null)}
        onSave={(b) => { const isNew = !b.id; saveBranch(isNew ? { ...b, id: 'br' + Date.now() } : b, isNew); toast.success(isNew ? `${b.name} added` : `${b.name} saved`); setEditing(null) }} />}
      {people && <PeopleForm branch={people} onClose={() => setPeople(null)}
        onSave={(ids) => { setBranchPeople(people.id, ids); toast.success(`People in ${people.name} updated`); setPeople(null) }} />}
    </Page>
  )
}

function BranchForm({ branch, hasHq, codes, onClose, onSave }: { branch: Branch; hasHq: boolean; codes: string[]; onClose: () => void; onSave: (b: Branch) => void }) {
  const [f, setF] = useState<Branch>(branch.id ? branch : { ...branch, kind: hasHq ? 'Branch' : 'HQ' })
  const [err, setErr] = useState('')
  const isNew = !branch.id
  function submit() {
    if (!f.name.trim()) return setErr('Enter the location name.')
    if (!/^[A-Za-z0-9]{2,6}$/.test(f.code.trim())) return setErr('The short code is 2 to 6 letters or numbers, for example CPK.')
    if (codes.includes(f.code.trim().toUpperCase())) return setErr('Another location already uses that code.')
    if (!f.city.trim()) return setErr('Enter the city.')
    onSave({ ...f, name: f.name.trim(), code: f.code.trim().toUpperCase(), city: f.city.trim(), address: f.address.trim() })
  }
  return (
    <Modal open onClose={onClose} title={isNew ? `Add ${f.kind === 'HQ' ? 'HQ' : 'branch'}` : `Edit ${branch.name}`}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn icon="save" onClick={submit}>{isNew ? 'Add' : 'Save changes'}</Btn></>}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label="Name *" htmlFor="br-name"><input id="br-name" className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Cedar Park Clinic" /></Field>
        <Field label="Short code *" htmlFor="br-code" hint="Unique, shown on records"><input id="br-code" className={inputCls} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="e.g. CPK" /></Field>
        <Field label="City *" htmlFor="br-city"><input id="br-city" className={inputCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="e.g. Austin, TX" /></Field>
        <Field label="Type" htmlFor="br-kind"><p id="br-kind" className="py-2 text-[13px] text-slate-700">{f.kind === 'HQ' ? 'HQ (sees every branch)' : 'Branch'}</p></Field>
        <div className="sm:col-span-2"><Field label="Address" htmlFor="br-addr"><input id="br-addr" className={inputCls} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="Street, city, state, ZIP" /></Field></div>
        {err && <p className="sm:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{err}</p>}
      </form>
    </Modal>
  )
}

function PeopleForm({ branch, onClose, onSave }: { branch: Branch; onClose: () => void; onSave: (ids: string[]) => void }) {
  const { users, roles } = useAdmin()
  const [sel, setSel] = useState<Set<string>>(new Set(users.filter((u) => (u.branchIds ?? []).includes(branch.id)).map((u) => u.id)))
  const [q, setQ] = useState('')
  const shown = users.filter((u) => !q.trim() || `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  return (
    <Modal open wide onClose={onClose} title={`People in ${branch.name}`}
      footer={<><span className="mr-auto self-center text-[12.5px] text-slate-500">{sel.size} selected</span><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn icon="save" onClick={() => onSave([...sel])}>Save</Btn></>}>
      <p className="mb-2 text-[12.5px] text-slate-500">Tick everyone who works here. A person can be in more than one branch.</p>
      <label className="mb-2 flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 focus-within:border-[#3346d3]">
        <Icon name="search" className="text-[18px] text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" className="min-w-0 flex-1 bg-transparent text-[13px] focus:outline-none" />
      </label>
      <ul className="m-0 grid max-h-[50vh] list-none gap-1 overflow-y-auto p-0 sm:grid-cols-2">
        {shown.map((u) => (
          <li key={u.id}>
            <label className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2', sel.has(u.id) ? 'border-[#c9cff5] bg-[#f3f5fe]' : 'border-slate-200 hover:bg-slate-50')}>
              <input type="checkbox" checked={sel.has(u.id)} onChange={() => toggle(u.id)} className="h-4 w-4 accent-[#3346d3]" />
              <Avatar name={u.name} size="w-7 h-7" />
              <span className="min-w-0 leading-tight"><span className="block truncate text-[13px] font-medium text-slate-800">{u.name}</span><span className="block truncate text-[11.5px] text-slate-500">{roles.find((r) => r.id === u.roleId)?.name} · {u.email}</span></span>
            </label>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
