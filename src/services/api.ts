/**
 * ApplyFlow Service Adapter Layer
 * --------------------------------
 * Isolates UI components from transport/API details.
 * Currently backed by localStorage-persisted mock implementations for UI development.
 * Replace each method body with real Gmail API / backend REST calls for production.
 */

const SIMULATED_LATENCY_MS = 280

function delay(ms = SIMULATED_LATENCY_MS): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export const applyFlowService = {
  isMockMode: true,

  async connectGmailOAuth(): Promise<{ email: string; authorizedAt: string }> {
    await delay(450)
    // Production: Redirect to backend /api/auth/google/start with gmail.send + gmail.readonly scopes
    return {
      email: 'aarav.patel@gmail.com',
      authorizedAt: new Date().toISOString(),
    }
  },

  async disconnectGmailOAuth(): Promise<void> {
    await delay(300)
    // Production: POST /api/auth/google/revoke
  },

  async testDispatchMessage(recipientEmail: string): Promise<{ gmailMessageId: string }> {
    await delay(380)
    // Production: POST /api/queue/send via Gmail users.messages.send
    if (!recipientEmail.includes('@')) {
      throw new Error('Invalid recipient email address')
    }
    return {
      gmailMessageId: `193${Math.random().toString(16).slice(2, 15)}`,
    }
  },

  async syncGmailReplies(): Promise<{ checkedAt: string; syncedThreads: number }> {
    await delay(420)
    // Production: GET /api/gmail/threads?label=ApplyFlow
    return {
      checkedAt: new Date().toISOString(),
      syncedThreads: 4,
    }
  },
}
