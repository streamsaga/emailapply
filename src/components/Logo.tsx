import { cn } from '@/lib/utils'

interface LogoProps {
  collapsed?: boolean
  className?: string
  showTagline?: boolean
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-7 w-7 shrink-0', className)}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" fill="#4F46E5" />
      <path
        d="M6.5 11C6.5 10.1716 7.17157 9.5 8 9.5H19.5C20.3284 9.5 21 10.1716 21 11V21C21 21.8284 20.3284 22.5 19.5 22.5H8C7.17157 22.5 6.5 21.8284 6.5 21V11Z"
        stroke="white"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M7.2 10.6L13.75 16.2L20.3 10.6"
        stroke="white"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.2 16H26.4M26.4 16L23.5 12.9M26.4 16L23.5 19.1"
        stroke="#93C5FD"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Logo({ collapsed = false, className, showTagline = false }: LogoProps) {
  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      <LogoMark />
      {!collapsed && (
        <div className="flex flex-col min-w-0 leading-none">
          <span className="text-[15px] font-semibold tracking-tight text-foreground truncate">
            ApplyFlow
          </span>
          {showTagline && (
            <span className="text-[11px] text-muted-foreground mt-0.5 truncate">
              Apply Smarter. Connect Faster.
            </span>
          )}
        </div>
      )}
    </div>
  )
}
