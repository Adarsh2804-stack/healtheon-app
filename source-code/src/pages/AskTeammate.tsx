/**
 * Grounded chat page for a single teammate (Cody or Ari) over POST /api/ask.
 * This is the conversational Q&A engine — DISTINCT from Cody's note-coding page
 * (Chat.tsx / "Code a Note"). Natural-language questions go through /api/ask →
 * zAskAnswer (no timings_ms), which is why grounded questions never hit the
 * coding pipeline's timings_ms.total requirement.
 *
 * Layout mirrors Code a Note: a fixed header, a single internally-scrolling
 * message region, and a pinned composer — so the conversation never scrolls
 * behind the input. Input + auto-scroll are the SHARED Composer / useScrollToBottom
 * used by Code a Note, not a bespoke copy.
 */
import { ShieldCheck, Stethoscope, Trash2, X, Gavel, BadgeCheck, FileText, Banknote, HelpCircle } from 'lucide-react'
import { useAskTeammate } from '../hooks/useAskAri'
import { useAskStore, type Teammate } from '../store/askStore'
import { useScrollToBottom } from '../hooks/useScrollToBottom'
import { Composer } from '../components/chat/Composer'
import { Markdown } from '../components/common/Markdown'
import type { AskAnswer } from '../types/chatSchemas'

const CFG: Record<Teammate, {
  name: string; subtitle: string; accent: string; Icon: typeof ShieldCheck; prefills: string[]
}> = {
  cody: {
    name: 'Ask Cody',
    subtitle: 'Grounded Q&A over coded notes — ICD-10 / CPT / DRG, evidence, and gaps.',
    accent: 'var(--cody,#3d50dc)',
    Icon: Stethoscope,
    prefills: [
      'How many patients have ICD codes assigned?',
      'What ICD-10 codes did Cody assign to Grace Harlow?',
      'Which notes have documentation gaps?',
    ],
  },
  ari: {
    name: 'Ask Ari',
    subtitle: 'Grounded prior-authorization Q&A over the case record + payer policy.',
    accent: 'var(--ari,#7c50c9)',
    Icon: ShieldCheck,
    prefills: [
      "Why was Linda Martinez's lumbar MRI denied?",
      'Which cases are awaiting my decision?',
      'How many patients have prior auth approved?',
    ],
  },
  victor: {
    name: 'Ask Victor',
    subtitle: 'Grounded denials Q&A — categories, dollars at stake, deadlines, and root cause.',
    accent: 'var(--victor,#c0392b)',
    Icon: Gavel,
    prefills: [
      'How many denials are in the queue?',
      'Which denials are at risk of missing the filing deadline?',
      'How much money is at stake across all denials?',
    ],
  },
  eva: {
    name: 'Ask Eva',
    subtitle: 'Grounded eligibility Q&A — coverage status, plan benefits, and payer responses.',
    accent: 'var(--eva,#2d7ff9)',
    Icon: BadgeCheck,
    prefills: [
      'How many patients have active coverage?',
      'Which eligibility checks were rejected and why?',
      'Which payers do we verify against most?',
    ],
  },
  clara: {
    name: 'Ask Clara',
    subtitle: 'Grounded claims Q&A — charges, service lines, and submission status.',
    accent: 'var(--clara,#e08c1a)',
    Icon: FileText,
    prefills: [
      "What's the total billed charge across all claims?",
      'Which claims are institutional vs professional?',
      'Which claims have not been submitted yet?',
    ],
  },
  remy: {
    name: 'Ask Remy',
    subtitle: 'Grounded remittance Q&A — payments, underpayments, and adjustment reasons.',
    accent: 'var(--remy,#1f9d68)',
    Icon: Banknote,
    prefills: [
      'Which claims were underpaid?',
      'What are the most common adjustment reasons?',
      'What posting exceptions are still unresolved?',
    ],
  },
  healtheon: {
    name: 'Ask Healtheon',
    subtitle: 'Your assistant across every AI teammate.',
    accent: '#3346d3',
    Icon: Banknote,
    prefills: ['What is waiting on me?'],
  },
}

/** Shared channel chrome, so the dock launcher and the panel header never drift apart. */
export const CHANNEL_LABEL = Object.fromEntries(
  (Object.keys(CFG) as Teammate[]).map((t) => [t, CFG[t].name])
) as Record<Teammate, string>
export const CHANNEL_ACCENT = Object.fromEntries(
  (Object.keys(CFG) as Teammate[]).map((t) => [t, CFG[t].accent])
) as Record<Teammate, string>

/**
 * The question the demo data actually planned, when a follow-up was rewritten from
 * conversation context. Returns null when nothing was inherited, so a self-contained
 * question renders without noise.
 */
function resolvedFrom(answer?: AskAnswer): string | null {
  const memory = answer?.memory as { standalone_question?: string; resolution?: { status?: string } } | undefined
  if (!memory?.standalone_question) return null
  if (memory.resolution?.status !== 'resolved') return null
  return memory.standalone_question
}

