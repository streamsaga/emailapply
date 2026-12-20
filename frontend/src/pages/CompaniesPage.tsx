import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Building2,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DataTable, type ColumnDef } from '@/components/DataTable'
import { StatusBadge } from '@/components/StatusBadge'
import { ImportDialog } from '@/components/ImportDialog'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { TableSkeleton } from '@/components/LoadingSkeleton'
import { useApp } from '@/context/AppContext'
import { isBackendConfigured, extractApiError } from '@/lib/apiClient'
import { companyService } from '@/services/companyService'
import { formatDate, isValidEmail } from '@/lib/utils'
import type { ApplicationStatus, Company, JobType } from '@/types'

const ALL_STATUSES: ApplicationStatus[] = [
  'Not Applied',
  'Queued',
  'Sent',
  'Replied',
  'Rejected',
  'Failed',
]

export function CompaniesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    companies,
    addCompany,
    addCompaniesBulk,
    updateCompany,
    deleteCompanies,
    bulkUpdateCompanyStatus,
  } = useApp()

  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [typeFilter, setTypeFilter] = useState<string>('ALL')
  const [sortColumn, setSortColumn] = useState<string>('dateAdded')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const [importOpen, setImportOpen] = useState(() => searchParams.get('import') === '1')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Company | null>(null)
  const [deleteTargetIds, setDeleteTargetIds] = useState<string[]>([])

  // Form state
  const [fName, setFName] = useState('')
  const [fHrName, setFHrName] = useState('')
  const [fEmail, setFEmail] = useState('')
  const [fPosition, setFPosition] = useState('')
  const [fJobType, setFJobType] = useState<JobType>('Full-time')
  const [fStatus, setFStatus] = useState<ApplicationStatus>('Not Applied')
  const [fLocation, setFLocation] = useState('')
  const [fNotes, setFNotes] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 260)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (searchParams.get('import') === '1') {
      const next = new URLSearchParams(searchParams)
      next.delete('import')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const openAddModal = () => {
    setEditing(null)
    setFName('')
    setFHrName('')
    setFEmail('')
    setFPosition('')
    setFJobType('Full-time')
    setFStatus('Not Applied')
    setFLocation('')
    setFNotes('')
    setFormOpen(true)
  }

  const openEditModal = (c: Company) => {
    setEditing(c)
    setFName(c.name)
    setFHrName(c.hrName)
    setFEmail(c.email)
    setFPosition(c.position)
    setFJobType(c.jobType)
    setFStatus(c.status)
    setFLocation(c.location ?? '')
    setFNotes(c.notes ?? '')
    setFormOpen(true)
  }

  const handleSaveCompany = () => {
    if (!fName.trim() || !fPosition.trim()) {
      toast.error('Company name and job position are required.')
      return
    }
    if (!isValidEmail(fEmail)) {
      toast.error('Please enter a valid HR email address.')
      return
    }

    if (editing) {
      updateCompany(editing.id, {
        name: fName.trim(),
        hrName: fHrName.trim() || 'Hiring Team',
        email: fEmail.trim(),
        position: fPosition.trim(),
        jobType: fJobType,
        status: fStatus,
        location: fLocation.trim() || undefined,
        notes: fNotes.trim() || undefined,
      })
      toast.success(`Updated ${fName.trim()}.`)
    } else {
      addCompany({
        name: fName.trim(),
        hrName: fHrName.trim() || 'Hiring Team',
        email: fEmail.trim(),
        position: fPosition.trim(),
        jobType: fJobType,
        status: fStatus,
        location: fLocation.trim() || undefined,
        notes: fNotes.trim() || undefined,
      })
      toast.success(`Added ${fName.trim()} to Companies.`)
    }
    setFormOpen(false)
  }

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = companies.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false
      if (typeFilter !== 'ALL' && c.jobType !== typeFilter) return false
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.hrName.toLowerCase().includes(q) &&
        !c.email.toLowerCase().includes(q) &&
        !c.position.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })

    const sorted = [...list].sort((a, b) => {
      let comp = 0
      if (sortColumn === 'name') comp = a.name.localeCompare(b.name)
      else if (sortColumn === 'hrName') comp = a.hrName.localeCompare(b.hrName)
      else if (sortColumn === 'position') comp = a.position.localeCompare(b.position)
      else if (sortColumn === 'status') comp = a.status.localeCompare(b.status)
      else comp = a.dateAdded.localeCompare(b.dateAdded)
      return sortDirection === 'asc' ? comp : -comp
    })
    return sorted
  }, [companies, search, statusFilter, typeFilter, sortColumn, sortDirection])

  const handleSort = (col: string) => {
    if (sortColumn === col) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortColumn(col)
      setSortDirection('asc')
    }
  }

  const toggleRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const toggleAll = () => {
    const visibleIds = filteredAndSorted.map((c) => c.id)
    const allSelected = visibleIds.every((id) => selectedIds.includes(id))
    setSelectedIds(allSelected ? [] : visibleIds)
  }

  const columns: ColumnDef<Company>[] = [
    {
      id: 'name',
      header: 'Company Name',
      sortable: true,
      cell: (row) => (
        <div className="min-w-[140px]">
          <p className="font-medium text-foreground">{row.name}</p>
          {row.location && (
            <p className="text-[11px] text-muted-foreground">{row.location}</p>
          )}
        </div>
      ),
    },
    {
      id: 'hrName',
      header: 'HR Contact',
      sortable: true,
      cell: (row) => <span className="text-foreground whitespace-nowrap">{row.hrName}</span>,
    },
    {
      id: 'email',
      header: 'Email Address',
      cell: (row) => (
        <span className="text-muted-foreground text-xs whitespace-nowrap">{row.email}</span>
      ),
    },
    {
      id: 'position',
      header: 'Job Position',
      sortable: true,
      cell: (row) => (
        <div className="min-w-[150px]">
          <p className="text-foreground">{row.position}</p>
          <p className="text-[11px] text-muted-foreground">{row.jobType}</p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Application Status',
      sortable: true,
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      id: 'dateAdded',
      header: 'Date Added',
      sortable: true,
      cell: (row) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
          {formatDate(row.dateAdded)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-12 text-right',
      cell: (row) => (
        <div onClick={(e) => e.stopPropagation()} className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.name}`}>
                <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => openEditModal(row)}>
                <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                Edit details
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  updateCompany(row.id, { status: 'Not Applied' })
                  toast.success(`Reset ${row.name} to Not Applied.`)
                }}
              >
                Mark as Not Applied
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-error focus:text-error"
                onClick={() => setDeleteTargetIds([row.id])}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete company
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Companies</h1>
            <span className="rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {companies.length}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage target companies, recruiter contacts, and application statuses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                let blob: Blob
                if (isBackendConfigured) {
                  blob = await companyService.exportCsv()
                } else {
                  const headers = ['company_name', 'hr_name', 'recipient_email', 'job_position', 'job_type', 'status', 'date_added']
                  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
                  const csv = [
                    headers.join(','),
                    ...companies.map((c) =>
                      [c.name, c.hrName, c.email, c.position, c.jobType, c.status, c.dateAdded].map(esc).join(','),
                    ),
                  ].join('\n')
                  blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
                }
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = 'applyflow-companies.csv'
                a.click()
                URL.revokeObjectURL(url)
                toast.success('Exported companies to CSV.')
              } catch (err) {
                toast.error(extractApiError(err))
              }
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </Button>
          <Button size="sm" onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Add Company
          </Button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, HR contact, email, role..."
            className="pl-8 h-9 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[150px] text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              {ALL_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-9 w-[140px] text-xs">
              <SelectValue placeholder="Job type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All job types</SelectItem>
              <SelectItem value="Full-time">Full-time</SelectItem>
              <SelectItem value="Graduate Role">Graduate Role</SelectItem>
              <SelectItem value="Internship">Internship</SelectItem>
              <SelectItem value="Contract">Contract</SelectItem>
            </SelectContent>
          </Select>

          {(search || statusFilter !== 'ALL' || typeFilter !== 'ALL') && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                setStatusFilter('ALL')
                setTypeFilter('ALL')
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Bulk action bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary-soft px-4 py-2.5 text-xs">
          <span className="font-medium text-primary tabular-nums">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs bg-surface"
              onClick={() => {
                bulkUpdateCompanyStatus(selectedIds, 'Queued')
                toast.success(`Marked ${selectedIds.length} companies as Queued.`)
                setSelectedIds([])
              }}
            >
              Mark Queued
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs bg-surface"
              onClick={() => {
                bulkUpdateCompanyStatus(selectedIds, 'Not Applied')
                toast.success(`Marked ${selectedIds.length} companies as Not Applied.`)
                setSelectedIds([])
              }}
            >
              Mark Not Applied
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="h-7 text-xs"
              onClick={() => setDeleteTargetIds(selectedIds)}
            >
              <Trash2 className="h-3 w-3" />
              Delete Selected
            </Button>
          </div>
        </div>
      )}

      {/* Table or skeleton */}
      {loading ? (
        <TableSkeleton rows={7} cols={7} />
      ) : (
        <DataTable
          data={filteredAndSorted}
          columns={columns}
          selectable
          selectedIds={selectedIds}
          onToggleRow={toggleRow}
          onToggleAll={toggleAll}
          sortColumn={sortColumn}
          sortDirection={sortDirection}
          onSort={handleSort}
          onRowClick={openEditModal}
          emptyState={
            <EmptyState
              icon={Building2}
              title={companies.length === 0 ? 'No companies yet' : 'No matching companies'}
              description={
                companies.length === 0
                  ? 'Add your first target company or import a spreadsheet of recruiter contacts to start a campaign.'
                  : 'Adjust your search query or filters to see matching records.'
              }
              actionLabel={companies.length === 0 ? 'Import CSV' : 'Reset filters'}
              onAction={() => {
                if (companies.length === 0) setImportOpen(true)
                else {
                  setSearch('')
                  setStatusFilter('ALL')
                  setTypeFilter('ALL')
                }
              }}
              secondaryActionLabel="Add Company"
              onSecondaryAction={openAddModal}
            />
          }
        />
      )}

      {/* Add / Edit Company Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Company' : 'Add Company'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update contact information, role, or application status.'
                : 'Enter a target company and HR contact email for personalized outreach.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3.5 py-2 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="c-name">Company name *</Label>
              <Input
                id="c-name"
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder="e.g., Cloudflare"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-hr">HR contact name</Label>
              <Input
                id="c-hr"
                value={fHrName}
                onChange={(e) => setFHrName(e.target.value)}
                placeholder="e.g., Devon Brooks"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-email">Email address *</Label>
              <Input
                id="c-email"
                type="email"
                value={fEmail}
                onChange={(e) => setFEmail(e.target.value)}
                placeholder="recruiter@company.com"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-pos">Job position *</Label>
              <Input
                id="c-pos"
                value={fPosition}
                onChange={(e) => setFPosition(e.target.value)}
                placeholder="e.g., Frontend Engineer"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Job type</Label>
              <Select value={fJobType} onValueChange={(v) => setFJobType(v as JobType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Full-time">Full-time</SelectItem>
                  <SelectItem value="Graduate Role">Graduate Role</SelectItem>
                  <SelectItem value="Internship">Internship</SelectItem>
                  <SelectItem value="Contract">Contract</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Application status</Label>
              <Select value={fStatus} onValueChange={(v) => setFStatus(v as ApplicationStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ALL_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-loc">Location (optional)</Label>
              <Input
                id="c-loc"
                value={fLocation}
                onChange={(e) => setFLocation(e.target.value)}
                placeholder="e.g., Remote, San Francisco, CA"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-notes">Notes (optional)</Label>
              <Textarea
                id="c-notes"
                value={fNotes}
                onChange={(e) => setFNotes(e.target.value)}
                rows={3}
                placeholder="Referral details, job link, or talking points..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveCompany}>
              {editing ? 'Save Changes' : 'Add Company'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV Import Wizard */}
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        existingCompanies={companies}
        onImport={addCompaniesBulk}
      />

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteTargetIds.length > 0}
        onOpenChange={(open) => !open && setDeleteTargetIds([])}
        title={`Delete ${deleteTargetIds.length} ${deleteTargetIds.length === 1 ? 'company' : 'companies'}?`}
        description="This removes the selected records from your ApplyFlow CRM. Sent email history in Gmail is not affected."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          deleteCompanies(deleteTargetIds)
          setSelectedIds((prev) => prev.filter((id) => !deleteTargetIds.includes(id)))
          toast.success(
            `Deleted ${deleteTargetIds.length} ${deleteTargetIds.length === 1 ? 'company' : 'companies'}.`,
          )
          setDeleteTargetIds([])
        }}
      />
    </div>
  )
}
