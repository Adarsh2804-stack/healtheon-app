/**
 * Composer — the floating, sticky bottom input for the chat page.
 *
 * Look: a rounded "pill" card (Google-style large radius) that floats above the
 * message list with a soft shadow. Inside, left-to-right:
 *   [upload note]  [auto-growing textarea]  [circular send]
 *
 * Features:
 * - Upload a clinical note from a text file (.txt/.md/.text/.json) → prefills the box
 * - Auto-growing textarea (up to 200px)
 * - Submit on Cmd/Ctrl+Enter or the round send button
 * - Spinner on send while a request is pending
 * - Clear chat as a quiet link beneath the pill
 * - Exposed setText via ref so the parent can prefill from example chips
 */
import {
  useState,
  useRef,
  useEffect,
  useImperativeHandle,
  forwardRef,
  type KeyboardEvent,
  type ChangeEvent,
} from 'react'
import { ArrowUp, Loader2, Paperclip } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '../../utils/cn'

// ─── Handle type (for parent prefill) ────────────────────────────────────────

export interface ComposerHandle {
  setText: (s: string) => void
  focus: () => void
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface ComposerProps {
  onSend: (text: string) => void
  isPending: boolean
  /** Clear-chat handler. The footer "Clear chat" link renders only when this is
   *  provided and `showClear` is true. */
  onClear?: () => void
  /** Textarea placeholder. Defaults to the note-coding prompt. */
  placeholder?: string
  /** Show the upload-note button (default true). Ask Cody / Ask Ari pass false. */
  showUpload?: boolean
  /** Show the footer "Clear chat" link (default true). Ask pages pass false and
   *  surface Clear in the page header instead. */
  showClear?: boolean
}

// Accept common plain-text clinical-note formats. PDFs/DOCX would need a parser.
const ACCEPT = '.txt,.text,.md,.markdown,.json,.rtf,text/plain'
const MAX_BYTES = 2 * 1024 * 1024 // 2 MB guardrail

// ─── Component ────────────────────────────────────────────────────────────────

export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  {
    onSend,
    isPending,
    onClear,
    placeholder = 'Paste or upload a clinical note…',
    showUpload = true,
    showClear = true,
  },
  ref
) {
  const [text, setText] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function resize() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }

  // Resize whenever text changes (including programmatic setText)
  useEffect(() => {
    resize()
  }, [text])

  // Expose setText and focus to parent via ref
  useImperativeHandle(ref, () => ({
    setText(s: string) {
      setText(s)
      requestAnimationFrame(() => textareaRef.current?.focus())
    },
    focus() {
      textareaRef.current?.focus()
    },
  }))

  function submit() {
    if (!text.trim() || isPending) return
    onSend(text)
    setText('')
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      submit()
    }
  }

  // ─── File upload ───────────────────────────────────────────────────────────
  function openFilePicker() {
    if (isPending) return
    fileInputRef.current?.click()
  }

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    // Reset the input so selecting the same file again re-fires onChange
    e.target.value = ''
    if (!file) return

    if (file.size > MAX_BYTES) {
      toast.error('That file is too large. Upload a clinical note under 2 MB.')
      return
    }

    const reader = new FileReader()
    reader.onerror = () => toast.error("Couldn't read that file. Try another clinical note.")
    reader.onload = () => {
      const content = String(reader.result ?? '').trim()
      if (!content) {
        toast.error('That file looks empty.')
        return
      }
      setText(content)
      requestAnimationFrame(() => textareaRef.current?.focus())
      toast.success(`Loaded ${file.name} — review and send.`)
    }
    reader.readAsText(file)
  }

  const canSend = !!text.trim() && !isPending

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Floating pill */}
      <div
        className={cn(
          'flex items-end gap-1.5 glass rounded-[28px] px-2 py-2 shadow-lg',
          'transition-colors focus-within:border-primary focus-within:ring-1 focus-within:ring-ring'
        )}
      >
        {/* Upload — hidden on the grounded Ask pages (showUpload=false) */}
        {showUpload && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT}
              onChange={handleFile}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={openFilePicker}
              disabled={isPending}
              aria-label="Upload a clinical note"
              title="Upload a clinical note (.txt, .md)"
              className="shrink-0 rounded-full p-2.5 text-muted transition-colors hover:bg-muted-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Paperclip className="h-5 w-5" />
            </button>
          </>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          disabled={isPending}
          className="flex-1 resize-none bg-transparent px-1 py-2 text-sm font-sans text-foreground placeholder:text-muted focus:outline-none min-h-[28px] max-h-[200px] overflow-y-auto disabled:opacity-60 disabled:cursor-not-allowed"
        />

        {/* Circular send */}
        <button
          type="button"
          onClick={submit}
          disabled={!canSend}
          aria-label="Send"
          title="Send (⌘/Ctrl + Enter)"
          className="shrink-0 grid place-items-center h-10 w-10 rounded-full bg-primary text-primary-foreground transition-all hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30 disabled:cursor-not-allowed"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowUp className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Footer: hint + optional clear */}
      <div className="mt-2 flex items-center justify-center gap-3 text-xs text-muted">
        <span className="hidden sm:inline">⌘/Ctrl + Enter to send</span>
        {showClear && onClear && (
          <>
            <span className="hidden sm:inline text-border">·</span>
            <button
              type="button"
              onClick={onClear}
              className="rounded-md px-1.5 py-0.5 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Clear chat
            </button>
          </>
        )}
      </div>
    </div>
  )
})
