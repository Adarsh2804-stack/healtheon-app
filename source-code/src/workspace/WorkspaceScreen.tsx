/**
 * WorkspaceScreen — mounts a ported Healtheon AI Workspace screen.
 * The screens are string-templated (that's how the prototype builds them);
 * this wrapper injects the HTML and plays the screen-enter animation. Content is
 * fully static and trusted (our own template strings), so dangerouslySetInnerHTML
 * is safe here.
 *
 * Two opt-in behaviours let a string screen fit on one page without scrolling:
 *  - Sub-tabs: every element with `data-subtab="Label"` becomes a tab; only the
 *    active one is shown. The tab bar renders into the element marked
 *    `data-subtabs-bar` (or above the screen if there is none).
 *    Optional `data-subtab-count="12"` shows a count badge.
 *  - Pagination: every element with `data-paginate` has its direct children
 *    paged 10 at a time (e.g. a <tbody> or a <ul>); a pager is inserted after it
 *    (after the whole <table> for a tbody). Optional `data-paginate-noun="claims"`.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CFG, type WorkspaceConfig } from './data'
import { SubTabs } from '../components/common/SubTabs'
import { Pager, PAGE_SIZE } from '../components/common/Pager'

interface WorkspaceScreenProps {
  render: (cfg: WorkspaceConfig) => string
}

interface PagedList { el: HTMLElement; host: HTMLElement; total: number; noun: string }
interface TabDef { label: string; count?: number }

export function WorkspaceScreen({ render }: WorkspaceScreenProps) {
  const html = useMemo(() => render(CFG), [render])
  // React re-applies innerHTML whenever this object's identity changes, which
  // would wipe the tab/pager wiring below — keep it stable per markup.
  const inner = useMemo(() => ({ __html: html }), [html])
  const ref = useRef<HTMLDivElement>(null)

  const [tabs, setTabs] = useState<TabDef[]>([])
  const [active, setActive] = useState(0)
  const [barHost, setBarHost] = useState<HTMLElement | null>(null)
  const [lists, setLists] = useState<PagedList[]>([])
  const [pages, setPages] = useState<number[]>([])

  // Discover sub-tab sections and paginated lists whenever the markup changes.
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const sections = [...root.querySelectorAll<HTMLElement>('[data-subtab]')]
    setTabs(sections.map((s) => ({
      label: s.dataset.subtab ?? '',
      count: s.dataset.subtabCount !== undefined ? Number(s.dataset.subtabCount) : undefined,
    })))
    setActive(0)
    setBarHost(root.querySelector<HTMLElement>('[data-subtabs-bar]'))

    const found: PagedList[] = []
    root.querySelectorAll<HTMLElement>('[data-paginate]').forEach((el) => {
      const anchor = el.tagName === 'TBODY' ? (el.closest('table') ?? el) : el
      // Tables usually sit in a scroll wrapper; put the pager after that wrapper.
      const after = anchor.parentElement?.dataset.paginateWrap !== undefined ? anchor.parentElement : anchor
      const host = document.createElement('div')
      after?.insertAdjacentElement('afterend', host)
      found.push({ el, host, total: el.children.length, noun: el.dataset.paginateNoun ?? 'items' })
    })
    setLists(found)
    setPages(found.map(() => 1))
    return () => found.forEach((l) => l.host.remove())
  }, [html])

  // Show only the active sub-tab.
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    root.querySelectorAll<HTMLElement>('[data-subtab]').forEach((s, i) => {
      s.style.display = i === active ? '' : 'none'
    })
  }, [active, tabs])

  // Show only the current page of each paginated list.
  useLayoutEffect(() => {
    lists.forEach((l, i) => {
      const p = pages[i] ?? 1
      ;[...l.el.children].forEach((c, j) => {
        ;(c as HTMLElement).style.display = j >= (p - 1) * PAGE_SIZE && j < p * PAGE_SIZE ? '' : 'none'
      })
    })
  }, [lists, pages])

  const bar = tabs.length > 1 && (
    <SubTabs
      tabs={tabs.map((t, i) => ({ id: String(i), label: t.label, count: t.count }))}
      value={String(active)}
      onChange={(v) => setActive(Number(v))}
      className="mb-4"
    />
  )

  return (
    <div className="relative">
      {!barHost && bar}
      <div ref={ref} className="screen-enter" dangerouslySetInnerHTML={inner} />
      {barHost && bar && createPortal(bar, barHost)}
      {lists.map((l, i) =>
        createPortal(
          <Pager
            page={pages[i] ?? 1}
            total={l.total}
            noun={l.noun}
            onPageChange={(p) => setPages((prev) => prev.map((v, j) => (j === i ? p : v)))}
          />,
          l.host,
          `pager-${i}`,
        ),
      )}
    </div>
  )
}
