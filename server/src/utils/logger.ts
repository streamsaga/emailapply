export class AppError extends Error {
  public readonly statusCode: number
  public readonly code: string
  public readonly details?: unknown

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR', details?: unknown) {
    super(message)
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log(JSON.stringify({ level: 'info', ts: new Date().toISOString(), message, ...sanitizeMeta(meta) }))
  },
  warn(message: string, meta?: Record<string, unknown>) {
    console.warn(JSON.stringify({ level: 'warn', ts: new Date().toISOString(), message, ...sanitizeMeta(meta) }))
  },
  error(message: string, meta?: Record<string, unknown>) {
    console.error(JSON.stringify({ level: 'error', ts: new Date().toISOString(), message, ...sanitizeMeta(meta) }))
  },
}

const REDACT_KEYS = new Set([
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'password',
  'secret',
  'client_secret',
  'apikey',
])

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {}
  const clean: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(meta)) {
    if (REDACT_KEYS.has(key.toLowerCase())) {
      clean[key] = '[REDACTED]'
    } else {
      clean[key] = value
    }
  }
  return clean
}
