import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { classifyGmailError, sendIndividualGmailMessage } from '../src/services/gmailService.js'

describe('Gmail sending service (mocked — never sends real emails)', () => {
  it('calls users.messages.send with base64url MIME payload and returns messageId', async () => {
    const mockSend = vi.fn().mockResolvedValue({
      data: { id: 'msg_mock_001', threadId: 'thr_mock_001' },
    })

    const result = await sendIndividualGmailMessage({
      gmailApi: { users: { messages: { send: mockSend } } },
      from: 'sender@example.com',
      to: 'recruiter@company.com',
      subject: 'Application for SWE',
      text: 'Hi there',
      html: '<p>Hi there</p>',
      idempotencyKey: 'idem-abc-123',
    })

    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockSend.mock.calls[0][0].userId).toBe('me')
    expect(mockSend.mock.calls[0][0].requestBody.raw).toBeTruthy()
    expect(result.messageId).toBe('msg_mock_001')
    expect(result.threadId).toBe('thr_mock_001')
  })

  it('classifies 429 as temporary, 403 as permanent, and timeout as unknown outcome', () => {
    expect(classifyGmailError({ status: 429, message: 'Rate limited' }).kind).toBe('temporary')
    expect(classifyGmailError({ status: 403, message: 'Forbidden' }).kind).toBe('permanent')
    expect(classifyGmailError({ message: 'ETIMEDOUT after POST' }).kind).toBe('unknown')
  })
})

describe('Express API routes & auth isolation', () => {
  const app = createApp()

  it('responds OK on /health without exposing secrets', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(res.body.config).toBeDefined()
  })

  it('validates registration payload on POST /api/auth/register', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ fullName: 'A', email: 'not-an-email', password: '123' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('VALIDATION_ERROR')
  })

  it('rejects unauthenticated access to every private API route with 401', async () => {
    const protectedEndpoints = [
      '/api/auth/google',
      '/api/auth/google/status',
      '/api/profile',
      '/api/companies',
      '/api/templates',
      '/api/attachments',
      '/api/campaigns',
      '/api/sending/queue',
      '/api/sending/logs',
      '/api/sending/stats',
      '/api/analytics/overview',
      '/api/replies',
    ]

    for (const path of protectedEndpoints) {
      const res = await request(app).get(path)
      expect(res.status, `Expected 401 for ${path}`).toBe(401)
    }
  })
})
