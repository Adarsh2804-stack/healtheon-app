/**
 * ClaraDashboard (/clara) — entry point into Clara's claim-submission slice.
 *
 * Two sub-tabs so the page fits on one screen:
 *   • Ready for claim review — Cody-coded patients Clara hasn't processed yet
 *   • Claim history — real, dynamic, Postgres-backed (GET /api/clara/claims, like
 *     Ari's/Cody's History page); every patient Clara has processed at least once is
 *     one click away from its 837P review screen.
 * Both lists are paginated ten rows at a time.
 */
import { useEffect, useState } from 'react'
import { ClaraHistoryTable } from '../components/clara/ClaraHistoryTable'
import { ClaraReadyList } from '../components/clara/ClaraReadyList'
import { SubTabs } from '../components/common/SubTabs'
import { useClaraReadyPatients, useClaraClaims } from '../hooks/useClara'

type ClaraTab = 'ready' | 'history'

export default function ClaraDashboard() {
  const { data: ready, isLoading: readyLoading } = useClaraReadyPatients()
  const { data: claims } = useClaraClaims()
  const readyCount = ready?.items?.length ?? 0
  const [tab, setTab] = useState<ClaraTab>('ready')
  const [touched, setTouched] = useState(false)

  // Open on the claim history when nothing is waiting for review (until the user picks a tab).
  useEffect(() => {
    if (!touched && !readyLoading) setTab(readyCount > 0 ? 'ready' : 'history')
  }, [readyCount, readyLoading, touched])

  return (
    <div className="h-full min-h-0 flex flex-col gap-4">
      <SubTabs
        className="shrink-0"
        tabs={[
          { id: 'ready', label: 'Ready for claim review', count: readyCount },
          { id: 'history', label: 'Claim history', count: claims?.items?.length ?? 0 },
        ]}
        value={tab}
        onChange={(v) => { setTouched(true); setTab(v) }}
      />

      <div className="flex-1 min-h-0 overflow-y-auto">
        {tab === 'ready' ? <ClaraReadyList /> : <ClaraHistoryTable />}
      </div>
    </div>
  )
}
