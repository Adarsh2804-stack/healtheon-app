import { useAdmin } from '../admin/store'
import type { AuthResponse } from '../types/authSchemas'

/** Demo sign-in: every platform user on the Users page signs in with the demo password. Runs in the browser. */
export const DEMO_PASSWORD = 'Demo@123'

// Frontend-only build: demo sign-in is always on.
export const demoAuthEnabled = true

export function isAuthServiceDown(err: unknown): boolean {
  const e = err as { response?: { status?: number } }
  if (!e?.response) return true // network error / connection refused
  const s = e.response.status ?? 0
  return s === 502 || s === 503 || s === 504
}

function fail(detail: string): never {
  throw Object.assign(new Error(detail), { response: { status: 401, data: { detail } } })
}

export function demoLogin(email: string, password: string): AuthResponse {
  const users = useAdmin.getState().users
  const idx = users.findIndex((u) => u.email.toLowerCase() === email.trim().toLowerCase())
  if (idx === -1 || password !== DEMO_PASSWORD) fail('Invalid email or password')
  const u = users[idx]
  if (u.status === 'Suspended') fail('This account is suspended. Ask a System Administrator to reactivate it.')
  if (!useAdmin.getState().roles.some((r) => r.id === u.roleId)) fail('This account has no role yet. Ask a System Administrator to assign one.')
  return {
    access_token: `demo-${u.id}`,
    token_type: 'bearer',
    user: { id: idx + 1, email: u.email, full_name: u.name, created_at: new Date().toISOString() },
  }
}
