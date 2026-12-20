import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { getSupabaseAdmin } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import {
  normalizeJobType,
  parseSpreadsheetBuffer,
  validateCompanyRecords,
  type ImportedCompanyInput,
} from '../services/csvParser.js'
import { AppError } from '../utils/logger.js'

const router = Router()
router.use(requireAuth)

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB spreadsheet limit
})

const companySchema = z.object({
  company_name: z.string().min(1).max(160),
  recipient_email: z.string().email().max(255),
  hr_name: z.string().max(120).optional().default('Hiring Team'),
  job_position: z.string().min(1).max(160),
  job_type: z
    .enum(['Full-time', 'Internship', 'Contract', 'Graduate Role'])
    .optional()
    .default('Full-time'),
  company_website: z.string().max(300).optional().default(''),
  custom_message: z.string().max(2000).optional().default(''),
  location: z.string().max(160).optional().default(''),
  notes: z.string().max(2000).optional().default(''),
  status: z
    .enum(['Not Applied', 'Queued', 'Sent', 'Replied', 'Rejected', 'Failed'])
    .optional()
    .default('Not Applied'),
})

const updateCompanySchema = companySchema.partial()

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 50))
    const offset = (page - 1) * limit
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : ''
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : ''
    const jobType = typeof req.query.job_type === 'string' ? req.query.job_type.trim() : ''
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'created_at'
    const sortDir = req.query.sortDir === 'asc'

    const allowedSorts = new Set(['company_name', 'hr_name', 'job_position', 'status', 'created_at'])
    const safeSort = allowedSorts.has(sortBy) ? sortBy : 'created_at'

    let query = supabase
      .from('companies')
      .select('*', { count: 'exact' })
      .eq('user_id', req.user!.id)

    if (status && status !== 'ALL') query = query.eq('status', status)
    if (jobType && jobType !== 'ALL') query = query.eq('job_type', jobType)
    if (search) {
      const escaped = search.replace(/[%_,]/g, '')
      query = query.or(
        `company_name.ilike.%${escaped}%,hr_name.ilike.%${escaped}%,recipient_email.ilike.%${escaped}%,job_position.ilike.%${escaped}%`,
      )
    }

    const { data, count, error } = await query
      .order(safeSort, { ascending: sortDir })
      .range(offset, offset + limit - 1)

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')

    res.json({
      items: data ?? [],
      total: count ?? 0,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / limit)),
    })
  }),
)

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('companies')
      .select(
        'company_name,recipient_email,hr_name,job_position,job_type,company_website,custom_message,location,notes,status,created_at',
      )
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')

    const headers = [
      'company_name',
      'recipient_email',
      'hr_name',
      'job_position',
      'job_type',
      'company_website',
      'custom_message',
      'location',
      'notes',
      'status',
      'created_at',
    ]
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const csv = [
      headers.join(','),
      ...(data ?? []).map((row) =>
        headers.map((h) => esc((row as Record<string, unknown>)[h])).join(','),
      ),
    ].join('\n')

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="applyflow-companies.csv"')
    res.send(csv)
  }),
)

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = companySchema.parse(req.body)
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('companies')
      .insert({
        ...parsed,
        recipient_email: parsed.recipient_email.toLowerCase().trim(),
        user_id: req.user!.id,
      })
      .select('*')
      .single()

    if (error) {
      if (error.code === '23505') {
        throw new AppError('A company with this recipient email already exists.', 409, 'DUPLICATE_EMAIL')
      }
      throw new AppError(error.message, 500, 'DB_ERROR')
    }
    res.status(201).json(data)
  }),
)

/**
 * POST /api/companies/import
 * Supports either multipart file (.csv / .xlsx) with optional mapping JSON,
 * OR JSON body { records: [...], skipDuplicates?: true } (up to 1000 records per request, 500+ supported).
 */
