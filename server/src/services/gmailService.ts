import { google } from 'googleapis'
import { env, isGoogleOAuthConfigured } from '../config/env.js'
import { getSupabaseAdmin } from '../config/supabase.js'
import { createOAuthState, decryptSecret, encryptSecret } from '../utils/crypto.js'
import { AppError, logger } from '../utils/logger.js'
import { buildMimeMessage, type MimeAttachment } from './mimeBuilder.js'

export const GMAIL_REQUIRED_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/userinfo.email',
]

export function createOAuth2Client() {
  if (!isGoogleOAuthConfigured()) {
    throw new AppError(
      'Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.',
      503,
      'GOOGLE_OAUTH_NOT_CONFIGURED',
    )
  }
  if (!env.GOOGLE_REDIRECT_URI.endsWith('/api/auth/google/callback')) {
    throw new AppError(
      'GOOGLE_REDIRECT_URI must end with /api/auth/google/callback (e.g. http://localhost:5000/api/auth/google/callback).',
      500,
      'INVALID_GOOGLE_REDIRECT_URI',
    )
  }
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI,
  )
}

export function buildGoogleAuthUrl(userId: string): string {
  const oauth2Client = createOAuth2Client()
  const state = createOAuthState(userId)
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: GMAIL_REQUIRED_SCOPES,
    state,
  })
}

export async function exchangeCodeAndStoreTokens(userId: string, code: string) {
  const oauth2Client = createOAuth2Client()
  const { tokens } = await oauth2Client.getToken(code)

  if (!tokens.access_token) {
    throw new AppError('Google did not return an access token.', 400, 'OAUTH_TOKEN_MISSING')
  }

  oauth2Client.setCredentials(tokens)
  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client })
  const userInfo = await oauth2.userinfo.get()
  const gmailEmail = userInfo.data.email
  if (!gmailEmail) {
    throw new AppError('Could not retrieve Gmail address from Google.', 400, 'GMAIL_EMAIL_MISSING')
  }

  const supabase = getSupabaseAdmin()

  // Preserve existing refresh token if Google omits it on re-consent
  let refreshToken = tokens.refresh_token
  if (!refreshToken) {
    const { data: existing } = await supabase
      .from('gmail_accounts')
      .select('refresh_token_encrypted, refresh_token_iv, refresh_token_tag')
      .eq('user_id', userId)
      .maybeSingle()

    if (existing?.refresh_token_encrypted) {
      refreshToken = decryptSecret({
        ciphertext: existing.refresh_token_encrypted,
        iv: existing.refresh_token_iv,
        authTag: existing.refresh_token_tag,
      })
    }
  }

  if (!refreshToken) {
    throw new AppError(
      'Google did not return a refresh token. Please disconnect and reconnect with offline consent.',
      400,
      'REFRESH_TOKEN_MISSING',
    )
  }

  const encRefresh = encryptSecret(refreshToken)
  const encAccess = encryptSecret(tokens.access_token)
  const tokenExpiry = tokens.expiry_date
    ? new Date(tokens.expiry_date).toISOString()
    : new Date(Date.now() + 3600 * 1000).toISOString()

  const { error } = await supabase.from('gmail_accounts').upsert(
    {
      user_id: userId,
      gmail_email: gmailEmail,
      refresh_token_encrypted: encRefresh.ciphertext,
      refresh_token_iv: encRefresh.iv,
      refresh_token_tag: encRefresh.authTag,
      access_token_encrypted: encAccess.ciphertext,
      access_token_iv: encAccess.iv,
      access_token_tag: encAccess.authTag,
      token_expiry: tokenExpiry,
      scopes: GMAIL_REQUIRED_SCOPES,
      connected: true,
      authorized_at: new Date().toISOString(),
      last_sync_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  )

  if (error) {
    logger.error('Failed to store encrypted Gmail credentials', { userId, error: error.message })
    throw new AppError('Failed to save Gmail connection.', 500, 'DB_ERROR')
  }

  return { email: gmailEmail, connected: true }
}

