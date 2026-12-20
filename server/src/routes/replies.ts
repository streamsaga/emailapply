import { Router } from 'express'
import { z } from 'zod'
import { getSupabaseAdmin } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { AppError } from '../utils/logger.js'

const router = Router()
router.use(requireAuth)

const updateReplySchema = z.object({
  status: z
    .enum(['Needs Reply', 'Interview', 'Info Requested', 'Follow-up Sent', 'Declined'])
    .optional(),
  unread: z.boolean().optional(),
})

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('email_replies')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('received_at', { ascending: false })

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json(data ?? [])
  }),
)

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const patch = updateReplySchema.parse(req.body)
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('email_replies')
      .update(patch)
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('*')
      .maybeSingle()

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    if (!data) throw new AppError('Reply thread not found.', 404, 'NOT_FOUND')
    res.json(data)
  }),
)

export default router
