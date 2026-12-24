/**
 * Settings page — demo data connection, batch processing preferences, appearance.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Server, Layers, Palette, Sparkles, AlertTriangle, RotateCcw } from 'lucide-react'
import { getHealth } from '../api/endpoints'
import { useSettingsStore } from '../store/settingsStore'
import { useThresholdStore } from '../store/thresholdStore'
import { useAskStore } from '../store/askStore'
import { useResetWorkspace } from '../hooks/useResetWorkspace'
import { Card, CardContent, CardHeader, CardTitle } from '../components/common/Card'
import { Button } from '../components/common/Button'
import { Input } from '../components/common/Input'
import { Toggle } from '../admin/ui'
import { SubTabs } from '../components/common/SubTabs'

type Section = 'connection' | 'processing' | 'copilot' | 'appearance' | 'danger'
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'connection', label: 'Backend connection' },
  { id: 'processing', label: 'Batch processing' },
  { id: 'copilot', label: 'Copilot' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'danger', label: 'Danger zone' },
]

export default function SettingsPage() {
  const { ehrBatchLimit, setEhrBatchLimit, copilotEnabled, setCopilotEnabled } =
    useSettingsStore()
  // Ari Copilot (human gate) ⇔ autopilot OFF. Copilot ON = every case waits for a human.
  const { autopilot, thr, setAutopilot } = useThresholdStore()
  const ariCopilot = !autopilot
  const [testing, setTesting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [section, setSection] = useState<Section>('connection')
  const reset = useResetWorkspace()
  const clearAllChats = useAskStore((s) => s.clearAll)

  function doReset() {
    reset.mutate(undefined, {
      onSuccess: (r) => {
        // The server wiped the conversation threads (chat_memory.*), but chat turns are
        // ALSO persisted to localStorage — without this the panels keep showing messages
        // about patients and claims that no longer exist.
        clearAllChats()
        toast.success(`Reset complete — kept ${r.notes_kept} note(s). Re-run the pipeline (Connect to EHR).`)
        setConfirming(false)
      },
      onError: (e) => toast.error((e as { message?: string }).message ?? 'Reset failed'),
    })
  }

  async function testConnection() {
    setTesting(true)
    try {
      await getHealth()
      toast.success('Connected to Cody API')
    } catch {
      toast.error("Something went wrong. Reload the page to try again.")
    } finally {
      setTesting(false)
    }
  }

  // Relative by default → the SPA calls /api/* same-origin and the reverse proxy
  // routes to Cody. Shows "(same-origin /api)" unless an absolute base is pinned.
  const apiBase = 'Built-in demo data (runs in your browser)'

  return (
    <div className="max-w-3xl space-y-4">
      <SubTabs tabs={SECTIONS} value={section} onChange={setSection} />

      {/* ── Backend connection ─────────────────────────────────────────────── */}
      {section === 'connection' && <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-muted" aria-hidden="true" />
            <CardTitle className="text-base">Backend connection</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="pt-0 space-y-4">
          <div>
            <p className="text-xs text-muted mb-1">API base URL</p>
            <code className="text-sm font-mono text-foreground bg-muted-surface rounded px-2 py-1 inline-block">
              {apiBase}
            </code>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void testConnection()}
            loading={testing}
          >
            Test connection
          </Button>
        </CardContent>
      </Card>}

      {/* ── Batch processing ───────────────────────────────────────────────── */}
      {section === 'processing' && <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-muted" aria-hidden="true" />
            <CardTitle className="text-base">Batch processing</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <label
            htmlFor="settings-batch-limit"
            className="block text-sm font-medium text-foreground mb-1.5"
          >
            Default batch limit
          </label>
          <Input
            id="settings-batch-limit"
            type="number"
            min={1}
            max={500}
            value={ehrBatchLimit}
            onChange={(e) => setEhrBatchLimit(Math.max(1, Number(e.target.value)))}
            className="w-32"
          />
          <p className="text-xs text-muted mt-1.5">
            Max notes to process per EHR import run. Saved automatically to this browser.
          </p>
        </CardContent>
      </Card>}

      {/* ── Copilot ────────────────────────────────────────────────────────── */}
      {section === 'copilot' && <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-muted" aria-hidden="true" />
            <CardTitle className="text-base">Copilot</CardTitle>
          </div>
          <p className="text-xs text-muted mt-1">
            Keep a human in the loop (Copilot) or let strong cases run themselves
            (Autopilot). Both teammates default to Copilot.
          </p>
        </CardHeader>
        <CardContent className="pt-0 divide-y divide-border">
          {/* Cody */}
          <ToggleRow
            checked={copilotEnabled}
            onToggle={() => setCopilotEnabled(!copilotEnabled)}
            title="Cody — code review &amp; approve"
            desc={
              copilotEnabled
                ? 'On (Copilot): the note view shows edit / add / remove and an Approve button so a reviewer can curate codes and persist the approved set.'
                : 'Off (Autopilot): Cody auto-finalizes codes — no review controls on the note view.'
            }
          />
          {/* Ari */}
          <ToggleRow
            checked={ariCopilot}
            onToggle={() => setAutopilot(ariCopilot)}
            title="Ari — human review before prior-auth submit"
            desc={
              ariCopilot
                ? 'On (Copilot): every prior-auth case waits for your decision at the human gate — the safe default.'
                : `Off (Autopilot): strong, complete cases (score ≥ ${thr}%, no blocking gaps) submit automatically; everything else still waits for you.`
            }
          />
        </CardContent>
      </Card>}

      {/* ── Appearance ─────────────────────────────────────────────────────── */}
      {section === 'appearance' && <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-muted" aria-hidden="true" />
            <CardTitle className="text-base">Appearance</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <p className="text-sm font-medium text-foreground">Theme: Light</p>
          <p className="text-xs text-muted mt-1">
            Dark mode coming soon — the token system is already structured for it.
          </p>
        </CardContent>
      </Card>}

      {/* ── Danger zone ────────────────────────────────────────────────────── */}
      {section === 'danger' && <Card className="border border-danger/30">
        <CardHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-danger" aria-hidden="true" />
            <CardTitle className="text-base text-danger">Danger zone</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <p className="text-sm font-medium text-foreground">Reset workspace</p>
          <p className="text-xs text-muted mt-1 mb-3">
            Keeps your uploaded <strong>doctor notes</strong> but clears everything the
            pipeline generated — all codes, Ari cases, and pipeline state (plus job history)
            — and resets every note to <strong>pending</strong> so you can re-run the whole
            pipeline on the same notes. Your notes are not deleted.
          </p>
          {!confirming ? (
            <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
              <RotateCcw className="h-4 w-4 mr-1.5" aria-hidden="true" />
              Reset
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-danger font-medium">Reset workspace? Notes are kept.</span>
              <Button variant="danger" size="sm" loading={reset.isPending} onClick={doReset}>
                Yes, reset
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={reset.isPending}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
            </div>
          )}
        </CardContent>
      </Card>}
    </div>
  )
}

// ── Toggle row ──────────────────────────────────────────────────────────────
// A labelled on/off switch (shared by the Copilot card's Cody + Ari rows).

interface ToggleRowProps {
  checked: boolean
  onToggle: () => void
  title: string
  desc: string
}

function ToggleRow({ checked, onToggle, title, desc }: ToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <span className="flex flex-col">
        <span className="text-sm font-medium text-foreground">{title}</span>
        <span className="text-xs text-muted mt-1">{desc}</span>
      </span>
      <Toggle checked={checked} onChange={onToggle} label={title} />
    </div>
  )
}
