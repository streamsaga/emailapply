import { Queue } from 'bullmq'
import { Redis } from 'ioredis'
import { env, isRedisConfigured } from '../config/env.js'
import { logger } from '../utils/logger.js'

export const EMAIL_QUEUE_NAME = 'applyflow-email-send'

export interface SendEmailJobPayload {
  userId: string
  campaignId: string
  campaignRecipientId: string
  idempotencyKey: string
}

let redisConnection: Redis | null = null
let emailQueue: Queue<SendEmailJobPayload> | null = null

export function getRedisConnection(): Redis {
  if (!isRedisConfigured()) {
    throw new Error('REDIS_URL is not configured. Background email queue requires Redis.')
  }
  if (!redisConnection) {
    redisConnection = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    })
    redisConnection.on('error', (err: Error) => {
      logger.error('Redis connection error', { message: err.message })
    })
  }
  return redisConnection
}

export function getEmailQueue(): Queue<SendEmailJobPayload> {
  if (!emailQueue) {
    emailQueue = new Queue<SendEmailJobPayload>(EMAIL_QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 60_000,
        },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    })
  }
  return emailQueue
}

export async function enqueueRecipientJob(
  payload: SendEmailJobPayload,
  delayMs = 0,
): Promise<string | undefined> {
  const queue = getEmailQueue()
  // Use idempotencyKey as BullMQ jobId so duplicate enqueue calls are safely ignored
  const job = await queue.add('send-individual-email', payload, {
    jobId: payload.idempotencyKey,
    delay: Math.max(0, delayMs),
  })
  return job.id
}
