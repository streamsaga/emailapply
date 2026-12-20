import { apiClient } from '@/lib/apiClient'
import { supabase } from '@/lib/supabase'

export interface QueueRecipientRecord {
  id: string
  campaign_id: string
  company_id: string
  recipient_email: string
  company_name: string
  hr_name: string
  rendered_subject: string
  status: string
  attempt_count: number
  max_attempts: number
  gmail_message_id: string | null
  last_error_code: string | null
  last_error_message: string | null
  retry_eligible: boolean
  updated_at: string
  sent_at: string | null
}

export interface SendingStats {
  total: number
  queued: number
  sending: number
  accepted: number
  failed: number
  unknownOutcome: number
  paused: number
  cancelled: number
}

export const sendingService = {
  async getQueue(params?: { campaign_id?: string; status?: string }): Promise<QueueRecipientRecord[]> {
    const { data } = await apiClient.get<QueueRecipientRecord[]>('/api/sending/queue', { params })
    return data
  },
  async getLogs(params?: { campaign_id?: string }) {
    const { data } = await apiClient.get('/api/sending/logs', { params })
    return data
  },
  async getStats(): Promise<SendingStats> {
    const { data } = await apiClient.get<SendingStats>('/api/sending/stats')
    return data
  },
  async retryFailures(campaignId?: string): Promise<{ retried: number }> {
    const { data } = await apiClient.post<{ retried: number }>('/api/sending/retry', {
      ...(campaignId ? { campaign_id: campaignId } : {}),
    })
    return data
  },

  /**
   * Opens Server-Sent Events stream for real-time campaign/queue updates.
   */
  async subscribeToStream(onEvent: (eventType: string, payload: unknown) => void): Promise<() => void> {
    const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '')
    if (!apiBase || !supabase) return () => {}

    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return () => {}

    const source = new EventSource(
      `${apiBase}/api/sending/stream?token=${encodeURIComponent(token)}`,
    )
    const handle = (type: string) => (ev: MessageEvent) => {
      try {
        onEvent(type, JSON.parse(ev.data))
      } catch {
        // ignore malformed frame
      }
    }
    source.addEventListener('campaign_updated', handle('campaign_updated'))
    source.addEventListener('recipient_updated', handle('recipient_updated'))
    source.addEventListener('queue_tick', handle('queue_tick'))

    return () => source.close()
  },
}
