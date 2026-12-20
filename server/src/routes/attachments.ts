import crypto from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { getSupabaseAdmin } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { AppError } from '../utils/logger.js'

const router = Router()
router.use(requireAuth)

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB PDF max
})

const renameSchema = z.object({
  filename: z.string().min(1).max(200).optional(),
  is_default: z.boolean().optional(),
  target_role: z.string().max(120).optional(),
  version: z.string().max(32).optional(),
})

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('attachments')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json(data ?? [])
  }),
)

router.post(
  '/',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const file = req.file
    if (!file) {
      throw new AppError('PDF file is required (field name: file).', 400, 'FILE_REQUIRED')
    }
    const isPdf =
      file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      throw new AppError('Only PDF files (.pdf) are allowed.', 400, 'INVALID_FILE_TYPE')
    }
    // Check PDF magic bytes (%PDF)
    if (file.buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
      throw new AppError('Uploaded file is not a valid PDF document.', 400, 'INVALID_PDF')
    }

    const safeOriginal = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')
    const storagePath = `${req.user!.id}/${Date.now()}-${crypto.randomUUID()}-${safeOriginal}`
    const supabase = getSupabaseAdmin()

    const { error: uploadErr } = await supabase.storage
      .from('resumes')
      .upload(storagePath, file.buffer, {
        contentType: 'application/pdf',
        upsert: false,
      })

    if (uploadErr) {
      throw new AppError(`Storage upload failed: ${uploadErr.message}`, 500, 'STORAGE_ERROR')
    }

    const version =
      typeof req.body.version === 'string' && req.body.version.trim()
        ? req.body.version.trim()
        : 'v1.0'
    const targetRole =
      typeof req.body.target_role === 'string' && req.body.target_role.trim()
        ? req.body.target_role.trim()
        : 'General'
    const isDefault = req.body.is_default === 'true' || req.body.is_default === true

    if (isDefault) {
      await supabase
        .from('attachments')
        .update({ is_default: false })
        .eq('user_id', req.user!.id)
    }

    const { data, error } = await supabase
      .from('attachments')
      .insert({
        user_id: req.user!.id,
        filename: safeOriginal,
        storage_path: storagePath,
        mime_type: 'application/pdf',
        size_bytes: file.size,
        version,
        target_role: targetRole,
        is_default: isDefault,
      })
      .select('*')
      .single()

    if (error) {
      await supabase.storage.from('resumes').remove([storagePath])
      throw new AppError(error.message, 500, 'DB_ERROR')
    }

    res.status(201).json(data)
  }),
)

router.get(
  '/:id/preview',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const supabase = getSupabaseAdmin()
    const { data: meta, error } = await supabase
      .from('attachments')
      .select('*')
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .maybeSingle()

    if (error || !meta) throw new AppError('Attachment not found.', 404, 'NOT_FOUND')

    const { data: signed, error: signErr } = await supabase.storage
      .from('resumes')
      .createSignedUrl(meta.storage_path, 300) // 5-minute private preview URL

    if (signErr || !signed) {
      throw new AppError('Failed to create preview URL.', 500, 'STORAGE_ERROR')
    }
    res.json({ url: signed.signedUrl, expiresIn: 300 })
  }),
)

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const parsed = renameSchema.parse(req.body)
    const supabase = getSupabaseAdmin()

    if (parsed.is_default) {
      await supabase
        .from('attachments')
        .update({ is_default: false })
        .eq('user_id', req.user!.id)
    }

    const patch: Record<string, unknown> = { ...parsed }
    if (parsed.filename) {
      const cleaned = parsed.filename.replace(/[^a-zA-Z0-9._ -]/g, '_').trim()
      patch.filename = cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`
    }

    const { data, error } = await supabase
      .from('attachments')
      .update(patch)
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('*')
      .maybeSingle()

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    if (!data) throw new AppError('Attachment not found.', 404, 'NOT_FOUND')
    res.json(data)
  }),
)

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const supabase = getSupabaseAdmin()
    const { data: existing } = await supabase
      .from('attachments')
      .select('storage_path')
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .maybeSingle()

    if (!existing) throw new AppError('Attachment not found.', 404, 'NOT_FOUND')

    await supabase.storage.from('resumes').remove([existing.storage_path])
    const { error } = await supabase
      .from('attachments')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user!.id)

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json({ deleted: true, id })
  }),
)

export default router
