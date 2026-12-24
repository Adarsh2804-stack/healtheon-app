/* Ask <teammate>: the full-page, ChatGPT-style assistant every AI teammate has (Ask Eva, Ask Cody, …).
   A teammate may pass an agent that does its work from chat; anything else goes to the grounded
   Q&A (POST /api/ask). Type or speak (the browser's speech recognition). Chats are kept in this browser. */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Page } from '../../admin/ui'
import { useMe } from '../../admin/access'
import { Markdown } from '../common/Markdown'
import { isAction, viewOnly } from '../../assistant/guard'
import { MODULE_OF } from '../../assistant/records'
import { AgentWelcome } from './AgentWelcome'
import { useAskTeammate } from '../../hooks/useAskAri'
import { useScrollToBottom } from '../../hooks/useScrollToBottom'
import { useAskStore, type AskTurn, type Teammate } from '../../store/askStore'
import { TEAMMATE_INFO, TeammateAvatar, isTeammate } from '../common/TeammateAvatar'
import { cn } from '../../utils/cn'
import type { AgentReply } from '../../eva/agent'
import { chatHistoryFor, groupChats } from '../../eva/chatHistory'

export interface AskConfig {
  teammate: Teammate
  /** Display name, e.g. "Eva" */
  name: string
  /** The teammate's own tabs, shown top left */
  nav: ReactNode
  suggestions: { title: string; hint: string }[]
  /** What the teammate can do, shown under the greeting */
  intro?: string
  /** Optional agent: does the work from chat; returns null to fall back to Q&A */
  agent?: { run: (q: string, me: string) => Promise<AgentReply | null>; reset: () => void }
  /** Fallback name for the signed-in person */
  role?: string
  /** 'panel': the slide-in assistant beside every page (no page frame, narrow layout) */
  variant?: 'page' | 'panel'
  /** panel: close button */
  onClose?: () => void
  /** a question to send as soon as the chat opens (from the header search) */
  queued?: string | null
  onQueuedSent?: () => void
}

// ── speech recognition (Chrome / Edge expose it as webkitSpeechRecognition) ──
interface SpeechResult { isFinal: boolean; 0: { transcript: string } }
interface SpeechEvent { resultIndex: number; results: ArrayLike<SpeechResult> }
interface Recognizer {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: ((e: SpeechEvent) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null
  start: () => void; stop: () => void
}
type RecognizerCtor = new () => Recognizer
const SpeechCtor: RecognizerCtor | undefined = typeof window === 'undefined' ? undefined
  : ((window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor }).SpeechRecognition
    ?? (window as unknown as { webkitSpeechRecognition?: RecognizerCtor }).webkitSpeechRecognition)

function Avatar({ id, name }: { id: string; name: string }) {
  if (isTeammate(id)) return <TeammateAvatar id={id} size={28} title={name} />
  if (id === 'healtheon') return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e4e8fd] to-[#c7ceea]" title={name}>
      <span className="material-symbols-outlined ms-fill text-[16px] text-[#3346d3]" aria-hidden="true">spa</span>
    </span>
  )
  return <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-800 text-[12px] font-semibold text-white">{name[0]}</span>
}

const NO_AGENT = { run: async () => null, reset: () => {} }

