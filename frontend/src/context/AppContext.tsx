import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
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
  analyticsService,
  type AnalyticsOverviewResponse,
} from '@/services/analyticsService'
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

function initialsFrom(name: string, email: string): string {
  const source = name.trim() || email.split('@')[0] || 'U'
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function emptyProfile(email = '', fullName = ''): UserProfile {
  const resolvedName = fullName || (email ? email.split('@')[0] : '')
  return {
    fullName: resolvedName,
    email,
    roleTitle: '',
    university: '',
    portfolioUrl: '',
    linkedinUrl: '',
    githubUrl: '',
    phone: '',
    location: '',
    signature: '',
    avatarInitials: initialsFrom(resolvedName, email),
  }
}

const EMPTY_GMAIL: GmailConnection = {
  connected: false,
  email: '',
  authorizedAt: '',
  scopes: [],
  dailyQuotaUsed: 0,
  dailyQuotaLimit: 50,
  lastSyncAt: '',
}

const DEFAULT_SENDING_PREFS: SendingPreferences = {
  defaultDailyBudget: 25,
  minDelaySeconds: 45,
  sendWindowStart: '09:00',
  sendWindowEnd: '17:30',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  skipWeekends: true,
  requireManualApproval: true,
  stopOnReply: true,
}

const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  replyReceived: true,
  campaignCompleted: true,
  sendFailureAlert: true,
  dailyDigest: false,
  quotaWarning: true,
}

const EMPTY_ANALYTICS: AnalyticsOverviewResponse = {
  totals: {
    totalCompanies: 0,
    validContacts: 0,
    totalApplications: 0,
    acceptedByGmail: 0,
    failedMessages: 0,
    deliveredInbox: null,
    bouncedDetected: 0,
    repliesReceived: 0,
    responseRate: 0,
  },
  dailyActivity: [],
  monthlyTrends: [],
  campaignComparison: [],
}

