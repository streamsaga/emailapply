import { Router } from 'express'
import { z } from 'zod'
import { env, isGoogleOAuthConfigured, isSupabaseConfigured } from '../config/env.js'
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

const registerSchema = z.object({
  fullName: z.string().min(2, 'Enter your full name').max(120),
  email: z.string().email('Enter a valid email address').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
})

/**
 * POST /api/auth/register — creates a Supabase user with email auto-confirmed
 * so users can log in and enter the dashboard immediately without verification friction.
 */
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.parse(req.body)
    if (!isSupabaseConfigured()) {
      throw new AppError(
        'Server authentication is not configured (missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).',
        503,
        'AUTH_NOT_CONFIGURED',
      )
    }

    const supabase = getSupabaseAdmin()
    const normalizedEmail = parsed.email.trim().toLowerCase()

    const { data, error } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password: parsed.password,
      email_confirm: true,
      user_metadata: { full_name: parsed.fullName.trim() },
    })

    if (error) {
      if (/already been registered|already exists|duplicate/i.test(error.message)) {
        throw new AppError('An account with this email already exists. Please sign in.', 409, 'EMAIL_EXISTS')
      }
      if (/invalid api key|signature/i.test(error.message)) {
        throw new AppError(
          'Server Supabase service key is invalid. Update SUPABASE_SERVICE_ROLE_KEY in server/.env.',
          503,
          'INVALID_SERVICE_KEY',
        )
      }
      throw new AppError(error.message, 400, 'REGISTER_FAILED')
    }

    if (data.user) {
      await supabase
        .from('profiles')
        .upsert(
          {
            id: data.user.id,
            email: normalizedEmail,
            full_name: parsed.fullName.trim(),
          },
          { onConflict: 'id' },
        )
    }

    res.status(201).json({
      user: {
        id: data.user?.id,
        email: data.user?.email,
        full_name: parsed.fullName.trim(),
      },
      autoConfirmed: true,
    })
  }),
)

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
      redirectUriValid: env.GOOGLE_REDIRECT_URI.endsWith('/api/auth/google/callback'),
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
