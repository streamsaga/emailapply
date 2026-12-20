import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

export interface ColumnDef<T> {
  id: string
  header: ReactNode
  sortable?: boolean
  className?: string
  cell: (row: T) => ReactNode
}

export interface DataTableProps<T extends { id: string }> {
  data: T[]
  columns: ColumnDef<T>[]
  selectable?: boolean
  selectedIds?: string[]
  onToggleRow?: (id: string) => void
  onToggleAll?: () => void
  sortColumn?: string
  sortDirection?: 'asc' | 'desc'
  onSort?: (columnId: string) => void
  emptyState?: ReactNode
  className?: string
  onRowClick?: (row: T) => void
}

export function DataTable<T extends { id: string }>({
  data,
  columns,
  selectable = false,
  selectedIds = [],
  onToggleRow,
  onToggleAll,
  sortColumn,
  sortDirection = 'asc',
  onSort,
  emptyState,
  className,
  onRowClick,
}: DataTableProps<T>) {
  const allSelected = data.length > 0 && data.every((row) => selectedIds.includes(row.id))
  const someSelected = data.some((row) => selectedIds.includes(row.id)) && !allSelected

  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>
  }

  return (
    <div className={cn('rounded-lg border border-border bg-surface overflow-hidden', className)}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-muted/60">
              {selectable && (
                <th className="w-10 px-4 py-2.5">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                    onCheckedChange={() => onToggleAll?.()}
                    aria-label="Select all rows"
                  />
                </th>
              )}
              {columns.map((col) => (
                <th
                  key={col.id}
                  className={cn(
                    'whitespace-nowrap px-4 py-2.5 text-xs font-medium text-muted-foreground',
                    col.className,
                  )}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.id)}
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                    >
                      {col.header}
                      {sortColumn === col.id ? (
                        sortDirection === 'asc' ? (
                          <ArrowUp className="h-3 w-3 text-primary" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-primary" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-50" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((row) => {
              const selected = selectedIds.includes(row.id)
              return (
                <tr
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    'transition-colors hover:bg-surface-hover/50',
                    selected && 'bg-primary-soft/50 hover:bg-primary-soft/70',
                    onRowClick && 'cursor-pointer',
                  )}
                >
                  {selectable && (
                    <td
                      className="w-10 px-4 py-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={selected}
                        onCheckedChange={() => onToggleRow?.(row.id)}
                        aria-label={`Select row ${row.id}`}
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td
                      key={col.id}
                      className={cn('px-4 py-3 align-middle text-sm', col.className)}
                    >
                      {col.cell(row)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