export async function getAuthorizedGmailClient(userId: string) {
  const supabase = getSupabaseAdmin()
  const { data: account, error } = await supabase
    .from('gmail_accounts')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (error || !account || !account.connected) {
    throw new AppError('Gmail account is not connected.', 400, 'GMAIL_DISCONNECTED')
  }

  const refreshToken = decryptSecret({
    ciphertext: account.refresh_token_encrypted,
    iv: account.refresh_token_iv,
    authTag: account.refresh_token_tag,
  })

  const oauth2Client = createOAuth2Client()
  oauth2Client.setCredentials({ refresh_token: refreshToken })

  // Refresh access token cleanly
  const accessResp = await oauth2Client.getAccessToken()
  if (!accessResp.token) {
    throw new AppError('Failed to refresh Gmail access token. Please reconnect Gmail.', 401, 'TOKEN_EXPIRED')
  }

  const encAccess = encryptSecret(accessResp.token)
  await supabase
    .from('gmail_accounts')
    .update({
      access_token_encrypted: encAccess.ciphertext,
      access_token_iv: encAccess.iv,
      access_token_tag: encAccess.authTag,
      last_sync_at: new Date().toISOString(),
    })
    .eq('user_id', userId)

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client })
  return { gmail, gmailEmail: account.gmail_email as string }
}

export async function disconnectGmailAccount(userId: string) {
  const supabase = getSupabaseAdmin()
  const { data: account } = await supabase
    .from('gmail_accounts')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (account?.refresh_token_encrypted && isGoogleOAuthConfigured()) {
    try {
      const refreshToken = decryptSecret({
        ciphertext: account.refresh_token_encrypted,
        iv: account.refresh_token_iv,
        authTag: account.refresh_token_tag,
      })
      const oauth2Client = createOAuth2Client()
      await oauth2Client.revokeToken(refreshToken)
    } catch {
      logger.warn('Google token revoke returned non-OK during disconnect', { userId })
    }
  }

  const { error } = await supabase.from('gmail_accounts').delete().eq('user_id', userId)
  if (error) {
    throw new AppError('Failed to disconnect Gmail account.', 500, 'DB_ERROR')
  }
}

export interface SendGmailResult {
  messageId: string
  threadId: string | null
}

/**
 * Dispatches one individual personalized email via Gmail users.messages.send.
 * Accepts an injectable gmailApi instance for automated unit testing without real sends.
 */
export async function sendIndividualGmailMessage(params: {
  gmailApi: {
    users: {
      messages: {
        send: (args: { userId: string; requestBody: { raw: string } }) => Promise<{
          data: { id?: string | null; threadId?: string | null }
        }>
      }
    }
  }
  from: string
  to: string
  subject: string
  text: string
  html: string
  attachment?: MimeAttachment
  idempotencyKey?: string
}): Promise<SendGmailResult> {
  const { raw } = buildMimeMessage({
    from: params.from,
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
    attachment: params.attachment,
    headers: params.idempotencyKey ? { 'X-ApplyFlow-Idempotency-Key': params.idempotencyKey } : undefined,
  })

  const response = await params.gmailApi.users.messages.send({
    userId: 'me',
    requestBody: { raw },
  })

  if (!response.data.id) {
    throw new AppError('Gmail accepted request without returning a message ID.', 502, 'UNKNOWN_SEND_OUTCOME')
  }

  return {
    messageId: response.data.id,
    threadId: response.data.threadId ?? null,
  }
}

export function classifyGmailError(err: unknown): {
  kind: 'temporary' | 'permanent' | 'unknown'
  code: string
  message: string
} {
  const anyErr = err as { code?: number | string; status?: number; message?: string; response?: { status?: number } }
  const status = Number(anyErr?.response?.status ?? anyErr?.status ?? anyErr?.code)
  const message = anyErr?.message || 'Unknown Gmail API error'

  if (status === 429 || status === 503 || status === 500 || status === 502) {
    return { kind: 'temporary', code: `GMAIL_${status}`, message }
  }
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    return { kind: 'permanent', code: `GMAIL_${status}`, message }
  }
  // Network timeouts or socket resets after POST may already have been delivered by Gmail!
  if (/timeout|etimedout|econnreset|socket hang up/i.test(message)) {
    return { kind: 'unknown', code: 'NETWORK_OUTCOME_UNKNOWN', message }
  }
  return { kind: 'unknown', code: 'UNKNOWN_ERROR', message }
}
