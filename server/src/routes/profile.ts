import { Router } from 'express'
import { z } from 'zod'
import { getSupabaseAdmin } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { AppError } from '../utils/logger.js'

const router = Router()
router.use(requireAuth)

const updateProfileSchema = z.object({
  full_name: z.string().min(1).max(120).optional(),
  role_title: z.string().max(160).optional(),
  university: z.string().max(160).optional(),
  portfolio_url: z.string().max(300).optional(),
  linkedin_url: z.string().max(300).optional(),
  github_url: z.string().max(300).optional(),
  phone: z.string().max(40).optional(),
  location: z.string().max(120).optional(),
  signature: z.string().max(2000).optional(),
  default_daily_budget: z.number().int().min(1).max(100).optional(),
  min_delay_seconds: z.number().int().min(15).max(600).optional(),
  send_window_start: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  send_window_end: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  timezone: z.string().max(64).optional(),
  skip_weekends: z.boolean().optional(),
  require_manual_approval: z.boolean().optional(),
  stop_on_reply: z.boolean().optional(),
  notify_reply_received: z.boolean().optional(),
  notify_campaign_completed: z.boolean().optional(),
  notify_send_failure: z.boolean().optional(),
  notify_daily_digest: z.boolean().optional(),
  notify_quota_warning: z.boolean().optional(),
})

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', req.user!.id)
      .maybeSingle()

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    if (!data) {
      const { data: created, error: createErr } = await supabase
        .from('profiles')
        .upsert({ id: req.user!.id, email: req.user!.email })
        .select('*')
        .single()
      if (createErr) throw new AppError(createErr.message, 500, 'DB_ERROR')
      res.json(created)
      return
    }
    res.json(data)
  }),
)

router.patch(
  '/',
  asyncHandler(async (req, res) => {
    const body = updateProfileSchema.parse(req.body)
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('profiles')
      .update(body)
      .eq('id', req.user!.id)
      .select('*')
      .single()

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json(data)
  }),
)

export default router
