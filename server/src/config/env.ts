import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CLIENT_URL: z.string().url().default('http://127.0.0.1:5173'),
  DATABASE_URL: z.string().optional().default(''),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z.string().optional().default('http://localhost:4000/api/auth/google/callback'),
  TOKEN_ENCRYPTION_KEY: z.string().optional().default(''),
  REDIS_URL: z.string().optional().default(''),
})

export const env = envSchema.parse(process.env)

export function isSupabaseConfigured(): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY)
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI)
}

export function isRedisConfigured(): boolean {
  return Boolean(env.REDIS_URL)
}

export function assertEncryptionKey(): Buffer {
  const raw = env.TOKEN_ENCRYPTION_KEY
  if (!raw) {
    throw new Error('TOKEN_ENCRYPTION_KEY is not configured. Provide a 32-byte hex or base64 key.')
  }
  const hexBuf = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : null
  if (hexBuf && hexBuf.length === 32) return hexBuf
  const b64Buf = Buffer.from(raw, 'base64')
  if (b64Buf.length === 32) return b64Buf
  throw new Error('TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex chars or 32-byte base64).')
}
