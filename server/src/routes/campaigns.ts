import { Router } from 'express'
import { z } from 'zod'
import { getSupabaseAdmin } from '../config/supabase.js'
import { isRedisConfigured } from '../config/env.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { renderTemplate } from '../services/templateEngine.js'
import { enqueueRecipientJob } from '../services/queueService.js'
import { eventBus } from '../services/eventBus.js'
import { buildIdempotencyKey } from '../utils/crypto.js'
import { AppError } from '../utils/logger.js'

const router = Router()
router.use(requireAuth)

const createCampaignSchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(1000).optional().default(''),
  company_ids: z.array(z.string().uuid()).min(1).max(1000),
  template_id: z.string().uuid(),
  attachment_id: z.string().uuid().nullable().optional(),
  daily_budget: z.number().int().min(1).max(100).optional().default(25),
  delay_seconds: z.number().int().min(15).max(600).optional().default(45),
  send_window_start: z.string().regex(/^\d{2}:\d{2}$/).optional().default('09:00'),
  send_window_end: z.string().regex(/^\d{2}:\d{2}$/).optional().default('17:30'),
  timezone: z.string().max(64).optional().default('UTC'),
  skip_weekends: z.boolean().optional().default(true),
  scheduled_start_at: z.string().optional(),
})

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function buildCampaignContext(userId: string, campaignId: string) {
  const supabase = getSupabaseAdmin()
  const { data: campaign, error: cErr } = await supabase
    .from('campaigns')
    .select('*')
    .eq('id', campaignId)
    .eq('user_id', userId)
    .maybeSingle()
  if (cErr || !campaign) throw new AppError('Campaign not found.', 404, 'NOT_FOUND')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  const { data: template } = campaign.template_id
    ? await supabase
        .from('templates')
        .select('*')
        .eq('id', campaign.template_id)
        .eq('user_id', userId)
        .maybeSingle()
    : { data: null }

  const { data: recipients } = await supabase
    .from('campaign_recipients')
    .select('*, companies(*)')
    .eq('campaign_id', campaignId)
    .eq('user_id', userId)

  return { campaign, profile, template, recipients: recipients ?? [] }
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('campaigns')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    res.json(data ?? [])
  }),
)

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createCampaignSchema.parse(req.body)
    const supabase = getSupabaseAdmin()

    // Ensure template belongs to user
    const { data: template } = await supabase
      .from('templates')
      .select('*')
      .eq('id', parsed.template_id)
      .eq('user_id', req.user!.id)
      .maybeSingle()
    if (!template) throw new AppError('Selected template not found.', 404, 'TEMPLATE_NOT_FOUND')

    // Fetch companies owned by user
    const { data: companies, error: compErr } = await supabase
      .from('companies')
      .select('*')
      .eq('user_id', req.user!.id)
      .in('id', parsed.company_ids)
    if (compErr) throw new AppError(compErr.message, 500, 'DB_ERROR')
    if (!companies || companies.length === 0) {
      throw new AppError('No valid companies selected.', 400, 'NO_COMPANIES')
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', req.user!.id)
      .maybeSingle()

    const { data: campaign, error: campErr } = await supabase
      .from('campaigns')
      .insert({
        user_id: req.user!.id,
        name: parsed.name,
        description: parsed.description,
        template_id: parsed.template_id,
        attachment_id: parsed.attachment_id ?? null,
        status: 'Draft',
        daily_budget: parsed.daily_budget,
        delay_seconds: parsed.delay_seconds,
        send_window_start: parsed.send_window_start,
        send_window_end: parsed.send_window_end,
        timezone: parsed.timezone,
        skip_weekends: parsed.skip_weekends,
        scheduled_start_at: parsed.scheduled_start_at || new Date().toISOString(),
        approved_by_user: false,
        total_recipients: companies.length,
      })
      .select('*')
      .single()

    if (campErr) throw new AppError(campErr.message, 500, 'DB_ERROR')

    const recipientRows = companies.map((company) => {
      const rendered = renderTemplate(
        template.subject,
        template.body_text,
        {
          company_name: company.company_name,
          hr_name: company.hr_name,
          job_position: company.job_position,
          job_type: company.job_type,
          company_website: company.company_website,
          custom_message: company.custom_message,
          sender_name: profile?.full_name || '',
          sender_email: profile?.email || req.user!.email,
          sender_phone: profile?.phone || '',
          portfolio_url: profile?.portfolio_url || '',
        },
        template.fallbacks ?? {},
        template.body_html,
      )
      return {
        campaign_id: campaign.id,
        company_id: company.id,
        user_id: req.user!.id,
        recipient_email: company.recipient_email,
        company_name: company.company_name,
        hr_name: company.hr_name,
        rendered_subject: rendered.subject,
        rendered_text: rendered.text,
        rendered_html: rendered.html,
        idempotency_key: buildIdempotencyKey(campaign.id, company.id, company.recipient_email),
        status: 'Draft',
      }
    })

    const { error: recErr } = await supabase.from('campaign_recipients').insert(recipientRows)
    if (recErr) throw new AppError(recErr.message, 500, 'DB_ERROR')

    res.status(201).json(campaign)
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const { campaign, recipients } = await buildCampaignContext(req.user!.id, id)
    res.json({ ...campaign, recipients })
  }),
)