export function AskPage({ teammate, name, nav, suggestions, intro, agent = NO_AGENT, role = 'User', variant = 'page', onClose, queued, onQueuedSent }: AskConfig) {
  const panel = variant === 'panel'
  const useChatHistory = chatHistoryFor(teammate)
  const access = useMe()
  const { me } = access
  const navigate = useNavigate()
  const turns = useAskStore((s) => s.turns[teammate]) ?? []
  const add = useAskStore((s) => s.add)
  const clear = useAskStore((s) => s.clear)
  const load = useAskStore((s) => s.load)
  const { chats, activeId, sync: syncChat, setActive, removeChat } = useChatHistory()
  const [showHistory, setShowHistory] = useState(!panel)
  const [findChat, setFindChat] = useState('')
  const ask = useAskTeammate(teammate, `web-${teammate}`)
  const [text, setText] = useState('')
  const [working, setWorking] = useState(false)
  const [listening, setListening] = useState(false)
  const [micMsg, setMicMsg] = useState<string | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const rec = useRef<Recognizer | null>(null)
  const base = useRef('')
  const busy = working || ask.isPending
  const sentinel = useScrollToBottom(`${turns.length}:${busy}`, turns.length > 0)

  // grow the composer with its text, up to ~6 lines
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [text])
  useEffect(() => () => rec.current?.stop(), [])
  // a question handed over from the header search
  useEffect(() => {
    if (!queued) return
    onQueuedSent?.()
    void send(queued)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued])

  const reply = (t: Omit<AskTurn, 'role'>) => add(teammate, { role: 'ai', ...t })

  async function send(raw: string) {
    const q = raw.trim()
    if (!q || busy) return
    if (listening) rec.current?.stop()
    add(teammate, { role: 'user', text: q })
    setText('')
    // guardrail: a view-only role can ask questions here but can't change anything
    if (isTeammate(teammate) && isAction(q) && !access.can(MODULE_OF[teammate], 'edit')) {
      reply({ text: viewOnly(teammate, access.role?.name ?? ''), error: true })
      return
    }
    setWorking(true)
    try {
      const r = await agent.run(q, me?.name ?? role)
      if (r) {
        reply({ text: r.text, actions: r.actions, by: r.by, error: r.error })
        if (r.go) navigate(r.go)
        r.later?.then((l) => reply({ text: l.text, actions: l.actions, by: l.by ?? r.by }))
        return
      }
    } catch (e) {
      reply({ text: `Sorry, I couldn't do that: ${(e as Error).message}` })
      return
    } finally {
      setWorking(false)
    }
    ask.mutate(q, {
      onSuccess: (answer) => reply({ text: answer.text, answer }),
      onError: (e) => reply({ text: `Sorry, something went wrong: ${e.message}` }),
    })
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text) }
  }

  function toggleMic() {
    setMicMsg(null)
    if (listening) { rec.current?.stop(); return }
    if (!SpeechCtor) { setMicMsg('Voice input isn\'t available in this browser. Try Chrome or Edge.'); return }
    const r = new SpeechCtor()
    r.lang = 'en-US'; r.continuous = true; r.interimResults = true
    base.current = text ? `${text.trim()} ` : ''
    r.onresult = (e) => {
      let finalText = ''; let interim = ''
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) finalText += res[0].transcript; else interim += res[0].transcript
      }
      setText(`${base.current}${finalText}${interim}`.replace(/\s+/g, ' ').trimStart())
    }
    r.onerror = (e) => setMicMsg(e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? 'Microphone access was blocked. Allow the microphone for this site and try again.'
      : e.error === 'no-speech' ? 'I didn\'t hear anything. Tap the mic and try again.' : `Voice input stopped (${e.error}).`)
    r.onend = () => { setListening(false); rec.current = null; box.current?.focus() }
    rec.current = r
    try { r.start(); setListening(true) } catch { setMicMsg('Couldn\'t start the microphone.') }
  }

  // ── history: the open chat is saved as it changes; reopen or delete past chats ──
  useEffect(() => { syncChat(turns) }, [turns, syncChat])
  function newChat() { if (listening) rec.current?.stop(); clear(teammate); setActive(null); agent.reset(); setText('') }
  function openChat(id: string) {
    const c = chats.find((x) => x.id === id)
    if (!c || busy) return
    load(teammate, c.turns); setActive(id); agent.reset()
  }
  function deleteChat(id: string) {
    removeChat(id)
    if (id === activeId) { clear(teammate); agent.reset() }
  }
  const needle = findChat.trim().toLowerCase()
  const groups = groupChats(needle ? chats.filter((c) => c.title.toLowerCase().includes(needle) || c.turns.some((t) => t.text.toLowerCase().includes(needle))) : chats)

  const first = me?.name?.split(' ')[0]
  const empty = turns.length === 0
  const lastAi = turns.length - 1

  const Frame = panel ? PanelFrame : Page
  return (
    <Frame>
      <div className={cn('flex shrink-0 flex-wrap items-end justify-between gap-x-3', panel && 'items-center border-b border-slate-200 px-3 py-2')}>
        <div className="min-w-0 max-w-full overflow-hidden">{nav}</div>
        <div className={cn('ml-auto flex items-center gap-2', !panel && 'mb-2')}>
          <button type="button" onClick={() => setShowHistory((v) => !v)} aria-pressed={showHistory}
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium transition-colors',
              showHistory ? 'border-[#b9c2f5] bg-[#dfe3fb]/50 text-[#1f2a8a]' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')}>
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">history</span><span className={panel ? 'sr-only' : 'hidden sm:inline'}>History</span>{chats.length ? <span className="text-slate-400">{chats.length}</span> : null}
          </button>
          <button type="button" onClick={newChat} disabled={empty}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-default disabled:opacity-50">
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">edit_square</span><span className={panel ? 'sr-only' : 'hidden sm:inline'}>New chat</span>
          </button>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close assistant" title="Close (Esc)"
              className="grid h-8 w-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800">
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">close</span>
            </button>
          )}
        </div>
      </div>

      <div className={cn('flex min-h-0 flex-1', panel ? '' : 'gap-3')}>
      {showHistory && (
        <aside aria-label="Chat history" className={cn('flex w-full shrink-0 flex-col overflow-hidden bg-white', panel ? '' : 'rounded-lg border border-slate-200 sm:w-[250px]')}>
          <div className="shrink-0 border-b border-slate-100 p-2.5">
            <input value={findChat} onChange={(e) => setFindChat(e.target.value)} placeholder="Search chats" aria-label="Search chats"
              className="h-8 w-full rounded-md border border-slate-200 px-2.5 text-[12.5px] placeholder:text-slate-400 focus:border-[#3346d3] focus:outline-none" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-2">
            {groups.length === 0 ? (
              <p className="px-2 py-6 text-center text-[12.5px] text-slate-400">{chats.length ? 'No chats match.' : 'Your conversations will show here.'}</p>
            ) : groups.map((g) => (
              <div key={g.label} className="mb-2">
                <div className="px-2 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g.label}</div>
                {g.items.map((c) => (
                  <div key={c.id} className={cn('group flex items-center rounded-md', c.id === activeId ? 'bg-[#dfe3fb]/50' : 'hover:bg-slate-50')}>
                    <button type="button" onClick={() => { openChat(c.id); if (panel) setShowHistory(false) }} title={c.title}
                      className={cn('min-w-0 flex-1 truncate px-2 py-1.5 text-left text-[13px]', c.id === activeId ? 'font-medium text-[#1f2a8a]' : 'text-slate-700')}>
                      {c.title}
                    </button>
                    <button type="button" onClick={() => deleteChat(c.id)} aria-label={`Delete chat: ${c.title}`} title="Delete chat"
                      className="mr-1 grid h-6 w-6 shrink-0 place-items-center rounded text-slate-400 opacity-0 hover:bg-red-50 hover:text-red-600 focus:opacity-100 group-hover:opacity-100">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </aside>
      )}

      <section className={cn('min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white', panel ? (showHistory ? 'hidden' : 'flex') : cn('rounded-lg border border-slate-200', showHistory ? 'hidden sm:flex' : 'flex'))}>
        {/* conversation */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {empty ? (
            <AgentWelcome teammate={teammate} name={name} first={first} intro={intro} suggestions={suggestions} panel={panel} onSay={send} />
          ) : (
            <div className={cn('mx-auto flex max-w-[760px] flex-col gap-6 py-6', panel ? 'px-4' : 'px-4 sm:px-6')}>
              {turns.map((t, i) => t.role === 'user' ? (
                <div key={i} className="max-w-[80%] self-end whitespace-pre-wrap rounded-2xl bg-slate-100 px-4 py-2.5 text-[14px] text-slate-900">{t.text}</div>
              ) : (
                <div key={i} className="flex gap-3">
                  <Avatar id={t.by ?? teammate} name={t.by && isTeammate(t.by) ? TEAMMATE_INFO[t.by].name : name} />
                  <div className={cn('min-w-0 flex-1 pt-0.5 leading-relaxed text-slate-800', panel ? 'text-[13.5px]' : 'text-[14px]')}>
                    {t.by && isTeammate(t.by) && teammate === 'healtheon' && (
                      <p className="mb-1 text-[11.5px] font-semibold text-slate-500">{TEAMMATE_INFO[t.by].name} <span className="font-normal text-slate-400">· {TEAMMATE_INFO[t.by].role}</span></p>
                    )}
                    {t.error
                      ? <div role="alert" className="flex gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-800"><span className="material-symbols-outlined ms-fill mt-0.5 text-[18px] text-red-600" aria-hidden="true">lock</span><div className="min-w-0 flex-1 [&_strong]:text-red-900"><Markdown>{t.text}</Markdown></div></div>
                      : <Markdown>{t.text}</Markdown>}
                    {t.answer?.citations && t.answer.citations.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {t.answer.citations.map((c, j) => (
                          <span key={j} className="rounded-full border border-slate-200 px-2 py-0.5 text-[11.5px] text-slate-500">{c}</span>
                        ))}
                      </div>
                    )}
                    {t.actions && t.actions.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {t.actions.map((a) => {
                          // answer buttons only work on the latest message; page links always work
                          const stale = !!a.say && i !== lastAi
                          return (
                            <button key={a.label} type="button" disabled={stale || (busy && !!a.say)}
                              onClick={() => (a.to ? navigate(a.to) : a.say && send(a.say))}
                              className={cn('inline-flex h-8 items-center rounded-md px-3 text-[12.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                                a.primary ? 'bg-[#3346d3] text-white hover:bg-[#2a3bb8]' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50')}>
                              {a.label}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex items-center gap-3">
                  <Avatar id={teammate} name={name} />
                  <span className="flex gap-1" aria-label={`${name} is working`}>
                    {[0, 1, 2].map((k) => <span key={k} className="h-2 w-2 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${k * 150}ms` }} />)}
                  </span>
                </div>
              )}
              <div ref={sentinel} aria-hidden="true" />
            </div>
          )}
        </div>

        {/* composer */}
        <div className={cn('shrink-0 pb-4 pt-2', panel ? 'px-3' : 'px-6')}>
          <form onSubmit={(e) => { e.preventDefault(); send(text) }}
            className={cn('mx-auto flex max-w-[760px] items-end gap-2 rounded-2xl border bg-white px-4 py-2.5 shadow-sm focus-within:ring-2 focus-within:ring-[#3346d3]/15',
              listening ? 'border-[#3346d3]' : 'border-slate-300 focus-within:border-[#3346d3]')}>
            <textarea ref={box} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey}
              placeholder={listening ? 'Listening… speak now' : `Tell ${name} what to do, or ask a question…`} aria-label={`Message ${name}`}
              className="max-h-40 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none" />
            <button type="button" onClick={toggleMic} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Speak instead of typing'} title={listening ? 'Stop listening' : 'Speak instead of typing'}
              className={cn('relative grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors',
                listening ? 'bg-[#3346d3] text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800')}>
              {listening && <span className="absolute inset-0 animate-ping rounded-full bg-[#3346d3]/30" aria-hidden="true" />}
              <span className="material-symbols-outlined relative text-[19px]" aria-hidden="true">{listening ? 'stop' : 'mic'}</span>
            </button>
            <button type="submit" disabled={!text.trim() || busy} aria-label="Send"
              className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors',
                text.trim() && !busy ? 'bg-[#3346d3] text-white hover:bg-[#2a3bb8]' : 'bg-slate-200 text-slate-400')}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_upward</span>
            </button>
          </form>
          <p role={micMsg ? 'alert' : undefined} className={cn('mx-auto mt-1.5 max-w-[760px] text-center text-[11.5px]', micMsg ? 'text-red-600' : 'text-slate-400')}>
            {micMsg ?? `${name} asks before saving or deleting anything. Check important details before acting on them.`}
          </p>
        </div>
      </section>
      </div>
    </Frame>
  )
}

function PanelFrame({ children }: { children: ReactNode }) {
  return <div className="flex h-full min-h-0 flex-col bg-white">{children}</div>
}
