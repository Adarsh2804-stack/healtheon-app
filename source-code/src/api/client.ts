import axios from 'axios'
import type { AxiosError } from 'axios'
import { demoAdapter } from '../demo/localApi'

/**
 * Normalised error shape that every interceptor rejects with.
 * Consumers can safely check `(err as ApiError).status`.
 */
export interface ApiError {
  message: string
  status: number
}

export const apiClient = axios.create({
  // Cody demo data. Default is RELATIVE ('') so requests fire same-origin at /api/* and
  baseURL: '',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  // Frontend-only build: answered in the browser by the built-in demo demo data.
  adapter: demoAdapter,
})

// Normalise every response error to { message, status }
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<Record<string, unknown>>) => {
    if (!error.response) {
      // Network / CORS / server-not-running
      const networkErr: ApiError = {
        message: "Something went wrong loading Cody's data. Reload the page to try again.",
        status: 0,
      }
      return Promise.reject(networkErr)
    }

    const status = error.response.status
    const data = error.response.data ?? {}
    const detail = typeof data['detail'] === 'string' ? data['detail'] : undefined
    const msgField = typeof data['message'] === 'string' ? data['message'] : undefined
    const message =
      detail ?? msgField ?? error.message ?? `Request failed with status ${status}`

    const apiErr: ApiError = { message, status }
    return Promise.reject(apiErr)
  }
)

/**
 * Typed wrapper around axios — callers choose the expected raw response type
 * (usually `unknown`, then parse with Zod before returning).
 */
export async function request<T>(
  method: 'get' | 'post' | 'put' | 'delete' | 'patch',
  url: string,
  options?: { data?: unknown; params?: Record<string, unknown> }
): Promise<T> {
  const response = await apiClient.request<T>({
    method,
    url,
    data: options?.data,
    params: options?.params,
  })
  return response.data
}
