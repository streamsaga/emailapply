export const SUPPORTED_VARIABLES = [
  'company_name',
  'hr_name',
  'job_position',
  'job_type',
  'company_website',
  'custom_message',
  'sender_name',
  'sender_email',
  'sender_phone',
  'portfolio_url',
] as const

export type TemplateVariableName = (typeof SUPPORTED_VARIABLES)[number]

export interface TemplateContext {
  company_name?: string | null
  hr_name?: string | null
  job_position?: string | null
  job_type?: string | null
  company_website?: string | null
  custom_message?: string | null
  sender_name?: string | null
  sender_email?: string | null
  sender_phone?: string | null
  portfolio_url?: string | null
}

export interface RenderedTemplate {
  subject: string
  text: string
  html: string
  missingVariables: string[]
  unknownVariables: string[]
  usedFallbacks: string[]
}

export function extractVariables(input: string): string[] {
  const matches = input.match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) ?? []
  const names = matches.map((m) => m.replace(/^\{\{\s*|\s*\}\}$/g, '').toLowerCase())
  return Array.from(new Set(names))
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Generates sanitized HTML email body from plain/rich template text.
 */
export function textToEmailHtml(text: string): string {
  const escaped = escapeHtml(text)
  const paragraphs = escaped
    .split(/\n{2,}/)
    .map((p) => {
      // Minimal safe markdown-like formatting
      const formatted = p
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(
          /(https?:\/\/[^\s<]+?)(?=[.,;:!?)]*(?:\s|<|$))/g,
          '<a href="$1" style="color:#4F46E5;text-decoration:underline;">$1</a>',
        )
        .replace(/\n/g, '<br/>')
      return `<p style="margin:0 0 14px 0;line-height:1.6;">${formatted}</p>`
    })
    .join('\n')

  return `<!doctype html>
<html>
  <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;color:#111827;margin:0;padding:16px 0;">
    <div style="max-width:600px;">
      ${paragraphs}
    </div>
  </body>
</html>`
}

export function renderTemplate(
  subjectTemplate: string,
  bodyTemplate: string,
  context: TemplateContext,
  fallbacks: Record<string, string> = {},
  bodyHtmlTemplate?: string,
): RenderedTemplate {
  const known = new Set<string>(SUPPORTED_VARIABLES)
  const allVars = extractVariables(`${subjectTemplate}\n${bodyTemplate}\n${bodyHtmlTemplate ?? ''}`)
  const missingVariables: string[] = []
  const unknownVariables: string[] = []
  const usedFallbacks: string[] = []

  const resolve = (key: string): string | null => {
    const k = key.toLowerCase()
    if (!known.has(k)) {
      if (!unknownVariables.includes(k)) unknownVariables.push(k)
      return null
    }
    const raw = context[k as TemplateVariableName]
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return raw.trim()
    }
    const fallback = fallbacks[k]
    if (typeof fallback === 'string' && fallback.trim().length > 0) {
      if (!usedFallbacks.includes(k)) usedFallbacks.push(k)
      return fallback.trim()
    }
    if (!missingVariables.includes(k)) missingVariables.push(k)
    return null
  }

  // Validate all found vars upfront
  for (const v of allVars) {
    resolve(v)
  }

  const replaceTokens = (str: string, htmlMode = false) =>
    str.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, name: string) => {
      const k = name.toLowerCase()
      if (!known.has(k)) return match
      const raw = context[k as TemplateVariableName]
      const val =
        typeof raw === 'string' && raw.trim().length > 0
          ? raw.trim()
          : fallbacks[k]?.trim() || ''
      if (!val) return match
      return htmlMode ? escapeHtml(val) : val
    })

  const subject = replaceTokens(subjectTemplate, false).replace(/[\r\n]+/g, ' ').trim()
  const text = replaceTokens(bodyTemplate, false)
  const html =
    bodyHtmlTemplate && bodyHtmlTemplate.trim().length > 0
      ? replaceTokens(bodyHtmlTemplate, true)
      : textToEmailHtml(text)

  return {
    subject,
    text,
    html,
    missingVariables,
    unknownVariables,
    usedFallbacks,
  }
}