router.get(
  '/:id/preview',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const { campaign, template, profile, recipients } = await buildCampaignContext(req.user!.id, id)
    if (!template) throw new AppError('Template not found for campaign.', 404, 'TEMPLATE_NOT_FOUND')

    const previews = recipients.slice(0, 25).map((r) => {
      const company = (r as { companies?: Record<string, string> }).companies
      const rendered = renderTemplate(
        template.subject,
        template.body_text,
        {
          company_name: company?.company_name ?? r.company_name,
          hr_name: company?.hr_name ?? r.hr_name,
          job_position: company?.job_position ?? '',
          job_type: company?.job_type ?? '',
          company_website: company?.company_website ?? '',
          custom_message: company?.custom_message ?? '',
          sender_name: profile?.full_name ?? '',
          sender_email: profile?.email ?? req.user!.email,
          sender_phone: profile?.phone ?? '',
          portfolio_url: profile?.portfolio_url ?? '',
        },
        template.fallbacks ?? {},
      )
      return {
        recipientId: r.id,
        companyName: r.company_name,
        recipientEmail: r.recipient_email,
        hrName: r.hr_name,
        ...rendered,
      }
    })

    res.json({ campaignId: campaign.id, totalRecipients: recipients.length, previews })
  }),
)

router.post(
  '/:id/validate',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const supabase = getSupabaseAdmin()
    const { campaign, template, profile, recipients } = await buildCampaignContext(req.user!.id, id)
    if (!template) throw new AppError('Template not found.', 404, 'TEMPLATE_NOT_FOUND')

    const seenEmails = new Set<string>()
    let validCount = 0
    let invalidEmailCount = 0
    let duplicateCount = 0
    let missingVarsCount = 0
    const issues: Array<{ recipientEmail: string; companyName: string; reasons: string[] }> = []

    for (const r of recipients) {
      const reasons: string[] = []
      const email = String(r.recipient_email).trim().toLowerCase()
      if (!EMAIL_REGEX.test(email)) {
        invalidEmailCount++
        reasons.push('Invalid email address')
      }
      if (seenEmails.has(email)) {
        duplicateCount++
        reasons.push('Duplicate email in campaign')
      }
      seenEmails.add(email)

      const company = (r as { companies?: Record<string, string> }).companies
      const rendered = renderTemplate(
        template.subject,
        template.body_text,
        {
          company_name: company?.company_name ?? r.company_name,
          hr_name: company?.hr_name ?? r.hr_name,
          job_position: company?.job_position ?? '',
          job_type: company?.job_type ?? '',
          company_website: company?.company_website ?? '',
          custom_message: company?.custom_message ?? '',
          sender_name: profile?.full_name ?? '',
          sender_email: profile?.email ?? req.user!.email,
          sender_phone: profile?.phone ?? '',
          portfolio_url: profile?.portfolio_url ?? '',
        },
        template.fallbacks ?? {},
      )

      if (rendered.missingVariables.length > 0) {
        missingVarsCount++
        reasons.push(`Missing variable(s): ${rendered.missingVariables.join(', ')}`)
      }
      if (rendered.unknownVariables.length > 0) {
        missingVarsCount++
        reasons.push(`Unknown variable(s): ${rendered.unknownVariables.join(', ')}`)
      }

      if (reasons.length === 0) validCount++
      else issues.push({ recipientEmail: r.recipient_email, companyName: r.company_name, reasons })
    }

    const summary = {
      validCount,
      invalidEmailCount,
      duplicateCount,
      missingVarsCount,
      canApprove: validCount > 0 && missingVarsCount === 0,
      issues: issues.slice(0, 50),
    }

    await supabase
      .from('campaigns')
      .update({ validation_summary: summary })
      .eq('id', campaign.id)
      .eq('user_id', req.user!.id)

    res.json(summary)
  }),
)

/**
 * POST /api/campaigns/:id/approve — requires explicit approval flag & connected Gmail.
 */
