/* API client: every call is answered in the browser from the demo data in src/demo. Nothing goes over the network. */
import axios from 'axios'
import type { AxiosError } from 'axios'
import { demoAdapter } from '../demo/localApi'

export interface ApiError {
  message: string
  status: number
}

const VICTOR_BASE = ''

export const victorApiClient = axios.create({
  baseURL: VICTOR_BASE,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  adapter: demoAdapter,
})

victorApiClient.interceptors.request.use((config) => {
  const user = localStorage.getItem('victor_dev_user') || 'reviewer'
  const role = localStorage.getItem('victor_dev_role') || 'denial_specialist'
  config.headers['X-Dev-User'] = user
  config.headers['X-Dev-Role'] = role
  return config
})

victorApiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<Record<string, unknown>>) => {
    if (!error.response) {
      const networkErr: ApiError = {
        message: "Something went wrong loading Victor's data. Reload the page to try again.",
        status: 0,
      }
      return Promise.reject(networkErr)
    }
    const status = error.response.status
    const data = error.response.data ?? {}
    const detail = typeof data['detail'] === 'string' ? data['detail'] : undefined
    const msgField = typeof data['message'] === 'string' ? data['message'] : undefined
    const message = detail ?? msgField ?? error.message ?? `Request failed with status ${status}`
    const apiErr: ApiError = { message, status }
    return Promise.reject(apiErr)
  }
)

/** Typed request against the Victor demo data (parse with Zod before returning). */
export async function request<T>(
  method: 'get' | 'post' | 'put' | 'delete' | 'patch',
  url: string,
  options?: { data?: unknown; params?: Record<string, unknown> }
): Promise<T> {
  const response = await victorApiClient.request<T>({
    method,
    url,
    data: options?.data,
    params: options?.params,
  })
  return response.data
}
