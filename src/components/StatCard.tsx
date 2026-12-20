import type { LucideIcon } from 'lucide-react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: string | number
  description?: string
  icon: LucideIcon
  trend?: {
    value: string
    positive?: boolean
    neutral?: boolean
  }
  onClick?: () => void
  className?: string
}

export function StatCard({
  label,
  value,
  description,
  icon: Icon,
  trend,
  onClick,
  className,
}: StatCardProps) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'w-full rounded-lg border border-border bg-surface p-5 text-left transition-colors duration-150',
        onClick && 'hover:border-border-strong hover:bg-surface-hover/40',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-muted text-muted-foreground">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {value}
        </span>
        {trend && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
              trend.neutral
                ? 'bg-surface-muted text-muted-foreground'
                : trend.positive
                  ? 'bg-success-soft text-success'
                  : 'bg-error-soft text-error',
            )}
          >
            {!trend.neutral &&
              (trend.positive ? (
                <ArrowUpRight className="h-3 w-3" />
              ) : (
                <ArrowDownRight className="h-3 w-3" />
              ))}
            {trend.value}
          </span>
        )}
      </div>
      {description && (
        <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{description}</p>
      )}
    </Tag>
  )
}
