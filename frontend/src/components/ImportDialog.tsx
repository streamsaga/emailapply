import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { parseCSVText, SAMPLE_CSV, type ParsedCSV } from '@/lib/csvUtils'
import { cn, isValidEmail } from '@/lib/utils'
import type { Company, JobType } from '@/types'

const STEPS = [
  'Upload File',
  'Map Columns',
  'Preview Data',
  'Validate Records',
  'Confirm Import',
]

const TARGET_FIELDS = [
  { key: 'name', label: 'Company Name', required: true },
  { key: 'hrName', label: 'HR Contact', required: false },
  { key: 'email', label: 'Email Address', required: true },
  { key: 'position', label: 'Job Position', required: true },
  { key: 'jobType', label: 'Job Type', required: false },
  { key: 'location', label: 'Location', required: false },
] as const

type FieldKey = (typeof TARGET_FIELDS)[number]['key']

interface ImportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  existingCompanies: Company[]
  onImport: (rows: Omit<Company, 'id' | 'dateAdded'>[]) => Promise<number>
}

function guessMapping(headers: string[]): Record<FieldKey, string> {
  const find = (patterns: string[]) =>
    headers.find((h) => patterns.some((p) => h.toLowerCase().includes(p))) ?? '__skip__'

  return {
    name: find(['company', 'org']),
    hrName: find(['hr', 'contact', 'recruiter', 'name']),
    email: find(['email', 'mail']),
    position: find(['position', 'role', 'title', 'job']),
    jobType: find(['type', 'employment']),
    location: find(['location', 'city', 'remote']),
  }
}

function normalizeJobType(raw?: string): JobType {
  const v = (raw || '').toLowerCase()
  if (v.includes('intern')) return 'Internship'
  if (v.includes('contract')) return 'Contract'
  if (v.includes('grad')) return 'Graduate Role'
  return 'Full-time'
}

