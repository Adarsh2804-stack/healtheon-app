/* Connections to outside systems (clearinghouse, EHR, payer portals, ERA feeds, single sign-on).
   An administrator can pause or resume a feed, run it now, or sync it; every action is logged.
   Front end only: the developer connects these to the real integration jobs. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { logAudit } from './audit'

export type IntegrationState = 'connected' | 'paused' | 'delayed' | 'running'
export interface Integration {
  id: string; name: string; standard: string; teammate: string
  state: IntegrationState; lastSync: number; every: string; note?: string
}

const H = 3_600_000
const SEED: Integration[] = [
  { id: 'ch', name: 'Clearinghouse', standard: 'X12 270/271 · 278 · 837P · 835', teammate: 'EVA, Ari, Clara, Remy, Victor', state: 'connected', lastSync: Date.now() - 0.3 * H, every: 'Real time' },
  { id: 'ehr', name: 'EHR (Cerner / Oracle Health)', standard: 'HL7 FHIR R4', teammate: 'Cody', state: 'connected', lastSync: Date.now() - 0.1 * H, every: 'Every 5 minutes' },
  { id: 'hets', name: 'Payer portal: Medicare (HETS)', standard: 'X12 270/271', teammate: 'EVA', state: 'connected', lastSync: Date.now() - 0.2 * H, every: 'Real time' },
  { id: 'era', name: 'ERA feed: Cigna', standard: 'X12 835 · EFT', teammate: 'Remy', state: 'delayed', lastSync: Date.now() - 50 * H, every: 'Every hour', note: 'No remittance file in the last 2 days' },
  { id: 'sso', name: 'Single sign-on (SAML / Okta)', standard: 'SAML 2.0', teammate: 'Sign-in', state: 'connected', lastSync: Date.now() - 1 * H, every: 'On sign-in' },
]

export const STATE_WORD: Record<IntegrationState, string> = { connected: 'Connected', paused: 'Paused', delayed: 'Delayed', running: 'Running now' }

interface S {
  items: Integration[]
  pause: (id: string) => void
  resume: (id: string) => void
  run: (id: string) => void
  sync: (id: string) => void
}

export const useIntegrations = create<S>()(persist((set, get) => {
  const patch = (id: string, p: Partial<Integration>) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }))
  const name = (id: string) => get().items.find((i) => i.id === id)?.name ?? id
  const finish = (id: string, what: string) => setTimeout(() => {
    patch(id, { state: 'connected', lastSync: Date.now(), note: undefined })
    logAudit({ system: 'Integration', area: 'Configuration', action: `${what} finished`, target: name(id), detail: 'Connected · up to date' })
  }, 2500)
  return {
    items: SEED,
    pause: (id) => { patch(id, { state: 'paused' }); logAudit({ area: 'Configuration', action: 'Paused integration', target: name(id), detail: 'Nothing is sent or received until it is resumed' }) },
    resume: (id) => { patch(id, { state: 'connected', lastSync: Date.now() }); logAudit({ area: 'Configuration', action: 'Resumed integration', target: name(id) }) },
    run: (id) => { patch(id, { state: 'running' }); logAudit({ area: 'Configuration', action: 'Ran integration now', target: name(id) }); finish(id, 'Run') },
    sync: (id) => { patch(id, { state: 'running' }); logAudit({ area: 'Configuration', action: 'Started full sync', target: name(id), detail: 'Re-reads everything since the last good sync' }); finish(id, 'Sync') },
  }
}, { name: 'healtheon-integrations', version: 1, partialize: (s) => ({ items: s.items.map((i) => (i.state === 'running' ? { ...i, state: 'connected' as const } : i)) }) }))
