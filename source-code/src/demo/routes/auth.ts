/** Demo auth: sign in with any platform user from the Users page and the demo password. */
import { defineRoutes, reply } from '../registry'
import { demoLogin } from '../../api/demoAuth'
import { useAdmin } from '../../admin/store'
import { useAuthStore } from '../../store/authStore'

function err(e: unknown) {
  const detail = (e as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? 'Sign-in failed'
  return reply(401, { detail })
}

defineRoutes([
  {
    method: 'post',
    path: '/api/auth/login',
    handle: ({ body }) => {
      try {
        return demoLogin(String(body?.email ?? ''), String(body?.password ?? ''))
      } catch (e) {
        return err(e)
      }
    },
  },
  {
    method: 'post',
    path: '/api/auth/signup',
    handle: () => reply(403, { detail: 'Sign-up is turned off in the demo. Sign in with a demo account instead.' }),
  },
  {
    method: 'get',
    path: '/api/auth/me',
    handle: () => {
      const token = useAuthStore.getState().token ?? ''
      const users = useAdmin.getState().users
      const idx = users.findIndex((u) => `demo-${u.id}` === token)
      if (idx === -1) return reply(401, { detail: 'Not signed in' })
      const u = users[idx]
      return { id: idx + 1, email: u.email, full_name: u.name, created_at: new Date().toISOString() }
    },
  },
])
