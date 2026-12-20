import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseSpreadsheetBuffer, validateCompanyRecords } from '../src/services/csvParser.js'

describe('CSV and XLSX company import', () => {
  it('parses CSV buffers cleanly', () => {
    const csv = `company_name,recipient_email,hr_name,job_position,job_type
Stripe,maya@stripe.com,Maya Lin,SWE,Graduate Role
Linear,hannah@linear.app,Hannah,Frontend,Full-time`
    const parsed = parseSpreadsheetBuffer(Buffer.from(csv, 'utf8'), 'companies.csv')
    expect(parsed.headers).toContain('company_name')
    expect(parsed.rows).toHaveLength(2)
  })

  it('parses XLSX Excel buffers cleanly', () => {
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet([
      {
        company_name: 'Cloudflare',
        recipient_email: 'devon@cloudflare.com',
        hr_name: 'Devon',
        job_position: 'Systems Engineer',
        job_type: 'Full-time',
      },
    ])
    XLSX.utils.book_append_sheet(wb, ws, 'Companies')
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
    const parsed = parseSpreadsheetBuffer(buf, 'companies.xlsx')
    expect(parsed.rows).toHaveLength(1)
    expect(parsed.rows[0].company_name).toBe('Cloudflare')
  })

  it('validates 500 company records with duplicate and invalid email detection', () => {
    const records = Array.from({ length: 500 }, (_, i) => ({
      company_name: `Company ${i}`,
      recipient_email:
        i === 10 ? 'not-an-email' : i === 20 ? 'hr0@company.test' : `hr${i}@company.test`,
      hr_name: `Recruiter ${i}`,
      job_position: 'Software Engineer',
      job_type: 'Full-time',
    }))

    const existing = new Set(['hr5@company.test'])
    const result = validateCompanyRecords(records, existing)

    expect(result.invalid).toHaveLength(1) // row 11 invalid email
    expect(result.duplicates).toHaveLength(2) // hr5 existing + hr0 duplicate
    expect(result.valid).toHaveLength(497)
  })
})
