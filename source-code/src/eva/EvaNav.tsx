/* EVA's own pages: Appointments · History · IPA plans (IPA plans: admins only). */
import { useMe } from '../admin/access'
import { Tabs } from './kit'

export function EvaNav() {
  const { isAdmin } = useMe()
  return (
    <Tabs items={[
      { id: 'appts', label: 'Appointments', to: '/eva', end: true },
      { id: 'history', label: 'History', to: '/eva/history' },
      ...(isAdmin ? [{ id: 'ipa', label: 'IPA plans', to: '/eva/ipa' }] : []),
      { id: 'ask', label: 'Ask Eva', to: '/eva/ask' },
    ]} />
  )
}
