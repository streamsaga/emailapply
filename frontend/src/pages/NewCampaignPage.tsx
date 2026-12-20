import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { CampaignWizard } from '@/components/CampaignWizard'

export function NewCampaignPage() {
  const navigate = useNavigate()
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => navigate('/campaigns')}
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Campaigns
        </button>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Create Campaign
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Configure recipients, template, attachment, and schedule before giving final approval.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate('/templates')}>
            Edit Templates
          </Button>
        </div>
      </div>

      <CampaignWizard />
    </div>
  )
}
