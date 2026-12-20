import { Worker, type Job } from 'bullmq'
import { getSupabaseAdmin } from '../config/supabase.js'
import { isRedisConfigured, isSupabaseConfigured } from '../config/env.js'
import {
  EMAIL_QUEUE_NAME,
  getRedisConnection,
  type SendEmailJobPayload,
} from '../services/queueService.js'
import {
  classifyGmailError,
  getAuthorizedGmailClient,
  sendIndividualGmailMessage,
} from '../services/gmailService.js'
import { logger } from '../utils/logger.js'

/**
 * Pure job processor separated from Worker instantiation so it can be unit-tested cleanly.
 */
export async function processEmailJob(job: Job<SendEmailJobPayload>): Promise<{ status: string }> {
  const { userId, campaignId, campaignRecipientId, idempotencyKey } = job.data
  const supabase = getSupabaseAdmin()

  // 1. Check campaign state — respect pause/cancel immediately
  const { data: campaign, error: campErr } = await supabase
    .from('campaigns')
    .select('*')
    .eq('id', campaignId)
    .eq('user_id', userId)
    .single()

  if (campErr || !campaign) {
    logger.warn('Campaign missing for job', { campaignId, campaignRecipientId })
    return { status: 'skipped_missing_campaign' }
  }

  if (!campaign.approved_by_user) {
    logger.warn('Refusing to send unapproved campaign', { campaignId })
    return { status: 'skipped_unapproved' }
  }

  if (campaign.status === 'Cancelled' || campaign.status === 'Paused') {
    logger.info('Skipping job because campaign is paused or cancelled', {
      campaignId,
      campaignStatus: campaign.status,
    })
    return { status: `skipped_${campaign.status.toLowerCase()}` }
  }

  // 2. Fetch recipient record — idempotency guard against duplicate sends
  const { data: recipient, error: recErr } = await supabase
    .from('campaign_recipients')
    .select('*')
    .eq('id', campaignRecipientId)
    .eq('user_id', userId)
    .single()

  if (recErr || !recipient) {
    return { status: 'skipped_missing_recipient' }
  }

  if (recipient.status === 'Accepted by Gmail' || recipient.gmail_message_id) {
    logger.info('Idempotency guard skipped already-accepted email', {
      campaignRecipientId,
      gmailMessageId: recipient.gmail_message_id,
    })
    return { status: 'already_accepted' }
  }

  if (recipient.status === 'Unknown Outcome') {
    logger.warn('Refusing blind retry on Unknown Outcome email; manual reconciliation required', {
      campaignRecipientId,
    })
    return { status: 'held_unknown_outcome' }
  }

  if (recipient.status === 'Cancelled' || recipient.status === 'Paused') {
    return { status: `skipped_${recipient.status.toLowerCase()}` }
  }

  // 3. Enforce atomic daily quota
  const today = new Date().toISOString().slice(0, 10)
  const { data: quotaOk, error: quotaErr } = await supabase.rpc('try_consume_daily_quota', {
    p_user_id: userId,
    p_quota_date: today,
    p_daily_limit: Math.min(campaign.daily_budget, 50),
  })

  if (quotaErr) {
    throw new Error(`Daily quota check failed: ${quotaErr.message}`)
  }
  if (!quotaOk) {
    // Re-delay job conservatively for next UTC day window without marking failure
    await job.moveToDelayed(Date.now() + 60 * 60 * 1000, job.token)
    return { status: 'deferred_daily_quota' }
  }

  // 4. Mark Sending & increment attempt
  const nextAttempt = Number(recipient.attempt_count ?? 0) + 1
  await supabase
    .from('campaign_recipients')
    .update({ status: 'Sending', attempt_count: nextAttempt })
    .eq('id', campaignRecipientId)
    .eq('user_id', userId)

  await supabase.from('sending_logs').insert({
    user_id: userId,
    campaign_id: campaignId,
    campaign_recipient_id: campaignRecipientId,
    recipient_email: recipient.recipient_email,
    event_type: 'sending',
    attempt: nextAttempt,
  })

  try {
    // 5. Authorize Gmail API & fetch optional PDF attachment from private Supabase Storage
    const { gmail, gmailEmail } = await getAuthorizedGmailClient(userId)

    let attachment: { filename: string; mimeType: string; content: Buffer } | undefined
    if (campaign.attachment_id) {
      const { data: attMeta } = await supabase
        .from('attachments')
        .select('filename, storage_path, mime_type')
        .eq('id', campaign.attachment_id)
        .eq('user_id', userId)
        .maybeSingle()

      if (attMeta?.storage_path) {
        const { data: fileBlob, error: dlErr } = await supabase.storage
          .from('resumes')
          .download(attMeta.storage_path)
        if (dlErr || !fileBlob) {
          throw new Error(`Failed to download attachment ${attMeta.filename}: ${dlErr?.message}`)
        }
        attachment = {
          filename: attMeta.filename,
          mimeType: attMeta.mime_type || 'application/pdf',
          content: Buffer.from(await fileBlob.arrayBuffer()),
        }
      }
    }

    // 6. Dispatch 1:1 personalized email
    const { messageId, threadId } = await sendIndividualGmailMessage({
      gmailApi: gmail,
      from: gmailEmail,
      to: recipient.recipient_email,
      subject: recipient.rendered_subject,
      text: recipient.rendered_text,
      html: recipient.rendered_html,
      attachment,
      idempotencyKey,
    })

    // 7. Persist Gmail acceptance
    const now = new Date().toISOString()
    await supabase
      .from('campaign_recipients')
      .update({
        status: 'Accepted by Gmail',
        gmail_message_id: messageId,
        gmail_thread_id: threadId,
        last_error_code: null,
        last_error_message: null,
        retry_eligible: false,
        sent_at: now,
      })
      .eq('id', campaignRecipientId)

    await supabase
      .from('companies')
      .update({ status: 'Sent' })
      .eq('id', recipient.company_id)
      .eq('user_id', userId)

    await supabase.from('sending_logs').insert({
      user_id: userId,
      campaign_id: campaignId,
      campaign_recipient_id: campaignRecipientId,
      recipient_email: recipient.recipient_email,
      event_type: 'accepted',
      attempt: nextAttempt,
      gmail_message_id: messageId,
    })

    await refreshCampaignCounters(campaignId, userId)
    return { status: 'accepted' }
  } catch (err) {
    const classified = classifyGmailError(err)
    const isUnknown = classified.kind === 'unknown'
    const isTemporary = classified.kind === 'temporary'

    await supabase
      .from('campaign_recipients')
      .update({
        status: isUnknown ? 'Unknown Outcome' : 'Failed',
        last_error_code: classified.code,
        last_error_message: classified.message,
        retry_eligible: isTemporary && nextAttempt < Number(recipient.max_attempts ?? 3),
      })
      .eq('id', campaignRecipientId)

    await supabase.from('sending_logs').insert({
      user_id: userId,
      campaign_id: campaignId,
      campaign_recipient_id: campaignRecipientId,
      recipient_email: recipient.recipient_email,
      event_type: isUnknown
        ? 'unknown_outcome'
        : isTemporary
          ? 'failed_temporary'
          : 'failed_permanent',
      attempt: nextAttempt,
      error_code: classified.code,
      error_message: classified.message,
    })

    await refreshCampaignCounters(campaignId, userId)

    // ONLY rethrow on verified temporary errors so BullMQ retries with exponential backoff.
    // Never blindly retry unknown outcomes (could double-email a recruiter).
    if (isTemporary) {
      throw err
    }
    return { status: isUnknown ? 'unknown_outcome' : 'failed_permanent' }
  }
}

