import { Badge } from '@/components/ui/badge'
import type {
  ApplicationStatus,
  CampaignStatus,
  QueueItemStatus,
  ReplyStatus,
} from '@/types'
import { cn } from '@/lib/utils'

type AnyStatus = ApplicationStatus | CampaignStatus | QueueItemStatus | ReplyStatus

const STATUS_CONFIG: Record<
  AnyStatus,
  { variant: 'default' | 'secondary' | 'success' | 'warning' | 'error' | 'info'; dot: string }
> = {
  // Application
  'Not Applied': { variant: 'secondary', dot: 'bg-slate-400' },
  Queued: { variant: 'info', dot: 'bg-accent' },
  Sent: { variant: 'default', dot: 'bg-primary' },
  Replied: { variant: 'success', dot: 'bg-success' },
  Rejected: { variant: 'error', dot: 'bg-error' },
  Failed: { variant: 'error', dot: 'bg-error' },
  // Campaign
  Draft: { variant: 'secondary', dot: 'bg-slate-400' },
  Scheduled: { variant: 'info', dot: 'bg-accent' },
  Running: { variant: 'default', dot: 'bg-primary animate-pulse' },
  Paused: { variant: 'warning', dot: 'bg-warning' },
  Completed: { variant: 'success', dot: 'bg-success' },
  Cancelled: { variant: 'secondary', dot: 'bg-slate-400' },
  // Queue
  Sending: { variant: 'default', dot: 'bg-primary animate-pulse' },
  'Accepted by Gmail': { variant: 'success', dot: 'bg-success' },
  // Reply
  'Needs Reply': { variant: 'warning', dot: 'bg-warning' },
  Interview: { variant: 'success', dot: 'bg-success' },
  'Follow-up Sent': { variant: 'info', dot: 'bg-accent' },
  Declined: { variant: 'error', dot: 'bg-error' },
  'Info Requested': { variant: 'default', dot: 'bg-primary' },
}

interface StatusBadgeProps {
  status: AnyStatus
  className?: string
  showDot?: boolean
}

export function StatusBadge({ status, className, showDot = true }: StatusBadgeProps) {
  const cfg = STATUS_CONFIG[status] ?? { variant: 'secondary' as const, dot: 'bg-slate-400' }
  return (
    <Badge variant={cfg.variant} className={cn('gap-1.5 font-medium', className)}>
      {showDot && <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', cfg.dot)} />}
      {status}
    </Badge>
  )
}
