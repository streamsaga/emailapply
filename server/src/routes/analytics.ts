import { Router } from 'express'
import { getSupabaseAdmin } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { AppError } from '../utils/logger.js'

const router = Router()
router.use(requireAuth)

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const userId = req.user!.id

    const [companiesRes, recipientsRes, campaignsRes, repliesRes] = await Promise.all([
      supabase.from('companies').select('id, status, recipient_email').eq('user_id', userId),
      supabase
        .from('campaign_recipients')
        .select('status, sent_at, created_at')
        .eq('user_id', userId),
      supabase
        .from('campaigns')
        .select('id, name, status, accepted_count, failed_count, replied_count, total_recipients')
        .eq('user_id', userId),
      supabase.from('email_replies').select('id, received_at, status').eq('user_id', userId),
    ])

    if (companiesRes.error) throw new AppError(companiesRes.error.message, 500, 'DB_ERROR')
    if (recipientsRes.error) throw new AppError(recipientsRes.error.message, 500, 'DB_ERROR')
    if (campaignsRes.error) throw new AppError(campaignsRes.error.message, 500, 'DB_ERROR')
    if (repliesRes.error) throw new AppError(repliesRes.error.message, 500, 'DB_ERROR')

    const companies = companiesRes.data ?? []
    const recipients = recipientsRes.data ?? []
    const campaigns = campaignsRes.data ?? []
    const replies = repliesRes.data ?? []

    const acceptedCount = recipients.filter((r) => r.status === 'Accepted by Gmail').length
    const failedCount = recipients.filter(
      (r) => r.status === 'Failed' || r.status === 'Unknown Outcome',
    ).length
    const repliesCount = replies.length
    const responseRate =
      acceptedCount > 0 ? Number(((repliesCount / acceptedCount) * 100).toFixed(1)) : 0

    // Aggregate last 14 days strictly from persisted timestamps (no fabricated counts)
    const dayMap = new Map<string, { date: string; accepted: number; replied: number; failed: number }>()
    for (let i = 13; i >= 0; i--) {
      const d = new Date()
      d.setUTCDate(d.getUTCDate() - i)
      const iso = d.toISOString().slice(0, 10)
      dayMap.set(iso, { date: iso.slice(5), accepted: 0, replied: 0, failed: 0 })
    }
    for (const r of recipients) {
      const day = String(r.sent_at || r.created_at).slice(0, 10)
      const bucket = dayMap.get(day)
      if (!bucket) continue
      if (r.status === 'Accepted by Gmail') bucket.accepted++
      if (r.status === 'Failed' || r.status === 'Unknown Outcome') bucket.failed++
    }
    for (const rep of replies) {
      const day = String(rep.received_at).slice(0, 10)
      const bucket = dayMap.get(day)
      if (bucket) bucket.replied++
    }

    // Aggregate last 6 months strictly from persisted timestamps
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const monthMap = new Map<
      string,
      { month: string; applications: number; accepted: number; replied: number; bouncedReported: number }
    >()
    for (let i = 5; i >= 0; i--) {
      const d = new Date()
      d.setUTCDate(1)
      d.setUTCMonth(d.getUTCMonth() - i)
      const key = d.toISOString().slice(0, 7)
      monthMap.set(key, {
        month: monthNames[d.getUTCMonth()],
        applications: 0,
        accepted: 0,
        replied: 0,
        bouncedReported: 0,
      })
    }
    for (const r of recipients) {
      const key = String(r.sent_at || r.created_at).slice(0, 7)
      const bucket = monthMap.get(key)
      if (!bucket) continue
      bucket.applications++
      if (r.status === 'Accepted by Gmail') bucket.accepted++
    }
    for (const rep of replies) {
      const key = String(rep.received_at).slice(0, 7)
      const bucket = monthMap.get(key)
      if (bucket) bucket.replied++
    }

    res.json({
      totals: {
        totalCompanies: companies.length,
        validContacts: companies.filter((c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.recipient_email))
          .length,
        totalApplications: companies.filter((c) => c.status !== 'Not Applied').length,
        acceptedByGmail: acceptedCount,
        failedMessages: failedCount,
        deliveredInbox: null, // Explicitly honest: standard Gmail API does not report inbox delivery
        bouncedDetected: 0,
        repliesReceived: repliesCount,
        responseRate,
      },
      dailyActivity: Array.from(dayMap.values()),
      monthlyTrends: Array.from(monthMap.values()),
      campaignComparison: campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        accepted: c.accepted_count,
        failed: c.failed_count,
        replied: c.replied_count,
        total: c.total_recipients,
      })),
    })
  }),
)

export default router
