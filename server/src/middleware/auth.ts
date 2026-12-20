import type { NextFunction, Response } from 'express'
import { getSupabaseAdmin } from '../config/supabase.js'
import { isSupabaseConfigured } from '../config/env.js'
import { AppError } from '../utils/logger.js'
import type { AuthenticatedRequest } from './errorHandler.js'

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization
    const queryToken =
      typeof req.query.token === 'string' && req.path.endsWith('/stream')
        ? req.query.token
        : null
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : queryToken

    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED')
    }

    if (!isSupabaseConfigured()) {
      throw new AppError(
        'Server authentication is not configured (missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).',
        503,
        'AUTH_NOT_CONFIGURED',
      )
    }

    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase.auth.getUser(token)

    if (error || !data.user) {
      throw new AppError('Invalid or expired session token', 401, 'INVALID_TOKEN')
    }

    req.user = {
      id: data.user.id,
      email: data.user.email ?? '',
    }
    next()
  } catch (err) {
    next(err)
  }
}
