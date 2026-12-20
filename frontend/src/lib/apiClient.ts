import axios, { AxiosError } from 'axios'
import { supabase } from './supabase'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export const isBackendConfigured = Boolean(apiBaseUrl)

export const apiClient = axios.create({
  baseURL: apiBaseUrl || '/api-unconfigured',
  timeout: 30_000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use(async (config) => {
  if (supabase) {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }
  return config
})

export function extractApiError(error: unknown): string {
  if (error instanceof AxiosError) {
    const serverMsg = (error.response?.data as { error?: string } | undefined)?.error
    if (serverMsg) return serverMsg
    if (error.code === 'ECONNABORTED') return 'Request timed out. Please try again.'
    if (!error.response) return 'Could not reach the ApplyFlow API server.'
    return `Request failed (${error.response.status})`
  }
  if (error instanceof Error) return error.message
  return 'An unexpected error occurred.'
}
