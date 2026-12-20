import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ThemeProvider, useTheme } from '@/context/ThemeContext'
import { AppProvider } from '@/context/AppContext'
import { Layout } from '@/components/Layout'
import { DashboardPage } from '@/pages/DashboardPage'
import { CompaniesPage } from '@/pages/CompaniesPage'
import { TemplatesPage } from '@/pages/TemplatesPage'
import { ResumesPage } from '@/pages/ResumesPage'
import { CampaignsPage } from '@/pages/CampaignsPage'
import { NewCampaignPage } from '@/pages/NewCampaignPage'
import { QueuePage } from '@/pages/QueuePage'
import { RepliesPage } from '@/pages/RepliesPage'
import { AnalyticsPage } from '@/pages/AnalyticsPage'
import { SettingsPage } from '@/pages/SettingsPage'

function AppShell() {
  const { theme } = useTheme()
  return (
    <TooltipProvider delayDuration={180}>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/companies" element={<CompaniesPage />} />
            <Route path="/templates" element={<TemplatesPage />} />
            <Route path="/resumes" element={<ResumesPage />} />
            <Route path="/campaigns" element={<CampaignsPage />} />
            <Route path="/campaigns/new" element={<NewCampaignPage />} />
            <Route path="/queue" element={<QueuePage />} />
            <Route path="/replies" element={<RepliesPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
      <Toaster
        position="bottom-right"
        theme={theme}
        richColors
        toastOptions={{
          style: {
            borderRadius: '8px',
            fontSize: '13px',
          },
        }}
      />
    </TooltipProvider>
  )
}

export function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ThemeProvider>
  )
}

export default App
