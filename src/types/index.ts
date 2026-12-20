export type ApplicationStatus =
  | 'Not Applied'
  | 'Queued'
  | 'Sent'
  | 'Replied'
  | 'Rejected'
  | 'Failed'

export type JobType = 'Full-time' | 'Internship' | 'Contract' | 'Graduate Role'

export interface Company {
  id: string
  name: string
  hrName: string
  email: string
  position: string
  jobType: JobType
  status: ApplicationStatus
  dateAdded: string
  location?: string
  notes?: string
  website?: string
}

export interface EmailTemplate {
  id: string
  name: string
  subject: string
  body: string
  updatedAt: string
  category: 'Cold Outreach' | 'Referral' | 'Follow-up' | 'Internship'
}

export interface ResumeFile {
  id: string
  filename: string
  sizeBytes: number
  uploadedAt: string
  version: string
  isDefault: boolean
  pages: number
  targetRole: string
  /** Optional object URL for files uploaded in this browser session */
  blobUrl?: string
}

export type CampaignStatus =
  | 'Draft'
  | 'Scheduled'
  | 'Running'
  | 'Paused'
  | 'Completed'
  | 'Cancelled'

export interface Campaign {
  id: string
  name: string
  description?: string
  status: CampaignStatus
  companyIds: string[]
  templateId: string
  resumeId: string
  dailyBudget: number
  sendWindowStart: string
  sendWindowEnd: string
  scheduledStartAt: string
  skipWeekends: boolean
  delaySeconds: number
  approvedAt?: string
  approvedByUser: boolean
  createdAt: string
  stats: {
    total: number
    queued: number
    sending: number
    accepted: number
    failed: number
    paused: number
    replied: number
  }
}

export type QueueItemStatus =
  | 'Queued'
  | 'Sending'
  | 'Accepted by Gmail'
  | 'Failed'
  | 'Paused'
  | 'Cancelled'

export interface QueueItem {
  id: string
  campaignId: string
  companyId: string
  companyName: string
  recipientName: string
  recipientEmail: string
  subject: string
  status: QueueItemStatus
  attempt: number
  maxAttempts: number
  timestamp: string
  errorCode?: string
  errorDetails?: string
  gmailMessageId?: string
  retryEligible: boolean
}

export type ReplyStatus = 'Needs Reply' | 'Interview' | 'Follow-up Sent' | 'Declined' | 'Info Requested'

export interface ReplyMessage {
  id: string
  sender: 'them' | 'you'
  senderName: string
  senderEmail: string
  body: string
  sentAt: string
}

export interface ReplyThread {
  id: string
  gmailThreadId: string
  companyId: string
  companyName: string
  contactName: string
  contactEmail: string
  subject: string
  snippet: string
  receivedAt: string
  status: ReplyStatus
  unread: boolean
  messages: ReplyMessage[]
}

export interface UserProfile {
  fullName: string
  email: string
  roleTitle: string
  university: string
  portfolioUrl: string
  linkedinUrl: string
  githubUrl: string
  phone: string
  location: string
  signature: string
  avatarInitials: string
}

export interface GmailConnection {
  connected: boolean
  email: string
  authorizedAt: string
  scopes: string[]
  dailyQuotaUsed: number
  dailyQuotaLimit: number
  lastSyncAt: string
}

export interface SendingPreferences {
  defaultDailyBudget: number
  minDelaySeconds: number
  sendWindowStart: string
  sendWindowEnd: string
  timezone: string
  skipWeekends: boolean
  requireManualApproval: boolean
  stopOnReply: boolean
}

export interface NotificationPreferences {
  replyReceived: boolean
  campaignCompleted: boolean
  sendFailureAlert: boolean
  dailyDigest: boolean
  quotaWarning: boolean
}

export interface AppNotification {
  id: string
  title: string
  description: string
  timestamp: string
  read: boolean
  type: 'reply' | 'campaign' | 'error' | 'system'
  route?: string
}

export interface DailyMetricPoint {
  date: string
  accepted: number
  replied: number
  failed: number
}

export interface MonthlyTrendPoint {
  month: string
  applications: number
  accepted: number
  replied: number
  bouncedReported: number
}
