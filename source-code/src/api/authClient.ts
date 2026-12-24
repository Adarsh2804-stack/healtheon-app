import axios from 'axios'
import { useAuthStore } from '../store/authStore'
import { demoAdapter } from '../demo/localApi'

export const authClient = axios.create({
  baseURL: '',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  adapter: demoAdapter,
})

// Attach bearer token from the store on every request.
authClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// On 401, clear auth and bounce to /login.
authClient.interceptors.response.use(
  (res) => res,
  (error: unknown) => {
    const axiosErr = error as { response?: { status?: number } }
    if (axiosErr.response?.status === 401) {
      useAuthStore.getState().logout()
      if (!window.location.hash.startsWith('#/login')) window.location.hash = '#/login'
    }
    return Promise.reject(error)
  }
)
