import { Router } from 'express'
import { z } from 'zod'
import { getSupabaseAdmin } from '../config/supabase.js'
import { isRedisConfigured } from '../config/env.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler, type AuthenticatedRequest } from '../middleware/errorHandler.js'
import { enqueueRecipientJob } from '../services/queueService.js'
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
 * POST /api/sending/retry — re-queues eligible temporary failures only (never Unknown Outcome).
 */
router.post(
  '/retry',
  asyncHandler(async (req, res) => {
    const body = z.object({ campaign_id: z.string().uuid().optional() }).parse(req.body ?? {})
    const supabase = getSupabaseAdmin()

    let query = supabase
      .from('campaign_recipients')
      .select('id, campaign_id, idempotency_key, attempt_count, max_attempts')
      .eq('user_id', req.user!.id)
      .eq('status', 'Failed')
      .eq('retry_eligible', true)

    if (body.campaign_id) {
      query = query.eq('campaign_id', body.campaign_id)
    }

    const { data: candidates, error } = await query
    if (error) throw new AppError(error.message, 500, 'DB_ERROR')

    const eligible = (candidates ?? []).filter(
      (r) => Number(r.attempt_count ?? 0) < Number(r.max_attempts ?? 3),
    )

    if (eligible.length === 0) {
      res.json({ retried: 0 })
      return
    }

    const ids = eligible.map((r) => r.id)
    const now = new Date().toISOString()
    const { error: updErr } = await supabase
      .from('campaign_recipients')
      .update({
        status: 'Queued',
        last_error_code: null,
        last_error_message: null,
        retry_eligible: false,
        scheduled_for: now,
      })
      .in('id', ids)
      .eq('user_id', req.user!.id)

    if (updErr) throw new AppError(updErr.message, 500, 'DB_ERROR')

    if (isRedisConfigured()) {
      for (let i = 0; i < eligible.length; i++) {
        const rec = eligible[i]
        await enqueueRecipientJob(
          {
            userId: req.user!.id,
            campaignId: rec.campaign_id,
            campaignRecipientId: rec.id,
            idempotencyKey: `${rec.idempotency_key}-retry-${Date.now()}`,
          },
          i * 30_000,
        )
      }
    }

    eventBus.publish(req.user!.id, {
      type: 'queue_tick',
      payload: { retried: eligible.length },
    })

    res.json({ retried: eligible.length })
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
