import { apiClient } from '@/lib/apiClient'

export interface ReplyRecord {
  id: string
  gmail_thread_id: string
  company_id: string | null
  company_name: string
  contact_name: string
  contact_email: string
  subject: string
  snippet: string
  status: 'Needs Reply' | 'Interview' | 'Info Requested' | 'Follow-up Sent' | 'Declined'
  unread: boolean
  received_at: string
  messages: Array<{
    id: string
    sender: 'them' | 'you'
    senderName: string
    senderEmail: string
    body: string
    sentAt: string
  }>
}

export const replyService = {
  async list(): Promise<ReplyRecord[]> {
    const { data } = await apiClient.get<ReplyRecord[]>('/api/replies')
    return data
  },
  async update(id: string, patch: { status?: ReplyRecord['status']; unread?: boolean }): Promise<ReplyRecord> {
    const { data } = await apiClient.patch<ReplyRecord>(`/api/replies/${id}`, patch)
    return data
  },
}
