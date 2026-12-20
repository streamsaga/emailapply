import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type {
  AppNotification,
  ApplicationStatus,
  Campaign,
  Company,
  EmailTemplate,
  GmailConnection,
  NotificationPreferences,
  QueueItem,
  ReplyStatus,
  ReplyThread,
  ResumeFile,
  SendingPreferences,
  UserProfile,
} from '@/types'
import {
  INITIAL_CAMPAIGNS,
  INITIAL_COMPANIES,
  INITIAL_GMAIL_CONNECTION,
  INITIAL_NOTIFICATIONS,
  INITIAL_NOTIFICATION_PREFERENCES,
  INITIAL_QUEUE_ITEMS,
  INITIAL_REPLIES,
  INITIAL_RESUMES,
  INITIAL_SENDING_PREFERENCES,
  INITIAL_TEMPLATES,
  INITIAL_USER_PROFILE,
} from '@/data/mockData'
import { toast } from 'sonner'
import { resolvePlainText } from '@/lib/templateUtils'
import { extractApiError, isBackendConfigured } from '@/lib/apiClient'
import { useAuth } from '@/context/AuthContext'
import { authService } from '@/services/authService'
import { companyService } from '@/services/companyService'
import { templateService } from '@/services/templateService'
import { attachmentService } from '@/services/attachmentService'
import { campaignService } from '@/services/campaignService'
import { sendingService } from '@/services/sendingService'
import { replyService } from '@/services/replyService'
import {
  mapAttachmentFromApi,
  mapCampaignFromApi,
  mapCompanyFromApi,
  mapGmailStatusFromApi,
  mapProfileFromApi,
  mapQueueItemFromApi,
  mapReplyFromApi,
  mapTemplateFromApi,
} from '@/lib/apiMappers'

interface PersistedState {
  companies: Company[]
  templates: EmailTemplate[]
  resumes: ResumeFile[]
  campaigns: Campaign[]
  queueItems: QueueItem[]
  replies: ReplyThread[]
  notifications: AppNotification[]
  profile: UserProfile
  gmail: GmailConnection
  sendingPrefs: SendingPreferences
  notificationPrefs: NotificationPreferences
}

const STORAGE_KEY = 'applyflow_state_v1'

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>
      return {
        companies: parsed.companies ?? INITIAL_COMPANIES,
        templates: parsed.templates ?? INITIAL_TEMPLATES,
        resumes: (parsed.resumes ?? INITIAL_RESUMES).map((r) => ({ ...r, blobUrl: undefined })),
        campaigns: parsed.campaigns ?? INITIAL_CAMPAIGNS,
        queueItems: parsed.queueItems ?? INITIAL_QUEUE_ITEMS,
        replies: parsed.replies ?? INITIAL_REPLIES,
        notifications: parsed.notifications ?? INITIAL_NOTIFICATIONS,
        profile: parsed.profile ?? INITIAL_USER_PROFILE,
        gmail: parsed.gmail ?? INITIAL_GMAIL_CONNECTION,
        sendingPrefs: parsed.sendingPrefs ?? INITIAL_SENDING_PREFERENCES,
        notificationPrefs: parsed.notificationPrefs ?? INITIAL_NOTIFICATION_PREFERENCES,
      }
    }
  } catch {
    // fall through to defaults
  }

  return {
    companies: INITIAL_COMPANIES,
    templates: INITIAL_TEMPLATES,
    resumes: INITIAL_RESUMES,
    campaigns: INITIAL_CAMPAIGNS,
    queueItems: INITIAL_QUEUE_ITEMS,
    replies: INITIAL_REPLIES,
    notifications: INITIAL_NOTIFICATIONS,
    profile: INITIAL_USER_PROFILE,
    gmail: INITIAL_GMAIL_CONNECTION,
    sendingPrefs: INITIAL_SENDING_PREFERENCES,
    notificationPrefs: INITIAL_NOTIFICATION_PREFERENCES,
  }
}

