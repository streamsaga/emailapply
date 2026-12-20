import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  buildIdempotencyKey,
  createOAuthState,
  decryptSecret,
  encryptSecret,
  verifyOAuthState,
} from '../src/utils/crypto.js'

const TEST_KEY = crypto.randomBytes(32)

describe('crypto utilities', () => {
  it('encrypts and decrypts OAuth refresh tokens with AES-256-GCM', () => {
    const raw = '1//0gFakeRefreshTokenForTestingOnly'
    const enc = encryptSecret(raw, TEST_KEY)
    expect(enc.ciphertext).not.toContain(raw)
    expect(decryptSecret(enc, TEST_KEY)).toBe(raw)
  })

  it('rejects tampered ciphertext or auth tags', () => {
    const enc = encryptSecret('sensitive-token', TEST_KEY)
    const tampered = { ...enc, ciphertext: Buffer.from('tampered').toString('base64') }
    expect(() => decryptSecret(tampered, TEST_KEY)).toThrow()
  })

  it('creates and verifies HMAC-signed OAuth state parameters', () => {
    const state = createOAuthState('user-123', TEST_KEY)
    const verified = verifyOAuthState(state, 60_000, TEST_KEY)
    expect(verified.userId).toBe('user-123')
    expect(() => verifyOAuthState(`${state}x`, 60_000, TEST_KEY)).toThrow()
    expect(() => verifyOAuthState(state, -1, TEST_KEY)).toThrow('expired')
  })

  it('generates deterministic idempotency keys per campaign/company/email', () => {
    const k1 = buildIdempotencyKey('camp-1', 'cmp-1', 'HR@Stripe.com')
    const k2 = buildIdempotencyKey('camp-1', 'cmp-1', ' hr@stripe.com ')
    const k3 = buildIdempotencyKey('camp-2', 'cmp-1', 'hr@stripe.com')
    expect(k1).toBe(k2)
    expect(k1).not.toBe(k3)
  })
})
