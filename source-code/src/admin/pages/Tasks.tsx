import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Combobox, Empty, Icon, Page, Panel, SearchField, TableWrap, tdCls, thCls } from '../ui'
import { Pager, usePaged } from '../../components/common/Pager'
import { TeammateAvatar } from '../../components/common/TeammateAvatar'
import { OWNER_LABEL, useTodos, type TaskOwner } from '../../tasks/todo'

/* Tasks: a plain to-do list. Each row is a record waiting for you to act; open it to do the work.
   A task disappears from the list as soon as the work is done. */
export default function Tasks() {
  const navigate = useNavigate()
  const todos = useTodos()
  const [owner, setOwner] = useState('')
  const [q, setQ] = useState('')

  const owners = [...new Set(todos.map((t) => t.owner))]
  const rows = useMemo(() => todos.filter((t) =>
    (!owner || OWNER_LABEL[t.owner] === owner) &&
    (!q || `${t.action} ${t.recordId} ${t.who}`.toLowerCase().includes(q.toLowerCase())),
  ), [todos, owner, q])
  const { pageItems, pagerProps } = usePaged(rows)

  return (
    <Page intro="Work waiting for you. Open a task to do it; it leaves the list when it’s done.">
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#eceef4] px-3 py-2.5">
          <SearchField value={q} onChange={setQ} placeholder="Search by task, ID or name" className="w-full sm:w-64" />
          {owners.length > 1 && <Combobox value={owner} onChange={setOwner} options={owners.map((o) => OWNER_LABEL[o])} allLabel="All teammates" className="w-full sm:w-52" />}
          <span className="ml-auto text-[12px] text-secondary">{rows.length} to do</span>
        </div>
        <TableWrap>
          <table className="w-full border-collapse rt-sm-4">
            <thead><tr><th className={thCls}>To do</th><th className={thCls}>Record</th><th className={thCls}>Name</th><th className={thCls}>Teammate</th><th className={thCls}><span className="sr-only">Open</span></th></tr></thead>
            <tbody>
              {pageItems.map((t) => (
                <tr key={t.key} onClick={() => navigate(t.to)} className="group cursor-pointer border-t border-white/70 hover:bg-white/60">
                  <td className={tdCls + ' py-2.5'}>
                    <Link to={t.to} onClick={(e) => e.stopPropagation()} className="flex items-center gap-2.5 font-medium text-slate-800 group-hover:text-primary">
                      <span className="h-4 w-4 shrink-0 rounded-full border-[1.5px] border-slate-300 group-hover:border-primary" aria-hidden="true" />
                      {t.action}
                    </Link>
                  </td>
                  <td className={tdCls + ' whitespace-nowrap font-mono text-[12px]'}>{t.recordId}</td>
                  <td className={tdCls + ' whitespace-nowrap'}>{t.who}</td>
                  <td className={tdCls}><OwnerTag owner={t.owner} /></td>
                  <td className={tdCls + ' text-right'}><Icon name="arrow_forward" className="text-[18px] text-slate-300 transition-colors group-hover:text-primary" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <Empty icon="task_alt" title={todos.length ? 'No tasks match' : 'You’re all caught up'} text={todos.length ? 'Clear the search or the teammate filter.' : 'New work shows up here when a record needs you.'} />}
        </TableWrap>
        <Pager {...pagerProps} noun="tasks" className="border-t border-[#eceef4] px-4 pb-2.5" />
      </Panel>
    </Page>
  )
}

export function OwnerTag({ owner }: { owner: TaskOwner }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] text-slate-600">
      {owner === 'admin'
        ? <span className="grid h-5 w-5 place-items-center rounded-full bg-[#eef0fd]"><Icon name="person_add" className="text-[13px] text-[#3346d3]" /></span>
        : <TeammateAvatar id={owner} size={20} />}
      {OWNER_LABEL[owner]}
    </span>
  )
}
