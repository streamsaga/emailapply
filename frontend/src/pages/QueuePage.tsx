import { useMemo, useState } from 'react'
import {
  AlertCircle,
  Pause,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { StatusBadge } from '@/components/StatusBadge'
import { useApp } from '@/context/AppContext'
import { formatRelativeDate } from '@/lib/utils'
import type { QueueItem } from '@/types'

export function QueuePage() {
  const {
    campaigns,
    queueItems,
    pauseCampaign,
    resumeCampaign,
    cancelCampaign,
    retryEligibleFailures,
    processNextQueueItem,
  } = useApp()

  const activeCampaign =
    campaigns.find((c) => c.status === 'Running' || c.status === 'Paused') ?? campaigns[0]
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    activeCampaign?.id ?? 'ALL',
  )
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [errorDetailItem, setErrorDetailItem] = useState<QueueItem | null>(null)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)

  const scopedItems = useMemo(() => {
    return queueItems.filter((item) => {
      if (selectedCampaignId !== 'ALL' && item.campaignId !== selectedCampaignId) return false
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false
      return true
    })
  }, [queueItems, selectedCampaignId, statusFilter])

  const campaignAllItems = useMemo(
    () =>
      selectedCampaignId === 'ALL'
        ? queueItems
        : queueItems.filter((q) => q.campaignId === selectedCampaignId),
    [queueItems, selectedCampaignId],
  )

  const counts = useMemo(() => {
    const total = campaignAllItems.length
    const queued = campaignAllItems.filter((i) => i.status === 'Queued').length
    const sending = campaignAllItems.filter((i) => i.status === 'Sending').length
    const accepted = campaignAllItems.filter((i) => i.status === 'Accepted by Gmail').length
    const failed = campaignAllItems.filter((i) => i.status === 'Failed').length
    const paused = campaignAllItems.filter((i) => i.status === 'Paused').length
    const eligibleRetries = campaignAllItems.filter(
      (i) => i.status === 'Failed' && i.retryEligible && i.attempt < i.maxAttempts,
    ).length
    const pct = total > 0 ? Math.round(((accepted + failed) / total) * 100) : 0
    return { total, queued, sending, accepted, failed, paused, eligibleRetries, pct }
  }, [campaignAllItems])

  const currentCampaign =
    selectedCampaignId !== 'ALL'
      ? campaigns.find((c) => c.id === selectedCampaignId)
      : activeCampaign

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Sending Queue
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor live Gmail API acceptances, retry temporary deferrals, and control active campaigns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentCampaign && currentCampaign.status === 'Running' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                pauseCampaign(currentCampaign.id)
                toast.info(`Paused "${currentCampaign.name}".`)
              }}
            >
              <Pause className="h-3.5 w-3.5" />
              Pause Campaign
            </Button>
          )}
          {currentCampaign && currentCampaign.status === 'Paused' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                resumeCampaign(currentCampaign.id)
                toast.success(`Resumed "${currentCampaign.name}".`)
              }}
            >
              <Play className="h-3.5 w-3.5" />
              Resume Campaign
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={counts.eligibleRetries === 0}
            onClick={() => {
              const count = retryEligibleFailures(
                selectedCampaignId === 'ALL' ? undefined : selectedCampaignId,
              )
              toast.success(`Re-queued ${count} eligible failure${count === 1 ? '' : 's'}.`)
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry Failures ({counts.eligibleRetries})
          </Button>
          {currentCampaign &&
            (currentCampaign.status === 'Running' || currentCampaign.status === 'Paused') && (
              <Button
                size="sm"
                variant="outline"
                className="text-error hover:text-error"
                onClick={() => setCancelConfirmOpen(true)}
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel Campaign
              </Button>
            )}
          <Button
            size="sm"
            disabled={counts.queued + counts.sending === 0}
            onClick={() => {
              const result = processNextQueueItem(
                selectedCampaignId === 'ALL' ? undefined : selectedCampaignId,
              )
              if (result) {
                toast.success(`Simulated dispatch: ${result.companyName} accepted by Gmail.`)
              }
            }}
          >
            <Send className="h-3.5 w-3.5" />
            Dispatch Next
          </Button>
        </div>
      </div>

      {/* Progress & Counters */}
      <div className="rounded-lg border border-border bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-semibold text-foreground">
              {selectedCampaignId === 'ALL'
                ? 'All Approved Campaigns'
                : currentCampaign?.name ?? 'Campaign Queue'}
            </span>
            {currentCampaign && selectedCampaignId !== 'ALL' && (
              <StatusBadge status={currentCampaign.status} />
            )}
          </div>
          <span className="text-xs font-medium text-foreground tabular-nums">
            {counts.pct}% complete
          </span>
        </div>

        <Progress value={counts.pct} />

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
          {[
            { label: 'Total Recipients', val: counts.total, color: 'text-foreground' },
            { label: 'Queued', val: counts.queued, color: 'text-accent' },
            { label: 'Sending', val: counts.sending, color: 'text-primary' },
            { label: 'Accepted by Gmail', val: counts.accepted, color: 'text-success' },
            { label: 'Failed', val: counts.failed, color: 'text-error' },
            { label: 'Paused', val: counts.paused, color: 'text-amber-600 dark:text-amber-400' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-md border border-border bg-background px-3 py-2.5"
            >
              <span className="text-[11px] text-muted-foreground">{stat.label}</span>
              <p className={`mt-1 text-xl font-semibold tabular-nums ${stat.color}`}>{stat.val}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Filter row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedCampaignId} onValueChange={setSelectedCampaignId}>
            <SelectTrigger className="h-9 w-[240px] text-xs">
              <SelectValue placeholder="Filter campaign" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All campaigns</SelectItem>
              {campaigns.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[175px] text-xs">
              <SelectValue placeholder="Filter status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="Queued">Queued</SelectItem>
              <SelectItem value="Sending">Sending</SelectItem>
              <SelectItem value="Accepted by Gmail">Accepted by Gmail</SelectItem>
              <SelectItem value="Failed">Failed</SelectItem>
              <SelectItem value="Paused">Paused</SelectItem>
              <SelectItem value="Cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          Showing {scopedItems.length} queue item{scopedItems.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Queue Table */}
      <div className="rounded-lg border border-border bg-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60">
                <th className="px-4 py-2.5 font-medium text-muted-foreground">Company</th>
                <th className="px-4 py-2.5 font-medium text-muted-foreground">Recipient</th>
                <th className="px-4 py-2.5 font-medium text-muted-foreground">Subject</th>
                <th className="px-4 py-2.5 font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-2.5 font-medium text-muted-foreground">Attempt</th>
                <th className="px-4 py-2.5 font-medium text-muted-foreground">Timestamp</th>
                <th className="px-4 py-2.5 font-medium text-muted-foreground">Error details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {scopedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    No queue records match the selected filters.
                  </td>
                </tr>
              ) : (
                scopedItems.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-hover/40 transition-colors">
                    <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">
                      {item.companyName}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-foreground whitespace-nowrap">{item.recipientName}</p>
                      <p className="text-[11px] text-muted-foreground">{item.recipientEmail}</p>
                    </td>
                    <td className="px-4 py-3 max-w-[260px]">
                      <p className="truncate text-foreground" title={item.subject}>
                        {item.subject}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground tabular-nums whitespace-nowrap">
                      {item.attempt} / {item.maxAttempts}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                      {formatRelativeDate(item.timestamp)}
                    </td>
                    <td className="px-4 py-3">
                      {item.errorCode ? (
                        <button
                          type="button"
                          onClick={() => setErrorDetailItem(item)}
                          className="inline-flex items-center gap-1 rounded border border-error/25 bg-error-soft px-2 py-0.5 text-[11px] font-medium text-error hover:bg-error/15 transition-colors whitespace-nowrap"
                        >
                          <AlertCircle className="h-3 w-3" />
                          {item.errorCode}
                        </button>
                      ) : item.gmailMessageId ? (
                        <span className="text-[11px] text-muted-foreground font-mono">
                          id:{item.gmailMessageId.slice(0, 8)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Error Detail Modal */}
      <Dialog open={Boolean(errorDetailItem)} onOpenChange={(o) => !o && setErrorDetailItem(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-error">
              <AlertCircle className="h-4 w-4" />
              Delivery Error Details
            </DialogTitle>
            <DialogDescription>
              {errorDetailItem?.companyName} · {errorDetailItem?.recipientEmail}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs py-1">
            <div className="rounded-md border border-border bg-background p-3">
              <span className="text-muted-foreground">Error Code</span>
              <p className="mt-0.5 font-mono font-semibold text-foreground">
                {errorDetailItem?.errorCode}
              </p>
            </div>
            <div className="rounded-md border border-border bg-background p-3">
              <span className="text-muted-foreground">Diagnostic Message</span>
              <p className="mt-1 text-foreground leading-relaxed">
                {errorDetailItem?.errorDetails}
              </p>
            </div>
            <p className="text-muted-foreground">
              Retry eligible:{' '}
              <strong className="text-foreground">
                {errorDetailItem?.retryEligible ? 'Yes' : 'No'}
              </strong>{' '}
              (attempt {errorDetailItem?.attempt} of {errorDetailItem?.maxAttempts})
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setErrorDetailItem(null)}>
              Close
            </Button>
            {errorDetailItem?.retryEligible && (
              <Button
                size="sm"
                onClick={() => {
                  retryEligibleFailures(errorDetailItem.campaignId)
                  toast.success('Eligible failed messages re-queued.')
                  setErrorDetailItem(null)
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Eligible Failures
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Campaign Confirm */}
      <ConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title={`Cancel "${currentCampaign?.name}"?`}
        description="Remaining queued and paused emails in this campaign will be cancelled and will not be sent. Emails already accepted by Gmail cannot be recalled."
        confirmLabel="Cancel Campaign"
        destructive
        onConfirm={() => {
          if (!currentCampaign) return
          cancelCampaign(currentCampaign.id)
          toast.info(`Cancelled "${currentCampaign.name}".`)
        }}
      />
    </div>
  )
}
