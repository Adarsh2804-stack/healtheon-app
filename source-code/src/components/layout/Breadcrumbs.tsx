import { ChevronRight } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

interface Segment {
  label: string
  to?: string
}

function getSegments(pathname: string): Segment[] {
  if (pathname === '/' || pathname === '/cody') return [{ label: 'Cody' }]
  if (pathname === '/ari') return [{ label: 'Ari' }]
  if (pathname === '/chat') return [{ label: 'Code a Note' }]
  if (pathname === '/settings') return [{ label: 'Settings' }]
  if (pathname === '/history') return [{ label: 'History' }]
  if (pathname.startsWith('/ari/case/')) {
    // Ari case detail (/ari/case/:patientId). The id is a readable patient slug,
    // so humanize it ("gunter_schmidt" → "Gunter Schmidt") instead of "Not Found".
    const id = pathname.replace('/ari/case/', '')
    const name = id.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())
    return [
      { label: 'Ari', to: '/ari' },
      { label: name || 'Case' },
    ]
  }
  if (pathname.startsWith('/history/auth/')) {
    const id = pathname.replace('/history/auth/', '')
    return [
      { label: 'Ari', to: '/ari' },
      { label: `Case ${id.slice(0, 12)}` },
    ]
  }
  if (pathname.startsWith('/history/')) {
    const id = pathname.replace('/history/', '')
    return [
      { label: 'Cody', to: '/cody' },
      { label: `Note ${id.slice(0, 8)}` },
    ]
  }
  if (pathname === '/victor') return [{ label: 'Victor' }]
  if (pathname.startsWith('/victor/appeal/')) {
    const id = pathname.replace('/victor/appeal/', '')
    return [
      { label: 'Victor', to: '/victor' },
      { label: `Case ${id.slice(0, 12)}` },
    ]
  }
  if (pathname === '/eva') return [{ label: 'Eva' }]
  if (pathname === '/clara') return [{ label: 'Clara' }]
  if (pathname.startsWith('/clara/case/')) {
    const id = pathname.replace('/clara/case/', '')
    return [
      { label: 'Clara', to: '/clara' },
      { label: `Claim ${id.slice(0, 12)}` },
    ]
  }
  if (pathname === '/remy') return [{ label: 'Remy' }]
  if (pathname.startsWith('/remy/remittances/')) {
    const id = pathname.replace('/remy/remittances/', '')
    return [
      { label: 'Remy', to: '/remy' },
      { label: `Batch ${id.slice(0, 12)}` },
    ]
  }
  if (pathname.startsWith('/remy/claims/')) {
    const id = pathname.replace('/remy/claims/', '')
    return [
      { label: 'Remy', to: '/remy' },
      { label: `Claim ${id.slice(0, 12)}` },
    ]
  }
  return [{ label: 'Not Found' }]
}

export function Breadcrumbs() {
  const { pathname } = useLocation()
  const segments = getSegments(pathname)

  return (
    <nav className="flex items-center gap-1 text-sm" aria-label="Breadcrumb">
      {segments.map((seg, i) => (
        <span key={seg.label} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-muted" />}
          {seg.to ? (
            <Link
              to={seg.to}
              className="text-muted hover:text-foreground transition-colors"
            >
              {seg.label}
            </Link>
          ) : (
            <span className="text-foreground font-medium">{seg.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
