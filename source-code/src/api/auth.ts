import { authClient } from './authClient'
import { zAuthResponse, zUser } from '../types/authSchemas'
import type { AuthResponse, User } from '../types/authSchemas'
import { demoAuthEnabled, demoLogin, isAuthServiceDown } from './demoAuth'
import { logAudit } from '../admin/audit'

export async function login(email: string, password: string): Promise<AuthResponse> {
  try {
    let res: AuthResponse
    try {
      const { data } = await authClient.post('/api/auth/login', { email, password })
      res = zAuthResponse.parse(data)
    } catch (err) {
      if (demoAuthEnabled && isAuthServiceDown(err)) res = demoLogin(email, password)
      else throw err
    }
    logAudit({ area: 'Sign-in', action: 'Signed in', target: email.trim(), detail: 'Password', email: email.trim() })
    return res
  } catch (err) {
    const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? 'Sign-in failed'
    logAudit({ area: 'Sign-in', action: 'Sign-in failed', target: email.trim(), detail, outcome: 'Failed', email: email.trim() })
    throw err
  }
}

export async function signup(
  email: string,
  password: string,
  fullName?: string
): Promise<AuthResponse> {
  const { data } = await authClient.post('/api/auth/signup', {
    email,
    password,
    full_name: fullName ?? null,
  })
  return zAuthResponse.parse(data)
}

export async function me(): Promise<User> {
  const { data } = await authClient.get('/api/auth/me')
  return zUser.parse(data)
}
