import crypto from 'node:crypto'
import { assertEncryptionKey } from '../config/env.js'

export interface EncryptedPayload {
  ciphertext: string
  iv: string
  authTag: string
}

/**
 * AES-256-GCM authenticated encryption for OAuth refresh/access tokens at rest.
 */
export function encryptSecret(plaintext: string, keyOverride?: Buffer): EncryptedPayload {
  const key = keyOverride ?? assertEncryptionKey()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  }
}

export function decryptSecret(payload: EncryptedPayload, keyOverride?: Buffer): string {
  const key = keyOverride ?? assertEncryptionKey()
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(payload.iv, 'base64'),
  )
  decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}

/**
 * Signs and verifies short-lived OAuth state parameters (CSRF protection).
 */
export function createOAuthState(userId: string, keyOverride?: Buffer): string {
  const key = keyOverride ?? assertEncryptionKey()
  const nonce = crypto.randomBytes(16).toString('hex')
  const issuedAt = Date.now()
  const payload = Buffer.from(JSON.stringify({ userId, nonce, issuedAt })).toString('base64url')
  const sig = crypto.createHmac('sha256', key).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifyOAuthState(
  state: string,
  maxAgeMs = 10 * 60 * 1000,
  keyOverride?: Buffer,
): { userId: string; nonce: string; issuedAt: number } {
  const key = keyOverride ?? assertEncryptionKey()
  const parts = state.split('.')
  if (parts.length !== 2) {
    throw new Error('Invalid OAuth state format')
  }
  const [payload, sig] = parts
  const expectedSig = crypto.createHmac('sha256', key).update(payload).digest('base64url')
  const sigBuf = Buffer.from(sig)
  const expectedBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new Error('OAuth state signature mismatch')
  }
  const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
    userId: string
    nonce: string
    issuedAt: number
  }
  if (!parsed.userId || !parsed.issuedAt || Date.now() - parsed.issuedAt > maxAgeMs) {
    throw new Error('OAuth state expired')
  }
  return parsed
}

export function buildIdempotencyKey(campaignId: string, companyId: string, email: string): string {
  return crypto
    .createHash('sha256')
    .update(`${campaignId}:${companyId}:${email.trim().toLowerCase()}`)
    .digest('hex')
}
