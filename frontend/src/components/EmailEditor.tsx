import { useRef } from 'react'
import {
  AlertTriangle,
  Bold,
  Braces,
  Italic,
  Link2,
  List,
  Save,
  Underline,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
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
import { TEMPLATE_VARIABLES } from '@/lib/templateUtils'
import type { EmailTemplate } from '@/types'

interface EmailEditorProps {
  name: string
  category: EmailTemplate['category']
  subject: string
  body: string
  missingInfo: { unknown: string[]; missingValues: string[] }
  onNameChange: (val: string) => void
  onCategoryChange: (val: EmailTemplate['category']) => void
  onSubjectChange: (val: string) => void
  onBodyChange: (val: string) => void
  onSave: () => void
  isDirty?: boolean
}

export function EmailEditor({
  name,
  category,
  subject,
  body,
  missingInfo,
  onNameChange,
  onCategoryChange,
  onSubjectChange,
  onBodyChange,
  onSave,
  isDirty = false,
}: EmailEditorProps) {
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const subjectRef = useRef<HTMLInputElement>(null)
  const lastFocusedRef = useRef<'subject' | 'body'>('body')

  const insertIntoBody = (snippet: string, wrapEnd?: string) => {
    const el = bodyRef.current
    if (!el) {
      onBodyChange(`${body}${snippet}${wrapEnd ?? ''}`)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = body.slice(start, end)
    const inserted = wrapEnd ? `${snippet}${selected || 'text'}${wrapEnd}` : snippet
    const next = body.slice(0, start) + inserted + body.slice(end)
    onBodyChange(next)
    requestAnimationFrame(() => {
      el.focus()
      const cursorPos = start + inserted.length
      el.setSelectionRange(cursorPos, cursorPos)
    })
  }

  const insertVariable = (token: string) => {
    if (lastFocusedRef.current === 'subject' && subjectRef.current) {
      const el = subjectRef.current
      const start = el.selectionStart ?? subject.length
      const end = el.selectionEnd ?? subject.length
      const next = subject.slice(0, start) + token + subject.slice(end)
      onSubjectChange(next)
      requestAnimationFrame(() => {
        el.focus()
        const pos = start + token.length
        el.setSelectionRange(pos, pos)
      })
      return
    }
    insertIntoBody(token)
  }

  const hasWarning = missingInfo.unknown.length > 0 || missingInfo.missingValues.length > 0

  return (
    <div className="flex flex-col rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Template Editor</h2>
          <p className="text-xs text-muted-foreground">
            Compose personalized outreach with dynamic recipient variables.
          </p>
        </div>
        <Button size="sm" onClick={onSave}>
          <Save className="h-3.5 w-3.5" />
          {isDirty ? 'Save Changes' : 'Save Template'}
        </Button>
      </div>

      <div className="space-y-4 p-4">
        {/* Name + Category */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="tpl-name">Template name</Label>
            <Input
              id="tpl-name"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="e.g., Product Engineering Cold Outreach"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tpl-category">Category</Label>
            <Select
              value={category}
              onValueChange={(v) => onCategoryChange(v as EmailTemplate['category'])}
            >
              <SelectTrigger id="tpl-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Cold Outreach">Cold Outreach</SelectItem>
                <SelectItem value="Internship">Internship</SelectItem>
                <SelectItem value="Referral">Referral</SelectItem>
                <SelectItem value="Follow-up">Follow-up</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Subject */}
        <div className="space-y-1.5">
          <Label htmlFor="tpl-subject">Email subject</Label>
          <Input
            id="tpl-subject"
            ref={subjectRef}
            onFocus={() => (lastFocusedRef.current = 'subject')}
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            placeholder="Application for {{job_position}} — {{sender_name}}"
          />
        </div>

        {/* Formatting toolbar + variables */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="tpl-body">Email body</Label>
            <div className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => insertIntoBody('**', '**')}
                title="Bold"
                className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                aria-label="Bold"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertIntoBody('*', '*')}
                title="Italic"
                className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                aria-label="Italic"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertIntoBody('<u>', '</u>')}
                title="Underline"
                className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                aria-label="Underline"
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertIntoBody('\n- ')}
                title="Bullet list"
                className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                aria-label="Bullet list"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertIntoBody('[Portfolio](https://', ')')}
                title="Insert link"
                className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                aria-label="Insert link"
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>

              <span className="mx-1 h-4 w-px bg-border" />

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs text-primary">
                    <Braces className="h-3.5 w-3.5" />
                    Insert Variable
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel>Dynamic Variables</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {TEMPLATE_VARIABLES.map((v) => (
                    <DropdownMenuItem
                      key={v.key}
                      onClick={() => insertVariable(v.key)}
                      className="flex items-center justify-between gap-2"
                    >
                      <code className="text-xs font-medium text-primary">{v.key}</code>
                      <span className="text-[11px] text-muted-foreground">{v.label}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <Textarea
            id="tpl-body"
            ref={bodyRef}
            onFocus={() => (lastFocusedRef.current = 'body')}
            value={body}
            onChange={(e) => onBodyChange(e.target.value)}
            rows={13}
            className="min-h-[300px] leading-relaxed text-[13px] resize-y"
            placeholder="Write your personalized email body..."
          />
        </div>

        {/* Variable pills quick insert */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground mr-1">Quick insert:</span>
          {TEMPLATE_VARIABLES.map((v) => (
            <button
              key={v.key}
              type="button"
              onClick={() => insertVariable(v.key)}
              className="rounded border border-primary/20 bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/15 transition-colors"
            >
              {v.key}
            </button>
          ))}
        </div>

        {/* Missing variable warnings */}
        {hasWarning && (
          <div className="rounded-md border border-warning/35 bg-warning-soft px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning mt-0.5" />
            <div className="space-y-0.5">
              {missingInfo.unknown.length > 0 && (
                <p>
                  <strong>Unknown variable(s):</strong> {missingInfo.unknown.join(', ')}. Supported
                  keys are listed in the Insert Variable menu.
                </p>
              )}
              {missingInfo.missingValues.length > 0 && (
                <p>
                  <strong>Missing value(s) for selected preview company:</strong>{' '}
                  {missingInfo.missingValues.join(', ')}. Verify this company record before sending.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
