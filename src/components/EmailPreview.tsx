import { AlertTriangle, Paperclip } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { tokenizeTemplate } from '@/lib/templateUtils'
import { formatBytes } from '@/lib/utils'
import type { Company, ResumeFile, UserProfile } from '@/types'

interface EmailPreviewProps {
  subject: string
  body: string
  companies: Company[]
  selectedCompanyId: string
  onSelectCompany?: (companyId: string) => void
  profile: UserProfile
  resume?: ResumeFile | null
  showSelector?: boolean
  highlightVariables?: boolean
}

function TokenizedText({
  text,
  company,
  profile,
  highlight,
}: {
  text: string
  company: Company | null
  profile: UserProfile
  highlight: boolean
}) {
  const segments = tokenizeTemplate(text, company, profile)
  return (
    <>
      {segments.map((seg, i) => {
        if (seg.kind === 'missing') {
          return (
            <span
              key={i}
              title={`Missing or unknown variable: ${seg.token}`}
              className="variable-missing inline-flex items-center gap-0.5"
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              {seg.text}
            </span>
          )
        }
        if (seg.kind === 'variable' && highlight) {
          return (
            <span key={i} title={seg.token} className="variable-highlight">
              {seg.text}
            </span>
          )
        }
        return <span key={i}>{seg.text}</span>
      })}
    </>
  )
}

export function EmailPreview({
  subject,
  body,
  companies,
  selectedCompanyId,
  onSelectCompany,
  profile,
  resume,
  showSelector = true,
  highlightVariables = true,
}: EmailPreviewProps) {
  const company = companies.find((c) => c.id === selectedCompanyId) ?? companies[0] ?? null

  return (
    <div className="flex flex-col rounded-lg border border-border bg-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Live Email Preview</h2>
          <p className="text-xs text-muted-foreground">
            Highlighted tokens show resolved recipient fields.
          </p>
        </div>

        {showSelector && onSelectCompany && companies.length > 0 && (
          <div className="w-48">
            <Select value={company?.id ?? ''} onValueChange={onSelectCompany}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select company" />
              </SelectTrigger>
              <SelectContent>
                {companies.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} — {c.hrName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Email metadata header */}
      <div className="border-b border-border bg-background/60 px-4 py-3 space-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-muted-foreground">From</span>
          <span className="font-medium text-foreground truncate">
            {profile.fullName} &lt;{profile.email}&gt;
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-muted-foreground">To</span>
          <span className="font-medium text-foreground truncate">
            {company ? `${company.hrName} <${company.email}>` : 'No recipient selected'}
          </span>
        </div>
        <div className="flex items-start gap-2">
          <span className="w-16 shrink-0 text-muted-foreground mt-0.5">Subject</span>
          <span className="font-semibold text-foreground leading-snug">
            <TokenizedText
              text={subject || '(No subject)'}
              company={company}
              profile={profile}
              highlight={highlightVariables}
            />
          </span>
        </div>
      </div>

      {/* Email body */}
      <div className="flex-1 p-5 text-[13px] leading-[1.68] text-foreground whitespace-pre-wrap min-h-[260px]">
        <TokenizedText
          text={body || '(Your email body will appear here)'}
          company={company}
          profile={profile}
          highlight={highlightVariables}
        />
      </div>

      {/* Attachment preview footer */}
      {resume && (
        <div className="border-t border-border bg-background/50 px-4 py-3">
          <div className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-xs">
            <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-medium text-foreground">{resume.filename}</span>
            <span className="text-muted-foreground tabular-nums">
              {formatBytes(resume.sizeBytes)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
