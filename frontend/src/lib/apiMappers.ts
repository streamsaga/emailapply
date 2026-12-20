import type {
  Campaign,
  Company,
  EmailTemplate,
  GmailConnection,
  NotificationPreferences,
  QueueItem,
  QueueItemStatus,
  ReplyThread,
  ResumeFile,
  SendingPreferences,
  UserProfile,
} from '@/types'
import type { CompanyRecord } from '@/services/companyService'
import type { TemplateRecord } from '@/services/templateService'
import type { AttachmentRecord } from '@/services/attachmentService'
import type { CampaignRecord } from '@/services/campaignService'
import type { QueueRecipientRecord } from '@/services/sendingService'
import type { ReplyRecord } from '@/services/replyService'
import type { GmailStatusResponse } from '@/services/authService'

export function mapCompanyFromApi(r: CompanyRecord): Company {
  return {
    id: r.id,
    name: r.company_name,
    hrName: r.hr_name,
    email: r.recipient_email,
    position: r.job_position,
    jobType: r.job_type,
    status: r.status,
    dateAdded: r.created_at.slice(0, 10),
    location: r.location || undefined,
    notes: r.notes || undefined,
    website: r.company_website || undefined,
  }
}

export function mapTemplateFromApi(r: TemplateRecord): EmailTemplate {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    subject: r.subject,
    body: r.body_text,
    updatedAt: r.updated_at,
  }
}

export function mapAttachmentFromApi(r: AttachmentRecord): ResumeFile {
  return {
    id: r.id,
    filename: r.filename,
    sizeBytes: r.size_bytes,
    uploadedAt: r.created_at,
    version: r.version,
    isDefault: r.is_default,
    pages: r.pages || 1,
    targetRole: r.target_role || 'General',
  }
}

export function mapCampaignFromApi(r: CampaignRecord): Campaign {
  const statusMap: Record<CampaignRecord['status'], Campaign['status']> = {
    Draft: 'Draft',
    Validating: 'Draft',
    Approved: 'Scheduled',
    Queued: 'Running',
    Sending: 'Running',
    Paused: 'Paused',
    Completed: 'Completed',
    Failed: 'Cancelled',
    Cancelled: 'Cancelled',
  }
  return {
    id: r.id,
    name: r.name,
    description: r.description || undefined,
    status: statusMap[r.status] ?? 'Draft',
    companyIds: [],
    templateId: r.template_id ?? '',
    resumeId: r.attachment_id ?? '',
    dailyBudget: r.daily_budget,
    sendWindowStart: r.send_window_start,
    sendWindowEnd: r.send_window_end,
    scheduledStartAt: r.scheduled_start_at,
    skipWeekends: r.skip_weekends,
    delaySeconds: r.delay_seconds,
    approvedAt: r.approved_at ?? undefined,
    approvedByUser: r.approved_by_user,
    createdAt: r.created_at,
    stats: {
      total: r.total_recipients,
      queued: r.queued_count,
      sending: 0,
      accepted: r.accepted_count,
      failed: r.failed_count,
      paused: 0,
      replied: r.replied_count,
    },
  }
}

export function mapQueueItemFromApi(r: QueueRecipientRecord): QueueItem {
  const validStatuses: QueueItemStatus[] = [
    'Queued',
    'Sending',
    'Accepted by Gmail',
    'Failed',
    'Paused',
    'Cancelled',
  ]
  const status: QueueItemStatus = validStatuses.includes(r.status as QueueItemStatus)
    ? (r.status as QueueItemStatus)
    : r.status === 'Unknown Outcome'
      ? 'Failed'
      : 'Queued'

  return {
    id: r.id,
    campaignId: r.campaign_id,
    companyId: r.company_id,
    companyName: r.company_name,
    recipientName: r.hr_name,
    recipientEmail: r.recipient_email,
    subject: r.rendered_subject,
    status,
    attempt: r.attempt_count,
    maxAttempts: r.max_attempts,
    timestamp: r.sent_at ?? r.updated_at,
    errorCode: r.last_error_code ?? undefined,
    errorDetails: r.last_error_message ?? undefined,
    gmailMessageId: r.gmail_message_id ?? undefined,
    retryEligible: r.retry_eligible,
  }
}

export function mapReplyFromApi(r: ReplyRecord): ReplyThread {
  return {
    id: r.id,
    gmailThreadId: r.gmail_thread_id,
    companyId: r.company_id ?? '',
    companyName: r.company_name,
    contactName: r.contact_name,
    contactEmail: r.contact_email,
    subject: r.subject,
    snippet: r.snippet,
    receivedAt: r.received_at,
    status: r.status,
    unread: r.unread,
    messages: r.messages ?? [],
  }
}

export function mapGmailStatusFromApi(r: GmailStatusResponse): GmailConnection {
  return {
    connected: r.connected,
    email: r.email ?? '',
    authorizedAt: r.authorizedAt ?? new Date().toISOString(),
    scopes: r.scopes,
    dailyQuotaUsed: r.dailyQuotaUsed,
    dailyQuotaLimit: r.dailyQuotaLimit,
    lastSyncAt: r.lastSyncAt ?? new Date().toISOString(),
  }
}

export function mapProfileFromApi(row: Record<string, unknown>, fallback: UserProfile): {
  profile: UserProfile
  sendingPrefs: SendingPreferences
  notificationPrefs: NotificationPreferences
} {
  const fullName = String(row.full_name || fallback.fullName)
  const parts = fullName.trim().split(/\s+/)
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'AP').toUpperCase()

  return {
    profile: {
      fullName,
      email: String(row.email || fallback.email),
      roleTitle: String(row.role_title ?? fallback.roleTitle),
      university: String(row.university ?? fallback.university),
      portfolioUrl: String(row.portfolio_url ?? fallback.portfolioUrl),
      linkedinUrl: String(row.linkedin_url ?? fallback.linkedinUrl),
      githubUrl: String(row.github_url ?? fallback.githubUrl),
      phone: String(row.phone ?? fallback.phone),
      location: String(row.location ?? fallback.location),
      signature: String(row.signature ?? fallback.signature),
      avatarInitials: initials,
    },
    sendingPrefs: {
      defaultDailyBudget: Number(row.default_daily_budget ?? 25),
      minDelaySeconds: Number(row.min_delay_seconds ?? 45),
      sendWindowStart: String(row.send_window_start ?? '09:00'),
      sendWindowEnd: String(row.send_window_end ?? '17:30'),
      timezone: String(row.timezone ?? 'UTC'),
      skipWeekends: Boolean(row.skip_weekends ?? true),
      requireManualApproval: Boolean(row.require_manual_approval ?? true),
      stopOnReply: Boolean(row.stop_on_reply ?? true),
    },
    notificationPrefs: {
      replyReceived: Boolean(row.notify_reply_received ?? true),
      campaignCompleted: Boolean(row.notify_campaign_completed ?? true),
      sendFailureAlert: Boolean(row.notify_send_failure ?? true),
      dailyDigest: Boolean(row.notify_daily_digest ?? false),
      quotaWarning: Boolean(row.notify_quota_warning ?? true),
    },
  }
}
