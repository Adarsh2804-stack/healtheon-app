export const ROUTES = {
  dashboard: "/",
  cody: "/cody",
  ari: "/ari",
  victor: "/victor",
  victorAppealDetail: (caseId: string) => `/victor/appeal/${caseId}`,
  eva: "/eva",
  clara: "/clara",
  chat: "/chat",
  history: "/history",
  noteDetail: (id: string) => `/history/${id}`,
  claraClaim: (claimId: string) => `/clara/case/${claimId}`,

  // Workspace
  teammates: "/teammates",
  // Revenue Cycle
  appeals: "/appeals",
  revenueIntelligence: "/revenue-intelligence",

  settings: "/settings",

  // Operations & Administration modules (src/admin)
  dashboardHome: "/dashboard",
  tasks: "/tasks",
  adminUsers: "/admin/users",
  adminRoles: "/admin/roles",
  adminConfiguration: "/admin/configuration",
  adminLookups: "/admin/lookups",
  adminOrganization: "/admin/organization",
  adminAuditLog: "/admin/audit-log",
  help: "/help",

  // RCM Pipeline
  pipeline: "/pipeline",

  // Remy — payment posting & remittance
  remy: "/remy",
  remittanceBatch: (batchId: string) => `/remy/remittances/${batchId}`,
  remyClaimDetail: (claimCaseId: string) => `/remy/claims/${claimCaseId}`,
} as const
