import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  FileText,
  Inbox,
  Mail,
  Rocket,
  Search,
  Sparkles,
} from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useApp } from '@/context/AppContext'

interface CommandSearchProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const NAV_SHORTCUTS = [
  { label: 'Overview', path: '/', hint: 'Dashboard' },
  { label: 'Companies', path: '/companies', hint: 'Manage CRM & CSV import' },
  { label: 'Email Templates', path: '/templates', hint: 'Edit templates & variables' },
  { label: 'Resume Manager', path: '/resumes', hint: 'Manage PDF attachments' },
  { label: 'Campaigns', path: '/campaigns', hint: 'View & approve campaigns' },
  { label: 'Create Campaign', path: '/campaigns/new', hint: '6-step campaign wizard' },
  { label: 'Sending Queue', path: '/queue', hint: 'Monitor live dispatches' },
  { label: 'Replies', path: '/replies', hint: 'Gmail response threads' },
  { label: 'Analytics', path: '/analytics', hint: 'Trends & response metrics' },
  { label: 'Settings', path: '/settings', hint: 'Profile & Gmail OAuth' },
]

export function CommandSearch({ open, onOpenChange }: CommandSearchProps) {
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const { companies, templates, campaigns, replies } = useApp()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  const q = query.trim().toLowerCase()

  const results = useMemo(() => {
    const pages = NAV_SHORTCUTS.filter(
      (p) => !q || p.label.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q),
    ).slice(0, q ? 4 : 5)

    const matchedCompanies = q
      ? companies
          .filter(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              c.hrName.toLowerCase().includes(q) ||
              c.position.toLowerCase().includes(q) ||
              c.email.toLowerCase().includes(q),
          )
          .slice(0, 4)
      : []

    const matchedTemplates = q
      ? templates
          .filter(
            (t) =>
              t.name.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q),
          )
          .slice(0, 3)
      : []

    const matchedCampaigns = q
      ? campaigns.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 3)
      : []

    const matchedReplies = q
      ? replies
          .filter(
            (r) =>
              r.companyName.toLowerCase().includes(q) ||
              r.subject.toLowerCase().includes(q) ||
              r.contactName.toLowerCase().includes(q),
          )
          .slice(0, 3)
      : []

    return { pages, matchedCompanies, matchedTemplates, matchedCampaigns, matchedReplies }
  }, [q, companies, templates, campaigns, replies])

  const go = (path: string) => {
    navigate(path)
    onOpenChange(false)
  }

  const hasAny =
    results.pages.length > 0 ||
    results.matchedCompanies.length > 0 ||
    results.matchedTemplates.length > 0 ||
    results.matchedCampaigns.length > 0 ||
    results.matchedReplies.length > 0

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery('')
        onOpenChange(next)
      }}
    >
      <DialogContent hideClose className="max-w-xl p-0 gap-0 overflow-hidden">
        <DialogTitle className="sr-only">Global Search</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search companies, templates, campaigns, replies..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {!hasAny && (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No matches found for &ldquo;{query}&rdquo;.
            </div>
          )}

          {results.matchedCompanies.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                Companies
              </p>
              {results.matchedCompanies.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => go('/companies')}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface-hover transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">{c.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {c.hrName} · {c.position}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0 ml-2">{c.status}</span>
                </button>
              ))}
            </div>
          )}

          {results.matchedCampaigns.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                Campaigns
              </p>
              {results.matchedCampaigns.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => go('/campaigns')}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface-hover transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Rocket className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="font-medium text-foreground truncate">{c.name}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{c.status}</span>
                </button>
              ))}
            </div>
          )}

          {results.matchedTemplates.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                Email Templates
              </p>
              {results.matchedTemplates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => go('/templates')}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface-hover transition-colors"
                >
                  <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{t.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{t.subject}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {results.matchedReplies.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                Replies
              </p>
              {results.matchedReplies.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => go('/replies')}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface-hover transition-colors"
                >
                  <Inbox className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{r.companyName}</p>
                    <p className="text-xs text-muted-foreground truncate">{r.subject}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {results.pages.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                Navigation
              </p>
              {results.pages.map((p) => (
                <button
                  key={p.path}
                  type="button"
                  onClick={() => go(p.path)}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface-hover transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    {p.path === '/campaigns/new' ? (
                      <Sparkles className="h-4 w-4 text-primary shrink-0" />
                    ) : (
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                    <span className="font-medium text-foreground">{p.label}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{p.hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
