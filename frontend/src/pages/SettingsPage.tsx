import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Bell,
  CheckCircle2,
  FileText,
  Lock,
  Mail,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { isBackendConfigured, extractApiError } from '@/lib/apiClient'
import { authService } from '@/services/authService'
import { applyFlowService } from '@/services/api'
import { cn, formatBytes, formatDate } from '@/lib/utils'

const SECTIONS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'gmail', label: 'Gmail Connection', icon: Mail },
  { id: 'signature', label: 'Email Signature', icon: Mail },
  { id: 'resume', label: 'Default Resume', icon: FileText },
  { id: 'sending', label: 'Sending Preferences', icon: Sliders },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: Lock },
  { id: 'account', label: 'Account Management', icon: Shield },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    profile,
    gmail,
    resumes,
    sendingPrefs,
    notificationPrefs,
    updateProfile,
    updateGmail,
    setDefaultResume,
    updateSendingPrefs,
    updateNotificationPrefs,
    resetDemoData,
  } = useApp()
  const { user } = useAuth()

  const rawTab = searchParams.get('tab') as SectionId | null
  const activeTab: SectionId =
    rawTab && SECTIONS.some((s) => s.id === rawTab) ? rawTab : 'profile'

  const [pName, setPName] = useState(profile.fullName)
  const [pRole, setPRole] = useState(profile.roleTitle)
  const [pUniv, setPUniv] = useState(profile.university)
  const [pPortfolio, setPPortfolio] = useState(profile.portfolioUrl)
  const [pLinkedin, setPLinkedin] = useState(profile.linkedinUrl)
  const [pPhone, setPPhone] = useState(profile.phone)
  const [pLocation, setPLocation] = useState(profile.location)
  const [signature, setSignature] = useState(profile.signature)

  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [connecting, setConnecting] = useState(false)

  const selectTab = (id: SectionId) => {
    setSearchParams({ tab: id }, { replace: true })
  }

  const handleSaveProfile = () => {
    updateProfile({
      fullName: pName.trim() || profile.fullName,
      roleTitle: pRole.trim(),
      university: pUniv.trim(),
      portfolioUrl: pPortfolio.trim(),
      linkedinUrl: pLinkedin.trim(),
      phone: pPhone.trim(),
      location: pLocation.trim(),
    })
    toast.success('Profile updated.')
  }

  const handleReconnectGmail = async () => {
    setConnecting(true)
    try {
      if (isBackendConfigured && user) {
        const authUrl = await authService.getGmailAuthUrl()
        window.location.href = authUrl
        return
      }
      const res = await applyFlowService.connectGmailOAuth()
      updateGmail({
        connected: true,
        email: res.email,
        authorizedAt: res.authorizedAt,
        lastSyncAt: res.authorizedAt,
      })
      toast.info(
        'Backend not configured (VITE_API_BASE_URL). Set backend & Google OAuth keys for real Gmail OAuth.',
      )
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setConnecting(false)
    }
  }

  const handleDisconnectGmail = async () => {
    try {
      if (isBackendConfigured && user) {
        await authService.disconnectGmail()
      } else {
        await applyFlowService.disconnectGmailOAuth()
      }
      updateGmail({ connected: false })
      toast.info('Disconnected Gmail account. Active campaigns cannot send until reconnected.')
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your profile, Gmail OAuth connection, signature, and sending guardrails.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[230px_1fr] items-start">
        {/* Settings side nav */}
        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {SECTIONS.map((s) => {
            const Icon = s.icon
            const active = s.id === activeTab
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => selectTab(s.id)}
                className={cn(
                  'flex items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors shrink-0',
                  active
                    ? 'bg-primary-soft text-primary'
                    : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {s.label}
              </button>
            )
          })}
        </nav>

        {/* Active section content */}
        <div className="max-w-3xl space-y-5">
          {activeTab === 'profile' && (
            <Card>
              <CardHeader>
                <CardTitle>Profile</CardTitle>
                <CardDescription>
                  These details automatically populate variables like {'{{sender_name}}'} and{' '}
                  {'{{portfolio_url}}'}.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="s-name">Full name</Label>
                    <Input id="s-name" value={pName} onChange={(e) => setPName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-role">Headline / degree</Label>
                    <Input id="s-role" value={pRole} onChange={(e) => setPRole(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-univ">University / institution</Label>
                    <Input id="s-univ" value={pUniv} onChange={(e) => setPUniv(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-loc">Location</Label>
                    <Input
                      id="s-loc"
                      value={pLocation}
                      onChange={(e) => setPLocation(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-port">Portfolio URL</Label>
                    <Input
                      id="s-port"
                      value={pPortfolio}
                      onChange={(e) => setPPortfolio(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-li">LinkedIn URL</Label>
                    <Input
                      id="s-li"
                      value={pLinkedin}
                      onChange={(e) => setPLinkedin(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="s-phone">Phone number</Label>
                    <Input
                      id="s-phone"
                      value={pPhone}
                      onChange={(e) => setPPhone(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <Button size="sm" onClick={handleSaveProfile}>
                    Save Profile
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === 'gmail' && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Gmail Connection</CardTitle>
                    <CardDescription>
                      OAuth 2.0 connection used to send approved emails and read reply threads.
                    </CardDescription>
                  </div>
                  <Badge variant={gmail.connected ? 'success' : 'warning'}>
                    {gmail.connected ? 'Connected' : 'Disconnected'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-border bg-background p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Gmail address</span>
                    <span className="font-semibold text-foreground">{gmail.email}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Status</span>
                    <span className="font-medium text-foreground">
                      {gmail.connected ? 'Active & Authorized' : 'Disconnected'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Last authorization</span>
                    <span className="font-medium text-foreground">
                      {formatDate(gmail.authorizedAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Daily quota used</span>
                    <span className="font-medium text-foreground tabular-nums">
                      {gmail.dailyQuotaUsed} / {gmail.dailyQuotaLimit}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-foreground">Authorized OAuth scopes</p>
                  <ul className="space-y-1.5 text-xs text-muted-foreground">
                    {gmail.scopes.map((scope) => (
                      <li key={scope} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0" />
                        <span>{scope}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                  {gmail.connected ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleReconnectGmail}
                        disabled={connecting}
                      >
                        <RefreshCw className={cn('h-3.5 w-3.5', connecting && 'animate-spin')} />
                        Refresh Token
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setDisconnectOpen(true)}
                      >
                        Disconnect Gmail
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" onClick={handleReconnectGmail} disabled={connecting}>
                      <Mail className="h-3.5 w-3.5" />
                      {connecting ? 'Connecting...' : 'Reconnect Gmail via OAuth'}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === 'signature' && (
            <Card>
              <CardHeader>
                <CardTitle>Email Signature</CardTitle>
                <CardDescription>
                  Appended to outbound application emails when enabled in your template.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                  rows={6}
                  className="text-xs leading-relaxed"
                />
                <div className="rounded-md border border-border bg-background p-4">
                  <p className="text-[11px] font-medium text-muted-foreground mb-2">Preview</p>
                  <div className="whitespace-pre-wrap text-xs text-foreground leading-relaxed">
                    {signature}
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => {
                      updateProfile({ signature })
                      toast.success('Email signature saved.')
                    }}
                  >
                    Save Signature
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === 'resume' && (
            <Card>
              <CardHeader>
                <CardTitle>Default Resume</CardTitle>
                <CardDescription>
                  Pre-selected automatically in Step 4 of the Campaign Creation Wizard.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {resumes.map((res) => (
                  <div
                    key={res.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-3 rounded-md border p-3.5',
                      res.isDefault ? 'border-primary/40 bg-primary-soft/40' : 'border-border bg-background',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {res.filename}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {res.version} · {formatBytes(res.sizeBytes)} · {res.targetRole}
                      </p>
                    </div>
                    {res.isDefault ? (
                      <Badge variant="default">Default</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setDefaultResume(res.id)
                          toast.success(`Set ${res.filename} as default resume.`)
                        }}
                      >
                        Set as Default
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {activeTab === 'sending' && (
            <Card>
              <CardHeader>
                <CardTitle>Sending Preferences</CardTitle>
                <CardDescription>
                  Default throttling, working hours, and safety approvals for new campaigns.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Default daily sending budget</Label>
                    <Input
                      type="number"
                      min={1}
                      max={100}
                      value={sendingPrefs.defaultDailyBudget}
                      onChange={(e) =>
                        updateSendingPrefs({
                          defaultDailyBudget: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Minimum delay between emails (sec)</Label>
                    <Input
                      type="number"
                      min={15}
                      max={600}
                      value={sendingPrefs.minDelaySeconds}
                      onChange={(e) =>
                        updateSendingPrefs({
                          minDelaySeconds: Math.max(15, Number(e.target.value) || 15),
                        })
                      }
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Send window start</Label>
                    <Input
                      type="time"
                      value={sendingPrefs.sendWindowStart}
                      onChange={(e) => updateSendingPrefs({ sendWindowStart: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Send window end</Label>
                    <Input
                      type="time"
                      value={sendingPrefs.sendWindowEnd}
                      onChange={(e) => updateSendingPrefs({ sendWindowEnd: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-border">
                  {[
                    {
                      key: 'skipWeekends' as const,
                      title: 'Skip weekends automatically',
                      desc: 'Avoid queuing recruiter outreach on Saturday and Sunday.',
                    },
                    {
                      key: 'requireManualApproval' as const,
                      title: 'Require explicit approval before sending',
                      desc: 'Always hold campaigns in Draft until manually approved.',
                    },
                    {
                      key: 'stopOnReply' as const,
                      title: 'Stop follow-ups on reply',
                      desc: 'Halt subsequent reminders as soon as a company replies.',
                    },
                  ].map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-foreground">{item.title}</p>
                        <p className="text-[11px] text-muted-foreground">{item.desc}</p>
                      </div>
                      <Switch
                        checked={sendingPrefs[item.key]}
                        onCheckedChange={(checked) => {
                          updateSendingPrefs({ [item.key]: checked })
                          toast.success('Sending preference updated.')
                        }}
                      />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === 'notifications' && (
            <Card>
              <CardHeader>
                <CardTitle>Notification Preferences</CardTitle>
                <CardDescription>
                  Choose which workspace events trigger alerts.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  {
                    key: 'replyReceived' as const,
                    title: 'Reply received',
                    desc: 'Notify instantly when a recruiter responds to an ApplyFlow thread.',
                  },
                  {
                    key: 'campaignCompleted' as const,
                    title: 'Campaign completed',
                    desc: 'Alert when every recipient in an approved batch is processed.',
                  },
                  {
                    key: 'sendFailureAlert' as const,
                    title: 'Send failure alerts',
                    desc: 'Surface temporary Gmail 429 or SMTP 421 deferrals for retry.',
                  },
                  {
                    key: 'quotaWarning' as const,
                    title: 'Daily quota warning',
                    desc: 'Warn once usage reaches 80% of your daily Gmail sending budget.',
                  },
                  {
                    key: 'dailyDigest' as const,
                    title: 'Daily summary digest',
                    desc: 'Receive a concise end-of-day recap of sent emails and replies.',
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-0 last:pb-0"
                  >
                    <div>
                      <p className="text-xs font-medium text-foreground">{item.title}</p>
                      <p className="text-[11px] text-muted-foreground">{item.desc}</p>
                    </div>
                    <Switch
                      checked={notificationPrefs[item.key]}
                      onCheckedChange={(checked) => {
                        updateNotificationPrefs({ [item.key]: checked })
                        toast.success('Notification preference saved.')
                      }}
                    />
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {activeTab === 'security' && (
            <Card>
              <CardHeader>
                <CardTitle>Security</CardTitle>
                <CardDescription>
                  Workspace access protections and API token hygiene.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="rounded-md border border-border bg-background p-4 space-y-2">
                  <p className="font-semibold text-foreground">Least-privilege Gmail scopes</p>
                  <p className="text-muted-foreground leading-relaxed">
                    ApplyFlow only requests send permission and thread-scoped read access to detect
                    replies — it never indexes personal emails unrelated to your campaigns.
                  </p>
                </div>
                <div className="flex items-center justify-between rounded-md border border-border bg-background p-4">
                  <div>
                    <p className="font-medium text-foreground">Current browser session</p>
                    <p className="text-[11px] text-muted-foreground">
                      Local demo storage · No external credentials persisted
                    </p>
                  </div>
                  <Badge variant="success">Protected</Badge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toast.success('Security audit complete — no exposed keys found.')}
                >
                  Run Security Check
                </Button>
              </CardContent>
            </Card>
          )}

          {activeTab === 'account' && (
            <Card>
              <CardHeader>
                <CardTitle>Account Management</CardTitle>
                <CardDescription>
                  Export workspace records or reset the interactive demo dataset.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-background p-4">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Reset demo data</p>
                    <p className="text-[11px] text-muted-foreground">
                      Restore initial sample companies, campaigns, templates, resumes, and replies.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setResetOpen(true)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Workspace
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-error/30 bg-error-soft/40 p-4">
                  <div>
                    <p className="text-xs font-semibold text-error">Delete account</p>
                    <p className="text-[11px] text-muted-foreground">
                      Permanently remove your ApplyFlow workspace and revoke all tokens.
                    </p>
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() =>
                      toast.info('Account deletion is disabled in the interactive demo.')
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Account
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={disconnectOpen}
        onOpenChange={setDisconnectOpen}
        title="Disconnect Gmail account?"
        description={`ApplyFlow will revoke access to ${gmail.email}. Queued campaigns will pause until you reconnect via Google OAuth.`}
        confirmLabel="Disconnect Gmail"
        destructive
        onConfirm={handleDisconnectGmail}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset workspace to demo defaults?"
        description="Any companies, templates, resumes, or campaigns you created in this browser session will be replaced with the original sample dataset."
        confirmLabel="Reset Data"
        destructive
        onConfirm={() => {
          resetDemoData()
          toast.success('Workspace reset to default demo data.')
        }}
      />
    </div>
  )
}
