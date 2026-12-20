import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  FileText,
  Mail,
  Pause,
  Play,
  Plus,
  Rocket,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { StatusBadge } from '@/components/StatusBadge'
import { EmptyState } from '@/components/EmptyState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useApp } from '@/context/AppContext'
import { formatDate } from '@/lib/utils'
import type { Campaign } from '@/types'

export function CampaignsPage() {
  const navigate = useNavigate()
  const {
    campaigns,
    templates,
    resumes,
    approveDraftCampaign,
    pauseCampaign,
    resumeCampaign,
  } = useApp()
  const [approveTarget, setApproveTarget] = useState<Campaign | null>(null)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Campaigns</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create, review, approve, and manage personalized Gmail outreach batches.
          </p>
        </div>
        <Button size="sm" onClick={() => navigate('/campaigns/new')}>
          <Plus className="h-4 w-4" />
          Create Campaign
        </Button>
      </div>

      {campaigns.length === 0 ? (
        <EmptyState
          icon={Rocket}
          title="No campaigns yet"
          description="Launch your first outreach campaign with explicit preview and approval before sending."
          actionLabel="Create Campaign"
          onAction={() => navigate('/campaigns/new')}
        />
      ) : (
        <div className="space-y-4">
          {campaigns.map((camp) => {
            const template = templates.find((t) => t.id === camp.templateId)
            const resume = resumes.find((r) => r.id === camp.resumeId)
            const processed = camp.stats.accepted + camp.stats.failed
            const pct =
              camp.stats.total > 0 ? Math.round((processed / camp.stats.total) * 100) : 0

            return (
              <div
                key={camp.id}
                className="rounded-lg border border-border bg-surface p-5 space-y-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-foreground">{camp.name}</h2>
                      <StatusBadge status={camp.status} />
                      {!camp.approvedByUser && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-warning/30 bg-warning-soft px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          <ShieldCheck className="h-3 w-3" />
                          Awaiting Approval
                        </span>
                      )}
                    </div>
                    {camp.description && (
                      <p className="text-xs text-muted-foreground">{camp.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" />
                        {template?.name ?? 'Template removed'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5" />
                        {resume?.filename ?? 'No attachment'}
                      </span>
                      <span>
                        Budget: <strong className="text-foreground">{camp.dailyBudget}/day</strong>
                      </span>
                      <span>Created {formatDate(camp.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {camp.status === 'Draft' && !camp.approvedByUser && (
                      <Button size="sm" onClick={() => setApproveTarget(camp)}>
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Review & Approve
                      </Button>
                    )}
                    {camp.status === 'Running' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          pauseCampaign(camp.id)
                          toast.info(`Paused "${camp.name}".`)
                        }}
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </Button>
                    )}
                    {camp.status === 'Paused' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          resumeCampaign(camp.id)
                          toast.success(`Resumed "${camp.name}".`)
                        }}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </Button>
                    )}
                    {camp.approvedByUser && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => navigate('/queue')}
                      >
                        <Activity className="h-3.5 w-3.5" />
                        Open Queue
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-2 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">
                      Progress ({processed} of {camp.stats.total} processed)
                    </span>
                    <span className="font-medium text-foreground tabular-nums">{pct}%</span>
                  </div>
                  <Progress value={pct} />
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Total</span>
                      <p className="font-semibold text-foreground tabular-nums">
                        {camp.stats.total}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Queued</span>
                      <p className="font-semibold text-accent tabular-nums">{camp.stats.queued}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Accepted</span>
                      <p className="font-semibold text-success tabular-nums">
                        {camp.stats.accepted}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Failed</span>
                      <p className="font-semibold text-error tabular-nums">{camp.stats.failed}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Paused</span>
                      <p className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        {camp.stats.paused}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Replies</span>
                      <p className="font-semibold text-primary tabular-nums">
                        {camp.stats.replied}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        onOpenChange={(o) => !o && setApproveTarget(null)}
        title={`Approve "${approveTarget?.name}"?`}
        description={`Explicitly approve queueing ${approveTarget?.companyIds.length ?? 0} recipient(s) to send through your connected Gmail account inside the configured daily budget (${approveTarget?.dailyBudget}/day).`}
        confirmLabel="Approve & Queue"
        onConfirm={() => {
          if (!approveTarget) return
          approveDraftCampaign(approveTarget.id)
          toast.success(`Approved "${approveTarget.name}". Recipients queued.`)
          setApproveTarget(null)
          navigate('/queue')
        }}
      />
    </div>
  )
}
