/* Which dashboard group a record counts in. The dashboard number and the list it opens (?view=...) both use this. */
import type { AuthRecord } from '../ari/priorAuth'
import type { ClaimRecord } from '../clara/claims'
import type { DenialCase } from '../victor/denials'

export type Group = 'todo' | 'moving' | 'done' | 'problem'
export const GROUP_LABEL: Record<Group, string> = { todo: 'To do: waiting for you', moving: 'In progress', done: 'Done', problem: 'Rejected or failed' }
export const groupParam = (v: string | null): Group | null => (v && v in GROUP_LABEL ? (v as Group) : null)

/** An approved request from Cody still has to be handed back to Cody for final coding. */
export const ariGroup = (r: AuthRecord): Group =>
  r.status === 'review_required' || (r.status === 'approved' && r.source === 'Cody') ? 'todo' : r.status === 'review_requested' ? 'moving' : r.status === 'denied' ? 'problem' : 'done'
export const claraGroup = (r: ClaimRecord): Group =>
  r.status === 'ready' || r.status === 'approved' ? 'todo' : r.status === 'submitted' ? 'moving' : r.status === 'accepted' ? 'done' : 'problem'
export const victorGroup = (r: DenialCase): Group =>
  r.status === 'review' ? 'todo' : r.status === 'appealed' ? 'moving' : r.status === 'overturned' ? 'done' : 'problem'
