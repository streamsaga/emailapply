import { Router } from 'express'
import { getSupabaseAdmin } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler, type AuthenticatedRequest } from '../middleware/errorHandler.js'
import { eventBus } from '../services/eventBus.js'
import { AppError } from '../utils/logger.js'

const router = Router()
router.use(requireAuth)

router.get(
  '/queue',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const campaignId = typeof req.query.campaign_id === 'string' ? req.query.campaign_id : ''
    const status = typeof req.query.status === 'string' ? req.query.status : ''

    let query = supabase
      .from('campaign_recipients')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('updated_at', { ascending: false })
      .limit(500)

    if (campaignId && campaignId !== 'ALL') query = query.eq('campaign_id', campaignId)
    if (status && status !== 'ALL') query = query.eq('status', status)

    const { data, error } = await query
    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json(data ?? [])
  }),
)

router.get(
  '/logs',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const campaignId = typeof req.query.campaign_id === 'string' ? req.query.campaign_id : ''
    let query = supabase
      .from('sending_logs')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })
      .limit(200)

    if (campaignId) query = query.eq('campaign_id', campaignId)
    const { data, error } = await query
    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json(data ?? [])
  }),
)

router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const { data: rows, error } = await supabase
      .from('campaign_recipients')
      .select('status')
      .eq('user_id', req.user!.id)

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    const list = rows ?? []
    const stats = {
      total: list.length,
      queued: list.filter((r) => r.status === 'Queued').length,
      sending: list.filter((r) => r.status === 'Sending').length,
      accepted: list.filter((r) => r.status === 'Accepted by Gmail').length,
      failed: list.filter((r) => r.status === 'Failed').length,
      unknownOutcome: list.filter((r) => r.status === 'Unknown Outcome').length,
      paused: list.filter((r) => r.status === 'Paused').length,
      cancelled: list.filter((r) => r.status === 'Cancelled').length,
    }
    res.json(stats)
  }),
)

/**
 * GET /api/sending/stream — Server-Sent Events for live dashboard progress.
 */
router.get('/stream', (req: AuthenticatedRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  const unsubscribe = eventBus.subscribe(req.user!.id, res)
  const keepAlive = setInterval(() => {
    res.write(': ping\n\n')
  }, 25_000)

  req.on('close', () => {
    clearInterval(keepAlive)
    unsubscribe()
    res.end()
  })
})

export default router