export interface CreateCampaignInput {
  name: string
  description?: string
  companyIds: string[]
  templateId: string
  resumeId: string
  dailyBudget: number
  sendWindowStart: string
  sendWindowEnd: string
  scheduledStartAt: string
  skipWeekends: boolean
  delaySeconds: number
  approvedByUser: boolean
}

interface AppContextValue extends PersistedState {
  // Companies
  addCompany: (company: Omit<Company, 'id' | 'dateAdded'>) => Company
  addCompaniesBulk: (companies: Omit<Company, 'id' | 'dateAdded'>[]) => number
  updateCompany: (id: string, patch: Partial<Company>) => void
  deleteCompanies: (ids: string[]) => void
  bulkUpdateCompanyStatus: (ids: string[], status: ApplicationStatus) => void
  // Templates
  saveTemplate: (tpl: Omit<EmailTemplate, 'id' | 'updatedAt'> & { id?: string }) => EmailTemplate
  deleteTemplate: (id: string) => void
  // Resumes
  addResume: (resume: Omit<ResumeFile, 'id' | 'uploadedAt'>) => ResumeFile
  renameResume: (id: string, filename: string) => void
  setDefaultResume: (id: string) => void
  deleteResume: (id: string) => void
  // Campaigns
  createCampaign: (input: CreateCampaignInput) => Campaign
  approveDraftCampaign: (id: string) => void
  pauseCampaign: (id: string) => void
  resumeCampaign: (id: string) => void
  cancelCampaign: (id: string) => void
  retryEligibleFailures: (campaignId?: string) => number
  processNextQueueItem: (campaignId?: string) => QueueItem | null
  // Replies
  markThreadRead: (id: string) => void
  updateReplyStatus: (id: string, status: ReplyStatus) => void
  sendReplyMessage: (threadId: string, body: string) => void
  // Notifications
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  // Settings
  updateProfile: (patch: Partial<UserProfile>) => void
  updateGmail: (patch: Partial<GmailConnection>) => void
  updateSendingPrefs: (patch: Partial<SendingPreferences>) => void
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => void
  resetDemoData: () => void
  unreadNotificationsCount: number
  unreadRepliesCount: number
}

const AppContext = createContext<AppContextValue | null>(null)

