import { Router } from 'express'
import { z } from 'zod'
import { getSupabaseAdmin } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { textToEmailHtml } from '../services/templateEngine.js'
import { AppError } from '../utils/logger.js'

const router = Router()
router.use(requireAuth)

const templateSchema = z.object({
  name: z.string().min(1).max(160),
  category: z
    .enum(['Cold Outreach', 'Referral', 'Follow-up', 'Internship'])
    .optional()
    .default('Cold Outreach'),
  subject: z.string().min(1).max(300),
  body_text: z.string().min(1).max(20000),
  body_html: z.string().max(40000).optional(),
  fallbacks: z.record(z.string()).optional().default({}),
})

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('templates')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('updated_at', { ascending: false })

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json(data ?? [])
  }),
)

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = templateSchema.parse(req.body)
    const html = parsed.body_html?.trim() || textToEmailHtml(parsed.body_text)
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('templates')
      .insert({
        user_id: req.user!.id,
        name: parsed.name,
        category: parsed.category,
        subject: parsed.subject,
        body_text: parsed.body_text,
        body_html: html,
        fallbacks: parsed.fallbacks,
      })
      .select('*')
      .single()

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.status(201).json(data)
  }),
)

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const parsed = templateSchema.partial().parse(req.body)
    const patch: Record<string, unknown> = { ...parsed }
    if (parsed.body_text && !parsed.body_html) {
      patch.body_html = textToEmailHtml(parsed.body_text)
    }

    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('templates')
      .update(patch)
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('*')
      .maybeSingle()

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    if (!data) throw new AppError('Template not found.', 404, 'NOT_FOUND')
    res.json(data)
  }),
)

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const supabase = getSupabaseAdmin()
    const { error } = await supabase
      .from('templates')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user!.id)

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json({ deleted: true, id })
  }),
)

export default router
