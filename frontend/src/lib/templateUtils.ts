import type { Company, UserProfile } from '@/types'

export const TEMPLATE_VARIABLES = [
  { key: '{{company_name}}', label: 'Company Name' },
  { key: '{{hr_name}}', label: 'HR / Recruiter Name' },
  { key: '{{job_position}}', label: 'Job Position' },
  { key: '{{job_type}}', label: 'Job Type' },
  { key: '{{company_website}}', label: 'Company Website' },
  { key: '{{custom_message}}', label: 'Custom Message' },
  { key: '{{sender_name}}', label: 'Sender Name' },
  { key: '{{sender_email}}', label: 'Sender Email' },
  { key: '{{sender_phone}}', label: 'Sender Phone' },
  { key: '{{portfolio_url}}', label: 'Portfolio URL' },
] as const

export function getVariableValue(
  key: string,
  company: Company | null,
  profile: UserProfile,
): string | null {
  switch (key) {
    case '{{company_name}}':
      return company?.name?.trim() || null
    case '{{hr_name}}':
      return company?.hrName?.trim() || null
    case '{{job_position}}':
      return company?.position?.trim() || null
    case '{{job_type}}':
      return company?.jobType?.trim() || null
    case '{{company_website}}':
      return company?.website?.trim() || null
    case '{{custom_message}}':
      return company?.notes?.trim() || null
    case '{{sender_name}}':
      return profile.fullName?.trim() || null
    case '{{sender_email}}':
      return profile.email?.trim() || null
    case '{{sender_phone}}':
      return profile.phone?.trim() || null
    case '{{portfolio_url}}':
      return profile.portfolioUrl?.trim() || null
    default:
      return null
  }
}

export function extractTemplateVariables(text: string): string[] {
  const matches = text.match(/\{\{[a-z0-9_]+\}\}/gi) || []
  return Array.from(new Set(matches.map((m) => m.toLowerCase())))
}

export function findMissingVariables(
  subject: string,
  body: string,
  company: Company | null,
  profile: UserProfile,
): { unknown: string[]; missingValues: string[] } {
  const knownKeys = new Set<string>(TEMPLATE_VARIABLES.map((v) => v.key))
  const found = extractTemplateVariables(`${subject}\n${body}`)
  const unknown: string[] = []
  const missingValues: string[] = []

  for (const token of found) {
    if (!knownKeys.has(token)) {
      unknown.push(token)
    } else if (!getVariableValue(token, company, profile)) {
      missingValues.push(token)
    }
  }

  return { unknown, missingValues }
}

export function resolvePlainText(
  template: string,
  company: Company | null,
  profile: UserProfile,
): string {
  return template.replace(/\{\{[a-z0-9_]+\}\}/gi, (match) => {
    const val = getVariableValue(match.toLowerCase(), company, profile)
    return val ?? match
  })
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface RenderedSegment {
  text: string
  kind: 'text' | 'variable' | 'missing'
  token?: string
}

export function tokenizeTemplate(
  input: string,
  company: Company | null,
  profile: UserProfile,
): RenderedSegment[] {
  const knownKeys = new Set<string>(TEMPLATE_VARIABLES.map((v) => v.key))
  const regex = /(\{\{[a-z0-9_]+\}\})/gi
  const parts = input.split(regex)
  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      if (/^\{\{[a-z0-9_]+\}\}$/i.test(part)) {
        const key = part.toLowerCase()
        if (!knownKeys.has(key)) {
          return { text: part, kind: 'missing', token: key }
        }
        const resolved = getVariableValue(key, company, profile)
        if (!resolved) {
          return { text: part, kind: 'missing', token: key }
        }
        return { text: resolved, kind: 'variable', token: key }
      }
      return { text: part, kind: 'text' }
    })
}
