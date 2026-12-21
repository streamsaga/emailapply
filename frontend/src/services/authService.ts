import { apiClient, isBackendConfigured } from '@/lib/apiClient'
import { supabase } from '@/lib/supabase'

export interface GmailStatusResponse {
  configured: boolean
  redirectUriValid?: boolean
  connected: boolean
  email: string | null
  scopes: string[]
  authorizedAt: string | null
  lastSyncAt: string | null
  dailyQuotaUsed: number
  dailyQuotaLimit: number
}

export const authService = {
  async signUp(email: string, password: string, fullName: string) {
    if (!supabase) {
      throw new Error('Supabase auth is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).')
    }

    // Prefer backend auto-confirmed registration so new users enter the dashboard immediately
    if (isBackendConfigured) {
      try {
        await apiClient.post('/api/auth/register', { email, password, fullName })
        const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        if (loginErr) throw loginErr
        return loginData
      } catch (err) {
        // Fall through to standard Supabase signup only if backend auth endpoint is unavailable (503/network)
        const status = (err as { response?: { status?: number } })?.response?.status
        if (status && status !== 503 && status !== 502 && status !== 404) {
          throw err
        }
      }
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })
    if (error) throw error
    return data
  },

  async signIn(email: string, password: string) {
    if (!supabase) throw new Error('Supabase auth is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },

  async signOut() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },

  async resetPassword(email: string) {
    if (!supabase) throw new Error('Supabase auth is not configured.')
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    })
    if (error) throw error
  },

  async getProfile() {
    const { data } = await apiClient.get('/api/profile')
    return data
  },

  async updateProfile(patch: Record<string, unknown>) {
    const { data } = await apiClient.patch('/api/profile', patch)
    return data
  },

  async getGmailAuthUrl(): Promise<string> {
    const { data } = await apiClient.get<{ url: string }>('/api/auth/google')
    return data.url
  },

  async getGmailStatus(): Promise<GmailStatusResponse> {
    const { data } = await apiClient.get<GmailStatusResponse>('/api/auth/google/status')
    return data
  },

  async disconnectGmail() {
    const { data } = await apiClient.post('/api/auth/google/disconnect')
    return data
  },
}
