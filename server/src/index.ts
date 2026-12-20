import { createApp } from './app.js'
import { env, isGoogleOAuthConfigured, isRedisConfigured, isSupabaseConfigured } from './config/env.js'
import { logger } from './utils/logger.js'

const app = createApp()

app.listen(env.PORT, () => {
  logger.info('ApplyFlow API server listening', {
    port: env.PORT,
    env: env.NODE_ENV,
    clientUrl: env.CLIENT_URL,
    supabaseConfigured: isSupabaseConfigured(),
    googleOAuthConfigured: isGoogleOAuthConfigured(),
    redisConfigured: isRedisConfigured(),
  })
})
