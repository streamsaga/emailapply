import { apiClient } from '@/lib/apiClient'

export interface TemplateRecord {
  id: string
  name: string
  category: 'Cold Outreach' | 'Referral' | 'Follow-up' | 'Internship'
  subject: string
  body_text: string
  body_html: string
  fallbacks: Record<string, string>
  created_at: string
  updated_at: string
}

export const templateService = {
  async list(): Promise<TemplateRecord[]> {
    const { data } = await apiClient.get<TemplateRecord[]>('/api/templates')
    return data
  },
  async create(payload: Partial<TemplateRecord>): Promise<TemplateRecord> {
    const { data } = await apiClient.post<TemplateRecord>('/api/templates', payload)
    return data
  },
  async update(id: string, patch: Partial<TemplateRecord>): Promise<TemplateRecord> {
    const { data } = await apiClient.patch<TemplateRecord>(`/api/templates/${id}`, patch)
    return data
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/api/templates/${id}`)
  },
}
