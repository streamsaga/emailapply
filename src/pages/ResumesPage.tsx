import { useRef, useState } from 'react'
import {
  CheckCircle2,
  Eye,
  FileText,
  Pencil,
  Star,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { useApp } from '@/context/AppContext'
import { cn, formatBytes, formatDate } from '@/lib/utils'
import type { ResumeFile } from '@/types'

export function ResumesPage() {
  const { resumes, profile, addResume, renameResume, setDefaultResume, deleteResume } = useApp()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [previewTarget, setPreviewTarget] = useState<ResumeFile | null>(null)
  const [renameTarget, setRenameTarget] = useState<ResumeFile | null>(null)
  const [newName, setNewName] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<ResumeFile | null>(null)

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Only PDF resume files (.pdf) are supported.')
      return
    }
    const blobUrl = URL.createObjectURL(file)
    const nextVersion = `v${resumes.length + 1}.0`
    addResume({
      filename: file.name,
      sizeBytes: file.size || 215000,
      version: nextVersion,
      isDefault: resumes.length === 0,
      pages: 1,
      targetRole: 'General Software Engineering',
      blobUrl,
    })
    toast.success(`Uploaded ${file.name}.`)
  }

  const openRename = (res: ResumeFile) => {
    setRenameTarget(res)
    setNewName(res.filename.replace(/\.pdf$/i, ''))
  }

  const handleConfirmRename = () => {
    if (!renameTarget || !newName.trim()) return
    renameResume(renameTarget.id, newName.trim())
    toast.success('Resume filename updated.')
    setRenameTarget(null)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Resume Manager
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Organize versioned PDF resumes and choose your default attachment for campaigns.
          </p>
        </div>
        <Button size="sm" onClick={() => fileInputRef.current?.click()}>
          <Upload className="h-4 w-4" />
          Upload Resume
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {/* Drag-and-drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
        className={cn(
          'flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-9 text-center transition-colors',
          dragging
            ? 'border-primary bg-primary-soft/50'
            : 'border-border-strong bg-surface hover:bg-surface-hover/30',
        )}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Upload className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-foreground">
          Drag and drop a PDF resume here
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          PDF only, recommended under 5 MB for reliable Gmail attachments.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={() => fileInputRef.current?.click()}
        >
          Browse files
        </Button>
      </div>

      {/* PDF Cards grid */}
      {resumes.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No resumes uploaded"
          description="Upload at least one PDF resume to attach it automatically to your outbound campaigns."
          actionLabel="Upload Resume"
          onAction={() => fileInputRef.current?.click()}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resumes.map((res) => (
            <div
              key={res.id}
              className={cn(
                'flex flex-col rounded-lg border bg-surface overflow-hidden transition-colors',
                res.isDefault ? 'border-primary/45' : 'border-border',
              )}
            >
              {/* Stylized miniature PDF document preview */}
              <button
                type="button"
                onClick={() => setPreviewTarget(res)}
                className="group relative flex h-44 w-full items-center justify-center bg-surface-muted/70 p-4 border-b border-border overflow-hidden text-left"
              >
                <div className="w-[140px] h-full rounded border border-border bg-white dark:bg-slate-900 p-3 shadow-xs flex flex-col gap-1.5">
                  <div className="h-2.5 w-20 rounded-sm bg-slate-800 dark:bg-slate-200" />
                  <div className="h-1.5 w-14 rounded-sm bg-slate-300 dark:bg-slate-600" />
                  <div className="mt-2 h-px bg-slate-200 dark:bg-slate-700" />
                  <div className="h-1.5 w-full rounded-sm bg-slate-200 dark:bg-slate-700" />
                  <div className="h-1.5 w-5/6 rounded-sm bg-slate-200 dark:bg-slate-700" />
                  <div className="h-1.5 w-4/6 rounded-sm bg-slate-200 dark:bg-slate-700" />
                  <div className="mt-1.5 h-1.5 w-16 rounded-sm bg-primary/50" />
                  <div className="h-1.5 w-full rounded-sm bg-slate-200 dark:bg-slate-700" />
                  <div className="h-1.5 w-3/4 rounded-sm bg-slate-200 dark:bg-slate-700" />
                </div>
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  PDF
                </span>
                <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/25 group-hover:opacity-100">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-surface px-3 py-1.5 text-xs font-medium text-foreground shadow-sm">
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </span>
                </div>
              </button>

              {/* Metadata */}
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant="secondary">{res.version}</Badge>
                    {res.isDefault && (
                      <Badge variant="default" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        Default
                      </Badge>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {formatBytes(res.sizeBytes)}
                  </span>
                </div>

                <h3 className="mt-2.5 text-sm font-semibold text-foreground break-all leading-snug">
                  {res.filename}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">{res.targetRole}</p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Uploaded {formatDate(res.uploadedAt)} · {res.pages} page{res.pages === 1 ? '' : 's'}
                </p>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                  {!res.isDefault && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-xs"
                      onClick={() => {
                        setDefaultResume(res.id)
                        toast.success(`Set ${res.filename} as default resume.`)
                      }}
                    >
                      <Star className="h-3 w-3" />
                      Set Default
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => openRename(res)}
                  >
                    <Pencil className="h-3 w-3" />
                    Rename
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-error hover:text-error ml-auto"
                    onClick={() => setDeleteTarget(res)}
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Dialog */}
      <Dialog open={Boolean(previewTarget)} onOpenChange={(o) => !o && setPreviewTarget(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{previewTarget?.filename}</DialogTitle>
            <DialogDescription>
              {previewTarget?.version} · {previewTarget ? formatBytes(previewTarget.sizeBytes) : ''}{' '}
              · Uploaded {previewTarget ? formatDate(previewTarget.uploadedAt) : ''}
            </DialogDescription>
          </DialogHeader>
          {previewTarget?.blobUrl ? (
            <iframe
              src={previewTarget.blobUrl}
              title={previewTarget.filename}
              className="h-[460px] w-full rounded-md border border-border bg-white"
            />
          ) : (
            <div className="rounded-lg border border-border bg-white text-slate-900 p-8 space-y-4 max-h-[460px] overflow-y-auto">
              <div className="border-b border-slate-200 pb-3">
                <h2 className="text-xl font-bold tracking-tight">{profile.fullName}</h2>
                <p className="text-xs text-slate-600 mt-1">
                  {profile.email} · {profile.phone} · {profile.portfolioUrl} · {profile.location}
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                  Education
                </h3>
                <p className="text-xs font-medium">{profile.university}</p>
                <p className="text-xs text-slate-600">{profile.roleTitle}</p>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                  Target Focus — {previewTarget?.targetRole}
                </h3>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Built production React & TypeScript interfaces with accessible design systems,
                  automated CI checks, and performance profiling. Reduced client bundle size by 34%
                  and shipped real-time collaborative features used by 120,000+ monthly users.
                </p>
              </div>
              <p className="text-[11px] text-slate-500 italic pt-2 border-t border-slate-200">
                Sample preview rendered for demo file. Upload your own PDF to preview the actual file inline.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPreviewTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Dialog */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Resume</DialogTitle>
            <DialogDescription>The .pdf extension is preserved automatically.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 py-2">
            <Label htmlFor="resume-rename">Filename</Label>
            <Input
              id="resume-rename"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleConfirmRename}>
              Save Name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete resume?"
        description={`Remove "${deleteTarget?.filename}" from ApplyFlow? If it is the default resume, another uploaded resume will be selected as default.`}
        confirmLabel="Delete Resume"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return
          deleteResume(deleteTarget.id)
          toast.success(`Deleted ${deleteTarget.filename}.`)
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
