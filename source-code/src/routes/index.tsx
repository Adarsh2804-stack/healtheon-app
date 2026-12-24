import { createHashRouter, Navigate } from 'react-router-dom'
import { FileSearch } from 'lucide-react'
import { AppShell } from '../components/layout/AppShell'
import { EmptyState } from '../components/common/EmptyState'
import { ProtectedRoute } from '../components/auth/ProtectedRoute'
import VictorDashboard from '../pages/VictorDashboard'
import VictorAppealDetail from '../pages/VictorAppealDetail'
import EvaHome from '../eva/EvaHome'
import CodyHome from '../cody/CodyHome'
import AriHome from '../ari/AriHome'
import AriRecord from '../ari/AriRecord'
import ClaraHome from '../clara/ClaraHome'
import ClaraRecord from '../clara/ClaraRecord'
import ClaraNewClaim from '../clara/NewClaim'
import RemyHome from '../remy/RemyHome'
import VictorHome from '../victor/VictorHome'
import VictorRecord from '../victor/VictorRecord'
import RemyRecord from '../remy/RemyRecord'
import CodyRecord from '../cody/CodyRecord'
import AskCody from '../cody/AskCody'
import { AskTeammatePage, TeammateFrame } from '../components/chat/TeammateAsk'
import EvaNewCheck from '../eva/NewCheck'
import EvaHistory from '../eva/History'
import EvaIpaPlans from '../eva/IpaPlans'
import EvaVisit from '../eva/VisitPage'
import EvaAsk from '../eva/AskEva'
import Chat from '../pages/Chat'
import History from '../pages/History'
import NoteDetails from '../pages/NoteDetails'
import AriCaseDetail from '../pages/AriCaseDetail'
import ClaraDashboard from '../pages/ClaraDashboard'
import ClaraClaimDetail from '../pages/ClaraClaimDetail'
import RemyDashboard from '../pages/RemyDashboard'
import RemittanceBatchDetail from '../pages/RemittanceBatchDetail'
import RemyClaimDetail from '../pages/RemyClaimDetail'
import PipelineStatus from '../pages/PipelineStatus'
import SettingsPage from '../pages/SettingsPage'
import Login from '../pages/Login'
import { WorkspaceScreen } from '../workspace/WorkspaceScreen'
import { appeals } from '../workspace/screens/appeals'
import RevenueIntelligence from '../pages/RevenueIntelligence'
import AdminOverview from '../admin/pages/Overview'
import AdminUsers from '../admin/pages/Users'
import AdminRoles from '../admin/pages/Roles'
import AdminConfiguration from '../admin/pages/Configuration'
import AdminHelp from '../admin/pages/Help'
import AdminTasks from '../admin/pages/Tasks'
import AdminLookups from '../admin/pages/Lookups'
import AdminOrganization from '../admin/pages/Organization'
import AdminAuditLog from '../admin/pages/AuditLog'
import { AdminOnly, Guard, GuardAny } from '../admin/access'
import type { ModuleId } from '../admin/data'

function NotFound() {
  return (
    <EmptyState
      icon={<FileSearch className="h-6 w-6" />}
      title="Page Not Found"
      description="The page you're looking for doesn't exist."
    />
  )
}

/** Whole-cycle pages: revenue cycle roles and administrators. */
const CYCLE: ModuleId[] = ['pipeline', 'intelligence']