function recomputeCampaignStats(
  campaign: Campaign,
  queueItems: QueueItem[],
  replies: ReplyThread[],
): Campaign {
  const items = queueItems.filter((q) => q.campaignId === campaign.id)
  if (items.length === 0) return campaign
  const companyIdSet = new Set(campaign.companyIds)
  const repliedCount = replies.filter((r) => companyIdSet.has(r.companyId)).length
  return {
    ...campaign,
    stats: {
      total: items.length,
      queued: items.filter((i) => i.status === 'Queued').length,
      sending: items.filter((i) => i.status === 'Sending').length,
      accepted: items.filter((i) => i.status === 'Accepted by Gmail').length,
      failed: items.filter((i) => i.status === 'Failed').length,
      paused: items.filter((i) => i.status === 'Paused').length,
      replied: repliedCount,
    },
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const liveMode = isBackendConfigured && Boolean(session)
  const [state, setState] = useState<PersistedState>(loadInitialState)

  // Hydrate state from live backend APIs when authenticated and configured
  useEffect(() => {
    if (!liveMode) return
    let cancelled = false

    const hydrate = async () => {
      try {
        const [profileRow, gmailStatus, companyRes, tplRows, attRows, campRows, queueRows, replyRows] =
          await Promise.all([
            authService.getProfile(),
            authService.getGmailStatus(),
            companyService.list({ limit: 500 }),
            templateService.list(),
            attachmentService.list(),
            campaignService.list(),
            sendingService.getQueue(),
            replyService.list(),
          ])
        if (cancelled) return
        const mappedProfile = mapProfileFromApi(profileRow, INITIAL_USER_PROFILE)
        setState((prev) => ({
          ...prev,
          profile: mappedProfile.profile,
          sendingPrefs: mappedProfile.sendingPrefs,
          notificationPrefs: mappedProfile.notificationPrefs,
          gmail: mapGmailStatusFromApi(gmailStatus),
          companies: companyRes.items.map(mapCompanyFromApi),
          templates: tplRows.map(mapTemplateFromApi),
          resumes: attRows.map(mapAttachmentFromApi),
          campaigns: campRows.map(mapCampaignFromApi),
          queueItems: queueRows.map(mapQueueItemFromApi),
          replies: replyRows.map(mapReplyFromApi),
        }))
      } catch (err) {
        if (!cancelled) {
          toast.error(`Failed to load workspace data: ${extractApiError(err)}`)
        }
      }
    }

    void hydrate()

    // Subscribe to Server-Sent Events for real-time campaign/queue progress
    let unsubscribe = () => {}
    void sendingService
      .subscribeToStream(() => {
        void Promise.all([campaignService.list(), sendingService.getQueue()])
          .then(([camps, queue]) => {
            if (cancelled) return
            setState((prev) => ({
              ...prev,
              campaigns: camps.map(mapCampaignFromApi),
              queueItems: queue.map(mapQueueItemFromApi),
            }))
          })
          .catch(() => {})
      })
      .then((fn) => {
        unsubscribe = fn
      })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [liveMode])

  useEffect(() => {
    if (liveMode) return
    try {
      const serializable: PersistedState = {
        ...state,
        resumes: state.resumes.map((r) => ({ ...r, blobUrl: undefined })),
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable))
    } catch {
      // ignore quota errors
    }
  }, [state, liveMode])

  const addCompany = (company: Omit<Company, 'id' | 'dateAdded'>): Company => {
    const created: Company = {
      ...company,
      id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateAdded: new Date().toISOString().slice(0, 10),
    }
    setState((prev) => ({
      ...prev,
      companies: [created, ...prev.companies],
    }))
    if (liveMode) {
      void companyService
        .create({
          company_name: company.name,
          recipient_email: company.email,
          hr_name: company.hrName,
          job_position: company.position,
          job_type: company.jobType,
          company_website: company.website ?? '',
          location: company.location ?? '',
          notes: company.notes ?? '',
          status: company.status,
        })
        .then((saved) => {
          const mapped = mapCompanyFromApi(saved)
          setState((prev) => ({
            ...prev,
            companies: prev.companies.map((c) => (c.id === created.id ? mapped : c)),
          }))
        })
        .catch((err) => toast.error(extractApiError(err)))
    }
    return created
  }

  const addCompaniesBulk = (list: Omit<Company, 'id' | 'dateAdded'>[]): number => {
    const today = new Date().toISOString().slice(0, 10)
    const created: Company[] = list.map((c, idx) => ({
      ...c,
      id: `cmp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      dateAdded: today,
    }))
    setState((prev) => ({
      ...prev,
      companies: [...created, ...prev.companies],
    }))
    if (liveMode) {
      void companyService
        .importRecords(
          list.map((c) => ({
            company_name: c.name,
            recipient_email: c.email,
            hr_name: c.hrName,
            job_position: c.position,
            job_type: c.jobType,
            company_website: c.website ?? '',
            location: c.location ?? '',
            notes: c.notes ?? '',
          })),
        )
        .then(() => companyService.list({ limit: 500 }))
        .then((res) =>
          setState((prev) => ({ ...prev, companies: res.items.map(mapCompanyFromApi) })),
        )
        .catch((err) => toast.error(extractApiError(err)))
    }
    return created.length
  }

  const updateCompany = (id: string, patch: Partial<Company>) => {
    setState((prev) => ({
      ...prev,
      companies: prev.companies.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }))
  }

  const deleteCompanies = (ids: string[]) => {
    const idSet = new Set(ids)
    setState((prev) => ({
      ...prev,
      companies: prev.companies.filter((c) => !idSet.has(c.id)),
    }))
    if (liveMode) {
      void Promise.all(ids.map((id) => companyService.remove(id))).catch((err) =>
        toast.error(extractApiError(err)),
      )
    }
  }

  const bulkUpdateCompanyStatus = (ids: string[], status: ApplicationStatus) => {
    const idSet = new Set(ids)
    setState((prev) => ({
      ...prev,
      companies: prev.companies.map((c) => (idSet.has(c.id) ? { ...c, status } : c)),
    }))
  }

  const saveTemplate = (
    tpl: Omit<EmailTemplate, 'id' | 'updatedAt'> & { id?: string },
  ): EmailTemplate => {
    const now = new Date().toISOString()
    if (tpl.id) {
      const updated: EmailTemplate = {
        id: tpl.id,
        name: tpl.name,
        subject: tpl.subject,
        body: tpl.body,
        category: tpl.category,
        updatedAt: now,
      }
      setState((prev) => ({
        ...prev,
        templates: prev.templates.map((item) => (item.id === tpl.id ? updated : item)),
      }))
      return updated
    }
    const created: EmailTemplate = {
      id: `tpl-${Date.now()}`,
      name: tpl.name,
      subject: tpl.subject,
      body: tpl.body,
      category: tpl.category,
      updatedAt: now,
    }
    setState((prev) => ({
      ...prev,
      templates: [created, ...prev.templates],
    }))
    return created
  }

  const deleteTemplate = (id: string) => {
    setState((prev) => ({
      ...prev,
      templates: prev.templates.filter((t) => t.id !== id),
    }))
  }

  const addResume = (resume: Omit<ResumeFile, 'id' | 'uploadedAt'>): ResumeFile => {
    const created: ResumeFile = {
      ...resume,
      id: `res-${Date.now()}`,
      uploadedAt: new Date().toISOString(),
    }
    setState((prev) => ({
      ...prev,
      resumes: [
        created,
        ...prev.resumes.map((r) => (created.isDefault ? { ...r, isDefault: false } : r)),
      ],
    }))
    return created
  }

  const renameResume = (id: string, filename: string) => {
    const normalized = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`
    setState((prev) => ({
      ...prev,
      resumes: prev.resumes.map((r) => (r.id === id ? { ...r, filename: normalized } : r)),
    }))
  }

  const setDefaultResume = (id: string) => {
    setState((prev) => ({
      ...prev,
      resumes: prev.resumes.map((r) => ({ ...r, isDefault: r.id === id })),
    }))
  }

  const deleteResume = (id: string) => {
    setState((prev) => {
      const remaining = prev.resumes.filter((r) => r.id !== id)
      if (remaining.length > 0 && !remaining.some((r) => r.isDefault)) {
        remaining[0] = { ...remaining[0], isDefault: true }
      }
      return { ...prev, resumes: remaining }
    })
  }

  const createCampaign = (input: CreateCampaignInput): Campaign => {
    const now = new Date().toISOString()
    const id = `camp-${Date.now()}`
    const status = input.approvedByUser ? 'Running' : 'Draft'

    const campaign: Campaign = {
      id,
      name: input.name,
      description: input.description,
      status,
      companyIds: input.companyIds,
      templateId: input.templateId,
      resumeId: input.resumeId,
      dailyBudget: input.dailyBudget,
      sendWindowStart: input.sendWindowStart,
      sendWindowEnd: input.sendWindowEnd,
      scheduledStartAt: input.scheduledStartAt,
      skipWeekends: input.skipWeekends,
      delaySeconds: input.delaySeconds,
      approvedAt: input.approvedByUser ? now : undefined,
      approvedByUser: input.approvedByUser,
      createdAt: now,
      stats: {
        total: input.companyIds.length,
        queued: input.approvedByUser ? input.companyIds.length : 0,
        sending: 0,
        accepted: 0,
        failed: 0,
        paused: 0,
        replied: 0,
      },
    }

    setState((prev) => {
      const template = prev.templates.find((t) => t.id === input.templateId)
      const selectedCompanies = prev.companies.filter((c) => input.companyIds.includes(c.id))
      const newQueueItems: QueueItem[] = input.approvedByUser
        ? selectedCompanies.map((company, idx) => ({
            id: `q-${Date.now()}-${idx}`,
            campaignId: id,
            companyId: company.id,
            companyName: company.name,
            recipientName: company.hrName,
            recipientEmail: company.email,
            subject: template
              ? resolvePlainText(template.subject, company, prev.profile)
              : `Application to ${company.name}`,
            status: 'Queued',
            attempt: 0,
            maxAttempts: 3,
            timestamp: now,
            retryEligible: false,
          }))
        : []

      const updatedCompanies = input.approvedByUser
        ? prev.companies.map((c) =>
            input.companyIds.includes(c.id) && c.status === 'Not Applied'
              ? { ...c, status: 'Queued' as ApplicationStatus }
              : c,
          )
        : prev.companies

      const notif: AppNotification = {
        id: `not-${Date.now()}`,
        title: input.approvedByUser
          ? `Campaign approved: ${input.name}`
          : `Draft saved: ${input.name}`,
        description: input.approvedByUser
          ? `${input.companyIds.length} recipient${input.companyIds.length === 1 ? '' : 's'} queued for Gmail dispatch.`
          : 'Awaiting your explicit approval before any emails can be queued.',
        timestamp: now,
        read: false,
        type: 'campaign',
        route: input.approvedByUser ? '/queue' : '/campaigns',
      }

      return {
        ...prev,
        campaigns: [campaign, ...prev.campaigns],
        queueItems: [...newQueueItems, ...prev.queueItems],
        companies: updatedCompanies,
        notifications: [notif, ...prev.notifications],
      }
    })

    return campaign
  }

  const approveDraftCampaign = (id: string) => {
    const now = new Date().toISOString()
    setState((prev) => {
      const target = prev.campaigns.find((c) => c.id === id)
      if (!target || target.approvedByUser) return prev
      const template = prev.templates.find((t) => t.id === target.templateId)
      const selectedCompanies = prev.companies.filter((c) => target.companyIds.includes(c.id))
      const newQueueItems: QueueItem[] = selectedCompanies.map((company, idx) => ({
        id: `q-${Date.now()}-${idx}`,
        campaignId: id,
        companyId: company.id,
        companyName: company.name,
        recipientName: company.hrName,
        recipientEmail: company.email,
        subject: template
          ? resolvePlainText(template.subject, company, prev.profile)
          : `Application to ${company.name}`,
        status: 'Queued',
        attempt: 0,
        maxAttempts: 3,
        timestamp: now,
        retryEligible: false,
      }))
      const queueItems = [...newQueueItems, ...prev.queueItems]
      const campaigns = prev.campaigns.map((c) =>
        c.id === id
          ? recomputeCampaignStats(
              { ...c, status: 'Running', approvedByUser: true, approvedAt: now },
              queueItems,
              prev.replies,
            )
          : c,
      )
      const companies = prev.companies.map((c) =>
        target.companyIds.includes(c.id) && c.status === 'Not Applied'
          ? { ...c, status: 'Queued' as ApplicationStatus }
          : c,
      )
      return { ...prev, campaigns, queueItems, companies }
    })
  }

  const pauseCampaign = (id: string) => {
    setState((prev) => {
      const queueItems = prev.queueItems.map((q) =>
        q.campaignId === id && (q.status === 'Queued' || q.status === 'Sending')
          ? { ...q, status: 'Paused' as const }
          : q,
      )
      const campaigns = prev.campaigns.map((c) =>
        c.id === id ? recomputeCampaignStats({ ...c, status: 'Paused' }, queueItems, prev.replies) : c,
      )
      return { ...prev, campaigns, queueItems }
    })
  }

  const resumeCampaign = (id: string) => {
    setState((prev) => {
      const queueItems = prev.queueItems.map((q) =>
        q.campaignId === id && q.status === 'Paused' ? { ...q, status: 'Queued' as const } : q,
      )
      const campaigns = prev.campaigns.map((c) =>
        c.id === id ? recomputeCampaignStats({ ...c, status: 'Running' }, queueItems, prev.replies) : c,
      )
      return { ...prev, campaigns, queueItems }
    })
  }

  const cancelCampaign = (id: string) => {
    setState((prev) => {
      const queueItems = prev.queueItems.map((q) =>
        q.campaignId === id &&
        (q.status === 'Queued' || q.status === 'Sending' || q.status === 'Paused')
          ? { ...q, status: 'Cancelled' as const }
          : q,
      )
      const campaigns = prev.campaigns.map((c) =>
        c.id === id
          ? recomputeCampaignStats({ ...c, status: 'Cancelled' }, queueItems, prev.replies)
          : c,
      )
      return { ...prev, campaigns, queueItems }
    })
  }

  const retryEligibleFailures = (campaignId?: string): number => {
    let retried = 0
    const now = new Date().toISOString()
    setState((prev) => {
      const queueItems = prev.queueItems.map((q) => {
        const matchCampaign = !campaignId || q.campaignId === campaignId
        if (matchCampaign && q.status === 'Failed' && q.retryEligible && q.attempt < q.maxAttempts) {
          retried++
          return {
            ...q,
            status: 'Queued' as const,
            timestamp: now,
            errorCode: undefined,
            errorDetails: undefined,
            retryEligible: false,
          }
        }
        return q
      })
      const campaigns = prev.campaigns.map((c) => {
        const updated = recomputeCampaignStats(c, queueItems, prev.replies)
        if (updated.stats.queued > 0 && updated.status === 'Completed') {
          return { ...updated, status: 'Running' as const }
        }
        return updated
      })
      return { ...prev, queueItems, campaigns }
    })
    return retried
  }

  const processNextQueueItem = (campaignId?: string): QueueItem | null => {
    let processed: QueueItem | null = null
    const now = new Date().toISOString()
    setState((prev) => {
      const target = prev.queueItems.find(
        (q) =>
          (!campaignId || q.campaignId === campaignId) &&
          (q.status === 'Sending' || q.status === 'Queued'),
      )
      if (!target) return prev
      const next: QueueItem = {
        ...target,
        status: 'Accepted by Gmail',
        attempt: Math.max(1, target.attempt + (target.status === 'Queued' ? 1 : 0)),
        timestamp: now,
        gmailMessageId: `193${Math.random().toString(16).slice(2, 15)}`,
        retryEligible: false,
      }
      processed = next
      const queueItems = prev.queueItems.map((q) => (q.id === target.id ? next : q))
      const companies = prev.companies.map((c) =>
        c.id === target.companyId && (c.status === 'Queued' || c.status === 'Not Applied')
          ? { ...c, status: 'Sent' as ApplicationStatus }
          : c,
      )
      const campaigns = prev.campaigns.map((c) => {
        const updated = recomputeCampaignStats(c, queueItems, prev.replies)
        if (
          updated.id === target.campaignId &&
          updated.stats.queued === 0 &&
          updated.stats.sending === 0 &&
          updated.stats.paused === 0 &&
          updated.status === 'Running'
        ) {
          return { ...updated, status: 'Completed' as const }
        }
        return updated
      })
      return {
        ...prev,
        queueItems,
        companies,
        campaigns,
        gmail: {
          ...prev.gmail,
          dailyQuotaUsed: Math.min(prev.gmail.dailyQuotaLimit, prev.gmail.dailyQuotaUsed + 1),
        },
      }
    })
    return processed
  }

  const markThreadRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      replies: prev.replies.map((r) => (r.id === id ? { ...r, unread: false } : r)),
    }))
  }

  const updateReplyStatus = (id: string, status: ReplyStatus) => {
    setState((prev) => ({
      ...prev,
      replies: prev.replies.map((r) => (r.id === id ? { ...r, status } : r)),
    }))
  }

  const sendReplyMessage = (threadId: string, body: string) => {
    const now = new Date().toISOString()
    setState((prev) => ({
      ...prev,
      replies: prev.replies.map((r) =>
        r.id === threadId
          ? {
              ...r,
              status: 'Follow-up Sent',
              unread: false,
              snippet: body.slice(0, 120),
              receivedAt: now,
              messages: [
                ...r.messages,
                {
                  id: `msg-${Date.now()}`,
                  sender: 'you',
                  senderName: prev.profile.fullName,
                  senderEmail: prev.profile.email,
                  body,
                  sentAt: now,
                },
              ],
            }
          : r,
      ),
    }))
  }

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }))
  }

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }))
  }

  const updateProfile = (patch: Partial<UserProfile>) => {
    setState((prev) => {
      const nextProfile = { ...prev.profile, ...patch }
      if (patch.fullName) {
        const parts = patch.fullName.trim().split(/\s+/)
        nextProfile.avatarInitials =
          parts.length >= 2
            ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
            : (parts[0]?.slice(0, 2) || 'AP').toUpperCase()
      }
      return { ...prev, profile: nextProfile }
    })
  }

  const updateGmail = (patch: Partial<GmailConnection>) => {
    setState((prev) => ({
      ...prev,
      gmail: { ...prev.gmail, ...patch },
    }))
  }

  const updateSendingPrefs = (patch: Partial<SendingPreferences>) => {
    setState((prev) => ({
      ...prev,
      sendingPrefs: { ...prev.sendingPrefs, ...patch },
    }))
  }

  const updateNotificationPrefs = (patch: Partial<NotificationPreferences>) => {
    setState((prev) => ({
      ...prev,
      notificationPrefs: { ...prev.notificationPrefs, ...patch },
    }))
  }

  const resetDemoData = () => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
    setState({
      companies: INITIAL_COMPANIES,
      templates: INITIAL_TEMPLATES,
      resumes: INITIAL_RESUMES,
      campaigns: INITIAL_CAMPAIGNS,
      queueItems: INITIAL_QUEUE_ITEMS,
      replies: INITIAL_REPLIES,
      notifications: INITIAL_NOTIFICATIONS,
      profile: INITIAL_USER_PROFILE,
      gmail: INITIAL_GMAIL_CONNECTION,
      sendingPrefs: INITIAL_SENDING_PREFERENCES,
      notificationPrefs: INITIAL_NOTIFICATION_PREFERENCES,
    })
  }

  const unreadNotificationsCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications],
  )

  const unreadRepliesCount = useMemo(
    () => state.replies.filter((r) => r.unread).length,
    [state.replies],
  )

  return (
    <AppContext.Provider
      value={{
        ...state,
        addCompany,
        addCompaniesBulk,
        updateCompany,
        deleteCompanies,
        bulkUpdateCompanyStatus,
        saveTemplate,
        deleteTemplate,
        addResume,
        renameResume,
        setDefaultResume,
        deleteResume,
        createCampaign,
        approveDraftCampaign,
        pauseCampaign,
        resumeCampaign,
        cancelCampaign,
        retryEligibleFailures,
        processNextQueueItem,
        markThreadRead,
        updateReplyStatus,
        sendReplyMessage,
        markNotificationRead,
        markAllNotificationsRead,
        updateProfile,
        updateGmail,
        updateSendingPrefs,
        updateNotificationPrefs,
        resetDemoData,
        unreadNotificationsCount,
        unreadRepliesCount,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