export default function AskTeammate({ teammate, onClose }: { teammate: Teammate; onClose?: () => void }) {
  const cfg = CFG[teammate]
  const sessionId = `web-${teammate}` // stable so demo data coref persists across turns
  // Persisted store — the conversation survives navigating away and back.
  const turns = useAskStore((s) => s.turns[teammate]) ?? []
  const add = useAskStore((s) => s.add)
  const clearChat = useAskStore((s) => s.clear)
  const ask = useAskTeammate(teammate, sessionId)

  // Auto-scroll to the newest turn (and when the "thinking…" row toggles).
  const sentinelRef = useScrollToBottom(`${turns.length}:${ask.isPending}`, turns.length > 0)

  function send(qRaw: string) {
    const q = qRaw.trim()
    if (!q || ask.isPending) return
    add(teammate, { role: 'user', text: q })
    ask.mutate(q, {
      onSuccess: (answer) => add(teammate, { role: 'ai', text: answer.text, answer }),
      onError: (e) => add(teammate, { role: 'ai', text: `Error: ${e.message}` }),
    })
  }

  const { Icon } = cfg
  const label = cfg.name.replace('Ask ', '')

  return (
    <div className="flex flex-col h-full w-full px-4 py-4">
      {/* Header — pinned */}
      <div className="shrink-0 flex items-start justify-between gap-3 pb-4">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-extrabold truncate">{cfg.name}</h1>
          <p className="text-muted text-xs">{cfg.subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {turns.length > 0 && (
            <button onClick={() => clearChat(teammate)}
              className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-danger border border-border rounded-md px-2 py-1.5">
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          )}
          {onClose && (
            <button onClick={onClose} aria-label="Close chat"
              className="inline-flex items-center justify-center h-8 w-8 rounded-md text-muted hover:text-foreground hover:bg-muted-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable message list — only this scrolls */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="flex flex-col gap-4 py-2 min-h-full">
          {turns.length === 0 ? (
            /* Empty state */
            <div className="flex flex-1 flex-col items-center justify-center py-12">
              <div className="glass rounded-2xl p-6 text-center max-w-lg">
                <Icon className="h-8 w-8 mx-auto" style={{ color: cfg.accent }} />
                <div className="font-display font-semibold mt-2">Ask a question</div>
                <div className="flex flex-wrap gap-2 justify-center mt-4">
                  {cfg.prefills.map((p) => (
                    <button key={p} onClick={() => send(p)}
                      className="rounded-full border border-dashed border-border px-3 py-1.5 text-xs text-muted hover:text-foreground bg-card">
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            turns.map((t, i) =>
              t.role === 'user' ? (
                <div key={i} className="self-end max-w-[70%] rounded-lg bg-primary text-primary-foreground px-4 py-2.5 text-sm whitespace-pre-wrap">
                  {t.text}
                </div>
              ) : (
                <div key={i} className="flex flex-col gap-2 w-full">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <span className="grid place-items-center h-6 w-6 rounded-full text-white" style={{ background: cfg.accent }}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {label}
                  </div>
                  <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3">
                    {/* A clarification is a QUESTION back to the user, not a finding — the
                        reference was ambiguous and Cody refused to guess a patient. */}
                    {t.answer?.clarification ? (
                      <span className="self-start inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-warning/10 text-warning">
                        <HelpCircle className="h-3.5 w-3.5" /> needs clarification
                      </span>
                    ) : (
                      t.answer?.strategy && (
                        <span className="self-start inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold"
                          style={{ background: `color-mix(in srgb, ${cfg.accent} 10%, transparent)`, color: cfg.accent }}>
                          {t.answer.strategy} retrieval{t.answer.llm_used ? ' · llm' : ' · deterministic'}
                          {t.answer.abstained ? ' · abstained' : ''}
                        </span>
                      )
                    )}
                    <Markdown>{t.text}</Markdown>
                    {/* Show when the answer relied on inherited context, so a wrong
                        resolution is visible rather than silent. */}
                    {resolvedFrom(t.answer) && (
                      <div className="text-xs text-muted italic">
                        Understood as: “{resolvedFrom(t.answer)}”
                      </div>
                    )}
                    {t.answer?.citations && t.answer.citations.length > 0 && (
                      <div className="text-xs text-muted border-t border-border pt-2">
                        <span className="font-medium">Sources:</span>{' '}
                        {t.answer.citations.map((c, j) => (
                          <span key={j} className="inline-block mr-2" style={{ color: cfg.accent }}>[{c}]</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            )
          )}
          {ask.isPending && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <span className="grid place-items-center h-6 w-6 rounded-full text-white" style={{ background: cfg.accent }}>
                <Icon className="h-3.5 w-3.5" />
              </span>
              {label} is thinking…
            </div>
          )}
          {/* Scroll sentinel — always at the bottom of the list */}
          <div ref={sentinelRef} aria-hidden="true" />
        </div>
      </div>

      {/* Composer — pinned; only the list above scrolls. Shared with Code a Note,
          minus the note-upload button and footer Clear (Clear lives in the header). */}
      <div className="shrink-0 pt-3">
        <Composer
          onSend={send}
          isPending={ask.isPending}
          placeholder="Ask a question…"
          showUpload={false}
          showClear={false}
        />
      </div>
    </div>
  )
}
