import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { EmailEditor } from '@/components/EmailEditor'
import { EmailPreview } from '@/components/EmailPreview'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useApp } from '@/context/AppContext'
import { findMissingVariables } from '@/lib/templateUtils'
import { cn, formatRelativeDate } from '@/lib/utils'
import type { EmailTemplate } from '@/types'

export function TemplatesPage() {
  const { templates, companies, resumes, profile, saveTemplate, deleteTemplate } = useApp()

  const defaultTemplate = templates[0]
  const [selectedId, setSelectedId] = useState<string>(defaultTemplate?.id ?? 'new')
  const [name, setName] = useState(defaultTemplate?.name ?? 'Untitled Template')
  const [category, setCategory] = useState<EmailTemplate['category']>(
    defaultTemplate?.category ?? 'Cold Outreach',
  )
  const [subject, setSubject] = useState(defaultTemplate?.subject ?? '')
  const [body, setBody] = useState(defaultTemplate?.body ?? '')
  const [previewCompanyId, setPreviewCompanyId] = useState(companies[0]?.id ?? '')
  const [isDirty, setIsDirty] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const defaultResume = resumes.find((r) => r.isDefault) ?? null
  const previewCompany = companies.find((c) => c.id === previewCompanyId) ?? companies[0] ?? null

  const missingInfo = useMemo(
    () => findMissingVariables(subject, body, previewCompany, profile),
    [subject, body, previewCompany, profile],
  )

  const selectTemplate = (tpl: EmailTemplate) => {
    setSelectedId(tpl.id)
    setName(tpl.name)
    setCategory(tpl.category)
    setSubject(tpl.subject)
    setBody(tpl.body)
    setIsDirty(false)
  }

  const startNewTemplate = () => {
    setSelectedId('new')
    setName('New Outreach Template')
    setCategory('Cold Outreach')
    setSubject('Application for {{job_position}} — {{sender_name}}')
    setBody(
      `Hi {{hr_name}},\n\nI am writing to apply for the {{job_position}} ({{job_type}}) opening at {{company_name}}.\n\nYou can view my projects here: {{portfolio_url}}.\n\nBest regards,\n{{sender_name}}`,
    )
    setIsDirty(true)
  }

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Please enter a template name.')
      return
    }
    if (!subject.trim()) {
      toast.error('Please enter an email subject.')
      return
    }
    const saved = await saveTemplate({
      id: selectedId === 'new' ? undefined : selectedId,
      name: name.trim(),
      category,
      subject,
      body,
    })
    if (!saved) return
    setSelectedId(saved.id)
    setIsDirty(false)
    toast.success(`Saved template "${saved.name}".`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Email Templates
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Craft reusable outreach templates with live recipient previews and variable validation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedId !== 'new' && templates.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              className="text-error hover:text-error"
              onClick={() => setDeleteId(selectedId)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          )}
          <Button size="sm" onClick={startNewTemplate}>
            <Plus className="h-4 w-4" />
            New Template
          </Button>
        </div>
      </div>

      {/* Template selector strip */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {templates.map((tpl) => {
          const active = tpl.id === selectedId
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => selectTemplate(tpl)}
              className={cn(
                'flex min-w-[200px] max-w-[260px] shrink-0 flex-col items-start rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                active
                  ? 'border-primary bg-primary-soft/60'
                  : 'border-border bg-surface hover:bg-surface-hover',
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground truncate">{tpl.name}</span>
                <Badge variant={active ? 'default' : 'secondary'} className="text-[10px] px-1.5">
                  {tpl.category}
                </Badge>
              </div>
              <span className="mt-1 text-[11px] text-muted-foreground">
                Updated {formatRelativeDate(tpl.updatedAt)}
              </span>
            </button>
          )
        })}
      </div>

      {/* Two-column workspace */}
      <div className="grid gap-5 xl:grid-cols-2 items-start">
        <EmailEditor
          name={name}
          category={category}
          subject={subject}
          body={body}
          missingInfo={missingInfo}
          isDirty={isDirty}
          onNameChange={(v) => {
            setName(v)
            setIsDirty(true)
          }}
          onCategoryChange={(v) => {
            setCategory(v)
            setIsDirty(true)
          }}
          onSubjectChange={(v) => {
            setSubject(v)
            setIsDirty(true)
          }}
          onBodyChange={(v) => {
            setBody(v)
            setIsDirty(true)
          }}
          onSave={handleSave}
        />

        <div className="xl:sticky xl:top-20">
          <EmailPreview
            subject={subject}
            body={body}
            companies={companies}
            selectedCompanyId={previewCompanyId}
            onSelectCompany={setPreviewCompanyId}
            profile={profile}
            resume={defaultResume}
          />
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Delete email template?"
        description="This template will be removed from your library. Existing campaigns retain their queued subjects."
        confirmLabel="Delete Template"
        destructive
        onConfirm={() => {
          if (!deleteId) return
          deleteTemplate(deleteId)
          const fallback = templates.find((t) => t.id !== deleteId)
          if (fallback) selectTemplate(fallback)
          else startNewTemplate()
          toast.success('Template deleted.')
          setDeleteId(null)
        }}
      />
    </div>
  )
}