export async function refreshCampaignCounters(campaignId: string, userId: string) {
  const supabase = getSupabaseAdmin()
  const { data: rows } = await supabase
    .from('campaign_recipients')
    .select('status')
    .eq('campaign_id', campaignId)
    .eq('user_id', userId)

  if (!rows) return
  const total = rows.length
  const queued = rows.filter((r) => r.status === 'Queued' || r.status === 'Sending').length
  const accepted = rows.filter((r) => r.status === 'Accepted by Gmail').length
  const failed = rows.filter((r) => r.status === 'Failed' || r.status === 'Unknown Outcome').length
  const paused = rows.filter((r) => r.status === 'Paused').length

  const patch: Record<string, unknown> = {
    total_recipients: total,
    queued_count: queued,
    accepted_count: accepted,
    failed_count: failed,
  }

  if (total > 0 && queued === 0 && paused === 0) {
    patch.status = failed > 0 && accepted === 0 ? 'Failed' : 'Completed'
  }

  await supabase.from('campaigns').update(patch).eq('id', campaignId).eq('user_id', userId)
}

function startWorker() {
  if (!isRedisConfigured() || !isSupabaseConfigured()) {
    logger.error(
      'Worker startup aborted: REDIS_URL, SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY are required.',
    )
    process.exit(1)
  }

  const worker = new Worker<SendEmailJobPayload>(EMAIL_QUEUE_NAME, processEmailJob, {
    connection: getRedisConnection(),
    concurrency: 1, // conservative sequential sending to protect Gmail limits
  })

  worker.on('completed', (job, result) => {
    logger.info('Email job completed', { jobId: job.id, status: result?.status })
  })

  worker.on('failed', (job, err) => {
    logger.error('Email job failed', { jobId: job?.id, error: err.message })
  })

  const shutdown = async () => {
    logger.info('Shutting down ApplyFlow email worker gracefully...')
    await worker.close()
    process.exit(0)
  }

  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
  logger.info('ApplyFlow email worker started', { queue: EMAIL_QUEUE_NAME })
}

// Only start listener when executed directly as the worker entrypoint
if (process.argv[1]?.includes('emailWorker')) {
  startWorker()
}
