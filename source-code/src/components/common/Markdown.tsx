/**
 * Markdown — shared renderer for AI chat answers (Ask Cody / Ask Ari).
 *
 * GitHub-flavored markdown (tables, task lists, strikethrough, autolinks) via
 * remark-gfm. Raw HTML is intentionally NOT rendered (no rehype-raw) so answer
 * text can't inject markup. Element styling lives in the `.md-body` block in
 * index.css because the project doesn't ship @tailwindcss/typography.
 *
 * Single source of truth so every teammate's answers render identically.
 */
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '../../utils/cn'

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('md-body', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  )
}
