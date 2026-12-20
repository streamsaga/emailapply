import { Router } from 'express'
import { env, isGoogleOAuthConfigured } from '../config/env.js'
import { getSupabaseAdmin } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import {
  buildGoogleAuthUrl,
  disconnectGmailAccount,
  exchangeCodeAndStoreTokens,
} from '../services/gmailService.js'
import { verifyOAuthState } from '../utils/crypto.js'
import { AppError, logger } from '../utils/logger.js'

const router = Router()

/**
 * GET /api/auth/google — returns Google OAuth consent URL (authenticated)
 */
router.get(
  '/google',
  requireAuth,
  asyncHandler(async (req, res) => {
    const url = buildGoogleAuthUrl(req.user!.id)
    res.json({ url })
  }),
)

/**
 * GET /api/auth/google/callback — validates HMAC state, exchanges code, encrypts refresh token
 */
router.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : ''
    const state = typeof req.query.state === 'string' ? req.query.state : ''
    const oauthErr = typeof req.query.error === 'string' ? req.query.error : ''

    const redirectBase = `${env.CLIENT_URL.replace(/\/$/, '')}/settings?tab=gmail`

    if (oauthErr) {
      res.redirect(`${redirectBase}&gmail_error=${encodeURIComponent(oauthErr)}`)
      return
    }
    if (!code || !state) {
      res.redirect(`${redirectBase}&gmail_error=missing_code_or_state`)
      return
    }

    try {
      const verified = verifyOAuthState(state)
      const result = await exchangeCodeAndStoreTokens(verified.userId, code)
      res.redirect(`${redirectBase}&gmail_connected=1&email=${encodeURIComponent(result.email)}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'oauth_callback_failed'
      logger.warn('Google OAuth callback error', { message: msg })
      res.redirect(`${redirectBase}&gmail_error=${encodeURIComponent(msg)}`)
    }
  }),
)

/**
 * GET /api/auth/google/status — never exposes tokens or secrets
 */
router.get(
  '/google/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const supabase = getSupabaseAdmin()
    const { data: account } = await supabase
      .from('gmail_accounts')
      .select('gmail_email, connected, scopes, authorized_at, last_sync_at')
      .eq('user_id', req.user!.id)
      .maybeSingle()

    const today = new Date().toISOString().slice(0, 10)
    const { data: quota } = await supabase
      .from('daily_quotas')
      .select('sent_count, daily_limit')
      .eq('user_id', req.user!.id)
      .eq('quota_date', today)
      .maybeSingle()

    res.json({
      configured: isGoogleOAuthConfigured(),
      connected: Boolean(account?.connected),
      email: account?.gmail_email ?? null,
      scopes: account?.scopes ?? [],
      authorizedAt: account?.authorized_at ?? null,
      lastSyncAt: account?.last_sync_at ?? null,
      dailyQuotaUsed: quota?.sent_count ?? 0,
      dailyQuotaLimit: quota?.daily_limit ?? 50,
    })
  }),
)

/**
 * POST /api/auth/google/disconnect — revokes token & deletes encrypted record
 */
router.post(
  '/google/disconnect',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!req.user?.id) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED')
    await disconnectGmailAccount(req.user.id)
    res.json({ connected: false })
  }),
)

export default router