interface AppState {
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
  analytics: AnalyticsOverviewResponse
  dataLoading: boolean
  backendError: string | null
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

interface AppContextValue extends AppState {
  refreshAll: () => Promise<void>
  // Companies
  addCompany: (company: Omit<Company, 'id' | 'dateAdded'>) => Promise<Company | null>
  addCompaniesBulk: (companies: Omit<Company, 'id' | 'dateAdded'>[]) => Promise<number>
  updateCompany: (id: string, patch: Partial<Company>) => Promise<void>
  deleteCompanies: (ids: string[]) => Promise<void>
  bulkUpdateCompanyStatus: (ids: string[], status: ApplicationStatus) => Promise<void>
  // Templates
  saveTemplate: (
    tpl: Omit<EmailTemplate, 'id' | 'updatedAt'> & { id?: string },
  ) => Promise<EmailTemplate | null>
  deleteTemplate: (id: string) => Promise<void>
  // Resumes
  uploadResume: (
    file: File,
    meta?: { version?: string; targetRole?: string; isDefault?: boolean },
  ) => Promise<ResumeFile | null>
  renameResume: (id: string, filename: string) => Promise<void>
  setDefaultResume: (id: string) => Promise<void>
  deleteResume: (id: string) => Promise<void>
  // Campaigns
  createCampaign: (input: CreateCampaignInput) => Promise<Campaign | null>
  approveDraftCampaign: (id: string) => Promise<void>
  pauseCampaign: (id: string) => Promise<void>
  resumeCampaign: (id: string) => Promise<void>
  cancelCampaign: (id: string) => Promise<void>
  retryEligibleFailures: (campaignId?: string) => Promise<number>
  // Replies
  markThreadRead: (id: string) => Promise<void>
  updateReplyStatus: (id: string, status: ReplyStatus) => Promise<void>
  // Notifications
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  // Settings
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>
  updateGmail: (patch: Partial<GmailConnection>) => void
  updateSendingPrefs: (patch: Partial<SendingPreferences>) => Promise<void>
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => Promise<void>
  unreadNotificationsCount: number
  unreadRepliesCount: number
}

const AppContext = createContext<AppContextValue | null>(null)

function buildInitialState(email = '', fullName = ''): AppState {
  return {
    companies: [],
    templates: [],
    resumes: [],
    campaigns: [],
    queueItems: [],
    replies: [],
    notifications: [],
    profile: emptyProfile(email, fullName),
    gmail: EMPTY_GMAIL,
    sendingPrefs: DEFAULT_SENDING_PREFS,
    notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
    analytics: EMPTY_ANALYTICS,
    dataLoading: false,
    backendError: null,
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { user, session } = useAuth()
  const liveMode = isBackendConfigured && Boolean(session)

  const userEmail = user?.email ?? ''
  const userFullName =
    typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : ''

  const [state, setState] = useState<AppState>(() => buildInitialState(userEmail, userFullName))

  // Keep profile identity synced with logged-in Supabase user immediately and clear on sign-out
  useEffect(() => {
    if (!user) {
      setState(buildInitialState())
      return
    }
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        email: userEmail || prev.profile.email,
        fullName: prev.profile.fullName || userFullName || userEmail.split('@')[0] || '',
        avatarInitials: initialsFrom(prev.profile.fullName || userFullName, userEmail),
      },
    }))
  }, [user, userEmail, userFullName])

  const refreshAll = useCallback(async () => {
    if (!liveMode) return
    setState((prev) => ({ ...prev, dataLoading: true, backendError: null }))

    try {
      const [
        profileRow,
        gmailStatus,
        companyRes,
        tplRows,
        attRows,
        campRows,
        queueRows,
        replyRows,
        analyticsRes,
      ] = await Promise.all([
        authService.getProfile(),
        authService.getGmailStatus(),
        companyService.list({ limit: 500 }),
        templateService.list(),
        attachmentService.list(),
        campaignService.list(),
        sendingService.getQueue(),
        replyService.list(),
        analyticsService.getOverview(),
      ])

      const fallback = emptyProfile(userEmail, userFullName)
      const mappedProfile = mapProfileFromApi(profileRow, fallback)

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
        analytics: analyticsRes,
        dataLoading: false,
        backendError: null,
      }))
    } catch (err) {
      const msg = extractApiError(err)
      setState((prev) => ({
        ...prev,
        dataLoading: false,
        backendError: msg,
      }))
    }
  }, [liveMode, userEmail, userFullName])

  useEffect(() => {
    if (!liveMode) return
    let cancelled = false
    void refreshAll()

    let unsubscribe = () => {}
    void sendingService
      .subscribeToStream(() => {
        if (cancelled) return
        void Promise.all([
          campaignService.list(),
          sendingService.getQueue(),
          analyticsService.getOverview(),
        ])
          .then(([camps, queue, analyticsRes]) => {
            if (cancelled) return
            setState((prev) => ({
              ...prev,
              campaigns: camps.map(mapCampaignFromApi),
              queueItems: queue.map(mapQueueItemFromApi),
              analytics: analyticsRes,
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
  }, [liveMode, refreshAll])

  const addCompany = async (
    company: Omit<Company, 'id' | 'dateAdded'>,
  ): Promise<Company | null> => {
    try {
      const saved = await companyService.create({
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
      const mapped = mapCompanyFromApi(saved)
      setState((prev) => ({ ...prev, companies: [mapped, ...prev.companies] }))
      return mapped
    } catch (err) {
      toast.error(extractApiError(err))
      return null
    }
  }

  const addCompaniesBulk = async (
    list: Omit<Company, 'id' | 'dateAdded'>[],
  ): Promise<number> => {
    try {
      const res = await companyService.importRecords(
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
      const listRes = await companyService.list({ limit: 500 })
      setState((prev) => ({
        ...prev,
        companies: listRes.items.map(mapCompanyFromApi),
      }))
      return res.imported
    } catch (err) {
      toast.error(extractApiError(err))
      return 0
    }
  }

  const updateCompany = async (id: string, patch: Partial<Company>) => {
    try {
      const saved = await companyService.update(id, {
        ...(patch.name !== undefined ? { company_name: patch.name } : {}),
        ...(patch.email !== undefined ? { recipient_email: patch.email } : {}),
        ...(patch.hrName !== undefined ? { hr_name: patch.hrName } : {}),
        ...(patch.position !== undefined ? { job_position: patch.position } : {}),
        ...(patch.jobType !== undefined ? { job_type: patch.jobType } : {}),
        ...(patch.website !== undefined ? { company_website: patch.website } : {}),
        ...(patch.location !== undefined ? { location: patch.location } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
      })
      const mapped = mapCompanyFromApi(saved)
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) => (c.id === id ? mapped : c)),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const deleteCompanies = async (ids: string[]) => {
    try {
      await Promise.all(ids.map((id) => companyService.remove(id)))
      const idSet = new Set(ids)
      setState((prev) => ({
        ...prev,
        companies: prev.companies.filter((c) => !idSet.has(c.id)),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const bulkUpdateCompanyStatus = async (ids: string[], status: ApplicationStatus) => {
    try {
      await companyService.bulkUpdateStatus(ids, status)
      const idSet = new Set(ids)
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) => (idSet.has(c.id) ? { ...c, status } : c)),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const saveTemplate = async (
    tpl: Omit<EmailTemplate, 'id' | 'updatedAt'> & { id?: string },
  ): Promise<EmailTemplate | null> => {
    try {
      const saved = tpl.id
        ? await templateService.update(tpl.id, {
            name: tpl.name,
            category: tpl.category,
            subject: tpl.subject,
            body_text: tpl.body,
          })
        : await templateService.create({
            name: tpl.name,
            category: tpl.category,
            subject: tpl.subject,
            body_text: tpl.body,
          })
      const mapped = mapTemplateFromApi(saved)
      setState((prev) => ({
        ...prev,
        templates: tpl.id
          ? prev.templates.map((item) => (item.id === tpl.id ? mapped : item))
          : [mapped, ...prev.templates],
      }))
      return mapped
    } catch (err) {
      toast.error(extractApiError(err))
      return null
    }
  }

  const deleteTemplate = async (id: string) => {
    try {
      await templateService.remove(id)
      setState((prev) => ({
        ...prev,
        templates: prev.templates.filter((t) => t.id !== id),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const uploadResume = async (
    file: File,
    meta?: { version?: string; targetRole?: string; isDefault?: boolean },
  ): Promise<ResumeFile | null> => {
    try {
      const saved = await attachmentService.upload(file, {
        version: meta?.version,
        target_role: meta?.targetRole,
        is_default: meta?.isDefault,
      })
      const mapped = mapAttachmentFromApi(saved)
      setState((prev) => ({
        ...prev,
        resumes: [
          mapped,
          ...prev.resumes.map((r) => (mapped.isDefault ? { ...r, isDefault: false } : r)),
        ],
      }))
      return mapped
    } catch (err) {
      toast.error(extractApiError(err))
      return null
    }
  }

  const renameResume = async (id: string, filename: string) => {
    try {
      const saved = await attachmentService.update(id, { filename })
      const mapped = mapAttachmentFromApi(saved)
      setState((prev) => ({
        ...prev,
        resumes: prev.resumes.map((r) => (r.id === id ? mapped : r)),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const setDefaultResume = async (id: string) => {
    try {
      await attachmentService.update(id, { is_default: true })
      setState((prev) => ({
        ...prev,
        resumes: prev.resumes.map((r) => ({ ...r, isDefault: r.id === id })),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const deleteResume = async (id: string) => {
    try {
      await attachmentService.remove(id)
      setState((prev) => ({
        ...prev,
        resumes: prev.resumes.filter((r) => r.id !== id),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const createCampaign = async (input: CreateCampaignInput): Promise<Campaign | null> => {
    try {
      const created = await campaignService.create({
        name: input.name,
        description: input.description,
        company_ids: input.companyIds,
        template_id: input.templateId,
        attachment_id: input.resumeId || null,
        daily_budget: input.dailyBudget,
        delay_seconds: input.delaySeconds,
        send_window_start: input.sendWindowStart,
        send_window_end: input.sendWindowEnd,
        scheduled_start_at: input.scheduledStartAt,
        skip_weekends: input.skipWeekends,
      })

      let finalCamp = created
      if (input.approvedByUser) {
        finalCamp = await campaignService.approve(created.id)
      }

      const mapped = mapCampaignFromApi(finalCamp)
      await refreshAll()
      return mapped
    } catch (err) {
      toast.error(extractApiError(err))
      return null
    }
  }

  const approveDraftCampaign = async (id: string) => {
    try {
      await campaignService.approve(id)
      await refreshAll()
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const pauseCampaign = async (id: string) => {
    try {
      await campaignService.pause(id)
      await refreshAll()
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const resumeCampaign = async (id: string) => {
    try {
      await campaignService.resume(id)
      await refreshAll()
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const cancelCampaign = async (id: string) => {
    try {
      await campaignService.cancel(id)
      await refreshAll()
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const retryEligibleFailures = async (campaignId?: string): Promise<number> => {
    try {
      const res = await sendingService.retryFailures(campaignId)
      await refreshAll()
      return res.retried
    } catch (err) {
      toast.error(extractApiError(err))
      return 0
    }
  }

  const markThreadRead = async (id: string) => {
    try {
      await replyService.update(id, { unread: false })
      setState((prev) => ({
        ...prev,
        replies: prev.replies.map((r) => (r.id === id ? { ...r, unread: false } : r)),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const updateReplyStatus = async (id: string, status: ReplyStatus) => {
    try {
      await replyService.update(id, { status })
      setState((prev) => ({
        ...prev,
        replies: prev.replies.map((r) => (r.id === id ? { ...r, status } : r)),
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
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

  const updateProfile = async (patch: Partial<UserProfile>) => {
    try {
      const saved = await authService.updateProfile({
        ...(patch.fullName !== undefined ? { full_name: patch.fullName } : {}),
        ...(patch.roleTitle !== undefined ? { role_title: patch.roleTitle } : {}),
        ...(patch.university !== undefined ? { university: patch.university } : {}),
        ...(patch.portfolioUrl !== undefined ? { portfolio_url: patch.portfolioUrl } : {}),
        ...(patch.linkedinUrl !== undefined ? { linkedin_url: patch.linkedinUrl } : {}),
        ...(patch.githubUrl !== undefined ? { github_url: patch.githubUrl } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.location !== undefined ? { location: patch.location } : {}),
        ...(patch.signature !== undefined ? { signature: patch.signature } : {}),
      })
      const mapped = mapProfileFromApi(saved, state.profile)
      setState((prev) => ({
        ...prev,
        profile: mapped.profile,
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const updateGmail = (patch: Partial<GmailConnection>) => {
    setState((prev) => ({
      ...prev,
      gmail: { ...prev.gmail, ...patch },
    }))
  }

  const updateSendingPrefs = async (patch: Partial<SendingPreferences>) => {
    try {
      await authService.updateProfile({
        ...(patch.defaultDailyBudget !== undefined
          ? { default_daily_budget: patch.defaultDailyBudget }
          : {}),
        ...(patch.minDelaySeconds !== undefined ? { min_delay_seconds: patch.minDelaySeconds } : {}),
        ...(patch.sendWindowStart !== undefined ? { send_window_start: patch.sendWindowStart } : {}),
        ...(patch.sendWindowEnd !== undefined ? { send_window_end: patch.sendWindowEnd } : {}),
        ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
        ...(patch.skipWeekends !== undefined ? { skip_weekends: patch.skipWeekends } : {}),
        ...(patch.requireManualApproval !== undefined
          ? { require_manual_approval: patch.requireManualApproval }
          : {}),
        ...(patch.stopOnReply !== undefined ? { stop_on_reply: patch.stopOnReply } : {}),
      })
      setState((prev) => ({
        ...prev,
        sendingPrefs: { ...prev.sendingPrefs, ...patch },
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const updateNotificationPrefs = async (patch: Partial<NotificationPreferences>) => {
    try {
      await authService.updateProfile({
        ...(patch.replyReceived !== undefined ? { notify_reply_received: patch.replyReceived } : {}),
        ...(patch.campaignCompleted !== undefined
          ? { notify_campaign_completed: patch.campaignCompleted }
          : {}),
        ...(patch.sendFailureAlert !== undefined ? { notify_send_failure: patch.sendFailureAlert } : {}),
        ...(patch.dailyDigest !== undefined ? { notify_daily_digest: patch.dailyDigest } : {}),
        ...(patch.quotaWarning !== undefined ? { notify_quota_warning: patch.quotaWarning } : {}),
      })
      setState((prev) => ({
        ...prev,
        notificationPrefs: { ...prev.notificationPrefs, ...patch },
      }))
    } catch (err) {
      toast.error(extractApiError(err))
    }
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
        refreshAll,
        addCompany,
        addCompaniesBulk,
        updateCompany,
        deleteCompanies,
        bulkUpdateCompanyStatus,
        saveTemplate,
        deleteTemplate,
        uploadResume,
        renameResume,
        setDefaultResume,
        deleteResume,
        createCampaign,
        approveDraftCampaign,
        pauseCampaign,
        resumeCampaign,
        cancelCampaign,
        retryEligibleFailures,
        markThreadRead,
        updateReplyStatus,
        markNotificationRead,
        markAllNotificationsRead,
        updateProfile,
        updateGmail,
        updateSendingPrefs,
        updateNotificationPrefs,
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