export function ImportDialog({
  open,
  onOpenChange,
  existingCompanies,
  onImport,
}: ImportDialogProps) {
  const [step, setStep] = useState(0)
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState<ParsedCSV>({ headers: [], rows: [] })
  const [mapping, setMapping] = useState<Record<FieldKey, string>>({
    name: '__skip__',
    hrName: '__skip__',
    email: '__skip__',
    position: '__skip__',
    jobType: '__skip__',
    location: '__skip__',
  })
  const [skipDuplicates, setSkipDuplicates] = useState(true)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const reset = () => {
    setStep(0)
    setFileName('')
    setParsed({ headers: [], rows: [] })
    setSkipDuplicates(true)
  }

  const handleLoadText = (name: string, text: string) => {
    const result = parseCSVText(text)
    if (result.headers.length === 0 || result.rows.length === 0) {
      toast.error('CSV file appears empty. Include a header row and at least one record.')
      return
    }
    setFileName(name)
    setParsed(result)
    setMapping(guessMapping(result.headers))
    setStep(1)
  }

  const handleFileChange = async (file?: File | null) => {
    if (!file) return
    const text = await file.text()
    handleLoadText(file.name, text)
  }

  const mappedRows = useMemo(() => {
    const headerIndex = new Map(parsed.headers.map((h, i) => [h, i]))
    const getVal = (row: string[], field: FieldKey) => {
      const col = mapping[field]
      if (!col || col === '__skip__') return ''
      const idx = headerIndex.get(col)
      return idx !== undefined ? (row[idx] ?? '').trim() : ''
    }

    const existingEmails = new Set(existingCompanies.map((c) => c.email.toLowerCase()))
    const seenInCsv = new Set<string>()

    return parsed.rows.map((row, idx) => {
      const name = getVal(row, 'name')
      const hrName = getVal(row, 'hrName') || 'Hiring Team'
      const email = getVal(row, 'email')
      const position = getVal(row, 'position')
      const jobType = normalizeJobType(getVal(row, 'jobType'))
      const location = getVal(row, 'location')

      const issues: string[] = []
      if (!name) issues.push('Missing company name')
      if (!position) issues.push('Missing job position')
      if (!email) issues.push('Missing email')
      else if (!isValidEmail(email)) issues.push('Invalid email format')

      const emailLower = email.toLowerCase()
      const isDuplicate =
        emailLower.length > 0 && (existingEmails.has(emailLower) || seenInCsv.has(emailLower))
      if (emailLower) seenInCsv.add(emailLower)

      return {
        index: idx + 1,
        name,
        hrName,
        email,
        position,
        jobType,
        location,
        issues,
        isValid: issues.length === 0,
        isDuplicate,
      }
    })
  }, [parsed, mapping, existingCompanies])

  const summary = useMemo(() => {
    const validFresh = mappedRows.filter((r) => r.isValid && !r.isDuplicate)
    const duplicates = mappedRows.filter((r) => r.isValid && r.isDuplicate)
    const invalid = mappedRows.filter((r) => !r.isValid)
    const willImport = skipDuplicates ? validFresh : [...validFresh, ...duplicates]
    return { validFresh, duplicates, invalid, willImport }
  }, [mappedRows, skipDuplicates])

  const canProceedFromMapping =
    mapping.name !== '__skip__' && mapping.email !== '__skip__' && mapping.position !== '__skip__'

  const handleConfirm = async () => {
    const toAdd: Omit<Company, 'id' | 'dateAdded'>[] = summary.willImport.map((r) => ({
      name: r.name,
      hrName: r.hrName,
      email: r.email,
      position: r.position,
      jobType: r.jobType,
      location: r.location || undefined,
      status: 'Not Applied',
    }))
    const count = await onImport(toAdd)
    if (count > 0) {
      toast.success(`Imported ${count} ${count === 1 ? 'company' : 'companies'} successfully.`)
    }
    onOpenChange(false)
    reset()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) reset()
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import Companies from CSV</DialogTitle>
          <DialogDescription>
            Upload a spreadsheet, map columns, validate email syntax and duplicates before adding records.
          </DialogDescription>
        </DialogHeader>

        {/* 5-step indicator */}
        <ol className="grid grid-cols-5 gap-2 border-b border-border pb-4">
          {STEPS.map((label, i) => {
            const done = i < step
            const current = i === step
            return (
              <li key={label} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                      done
                        ? 'bg-success text-white'
                        : current
                          ? 'bg-primary text-white'
                          : 'bg-surface-muted text-muted-foreground',
                    )}
                  >
                    {done ? <Check className="h-3 w-3" /> : i + 1}
                  </span>
                  <span
                    className={cn(
                      'hidden sm:inline text-[11px] font-medium truncate',
                      current ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {label}
                  </span>
                </div>
                <div
                  className={cn(
                    'h-1 rounded-full',
                    done ? 'bg-success' : current ? 'bg-primary' : 'bg-surface-muted',
                  )}
                />
              </li>
            )
          })}
        </ol>

        {/* Step 1: Upload */}
        {step === 0 && (
          <div className="space-y-4 py-2">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                handleFileChange(e.dataTransfer.files?.[0])
              }}
              className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-border-strong bg-background px-6 py-10 text-center"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Upload className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-foreground">
                Drop your CSV file here, or click to browse
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Supports UTF-8 .csv files with header rows (Company, HR Contact, Email, Position)
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                  Select CSV File
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleLoadText('sample_companies.csv', SAMPLE_CSV)}
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Load Sample CSV (6 rows)
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Map columns */}
        {step === 1 && (
          <div className="space-y-4 py-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                File: <strong className="text-foreground">{fileName}</strong> ({parsed.rows.length}{' '}
                rows detected)
              </span>
              <span className="text-foreground">Map CSV columns to ApplyFlow fields</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {TARGET_FIELDS.map((field) => (
                <div
                  key={field.key}
                  className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-3"
                >
                  <label className="text-xs font-medium text-foreground">
                    {field.label}
                    {field.required && <span className="ml-1 text-error">*</span>}
                  </label>
                  <Select
                    value={mapping[field.key]}
                    onValueChange={(value) =>
                      setMapping((prev) => ({ ...prev, [field.key]: value }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select column" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__skip__">— Skip field —</SelectItem>
                      {parsed.headers.map((header) => (
                        <SelectItem key={header} value={header}>
                          {header}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 3: Preview data */}
        {step === 2 && (
          <div className="space-y-3 py-1">
            <p className="text-xs text-muted-foreground">
              Previewing mapped records from <strong className="text-foreground">{fileName}</strong>.
            </p>
            <div className="max-h-64 overflow-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-border bg-surface-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium text-muted-foreground">Company</th>
                    <th className="px-3 py-2 font-medium text-muted-foreground">HR Contact</th>
                    <th className="px-3 py-2 font-medium text-muted-foreground">Email</th>
                    <th className="px-3 py-2 font-medium text-muted-foreground">Position</th>
                    <th className="px-3 py-2 font-medium text-muted-foreground">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {mappedRows.map((row) => (
                    <tr key={row.index}>
                      <td className="px-3 py-2 font-medium text-foreground">{row.name || '—'}</td>
                      <td className="px-3 py-2 text-muted-foreground">{row.hrName}</td>
                      <td className="px-3 py-2 text-muted-foreground">{row.email || '—'}</td>
                      <td className="px-3 py-2 text-foreground">{row.position || '—'}</td>
                      <td className="px-3 py-2 text-muted-foreground">{row.jobType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Step 4: Validate records */}
        {step === 3 && (
          <div className="space-y-4 py-1">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-md border border-success/25 bg-success-soft p-3">
                <p className="text-xs text-success font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Valid new
                </p>
                <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                  {summary.validFresh.length}
                </p>
              </div>
              <div className="rounded-md border border-warning/30 bg-warning-soft p-3">
                <p className="text-xs text-amber-700 dark:text-amber-300 font-medium flex items-center gap-1.5">
                  <Copy className="h-3.5 w-3.5" /> Duplicates
                </p>
                <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                  {summary.duplicates.length}
                </p>
              </div>
              <div className="rounded-md border border-error/25 bg-error-soft p-3">
                <p className="text-xs text-error font-medium flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" /> Invalid
                </p>
                <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                  {summary.invalid.length}
                </p>
              </div>
            </div>

            <div className="max-h-52 overflow-auto rounded-lg border border-border divide-y divide-border">
              {mappedRows.map((row) => (
                <div
                  key={row.index}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">
                      {row.name || '(No company)'}{' '}
                      <span className="font-normal text-muted-foreground">· {row.email}</span>
                    </p>
                    {!row.isValid && (
                      <p className="text-error text-[11px]">{row.issues.join(', ')}</p>
                    )}
                    {row.isValid && row.isDuplicate && (
                      <p className="text-amber-700 dark:text-amber-300 text-[11px]">
                        Email already exists in your workspace
                      </p>
                    )}
                  </div>
                  <Badge
                    variant={
                      !row.isValid ? 'error' : row.isDuplicate ? 'warning' : 'success'
                    }
                  >
                    {!row.isValid ? 'Invalid' : row.isDuplicate ? 'Duplicate' : 'Ready'}
                  </Badge>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="accent-primary"
              />
              Automatically skip duplicate email addresses (recommended)
            </label>
          </div>
        )}

        {/* Step 5: Confirm */}
        {step === 4 && (
          <div className="space-y-4 py-2">
            <div className="rounded-lg border border-border bg-background p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-success" />
                <h4 className="text-sm font-semibold text-foreground">Ready to import</h4>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                ApplyFlow will add <strong className="text-foreground">{summary.willImport.length}</strong>{' '}
                company record{summary.willImport.length === 1 ? '' : 's'} with status{' '}
                <strong className="text-foreground">Not Applied</strong>. Invalid rows (
                {summary.invalid.length}) are excluded and no emails will be sent automatically.
              </p>
              <div className="grid grid-cols-3 gap-3 border-t border-border pt-3 text-xs">
                <div>
                  <span className="text-muted-foreground">To import</span>
                  <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                    {summary.willImport.length}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Skipped duplicates</span>
                  <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                    {skipDuplicates ? summary.duplicates.length : 0}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Excluded invalid</span>
                  <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                    {summary.invalid.length}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer controls */}
        <div className="flex items-center justify-between border-t border-border pt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => (step === 0 ? onOpenChange(false) : setStep((s) => s - 1))}
          >
            {step === 0 ? 'Cancel' : 'Back'}
          </Button>
          {step > 0 && step < 4 && (
            <Button
              size="sm"
              disabled={step === 1 && !canProceedFromMapping}
              onClick={() => setStep((s) => s + 1)}
            >
              Continue
            </Button>
          )}
          {step === 4 && (
            <Button
              size="sm"
              disabled={summary.willImport.length === 0}
              onClick={handleConfirm}
            >
              Confirm Import ({summary.willImport.length})
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
