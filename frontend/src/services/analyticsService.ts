import { apiClient } from '@/lib/apiClient'

export interface AnalyticsOverviewResponse {
  totals: {
    totalCompanies: number
    validContacts: number
    totalApplications: number
    acceptedByGmail: number
    failedMessages: number
    deliveredInbox: null
    bouncedDetected: number
    repliesReceived: number
    responseRate: number
  }
  dailyActivity: Array<{
    date: string
    accepted: number
    replied: number
    failed: number
  }>
  monthlyTrends: Array<{
    month: string
    applications: number
    accepted: number
    replied: number
    bouncedReported: number
  }>
  campaignComparison: Array<{
    id: string
    name: string
    status: string
    accepted: number
    failed: number
    replied: number
    total: number
  }>
}

export const analyticsService = {
  async getOverview(): Promise<AnalyticsOverviewResponse> {
    const { data } = await apiClient.get<AnalyticsOverviewResponse>('/api/analytics/overview')
    return data
  },
}
