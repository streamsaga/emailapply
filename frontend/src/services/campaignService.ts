import { apiClient } from '@/lib/apiClient'

export interface CampaignRecord {
  id: string
  name: string
  description: string
  template_id: string | null
  attachment_id: string | null
  status:
    | 'Draft'
    | 'Validating'
    | 'Approved'
    | 'Queued'
    | 'Sending'
    | 'Paused'
    | 'Completed'
    | 'Failed'
    | 'Cancelled'
  daily_budget: number
  delay_seconds: number
  send_window_start: string
  send_window_end: string
  timezone: string
  skip_weekends: boolean
  scheduled_start_at: string
  approved_by_user: boolean
  approved_at: string | null
  total_recipients: number
  queued_count: number
  accepted_count: number
  failed_count: number
  replied_count: number
  created_at: string
  updated_at: string
}

export const campaignService = {
  async list(): Promise<CampaignRecord[]> {
    const { data } = await apiClient.get<CampaignRecord[]>('/api/campaigns')
    return data
  },
  async get(id: string) {
    const { data } = await apiClient.get(`/api/campaigns/${id}`)
    return data
  },
  async create(payload: {
    name: string
    description?: string
    company_ids: string[]
    template_id: string
    attachment_id?: string | null
    daily_budget?: number
    delay_seconds?: number
    send_window_start?: string
    send_window_end?: string
    timezone?: string
    skip_weekends?: boolean
    scheduled_start_at?: string
  }): Promise<CampaignRecord> {
    const { data } = await apiClient.post<CampaignRecord>('/api/campaigns', payload)
    return data
  },
  async preview(id: string) {
    const { data } = await apiClient.get(`/api/campaigns/${id}/preview`)
    return data
  },
  async validate(id: string) {
    const { data } = await apiClient.post(`/api/campaigns/${id}/validate`)
    return data
  },
  async approve(id: string) {
    const { data } = await apiClient.post(`/api/campaigns/${id}/approve`, { confirmed: true })
    return data
  },
  async pause(id: string) {
    const { data } = await apiClient.post(`/api/campaigns/${id}/pause`)
    return data
  },
  async resume(id: string) {
    const { data } = await apiClient.post(`/api/campaigns/${id}/resume`)
    return data
  },
  async cancel(id: string) {
    const { data } = await apiClient.post(`/api/campaigns/${id}/cancel`)
    return data
  },
}
