import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  Building2,
  FileText,
  Inbox,
  LayoutDashboard,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Settings,
  X,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useApp } from '@/context/AppContext'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/companies', label: 'Companies', icon: Building2 },
  { to: '/templates', label: 'Email Templates', icon: Mail },
  { to: '/resumes', label: 'Resume Manager', icon: FileText },
  { to: '/campaigns', label: 'Campaigns', icon: Rocket },
  { to: '/queue', label: 'Sending Queue', icon: Activity },
  { to: '/replies', label: 'Replies', icon: Inbox },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { profile, gmail, unreadRepliesCount, queueItems } = useApp()
  const location = useLocation()
  const navigate = useNavigate()

  const activeQueueCount = queueItems.filter(
    (q) => q.status === 'Queued' || q.status === 'Sending',
  ).length

  const renderNavContent = (isMobile = false) => {
    const isCollapsed = !isMobile && collapsed
    return (
      <div className="flex h-full flex-col bg-sidebar border-r border-sidebar-border">
        {/* Top brand bar */}
        <div
          className={cn(
            'flex h-14 items-center border-b border-sidebar-border shrink-0',
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4',
          )}
        >
          <button
            type="button"
            onClick={() => {
              navigate('/')
              if (isMobile) onCloseMobile()
            }}
            className="focus:outline-none rounded-md"
            aria-label="Go to ApplyFlow Overview"
          >
            <Logo collapsed={isCollapsed} />
          </button>
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          ) : !isCollapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="rounded-md p-1 text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5" aria-label="Primary">
          {isCollapsed && (
            <div className="mb-2 flex justify-center">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onToggleCollapse}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                    aria-label="Expand sidebar"
                  >
                    <PanelLeftOpen className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">Expand sidebar</TooltipContent>
              </Tooltip>
            </div>
          )}

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = item.end
              ? location.pathname === '/'
              : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)

            const badgeCount =
              item.to === '/replies'
                ? unreadRepliesCount
                : item.to === '/queue'
                  ? activeQueueCount
                  : 0

            const linkEl = (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => isMobile && onCloseMobile()}
                className={cn(
                  'group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors duration-150',
                  isCollapsed && 'justify-center px-0 h-9 w-9 mx-auto',
                  isActive
                    ? 'bg-primary-soft text-primary'
                    : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
                )}
              >
                {isActive && !isCollapsed && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-primary"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0',
                    isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                />
                {!isCollapsed && (
                  <>
                    <span className="truncate flex-1">{item.label}</span>
                    {badgeCount > 0 && (
                      <span
                        className={cn(
                          'inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium tabular-nums',
                          isActive
                            ? 'bg-primary/15 text-primary'
                            : 'bg-surface-muted text-muted-foreground',
                        )}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </>
                )}
                {isCollapsed && badgeCount > 0 && (
                  <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary" />
                )}
              </NavLink>
            )

            if (isCollapsed) {
              return (
                <Tooltip key={item.to}>
                  <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                  <TooltipContent side="right">
                    <div className="flex items-center gap-2">
                      <span>{item.label}</span>
                      {badgeCount > 0 && (
                        <span className="rounded bg-primary-soft px-1 text-[10px] text-primary tabular-nums">
                          {badgeCount}
                        </span>
                      )}
                    </div>
                  </TooltipContent>
                </Tooltip>
              )
            }

            return linkEl
          })}
        </nav>

        {/* Bottom Gmail status + user profile */}
        <div className="border-t border-sidebar-border p-2.5 space-y-2 shrink-0">
          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => navigate('/settings?tab=gmail')}
                  className="mx-auto flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface hover:bg-surface-hover transition-colors"
                  aria-label="Gmail connection status"
                >
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      gmail.connected ? 'bg-success' : 'bg-warning',
                    )}
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {gmail.connected ? `Gmail connected (${gmail.email})` : 'Gmail disconnected'}
              </TooltipContent>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={() => {
                navigate('/settings?tab=gmail')
                if (isMobile) onCloseMobile()
              }}
              className="flex w-full items-center gap-2.5 rounded-md border border-border bg-surface px-2.5 py-2 text-left hover:bg-surface-hover transition-colors"
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full shrink-0',
                  gmail.connected ? 'bg-success' : 'bg-warning',
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-foreground truncate">
                  {gmail.connected ? 'Gmail Connected' : 'Gmail Disconnected'}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {gmail.connected ? gmail.email : 'Reconnect in Settings'}
                </p>
              </div>
            </button>
          )}

          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => navigate('/settings')}
                  className="mx-auto flex h-9 w-9 items-center justify-center rounded-md bg-primary-soft text-xs font-semibold text-primary hover:opacity-90 transition-opacity"
                  aria-label={profile.fullName}
                >
                  {profile.avatarInitials}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                <p className="font-medium">{profile.fullName}</p>
                <p className="text-[11px] text-muted-foreground">{profile.email}</p>
              </TooltipContent>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={() => {
                navigate('/settings')
                if (isMobile) onCloseMobile()
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-surface-hover transition-colors"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-xs font-semibold text-primary">
                {profile.avatarInitials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground truncate">
                  {profile.fullName}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {profile.university}
                </p>
              </div>
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={cn(
          'hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col transition-[width] duration-200 ease-out',
          collapsed ? 'lg:w-[68px]' : 'lg:w-[240px]',
        )}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[260px] shadow-xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  )
}