router.post(
  '/:id/approve',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const confirmSchema = z.object({ confirmed: z.literal(true) })
    confirmSchema.parse(req.body)

    const supabase = getSupabaseAdmin()
    const { data: gmail } = await supabase
      .from('gmail_accounts')
      .select('connected')
      .eq('user_id', req.user!.id)
      .maybeSingle()

    if (!gmail?.connected) {
      throw new AppError(
        'Connect your Gmail account in Settings before approving a campaign.',
        400,
        'GMAIL_DISCONNECTED',
      )
    }

    const { campaign, recipients } = await buildCampaignContext(req.user!.id, id)
    if (campaign.approved_by_user) {
      res.json(campaign)
      return
    }

    const now = new Date().toISOString()
    const { data: updated, error } = await supabase
      .from('campaigns')
      .update({
        status: isRedisConfigured() ? 'Queued' : 'Approved',
        approved_by_user: true,
        approved_at: now,
        queued_count: recipients.length,
      })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('*')
      .single()

    if (error) throw new AppError(error.message, 500, 'DB_ERROR')

    await supabase
      .from('campaign_recipients')
      .update({ status: 'Queued', scheduled_for: now })
      .eq('campaign_id', id)
      .eq('user_id', req.user!.id)

    const companyIds = recipients.map((r) => r.company_id)
    if (companyIds.length > 0) {
      await supabase
        .from('companies')
        .update({ status: 'Queued' })
        .eq('user_id', req.user!.id)
        .in('id', companyIds)
        .eq('status', 'Not Applied')
    }

    if (isRedisConfigured()) {
      const delayStepMs = Math.max(15, Number(campaign.delay_seconds || 45)) * 1000
      for (let i = 0; i < recipients.length; i++) {
        const rec = recipients[i]
        await enqueueRecipientJob(
          {
            userId: req.user!.id,
            campaignId: id,
            campaignRecipientId: rec.id,
            idempotencyKey: rec.idempotency_key,
          },
          i * delayStepMs,
        )
      }
    }

    eventBus.publish(req.user!.id, {
      type: 'campaign_updated',
      payload: { campaignId: id, status: updated.status },
    })

    res.json({
      ...updated,
      queueConfigured: isRedisConfigured(),
      ...(isRedisConfigured()
        ? {}
        : { warning: 'REDIS_URL is not configured yet. Jobs are saved as Approved and awaiting worker queue startup.' }),
    })
  }),
)

router.post(
  '/:id/pause',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('campaigns')
      .update({ status: 'Paused' })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('*')
      .maybeSingle()
    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    if (!data) throw new AppError('Campaign not found.', 404, 'NOT_FOUND')

    await supabase
      .from('campaign_recipients')
      .update({ status: 'Paused' })
      .eq('campaign_id', id)
      .eq('user_id', req.user!.id)
      .in('status', ['Queued', 'Sending'])

    eventBus.publish(req.user!.id, { type: 'campaign_updated', payload: { campaignId: id, status: 'Paused' } })
    res.json(data)
  }),
)

router.post(
  '/:id/resume',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const supabase = getSupabaseAdmin()
    const { data: campaign, error } = await supabase
      .from('campaigns')
      .update({ status: 'Queued' })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('*')
      .maybeSingle()
    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    if (!campaign) throw new AppError('Campaign not found.', 404, 'NOT_FOUND')

    const { data: pausedRecipients } = await supabase
      .from('campaign_recipients')
      .update({ status: 'Queued' })
      .eq('campaign_id', id)
      .eq('user_id', req.user!.id)
      .eq('status', 'Paused')
      .select('id, idempotency_key')

    if (isRedisConfigured() && pausedRecipients) {
      const delayStepMs = Math.max(15, Number(campaign.delay_seconds || 45)) * 1000
      for (let i = 0; i < pausedRecipients.length; i++) {
        await enqueueRecipientJob(
          {
            userId: req.user!.id,
            campaignId: id,
            campaignRecipientId: pausedRecipients[i].id,
            idempotencyKey: `${pausedRecipients[i].idempotency_key}-r${Date.now()}`,
          },
          i * delayStepMs,
        )
      }
    }

    eventBus.publish(req.user!.id, { type: 'campaign_updated', payload: { campaignId: id, status: 'Queued' } })
    res.json(campaign)
  }),
)

router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id)
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('campaigns')
      .update({ status: 'Cancelled' })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('*')
      .maybeSingle()
    if (error) throw new AppError(error.message, 500, 'DB_ERROR')
    if (!data) throw new AppError('Campaign not found.', 404, 'NOT_FOUND')

    await supabase
      .from('campaign_recipients')
      .update({ status: 'Cancelled' })
      .eq('campaign_id', id)
      .eq('user_id', req.user!.id)
      .in('status', ['Draft', 'Queued', 'Sending', 'Paused'])

    eventBus.publish(req.user!.id, { type: 'campaign_updated', payload: { campaignId: id, status: 'Cancelled' } })
    res.json(data)
  }),
)

export default router
