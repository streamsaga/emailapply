import { apiClient } from '@/lib/apiClient'

export interface CompanyRecord {
  id: string
  company_name: string
  recipient_email: string
  hr_name: string
  job_position: string
  job_type: 'Full-time' | 'Internship' | 'Contract' | 'Graduate Role'
  company_website: string
  custom_message: string
  location: string
  notes: string
  status: 'Not Applied' | 'Queued' | 'Sent' | 'Replied' | 'Rejected' | 'Failed'
  created_at: string
  updated_at: string
}

export interface CompanyListResponse {
  items: CompanyRecord[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface ImportResultResponse {
  imported: number
  validCount: number
  duplicates: Array<{ row: number; email: string; reason: string }>
  invalid: Array<{ row: number; email: string; errors: string[] }>
}

export const companyService = {
  async list(params?: {
    page?: number
    limit?: number
    search?: string
    status?: string
    job_type?: string
    sortBy?: string
    sortDir?: 'asc' | 'desc'
  }): Promise<CompanyListResponse> {
    const { data } = await apiClient.get<CompanyListResponse>('/api/companies', { params })
    return data
  },

  async create(payload: Partial<CompanyRecord>): Promise<CompanyRecord> {
    const { data } = await apiClient.post<CompanyRecord>('/api/companies', payload)
    return data
  },

  async update(id: string, patch: Partial<CompanyRecord>): Promise<CompanyRecord> {
    const { data } = await apiClient.patch<CompanyRecord>(`/api/companies/${id}`, patch)
    return data
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/api/companies/${id}`)
  },

  async bulkUpdateStatus(
    ids: string[],
    status: CompanyRecord['status'],
  ): Promise<{ updated: number }> {
    const { data } = await apiClient.post<{ updated: number }>('/api/companies/bulk-status', {
      ids,
      status,
    })
    return data
  },

  async importRecords(records: Array<Partial<CompanyRecord>>): Promise<ImportResultResponse> {
    const { data } = await apiClient.post<ImportResultResponse>('/api/companies/import', {
      records,
    })
    return data
  },

  async importFile(file: File, mapping: Record<string, string>): Promise<ImportResultResponse> {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('mapping', JSON.stringify(mapping))
    const { data } = await apiClient.post<ImportResultResponse>('/api/companies/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },

  async exportCsv(): Promise<Blob> {
    const { data } = await apiClient.get('/api/companies/export', { responseType: 'blob' })
    return data
  },
}