router.post(
  '/import',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    let rawRecords: ImportedCompanyInput[] = []

    if (req.file) {
      const sheet = parseSpreadsheetBuffer(req.file.buffer, req.file.originalname)
      let mapping: Record<string, string> = {}
      if (typeof req.body.mapping === 'string') {
        try {
          mapping = JSON.parse(req.body.mapping)
        } catch {
          mapping = {}
        }
      }
      rawRecords = sheet.rows.map((r) => ({
        company_name: r[mapping.company_name || 'company_name'] ?? '',
        recipient_email: r[mapping.recipient_email || 'recipient_email'] ?? '',
        hr_name: r[mapping.hr_name || 'hr_name'] ?? '',
        job_position: r[mapping.job_position || 'job_position'] ?? '',
        job_type: r[mapping.job_type || 'job_type'] ?? '',
        company_website: r[mapping.company_website || 'company_website'] ?? '',
        custom_message: r[mapping.custom_message || 'custom_message'] ?? '',
        location: r[mapping.location || 'location'] ?? '',
        notes: r[mapping.notes || 'notes'] ?? '',
      }))
    } else if (Array.isArray(req.body?.records)) {
      rawRecords = req.body.records
    } else {
      throw new AppError('Provide either a CSV/XLSX file or a JSON records array.', 400, 'EMPTY_IMPORT')
    }

    if (rawRecords.length > 1000) {
      throw new AppError('Maximum 1000 records per import request.', 400, 'IMPORT_TOO_LARGE')
    }

    const supabase = getSupabaseAdmin()
    const { data: existingRows, error: fetchErr } = await supabase
      .from('companies')
      .select('recipient_email')
      .eq('user_id', req.user!.id)

    if (fetchErr) throw new AppError(fetchErr.message, 500, 'DB_ERROR')

    const existingEmails = new Set(
      (existingRows ?? []).map((r) => String(r.recipient_email).toLowerCase()),
    )

    const validation = validateCompanyRecords(rawRecords, existingEmails)
    const dryRun = req.body?.dryRun === true || req.body?.dryRun === 'true'

    if (dryRun || validation.valid.length === 0) {
      res.json({
        imported: 0,
        validCount: validation.valid.length,
        duplicates: validation.duplicates,
        invalid: validation.invalid,
        preview: validation.valid.slice(0, 20),
      })
      return
    }

    // Batch insert in chunks of 100 for reliable 500+ imports
    const insertRows = validation.valid.map((v) => ({
      user_id: req.user!.id,
      company_name: v.company_name,
      recipient_email: v.recipient_email,
      hr_name: v.hr_name,
      job_position: v.job_position,
      job_type: normalizeJobType(v.job_type),
      company_website: v.company_website ?? '',
      custom_message: v.custom_message ?? '',
      location: v.location ?? '',
      notes: v.notes ?? '',
      status: 'Not Applied',
    }))

    let insertedCount = 0
    for (let i = 0; i < insertRows.length; i += 100) {
      const chunk = insertRows.slice(i, i + 100)
      const { error: insErr } = await supabase
        .from('companies')
        .upsert(chunk, { onConflict: 'user_id,recipient_email', ignoreDuplicates: true })
      if (insErr) throw new AppError(insErr.message, 500, 'DB_ERROR')
      insertedCount += chunk.length
    }

    res.status(201).json({
      imported: insertedCount,
      validCount: validation.valid.length,
      duplicates: validation.duplicates,
      invalid: validation.invalid,
    })
  }),
)

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const patch = updateCompanySchema.parse(req.body)
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('companies')
      .update({
        ...patch,
        ...(patch.recipient_email
          ? { recipient_email: patch.recipient_email.toLowerCase().trim() }
          : {}),
      })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('*')
      .maybeSingle()

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    if (!data) throw new AppError('Company not found.', 404, 'NOT_FOUND')
    res.json(data)
  }),
)

router.post(
  '/bulk-status',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        ids: z.array(z.string().uuid()).min(1).max(500),
        status: z.enum(['Not Applied', 'Queued', 'Sent', 'Replied', 'Rejected', 'Failed']),
      })
      .parse(req.body)
    const supabase = getSupabaseAdmin()
    const { error } = await supabase
      .from('companies')
      .update({ status: body.status })
      .in('id', body.ids)
      .eq('user_id', req.user!.id)
    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json({ updated: body.ids.length })
  }),
)

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const supabase = getSupabaseAdmin()
    const { error } = await supabase
      .from('companies')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user!.id)

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json({ deleted: true, id })
  }),
)

export default router
