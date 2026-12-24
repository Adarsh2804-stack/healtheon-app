/* The AI teammates' portraits (in colour), used for every teammate icon:
   the menu, tables, previews and chats, so they look the same across the platform. */
import { cn } from '../../utils/cn'
import { AVATARS } from '../../assets/avatars'

export type TeammateKey = 'eva' | 'ari' | 'cody' | 'clara' | 'remy' | 'victor'

export const TEAMMATE_INFO: Record<TeammateKey, { name: string; role: string }> = {
  eva: { name: 'Eva', role: 'Eligibility & Verification' },
  ari: { name: 'Ari', role: 'Prior Authorization' },
  cody: { name: 'Cody', role: 'Clinical Coding' },
  clara: { name: 'Clara', role: 'Claims Management' },
  remy: { name: 'Remy', role: 'Payment Reconciliation' },
  victor: { name: 'Victor', role: 'Denials & Appeals' },
}

export function isTeammate(id: string): id is TeammateKey {
  return id in TEAMMATE_INFO
}

export function TeammateAvatar({ id, size = 24, className, title }: { id: TeammateKey; size?: number; className?: string; title?: string }) {
  return (
    <img src={AVATARS[id]} alt={title ?? TEAMMATE_INFO[id].name} title={title} width={size} height={size}
      className={cn('shrink-0 rounded-full object-cover ring-1 ring-black/10', className)} style={{ width: size, height: size }} draggable={false} />
  )
}