// Hash routing (#/pipeline): works on any static host or subfolder, and a page refresh never 404s.
export const router = createHashRouter([
  { path: '/login', element: <Login /> },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: '/',
        element: <AppShell />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: 'home', element: <Navigate to="/dashboard" replace /> },
          // Agent workstreams — each is gated by the matching module in Roles & Permissions.
          { path: 'cody', element: <Guard module="coding"><CodyHome /></Guard> },
          { path: 'cody/records/:recordId', element: <Guard module="coding"><CodyRecord /></Guard> },
          { path: 'cody/ask', element: <Guard module="coding"><AskCody /></Guard> },
          { path: 'ari', element: <Guard module="priorauth"><AriHome /></Guard> },
          { path: 'ari/requests/:requestId', element: <Guard module="priorauth"><AriRecord /></Guard> },
          { path: 'ari/ask', element: <Guard module="priorauth"><AskTeammatePage id="ari" /></Guard> },
          { path: 'eva', element: <Guard module="eligibility"><EvaHome /></Guard> },
          { path: 'eva/new', element: <Guard module="eligibility"><EvaNewCheck /></Guard> },
          { path: 'eva/history', element: <Guard module="eligibility"><EvaHistory /></Guard> },
          { path: 'eva/ipa', element: <AdminOnly label="IPA plans"><EvaIpaPlans /></AdminOnly> },
      { path: 'eva/ask', element: <Guard module="eligibility"><EvaAsk /></Guard> },
          { path: 'eva/visits/:appointmentId', element: <Guard module="eligibility"><EvaVisit /></Guard> },
          { path: 'ari/case/:patientId', element: <Guard module="priorauth"><AriCaseDetail /></Guard> },
          { path: 'victor', element: <Guard module="denials"><VictorHome /></Guard> },
          { path: 'victor/cases/:caseId', element: <Guard module="denials"><VictorRecord /></Guard> },
          { path: 'victor/overview', element: <Guard module="denials"><TeammateFrame id="victor"><VictorDashboard /></TeammateFrame></Guard> },
          { path: 'victor/ask', element: <Guard module="denials"><AskTeammatePage id="victor" /></Guard> },
          { path: 'victor/appeal/:caseId', element: <Guard module="denials"><VictorAppealDetail /></Guard> },
          { path: 'clara', element: <Guard module="claims"><ClaraHome /></Guard> },
          { path: 'clara/new', element: <Guard module="claims"><ClaraNewClaim /></Guard> },
          { path: 'clara/claims/:claimId', element: <Guard module="claims"><ClaraRecord /></Guard> },
          { path: 'clara/overview', element: <Guard module="claims"><TeammateFrame id="clara"><ClaraDashboard /></TeammateFrame></Guard> },
          { path: 'clara/ask', element: <Guard module="claims"><AskTeammatePage id="clara" /></Guard> },
          { path: 'clara/case/:claimId', element: <Guard module="claims"><ClaraClaimDetail /></Guard> },
          { path: 'remy', element: <Guard module="payments"><RemyHome /></Guard> },
          { path: 'remy/posting/:postId', element: <Guard module="payments"><RemyRecord /></Guard> },
          { path: 'remy/overview', element: <Guard module="payments"><TeammateFrame id="remy"><RemyDashboard /></TeammateFrame></Guard> },
          { path: 'remy/ask', element: <Guard module="payments"><AskTeammatePage id="remy" /></Guard> },
          { path: 'remy/remittances/:batchId', element: <Guard module="payments"><RemittanceBatchDetail /></Guard> },
          { path: 'remy/claims/:claimCaseId', element: <Guard module="payments"><RemyClaimDetail /></Guard> },
          { path: 'chat', element: <Guard module="coding"><Chat /></Guard> },
          { path: 'teammates', element: <Navigate to="/dashboard" replace /> },
          // Revenue Cycle group
          { path: 'appeals', element: <GuardAny modules={CYCLE} label="Appeals & Denials"><Guard module="denials"><WorkspaceScreen render={appeals} /></Guard></GuardAny> },
          { path: 'revenue-intelligence', element: <Guard module="intelligence"><RevenueIntelligence /></Guard> },
          // Every teammate has a full-page Ask tab (/eva/ask, /cody/ask, /ari/ask, …).
          { path: 'chat/cody', element: <Navigate to="/cody" replace /> },
          { path: 'chat/ari', element: <Navigate to="/ari" replace /> },
          { path: 'history', element: <Guard module="coding"><History /></Guard> },
          { path: 'history/:id', element: <Guard module="coding"><NoteDetails /></Guard> },
          { path: 'history/auth/:patientId', element: <Guard module="priorauth"><AriCaseDetail /></Guard> },
          { path: 'pipeline', element: <Guard module="pipeline"><PipelineStatus /></Guard> },
          { path: 'settings', element: <AdminOnly label="Settings"><SettingsPage /></AdminOnly> },
          // Operations & Administration modules (src/admin) — additive, no existing route changed
          { path: 'dashboard', element: <Guard module="dashboard"><AdminOverview /></Guard> },
          { path: 'tasks', element: <Guard module="tasks"><AdminTasks /></Guard> },
          { path: 'admin/users', element: <Guard module="users"><AdminUsers /></Guard> },
          { path: 'admin/roles', element: <Guard module="roles"><AdminRoles /></Guard> },
          { path: 'admin/configuration', element: <Guard module="config"><AdminConfiguration /></Guard> },
      { path: 'admin/organization', element: <AdminOnly label="Organization"><AdminOrganization /></AdminOnly> },
      { path: 'admin/lookups', element: <AdminOnly label="Lookups"><AdminLookups /></AdminOnly> },
      { path: 'admin/audit-log', element: <AdminOnly label="the Audit Log"><AdminAuditLog /></AdminOnly> },
          { path: 'help', element: <AdminHelp /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
])
