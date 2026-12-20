import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  Building2,
  CheckCircle2,
  FileText,
  Inbox,
  Mail,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { StatCard } from '@/components/StatCard'
import { StatusBadge } from '@/components/StatusBadge'
import { useApp } from '@/context/AppContext'
import { formatRelativeDate, isValidEmail } from '@/lib/utils'

export function DashboardPage() {
  const navigate = useNavigate()
  const { profile, companies, campaigns, queueItems, replies, gmail, analytics, refreshAll } = useApp()

  const firstName = profile.fullName.split(' ')[0] || profile.fullName

  const metrics = useMemo(() => {
    const validContacts = companies.filter((c) => isValidEmail(c.email)).length
    const acceptedCount = queueItems.filter((q) => q.status === 'Accepted by Gmail').length
    const totalReplies = replies.length
    const responseRate =
      acceptedCount > 0 ? Math.round((totalReplies / acceptedCount) * 100) : 0
    return { validContacts, acceptedCount, totalReplies, responseRate }
  }, [companies, queueItems, replies])

  const recentActivity = useMemo(
    () =>
      [...queueItems]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 5),
    [queueItems],
  )

  const quotaPct = Math.round((gmail.dailyQuotaUsed / Math.max(1, gmail.dailyQuotaLimit)) * 100)

  const quickActions = [
    {
      label: 'Import Companies',
      description: 'Upload a CSV with HR contacts',
      icon: Upload,
      onClick: () => navigate('/companies?import=1'),
    },
    {
      label: 'Create Email Template',
      description: 'Write with dynamic variables',
      icon: Mail,
      onClick: () => navigate('/templates'),
    },
    {
      label: 'Upload Resume',
      description: 'Add a PDF attachment version',
      icon: FileText,
      onClick: () => navigate('/resumes'),
    },
    {
      label: 'Start Campaign',
      description: 'Build & approve outreach',
      icon: Rocket,
      onClick: () => navigate('/campaigns/new'),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Good morning, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your job applications from one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('/companies?import=1')}>
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </Button>
          <Button size="sm" onClick={() => navigate('/campaigns/new')}>
            <Plus className="h-4 w-4" />
            Create Campaign
          </Button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Companies"
          value={companies.length}
          description={`${companies.filter((c) => c.status === 'Not Applied').length} awaiting outreach`}
          icon={Building2}
          trend={{ value: '+4 this week', positive: true }}
          onClick={() => navigate('/companies')}
        />
        <StatCard
          label="Valid Contacts"
          value={metrics.validContacts}
          description="Verified email syntax ready for queue"
          icon={CheckCircle2}
          trend={{
            value: `${Math.round((metrics.validContacts / Math.max(1, companies.length)) * 100)}% valid`,
            positive: true,
          }}
          onClick={() => navigate('/companies')}
        />
        <StatCard
          label="Emails Sent"
          value={metrics.acceptedCount}
          description="Accepted by Gmail API across campaigns"
          icon={Send}
          trend={{ value: '+12% vs last wk', positive: true }}
          onClick={() => navigate('/queue')}
        />
        <StatCard
          label="Replies Received"
          value={metrics.totalReplies}
          description={`${metrics.responseRate}% reply rate on accepted emails`}
          icon={Inbox}
          trend={{ value: `${replies.filter((r) => r.unread).length} unread`, neutral: true }}
          onClick={() => navigate('/replies')}
        />
      </div>

      {/* Main grid: chart + right widgets */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Performance Chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <div>
              <CardTitle>Campaign Performance</CardTitle>
              <CardDescription>
                Daily emails accepted by Gmail vs. replies received (last 14 days)
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/analytics')}>
              View analytics
            </Button>
          </CardHeader>
          <CardContent>
            <div className="h-[260px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.dailyActivity}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="acceptedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="repliedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#16A34A" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--foreground)',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="accepted"
                    name="Accepted by Gmail"
                    stroke="#4F46E5"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#acceptedFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="replied"
                    name="Replies Received"
                    stroke="#16A34A"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#repliedFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-primary" /> Accepted by Gmail
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-success" /> Replies received
              </span>
              <span className="ml-auto text-[11px]">
                No open-tracking pixels used — counts reflect verified Gmail events only.
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Right column: Gmail widget + Quick actions */}
        <div className="space-y-5">
          {/* Gmail Account Widget */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Gmail Connection
                </CardTitle>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    gmail.connected
                      ? 'bg-success-soft text-success'
                      : 'bg-warning-soft text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      gmail.connected ? 'bg-success' : 'bg-warning'
                    }`}
                  />
                  {gmail.connected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
              <CardDescription>{gmail.email}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Today&apos;s sending quota</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {gmail.dailyQuotaUsed} / {gmail.dailyQuotaLimit}
                  </span>
                </div>
                <Progress value={quotaPct} />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Last synced {formatRelativeDate(gmail.lastSyncAt)}</span>
                <button
                  type="button"
                  onClick={() => {
                    void refreshAll()
                    toast.success('Refreshed Gmail connection status.')
                  }}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  Sync
                </button>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => navigate('/settings?tab=gmail')}
              >
                Manage Connection
              </Button>
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {quickActions.map((action) => {
                const Icon = action.icon
                return (
                  <button
                    key={action.label}
                    type="button"
                    onClick={action.onClick}
                    className="flex w-full items-center gap-3 rounded-md border border-transparent px-2.5 py-2 text-left transition-colors hover:border-border hover:bg-surface-hover"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-muted text-foreground">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">{action.label}</p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {action.description}
                      </p>
                    </div>
                  </button>
                )
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Bottom row: Recent campaigns + Recent sending activity */}
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle>Recent Campaigns</CardTitle>
              <CardDescription>Track approval status and Gmail queue progress</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/campaigns')}>
              View all
            </Button>
          </CardHeader>
          <div className="overflow-x-auto border-t border-border">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-muted/50">
                  <th className="px-5 py-2.5 font-medium text-muted-foreground">Campaign</th>
                  <th className="px-4 py-2.5 font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-2.5 font-medium text-muted-foreground">Recipients</th>
                  <th className="px-4 py-2.5 font-medium text-muted-foreground">Accepted</th>
                  <th className="px-5 py-2.5 font-medium text-muted-foreground text-right">
                    Replies
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {campaigns.map((camp) => (
                  <tr
                    key={camp.id}
                    onClick={() => navigate('/campaigns')}
                    className="cursor-pointer transition-colors hover:bg-surface-hover/50"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-foreground">{camp.name}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {camp.dailyBudget}/day budget
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={camp.status} />
                    </td>
                    <td className="px-4 py-3 text-foreground tabular-nums">{camp.stats.total}</td>
                    <td className="px-4 py-3 text-foreground tabular-nums">
                      {camp.stats.accepted}
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-success tabular-nums">
                      {camp.stats.replied}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-muted-foreground" />
                Recent Sending Activity
              </CardTitle>
              <CardDescription>Latest Gmail queue events</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/queue')}>
              Queue
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentActivity.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">
                    {item.companyName}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {item.recipientEmail}
                  </p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {formatRelativeDate(item.timestamp)}
                  </p>
                </div>
                <StatusBadge status={item.status} className="shrink-0" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
