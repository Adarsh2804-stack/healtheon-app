import { useEffect, useRef } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { WORKSPACE_META, adminMetaFor } from '../../workspace/meta'
import { AssistantPanel } from '../../assistant/AssistantPanel'

/** The same page header (title + one plain line) above every screen. */
function PageTitle() {
  const { pathname } = useLocation()
  const meta = WORKSPACE_META[pathname] ?? adminMetaFor(pathname)
  if (!meta) return null
  if (meta.back) {
    /* Record previews: back button, a breadcrumb, then the record itself as the page heading (RecordHeader) */
    return (
      <div className="mb-4 flex shrink-0 items-start gap-3 border-b border-slate-200/70 pb-4">
        <Link to={meta.back.to} title={`Back to ${meta.back.label}`} aria-label={`Back to ${meta.back.label}`}
          className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:border-[#3346d3] hover:text-[#3346d3]">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
        </Link>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1 text-[12px] text-slate-400">
            <Link to={meta.back.to} className="hover:text-[#3346d3] hover:underline">{meta.sub}</Link>
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">chevron_right</span>
            <span className="font-medium text-slate-600">{meta.title}</span>
          </p>
          {/* the record's name, status, facts, linked teammates and actions are drawn here (RecordHeader) */}
          <div id="page-title-slot" className="mt-1" />
        </div>
      </div>
    )
  }
  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-[22px] font-semibold leading-tight text-slate-900">{meta.title}</h1>
        <p className="text-[12.5px] text-slate-400">{meta.sub}</p>
      </div>
    </div>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  // every page opens at the top, not at the scroll position of the page before
  useEffect(() => { mainRef.current?.scrollTo({ top: 0 }) }, [pathname])
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="relative flex flex-col flex-1 min-w-0 min-h-0">
        <Header />
        {/* Content row: main (the bounded scroll container) beside the optional
            chat dock. On lg the open dock docks in-flow at ~38%, so main resizes
            to ~62%; on mobile the dock is a fixed overlay and main is untouched. */}
        <div className="flex flex-1 min-h-0">
          {/* Landing pages are designed to fit this frame without scrolling
              (long content is paginated or split into sub-tabs). The overflow
              stays as a safety net for very small windows only. */}
          <main ref={mainRef} className="flex-1 min-w-0 min-h-0 overflow-y-auto px-6 py-5 lg:px-8">
            <div className="max-w-[1400px] mx-auto h-full flex flex-col">
              <PageTitle />
              <div className="flex-1 min-h-0">
                <Outlet />
              </div>
            </div>
          </main>
          <AssistantPanel />
        </div>
      </div>
    </div>
  )
}
