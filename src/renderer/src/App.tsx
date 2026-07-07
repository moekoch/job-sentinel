import React, { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AppShell } from './components/layout/AppShell'
import { DashboardPage } from './pages/DashboardPage'
import { JobsPage } from './pages/JobsPage'
import { ProfilesPage } from './pages/ProfilesPage'
import { KeywordsPage } from './pages/KeywordsPage'
import { ProvidersPage } from './pages/ProvidersPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { HistoryPage } from './pages/HistoryPage'
import { LogsPage } from './pages/LogsPage'
import { SettingsPage } from './pages/SettingsPage'
import { ipcEvents } from './lib/ipc'
import { useToast } from './providers/ToastProvider'
import type { NewJobPayload } from '../../shared/types/job.types'

export default function App(): React.ReactElement {
  const queryClient = useQueryClient()
  const { info } = useToast()

  useEffect(() => {
    const unsubScanCompleted = ipcEvents.on('scanner:scanCompleted', (payload) => {
      const data = payload as { newJobsFound: number; totalJobsFound: number }
      void queryClient.invalidateQueries({ queryKey: ['jobs'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['scanner:state'] })
      if (data.newJobsFound > 0) { info(`Scan complete`, `Found ${data.newJobsFound} new job${data.newJobsFound !== 1 ? 's' : ''} (${data.totalJobsFound} total)`) }
    })
    const unsubNewMatch = ipcEvents.on('jobs:newMatchFound', (payload) => {
      const data = payload as NewJobPayload
      void queryClient.invalidateQueries({ queryKey: ['jobs'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'stats'] })
      if (data.matchedKeywords.length > 0) { info(`New match: ${data.job.title}`, `${data.job.company} • ${data.matchedKeywords.slice(0, 3).join(', ')}`) }
    })
    const unsubProviderHealth = ipcEvents.on('scanner:providerCompleted', () => {
      void queryClient.invalidateQueries({ queryKey: ['providers:health'] })
    })
    return () => { unsubScanCompleted(); unsubNewMatch(); unsubProviderHealth() }
  }, [queryClient, info])

  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'S') {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent('job-sentinel:manual-scan'))
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/jobs" element={<JobsPage />} />
        <Route path="/profiles" element={<ProfilesPage />} />
        <Route path="/keywords" element={<KeywordsPage />} />
        <Route path="/providers" element={<ProvidersPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/logs" element={<LogsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>
    </AppShell>
  )
}
