import { parse } from 'csv-parse/sync'
import * as XLSX from 'xlsx'

export interface ImportedCompanyInput {
  company_name: string
  recipient_email: string
  hr_name?: string
  job_position: string
  job_type?: string
  company_website?: string
  custom_message?: string
  location?: string
  notes?: string
}

export interface ParsedSheet {
  headers: string[]
  rows: Record<string, string>[]
}

export function parseSpreadsheetBuffer(buffer: Buffer, filename: string): ParsedSheet {
  const lower = filename.toLowerCase()

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const workbook = XLSX.read(buffer, { type: 'buffer' })
    const sheetName = workbook.SheetNames[0]
    if (!sheetName) return { headers: [], rows: [] }
    const sheet = workbook.Sheets[sheetName]
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
    if (rawRows.length === 0) return { headers: [], rows: [] }
    const headers = Object.keys(rawRows[0]).map((h) => h.trim())
    const rows = rawRows.map((r) => {
      const normalized: Record<string, string> = {}
      for (const h of headers) {
        normalized[h] = String(r[h] ?? '').trim()
      }
      return normalized
    })
    return { headers, rows }
  }

  // Default CSV parser
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '')
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as Record<string, unknown>[]

  if (records.length === 0) return { headers: [], rows: [] }
  const headers = Object.keys(records[0]).map((h) => h.trim())
  const rows = records.map((r) => {
    const normalized: Record<string, string> = {}
    for (const h of headers) {
      normalized[h] = String(r[h] ?? '').trim()
    }
    return normalized
  })
  return { headers, rows }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeJobType(
  raw?: string,
): 'Full-time' | 'Internship' | 'Contract' | 'Graduate Role' {
  const v = (raw || '').toLowerCase()
  if (v.includes('intern')) return 'Internship'
  if (v.includes('contract')) return 'Contract'
  if (v.includes('grad')) return 'Graduate Role'
  return 'Full-time'
}

export interface ValidatedCompanyBatch {
  valid: Array<ImportedCompanyInput & { job_type: 'Full-time' | 'Internship' | 'Contract' | 'Graduate Role'; hr_name: string }>
  duplicates: Array<{ row: number; email: string; reason: string }>
  invalid: Array<{ row: number; email: string; errors: string[] }>
}

export function validateCompanyRecords(
  records: ImportedCompanyInput[],
  existingEmails: Set<string>,
): ValidatedCompanyBatch {
  const seen = new Set<string>(Array.from(existingEmails).map((e) => e.toLowerCase()))
  const valid: ValidatedCompanyBatch['valid'] = []
  const duplicates: ValidatedCompanyBatch['duplicates'] = []
  const invalid: ValidatedCompanyBatch['invalid'] = []

  records.forEach((rec, idx) => {
    const rowNum = idx + 1
    const email = (rec.recipient_email ?? '').trim().toLowerCase()
    const companyName = (rec.company_name ?? '').trim()
    const jobPosition = (rec.job_position ?? '').trim()
    const errors: string[] = []

    if (!companyName) errors.push('Missing company_name')
    if (!jobPosition) errors.push('Missing job_position')
    if (!email) errors.push('Missing recipient_email')
    else if (!EMAIL_REGEX.test(email)) errors.push('Invalid email format')

    if (errors.length > 0) {
      invalid.push({ row: rowNum, email, errors })
      return
    }

    if (seen.has(email)) {
      duplicates.push({
        row: rowNum,
        email,
        reason: existingEmails.has(email) ? 'Already exists in database' : 'Duplicate in import batch',
      })
      return
    }

    seen.add(email)
    valid.push({
      company_name: companyName,
      recipient_email: email,
      hr_name: (rec.hr_name ?? '').trim() || 'Hiring Team',
      job_position: jobPosition,
      job_type: normalizeJobType(rec.job_type),
      company_website: (rec.company_website ?? '').trim(),
      custom_message: (rec.custom_message ?? '').trim(),
      location: (rec.location ?? '').trim(),
      notes: (rec.notes ?? '').trim(),
    })
  })

  return { valid, duplicates, invalid }
}
