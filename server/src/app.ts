import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { env, isGoogleOAuthConfigured, isRedisConfigured, isSupabaseConfigured } from './config/env.js'
import { errorHandler } from './middleware/errorHandler.js'
import authRoutes from './routes/auth.js'
import profileRoutes from './routes/profile.js'
import companiesRoutes from './routes/companies.js'
import templatesRoutes from './routes/templates.js'
import attachmentsRoutes from './routes/attachments.js'
import campaignsRoutes from './routes/campaigns.js'
import sendingRoutes from './routes/sending.js'
import analyticsRoutes from './routes/analytics.js'
import repliesRoutes from './routes/replies.js'

export function createApp() {
  const app = express()

  app.set('trust proxy', 1)
  app.use(helmet())

  const allowedOrigins = new Set(
    env.CLIENT_URL.split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean),
  )

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true)
        const normalized = origin.replace(/\/$/, '')
        if (allowedOrigins.has(normalized)) {
          return callback(null, true)
        }
        if (env.NODE_ENV === 'development' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(normalized)) {
          return callback(null, true)
        }
        return callback(new Error('Origin not allowed by CORS'))
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  )

  app.use(express.json({ limit: '5mb' }))
  app.use(express.urlencoded({ extended: false }))

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down.', code: 'RATE_LIMITED' },
  })

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'applyflow-api',
      timestamp: new Date().toISOString(),
      config: {
        supabase: isSupabaseConfigured(),
        googleOAuth: isGoogleOAuthConfigured(),
        redis: isRedisConfigured(),
      },
    })
  })

  app.use('/api', apiLimiter)
  app.use('/api/auth', authRoutes)
  app.use('/api/profile', profileRoutes)
  app.use('/api/companies', companiesRoutes)
  app.use('/api/templates', templatesRoutes)
  app.use('/api/attachments', attachmentsRoutes)
  app.use('/api/campaigns', campaignsRoutes)
  app.use('/api/sending', sendingRoutes)
  app.use('/api/analytics', analyticsRoutes)
  app.use('/api/replies', repliesRoutes)

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found', code: 'NOT_FOUND' })
  })

  app.use(errorHandler)
  return app
}
