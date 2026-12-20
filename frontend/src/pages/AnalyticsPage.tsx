import { useMemo } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  Info,
  Percent,
  Send,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { StatCard } from '@/components/StatCard'
import { useApp } from '@/context/AppContext'
import { DAILY_METRICS_DATA, MONTHLY_TRENDS_DATA } from '@/data/mockData'

export function AnalyticsPage() {
  const { companies, campaigns, queueItems, replies } = useApp()

  const summary = useMemo(() => {
    const totalApps = companies.filter((c) => c.status !== 'Not Applied').length
    const accepted = queueItems.filter((q) => q.status === 'Accepted by Gmail').length
    const failed = queueItems.filter((q) => q.status === 'Failed').length
    const repliesCount = replies.length
    const responseRate = accepted > 0 ? ((repliesCount / accepted) * 100).toFixed(1) : '0.0'
    return { totalApps, accepted, failed, repliesCount, responseRate }
  }, [companies, queueItems, replies])

  const campaignComparison = useMemo(
    () =>
      campaigns.map((c) => ({
        name: c.name.length > 22 ? `${c.name.slice(0, 22)}…` : c.name,
        accepted: c.stats.accepted,
        failed: c.stats.failed,
        replied: c.stats.replied,
      })),
    [campaigns],
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Analytics</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Measure real outreach performance across campaigns without fabricated open or read tracking.
        </p>
      </div>

      {/* Honest tracking callout */}
      <div className="flex items-start gap-2.5 rounded-lg border border-accent/25 bg-accent-soft px-4 py-3 text-xs text-foreground">
        <Info className="h-4 w-4 text-accent shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong>Transparent metric definitions:</strong> Gmail&apos;s API confirms when a message is{' '}
          <strong>Accepted by Gmail</strong>, fails to send, or receives a direct reply. It does not
          guarantee inbox placement or report email opens without invasive tracking pixels.{' '}
          <strong>Delivered</strong> status is marked unknown unless explicitly bounced back via DSN.
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Total Applications"
          value={summary.totalApps}
          description="Companies moved beyond Not Applied"
          icon={Send}
        />
        <StatCard
          label="Accepted by Gmail"
          value={summary.accepted}
          description="Confirmed by Gmail API send"
          icon={CheckCircle2}
        />
        <StatCard
          label="Failed Messages"
          value={summary.failed}
          description="Rate limits or SMTP deferrals"
          icon={AlertCircle}
        />
        <StatCard
          label="Replies Received"
          value={summary.repliesCount}
          description="Verified inbound Gmail threads"
          icon={Inbox}
        />
        <StatCard
          label="Response Rate"
          value={`${summary.responseRate}%`}
          description="Replies ÷ Accepted by Gmail"
          icon={Percent}
        />
      </div>

      {/* Metric Integrity Breakdown */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted-foreground">Accepted</p>
          <p className="mt-1 text-lg font-semibold text-success tabular-nums">
            {summary.accepted} messages
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Returned a valid Gmail message ID on send.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted-foreground">Delivered (Inbox)</p>
          <p className="mt-1 text-lg font-semibold text-foreground">Not directly reported</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Standard SMTP/Gmail API does not verify final inbox placement.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted-foreground">Bounced (DSN Detected)</p>
          <p className="mt-1 text-lg font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
            0 detected
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Only explicit Mailer-Daemon bounce replies are counted.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted-foreground">Replied</p>
          <p className="mt-1 text-lg font-semibold text-primary tabular-nums">
            {summary.repliesCount} threads
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Matched by Gmail threadId to outbound ApplyFlow messages.
          </p>
        </div>
      </div>

      {/* Charts row */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Daily Sending Activity */}
        <Card>
          <CardHeader>
            <CardTitle>Daily Sending Activity</CardTitle>
            <CardDescription>
              Last 14 days — accepted sends, replies, and failures
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={DAILY_METRICS_DATA}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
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
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="accepted"
                    name="Accepted by Gmail"
                    fill="#4F46E5"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="replied"
                    name="Replies"
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar dataKey="failed" name="Failed" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Campaign Comparison */}
        <Card>
          <CardHeader>
            <CardTitle>Campaign Comparison</CardTitle>
            <CardDescription>
              Compare accepted sends, failures, and replies per campaign
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={campaignComparison}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="name"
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
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="accepted"
                    name="Accepted"
                    fill="#3B82F6"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="replied"
                    name="Replied"
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar dataKey="failed" name="Failed" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Application Trends */}
      <Card>
        <CardHeader>
          <CardTitle>Monthly Application Trends</CardTitle>
          <CardDescription>
            Historical view separating accepted sends, replies, and reported bounces
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={MONTHLY_TRENDS_DATA}
                margin={{ top: 8, right: 16, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="applications"
                  name="Total Applications"
                  stroke="#64748B"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="accepted"
                  name="Accepted by Gmail"
                  stroke="#4F46E5"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="replied"
                  name="Replies Received"
                  stroke="#16A34A"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="bouncedReported"
                  name="Bounced (DSN Reported)"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
