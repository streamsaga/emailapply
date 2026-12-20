import type { Response } from 'express'

export interface StreamEvent {
  type: 'campaign_updated' | 'recipient_updated' | 'queue_tick' | 'connected'
  payload: Record<string, unknown>
  timestamp: string
}

/**
 * In-memory SSE subscriber registry per userId (paired with polling fallback on multi-instance deploys).
 */
class EventBus {
  private clients = new Map<string, Set<Response>>()

  subscribe(userId: string, res: Response): () => void {
    if (!this.clients.has(userId)) {
      this.clients.set(userId, new Set())
    }
    this.clients.get(userId)!.add(res)

    const initial: StreamEvent = {
      type: 'connected',
      payload: { ok: true },
      timestamp: new Date().toISOString(),
    }
    res.write(`event: ${initial.type}\ndata: ${JSON.stringify(initial)}\n\n`)

    return () => {
      const set = this.clients.get(userId)
      if (!set) return
      set.delete(res)
      if (set.size === 0) this.clients.delete(userId)
    }
  }

  publish(userId: string, event: Omit<StreamEvent, 'timestamp'>): void {
    const set = this.clients.get(userId)
    if (!set || set.size === 0) return
    const full: StreamEvent = { ...event, timestamp: new Date().toISOString() }
    const frame = `event: ${full.type}\ndata: ${JSON.stringify(full)}\n\n`
    for (const res of set) {
      try {
        res.write(frame)
      } catch {
        set.delete(res)
      }
    }
  }
}

export const eventBus = new EventBus()
