/** Per-screen chrome metadata for the Workspace topbar (title + subtitle),
 *  mirroring the prototype's SCREENS_META. Keyed by route path. */
export interface ScreenMeta {
  title: string
  sub: string
  /** Preview pages: where the back button beside the title goes, and what it is called. */
  back?: { to: string; label: string }
}

export const WORKSPACE_META: Record<string, ScreenMeta> = {
  '/appeals': { title: 'Appeals & Denials', sub: 'Denied claims, their root cause and the appeals to send' },
  '/revenue-intelligence': { title: 'Revenue Intelligence', sub: 'Where the money is, what is stuck and what to do next' },
  // Operations & Administration modules (src/admin)
  '/pipeline': { title: 'RCM Pipeline', sub: 'Each patient\'s journey across Eva → Cody → Ari → Clara → Remy → Victor' },
  '/eva': { title: 'EVA', sub: 'Eligibility & verification: check the patient\'s coverage before the visit' },
  '/eva/new': { title: 'Check eligibility', sub: 'EVA · New or existing patient' },
  '/eva/history': { title: 'History', sub: 'EVA · Every eligibility check, newest first' },
  '/eva/ipa': { title: 'IPA plans', sub: 'EVA · Administrators only' },
  '/eva/ask': { title: 'Ask Eva', sub: 'Ask anything about eligibility, coverage and payer responses' },
  '/cody': { title: 'Cody', sub: 'Medical coding: code doctor notes, and send costly procedures to Ari for prior auth' },
  '/cody/ask': { title: 'Ask Cody', sub: 'Ask about codes and doctor notes, or tell Cody what to do' },
  '/ari': { title: 'Ari', sub: 'Prior authorization: send requests to payers and track their answers' },
  '/ari/ask': { title: 'Ask Ari', sub: 'Ask about prior auth requests, or tell Ari what to do' },
  '/victor': { title: 'Victor', sub: 'Denials from the clearinghouse and payers: review the AI appeal, then send the reappeal or drop it' },
  '/victor/overview': { title: 'Victor · Overview', sub: 'Denial trends and appeal performance' },
  '/victor/ask': { title: 'Ask Victor', sub: 'Ask about denials and appeals, or tell Victor what to do' },
  '/clara': { title: 'Clara', sub: 'Claims from Cody: check the codes, approve, then submit to the clearinghouse' },
  '/clara/new': { title: 'New claim', sub: 'Clara · Enter a claim by hand' },
  '/clara/overview': { title: 'Clara · Overview', sub: 'Claims trends and payer performance' },
  '/clara/ask': { title: 'Ask Clara', sub: 'Ask about claims, or tell Clara what to do' },
  '/remy': { title: 'Remy', sub: 'Payment posting for accepted claims: review the ERA match, then approve or reject posting' },
  '/remy/overview': { title: 'Remy · Overview', sub: 'Remittance trends and deposits' },
  '/remy/ask': { title: 'Ask Remy', sub: 'Ask about remittances and payments, or tell Remy what to do' },
  '/chat': { title: 'Code a Note', sub: 'Cody · Medical coding' },
  '/history': { title: 'Coding history', sub: 'Cody · Medical coding' },
  '/settings': { title: 'Settings', sub: 'Cody\'s connection and processing preferences · Administrators only' },
  '/dashboard': { title: 'My Dashboard', sub: 'Your numbers, trends and tasks' },
  '/tasks': { title: 'Tasks', sub: 'Work from the agents' },
  '/admin/users': { title: 'User Management', sub: 'Users & roles' },
  '/admin/roles': { title: 'Roles & Permissions', sub: 'Who can access what' },
  '/admin/configuration': { title: 'Configuration', sub: 'System settings' },
  '/admin/organization': { title: 'Organization', sub: 'HQ and branches · who works where · Administrators only' },
  '/admin/lookups': { title: 'Lookups', sub: 'Every dropdown on the platform, mapped to its field · Administrators only' },
  '/admin/audit-log': { title: 'Audit Log', sub: 'Every action taken on the platform · Administrators only' },
  '/help': { title: 'Help & Support', sub: 'FAQs & support' },
}

/** Meta for parameterised routes (e.g. /eva/visits/:id); undefined for everything else. */
export function adminMetaFor(pathname: string): ScreenMeta | undefined {
  if (pathname.startsWith('/cody/records/')) return { title: 'Doctor notes preview', sub: 'Cody · Medical coding', back: { to: '/cody', label: 'Doctor notes' } }
  if (pathname.startsWith('/ari/requests/')) return { title: 'Prior auth request', sub: 'Ari · Prior authorization', back: { to: '/ari', label: 'Prior auth requests' } }
  if (pathname.startsWith('/eva/visits/')) return { title: 'Appointment preview', sub: 'EVA · Eligibility & verification', back: { to: '/eva', label: 'Appointments' } }
  if (pathname.startsWith('/ari/case/') || pathname.startsWith('/history/auth/')) return { title: 'Prior auth case', sub: 'Ari · Prior authorization' }
  if (pathname.startsWith('/history/')) return { title: 'Coded note', sub: 'Cody · Medical coding' }
  if (pathname.startsWith('/victor/cases/')) return { title: 'Denial & reappeal', sub: 'Victor · CARC / RARC · appeal letter', back: { to: '/victor', label: 'Denials' } }
  if (pathname.startsWith('/victor/appeal/')) return { title: 'Appeal case', sub: 'Victor · Denials & appeals' }
  if (pathname.startsWith('/clara/claims/')) return { title: 'Claim', sub: 'Clara · Claims · CMS-1500 / 837P', back: { to: '/clara', label: 'Claims' } }
  if (pathname.startsWith('/clara/case/')) return { title: 'Claim', sub: 'Clara · Claims' }
  if (pathname.startsWith('/remy/posting/')) return { title: 'Payment posting', sub: 'Remy · ERA (835) / EFT', back: { to: '/remy', label: 'Payment postings' } }
  if (pathname.startsWith('/remy/remittances/')) return { title: 'Remittance batch', sub: 'Remy · Remittance' }
  if (pathname.startsWith('/remy/claims/')) return { title: 'Remittance claim', sub: 'Remy · Remittance' }
  return undefined
}
