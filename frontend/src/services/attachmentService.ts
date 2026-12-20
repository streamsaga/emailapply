import { apiClient } from '@/lib/apiClient'

export interface AttachmentRecord {
  id: string
  filename: string
  storage_path: string
  mime_type: string
  size_bytes: number
  version: string
  target_role: string
  pages: number
  is_default: boolean
  created_at: string
  updated_at: string
}

export const attachmentService = {
  async list(): Promise<AttachmentRecord[]> {
    const { data } = await apiClient.get<AttachmentRecord[]>('/api/attachments')
    return data
  },

  async upload(file: File, meta?: { version?: string; target_role?: string; is_default?: boolean }): Promise<AttachmentRecord> {
    const formData = new FormData()
    formData.append('file', file)
    if (meta?.version) formData.append('version', meta.version)
    if (meta?.target_role) formData.append('target_role', meta.target_role)
    if (meta?.is_default !== undefined) formData.append('is_default', String(meta.is_default))

    const { data } = await apiClient.post<AttachmentRecord>('/api/attachments', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },

  async update(id: string, patch: Partial<AttachmentRecord>): Promise<AttachmentRecord> {
    const { data } = await apiClient.patch<AttachmentRecord>(`/api/attachments/${id}`, patch)
    return data
  },

  async getPreviewUrl(id: string): Promise<string> {
    const { data } = await apiClient.get<{ url: string }>(`/api/attachments/${id}/preview`)
    return data.url
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/api/attachments/${id}`)
  },
}
