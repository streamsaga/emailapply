import { Fragment } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTheme } from '@/context/ThemeContext'
import { useAuth } from '@/context/AuthContext'
import { useApp } from '@/context/AppContext'
import { cn, formatRelativeDate } from '@/lib/utils'

const ROUTE_LABELS: Record<string, string> = {
  '': 'Overview',
  companies: 'Companies',
  templates: 'Email Templates',
  resumes: 'Resume Manager',
  campaigns: 'Campaigns',
  new: 'New Campaign',
  queue: 'Sending Queue',
  replies: 'Replies',
  analytics: 'Analytics',
  settings: 'Settings',
}

interface HeaderProps {
  onOpenMobileMenu: () => void
  onOpenSearch: () => void
}

export function Header({ onOpenMobileMenu, onOpenSearch }: HeaderProps) {
  const { theme, toggleTheme } = useTheme()
  const { signOut, authEnabled, user } = useAuth()
  const {
    profile,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp()
  const location = useLocation()
  const navigate = useNavigate()

  const segments = location.pathname.split('/').filter(Boolean)
  const breadcrumbs =
    segments.length === 0
      ? [{ label: 'Overview', to: '/' }]
      : [
          { label: 'ApplyFlow', to: '/' },
          ...segments.map((seg, i) => ({
            label: ROUTE_LABELS[seg] ?? seg,
            to: '/' + segments.slice(0, i + 1).join('/'),
          })),
        ]

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/80 sm:px-6">
      {/* Left: mobile menu + breadcrumbs */}
      <div className="flex items-center gap-2.5 min-w-0">
        <Button
          variant="ghost"
          size="icon-sm"
          className="lg:hidden shrink-0"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </Button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1
            return (
              <Fragment key={crumb.to}>
                {idx > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
                )}
                {isLast ? (
                  <span className="font-medium text-foreground truncate">{crumb.label}</span>
                ) : (
                  <Link
                    to={crumb.to}
                    className="hidden sm:inline text-muted-foreground hover:text-foreground transition-colors truncate"
                  >
                    {crumb.label}
                  </Link>
                )}
              </Fragment>
            )
          })}
        </nav>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Global search trigger */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="hidden md:flex h-8 w-56 lg:w-64 items-center justify-between rounded-md border border-border bg-background px-2.5 text-xs text-muted-foreground hover:border-border-strong hover:text-foreground transition-colors"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            Search workspace...
          </span>
          <kbd className="rounded border border-border bg-surface px-1 py-0.5 text-[10px] font-medium text-muted-foreground">
            Ctrl K
          </kbd>
        </button>

        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          onClick={onOpenSearch}
          aria-label="Search workspace"
        >
          <Search className="h-4 w-4" />
        </Button>

        {/* Notifications */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4 text-muted-foreground" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-surface" />
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" align="end">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <span className="text-xs font-semibold text-foreground">Notifications</span>
              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-border">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No notifications yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      markNotificationRead(n.id)
                      if (n.route) navigate(n.route)
                    }}
                    className={cn(
                      'flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-surface-hover',
                      !n.read && 'bg-primary-soft/30',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                        n.read
                          ? 'bg-transparent'
                          : n.type === 'error'
                            ? 'bg-error'
                            : n.type === 'reply'
                              ? 'bg-success'
                              : 'bg-primary',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-foreground">{n.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground leading-relaxed">
                        {n.description}
                      </p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {formatRelativeDate(n.timestamp)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </PopoverContent>
        </Popover>

        {/* Theme switcher */}
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        >
          {theme === 'light' ? (
            <Moon className="h-4 w-4 text-muted-foreground" />
          ) : (
            <Sun className="h-4 w-4 text-muted-foreground" />
          )}
        </Button>

        {/* Help popover */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Help and resources">
              <HelpCircle className="h-4 w-4 text-muted-foreground" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 space-y-2.5" align="end">
            <div>
              <p className="text-xs font-semibold text-foreground">ApplyFlow Help</p>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Emails are dispatched through your connected Gmail account only after you explicitly approve a campaign.
              </p>
            </div>
            <div className="space-y-1 border-t border-border pt-2 text-xs">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Quick search</span>
                <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px]">
                  Ctrl + K
                </kbd>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Tracking policy</span>
                <span className="text-foreground font-medium">No fake open pixels</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Environment</span>
                <span className="text-foreground font-medium">Interactive Demo</span>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => navigate('/settings?tab=gmail')}
            >
              Inspect Gmail OAuth Status
            </Button>
          </PopoverContent>
        </Popover>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-md bg-primary text-xs font-semibold text-white hover:bg-primary-hover transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
              aria-label="User menu"
            >
              {profile.avatarInitials}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-medium text-foreground">{profile.fullName}</p>
              <p className="text-xs text-muted-foreground truncate">{profile.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/settings?tab=profile')}>
              <User className="h-4 w-4 text-muted-foreground" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate('/settings?tab=sending')}>
              <Settings className="h-4 w-4 text-muted-foreground" />
              Preferences
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={async () => {
                if (authEnabled && user) {
                  await signOut()
                  toast.success('Signed out.')
                  navigate('/login')
                } else {
                  toast.info('Configure Supabase auth in .env to enable user sessions.')
                }
              }}
            >
              <LogOut className="h-4 w-4 text-muted-foreground" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
