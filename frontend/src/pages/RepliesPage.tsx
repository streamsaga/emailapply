import { useMemo, useState } from 'react'
import { ExternalLink, Inbox, RefreshCw, Search, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { StatusBadge } from '@/components/StatusBadge'
import { EmptyState } from '@/components/EmptyState'
import { useApp } from '@/context/AppContext'
import { applyFlowService } from '@/services/api'
import { cn, formatDate, formatRelativeDate } from '@/lib/utils'
import type { ReplyStatus } from '@/types'

export function RepliesPage() {
  const { replies, markThreadRead, updateReplyStatus, sendReplyMessage } = useApp()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [selectedId, setSelectedId] = useState<string>(replies[0]?.id ?? '')
  const [replyDraft, setReplyDraft] = useState('')
  const [syncing, setSyncing] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return replies.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false
      if (
        q &&
        !r.companyName.toLowerCase().includes(q) &&
        !r.contactName.toLowerCase().includes(q) &&
        !r.subject.toLowerCase().includes(q) &&
        !r.snippet.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [replies, search, statusFilter])

  const activeThread =
    replies.find((r) => r.id === selectedId) ?? filtered[0] ?? null

  const handleSelectThread = (id: string) => {
    setSelectedId(id)
    markThreadRead(id)
    setReplyDraft('')
  }

  const handleSync = async () => {
    setSyncing(true)
    try {
      const res = await applyFlowService.syncGmailReplies()
      toast.success(`Synced ${res.syncedThreads} Gmail threads.`)
    } finally {
      setSyncing(false)
    }
  }

  const handleSendReply = () => {
    if (!activeThread || !replyDraft.trim()) return
    sendReplyMessage(activeThread.id, replyDraft.trim())
    setReplyDraft('')
    toast.success(`Reply sent to ${activeThread.contactName}.`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Replies</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track recruiter responses synced directly from Gmail threads.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleSync} disabled={syncing}>
          <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
          {syncing ? 'Syncing...' : 'Sync Gmail Threads'}
        </Button>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact, or subject..."
            className="pl-8 h-9 text-xs"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-[170px] text-xs">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="Needs Reply">Needs Reply</SelectItem>
            <SelectItem value="Interview">Interview</SelectItem>
            <SelectItem value="Info Requested">Info Requested</SelectItem>
            <SelectItem value="Follow-up Sent">Follow-up Sent</SelectItem>
            <SelectItem value="Declined">Declined</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {replies.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No replies yet"
          description="Responses to your approved ApplyFlow campaigns will appear here automatically."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12 items-start">
          {/* Thread list */}
          <div className="lg:col-span-5 rounded-lg border border-border bg-surface overflow-hidden">
            <div className="border-b border-border bg-surface-muted/50 px-4 py-2.5 text-xs font-medium text-muted-foreground flex items-center justify-between">
              <span>Gmail Threads ({filtered.length})</span>
              <span>{replies.filter((r) => r.unread).length} unread</span>
            </div>
            <div className="divide-y divide-border max-h-[600px] overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-muted-foreground">
                  No threads match your filters.
                </div>
              ) : (
                filtered.map((thread) => {
                  const active = activeThread?.id === thread.id
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => handleSelectThread(thread.id)}
                      className={cn(
                        'flex w-full flex-col gap-1.5 px-4 py-3.5 text-left transition-colors hover:bg-surface-hover/60',
                        active && 'bg-primary-soft/50 hover:bg-primary-soft/60',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {thread.unread && (
                            <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                          )}
                          <span className="text-sm font-semibold text-foreground truncate">
                            {thread.companyName}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                          {formatRelativeDate(thread.receivedAt)}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-foreground truncate">
                        {thread.subject}
                      </p>
                      <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                        {thread.snippet}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground truncate">
                          {thread.contactName}
                        </span>
                        <StatusBadge status={thread.status} />
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Conversation pane */}
          <div className="lg:col-span-7 rounded-lg border border-border bg-surface flex flex-col overflow-hidden">
            {activeThread ? (
              <>
                <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-foreground">
                        {activeThread.companyName}
                      </h2>
                      <StatusBadge status={activeThread.status} />
                    </div>
                    <p className="text-xs font-medium text-foreground">{activeThread.subject}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {activeThread.contactName} &lt;{activeThread.contactEmail}&gt; · Thread{' '}
                      <span className="font-mono">{activeThread.gmailThreadId.slice(0, 10)}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Select
                      value={activeThread.status}
                      onValueChange={(v) => {
                        updateReplyStatus(activeThread.id, v as ReplyStatus)
                        toast.success(`Updated status to ${v}.`)
                      }}
                    >
                      <SelectTrigger className="h-8 w-[145px] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Needs Reply">Needs Reply</SelectItem>
                        <SelectItem value="Interview">Interview</SelectItem>
                        <SelectItem value="Info Requested">Info Requested</SelectItem>
                        <SelectItem value="Follow-up Sent">Follow-up Sent</SelectItem>
                        <SelectItem value="Declined">Declined</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() =>
                        toast.info('Demo mode: would open Gmail thread in a new tab.')
                      }
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Conversation
                    </Button>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 space-y-4 p-4 max-h-[380px] overflow-y-auto bg-background/40">
                  {activeThread.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        'rounded-lg border p-3.5 text-xs leading-relaxed',
                        msg.sender === 'you'
                          ? 'border-primary/20 bg-primary-soft/35 ml-4 sm:ml-10'
                          : 'border-border bg-surface mr-4 sm:mr-10',
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {msg.senderName}{' '}
                          <span className="font-normal text-muted-foreground">
                            ({msg.sender === 'you' ? 'You' : activeThread.companyName})
                          </span>
                        </span>
                        <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                          {formatDate(msg.sentAt)}
                        </span>
                      </div>
                      <div className="whitespace-pre-wrap text-foreground">{msg.body}</div>
                    </div>
                  ))}
                </div>

                {/* Composer */}
                <div className="border-t border-border p-4 space-y-2.5 bg-surface">
                  <Textarea
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder={`Write a reply to ${activeThread.contactName}...`}
                    rows={3}
                    className="text-xs"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      Sends inside Gmail thread {activeThread.gmailThreadId.slice(0, 8)}
                    </span>
                    <Button
                      size="sm"
                      disabled={!replyDraft.trim()}
                      onClick={handleSendReply}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send Reply
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-12 text-center text-xs text-muted-foreground">
                Select a conversation from the left to inspect messages.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
