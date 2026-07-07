import { ipcMain, shell, app, dialog } from 'electron'
import fs from 'fs'
import type { JobFilters, JobStatus, SearchProfile, ProviderId, NotificationChannel, LogLevel, LogCategory } from '../../shared/types/job.types'
import { jobRepository } from '../database/repositories/JobRepository'
import { profileRepository } from '../database/repositories/ProfileRepository'
import { keywordRepository } from '../database/repositories/KeywordRepository'
import { scanRepository } from '../database/repositories/ScanRepository'
import { providerRegistry } from '../providers/ProviderRegistry'
import { scannerService } from '../scanner/ScannerService'
import { notificationService } from '../notifications/NotificationService'
import { settingsService } from '../services/settingsService'
import { logger } from '../services/logger'
import { db } from '../database/database'

type IpcResponse<T> = { success: true; data: T } | { success: false; error: string }

function handle<T>(channel: string, handler: (event: Electron.IpcMainInvokeEvent, ...args: unknown[]) => Promise<T> | T): void {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      const data = await handler(event, ...args)
      return { success: true, data } satisfies IpcResponse<T>
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      logger.error('ipc', `Handler error on "${channel}": ${error}`)
      return { success: false, error } satisfies IpcResponse<T>
    }
  })
}

export function registerIpcHandlers(): void {
  // ── Jobs ──────────────────────────────────────────────────────────────────
  handle('jobs:query', (_e, filters: JobFilters) => jobRepository.query(filters))
  handle('jobs:getById', (_e, id: string) => jobRepository.findById(id))
  handle('jobs:updateStatus', (_e, id: string, status: JobStatus) => { jobRepository.updateStatus(id, status); return true })
  handle('jobs:updateNotes', (_e, id: string, notes: string) => { jobRepository.updateNotes(id, notes); return true })
  handle('jobs:delete', (_e, id: string) => { jobRepository.delete(id); return true })

  handle('jobs:exportCsv', async (_e, filters: JobFilters) => {
    const jobs = jobRepository.exportAll(filters)
    const headers = ['ID','Title','Company','Location','Remote Type','Job Type','Experience Level','Salary Min','Salary Max','Provider','Source URL','Posted At','Scraped At','Status','Matched Keywords']
    const rows = jobs.map((j) => [j.id, j.title, j.company, j.location, j.remoteType, j.jobType, j.experienceLevel, j.salary?.min ?? '', j.salary?.max ?? '', j.providerId, j.sourceUrl, j.postedAt ?? '', j.scrapedAt, j.status, j.matchedKeywords.join('; ')])
    const csvContent = [headers.join(','), ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))].join('\n')
    const result = await dialog.showSaveDialog({ title: 'Export Jobs as CSV', defaultPath: `job-sentinel-export-${new Date().toISOString().slice(0,10)}.csv`, filters: [{ name: 'CSV Files', extensions: ['csv'] }] })
    if (!result.canceled && result.filePath) { fs.writeFileSync(result.filePath, csvContent, 'utf-8'); return { exported: jobs.length, filePath: result.filePath } }
    return { exported: 0, filePath: null }
  })

  handle('jobs:exportJson', async (_e, filters: JobFilters) => {
    const jobs = jobRepository.exportAll(filters)
    const result = await dialog.showSaveDialog({ title: 'Export Jobs as JSON', defaultPath: `job-sentinel-export-${new Date().toISOString().slice(0,10)}.json`, filters: [{ name: 'JSON Files', extensions: ['json'] }] })
    if (!result.canceled && result.filePath) { fs.writeFileSync(result.filePath, JSON.stringify(jobs, null, 2), 'utf-8'); return { exported: jobs.length, filePath: result.filePath } }
    return { exported: 0, filePath: null }
  })

  // ── Profiles ──────────────────────────────────────────────────────────────
  handle('profiles:getAll', () => profileRepository.getAll())
  handle('profiles:create', (_e, profile: Omit<SearchProfile, 'id' | 'createdAt' | 'updatedAt' | 'totalMatches' | 'lastMatchAt'>) => profileRepository.create(profile))
  handle('profiles:update', (_e, id: string, updates: Partial<SearchProfile>) => profileRepository.update(id, updates))
  handle('profiles:delete', (_e, id: string) => { profileRepository.delete(id); return true })
  handle('profiles:toggle', (_e, id: string, isEnabled: boolean) => { profileRepository.toggle(id, isEnabled); return true })

  // ── Keywords ──────────────────────────────────────────────────────────────
  handle('keywords:getAll', () => keywordRepository.getAll())
  handle('keywords:createGroup', (_e, data: { name: string; description: string; color: string; isEnabled: boolean }) => keywordRepository.createGroup(data as Parameters<typeof keywordRepository.createGroup>[0]))
  handle('keywords:updateGroup', (_e, id: string, data: Record<string, unknown>) => keywordRepository.updateGroup(id, data as Parameters<typeof keywordRepository.updateGroup>[1]))
  handle('keywords:deleteGroup', (_e, id: string) => { keywordRepository.deleteGroup(id); return true })
  handle('keywords:addKeyword', (_e, groupId: string, data: { keyword: string; isEnabled: boolean; isCaseSensitive: boolean; isWholeWord: boolean }) => keywordRepository.addKeyword(groupId, data))
  handle('keywords:updateKeyword', (_e, id: string, data: Record<string, unknown>) => keywordRepository.updateKeyword(id, data as Parameters<typeof keywordRepository.updateKeyword>[1]))
  handle('keywords:deleteKeyword', (_e, id: string) => { keywordRepository.deleteKeyword(id); return true })
  handle('keywords:toggleGroup', (_e, id: string, isEnabled: boolean) => { keywordRepository.toggleGroup(id, isEnabled); return true })
  handle('keywords:toggleKeyword', (_e, id: string, isEnabled: boolean) => { keywordRepository.toggleKeyword(id, isEnabled); return true })

  // ── Providers ─────────────────────────────────────────────────────────────
  handle('providers:getAll', () => providerRegistry.getAllConfigs())
  handle('providers:getHealth', () => scanRepository.getAllProviderHealth())
  handle('providers:update', (_e, id: ProviderId, config: Record<string, unknown>) => {
    const configs = providerRegistry.getAllConfigs()
    const existing = configs.find((c) => c.id === id)
    if (!existing) { throw new Error(`Provider ${id} not found`) }
    const merged = { ...existing, ...config }
    providerRegistry.updateConfig(id, merged)
    return merged
  })
  handle('providers:toggle', (_e, id: ProviderId, isEnabled: boolean) => { providerRegistry.toggleProvider(id, isEnabled); return true })

  // ── Scanner ───────────────────────────────────────────────────────────────
  handle('scanner:start', (_e, interval: string, customMinutes: number, startNow: boolean) => {
    scannerService.start(interval as import('../../shared/types/job.types').ScanInterval, customMinutes, startNow)
    return scannerService.getState()
  })
  handle('scanner:stop', () => { scannerService.stop(); return scannerService.getState() })
  handle('scanner:pause', () => { scannerService.pause(); return scannerService.getState() })
  handle('scanner:resume', () => { scannerService.resume(); return scannerService.getState() })
  handle('scanner:triggerManual', () => scannerService.triggerManual())
  handle('scanner:getState', () => scannerService.getState())
  handle('scanner:getScanHistory', (_e, limit?: number) => scanRepository.getRecentScans(limit))

  // ── Notifications ─────────────────────────────────────────────────────────
  handle('notifications:getSettings', () => settingsService.get().notifications)
  handle('notifications:updateSettings', (_e, settings: Record<string, unknown>) => { settingsService.update({ notifications: settings as import('../../shared/types/job.types').NotificationSettings }); return true })
  handle('notifications:test', (_e, channel: NotificationChannel) => notificationService.sendTest(channel))
  handle('notifications:getHistory', (_e, limit?: number) => scanRepository.getRecentNotifications(limit))

  // ── Dashboard ─────────────────────────────────────────────────────────────
  handle('dashboard:getStats', () => {
    const jobStats = jobRepository.getDashboardStats()
    const scanActivity = scanRepository.getScanActivity(30)
    const providerHealth = scanRepository.getAllProviderHealth()
    const recentAlerts = scanRepository.getRecentNotifications(10)
    const topKeywords = keywordRepository.getTopKeywords(10)
    const pendingNotifications = scanRepository.getPendingNotificationsCount()
    return { ...jobStats, pendingNotifications, scanActivity, providerHealth, recentAlerts, topKeywords }
  })

  // ── Logs ──────────────────────────────────────────────────────────────────
  handle('logs:getEntries', (_e, filters: { level?: LogLevel; category?: LogCategory; limit?: number; offset?: number }) => scanRepository.getLogEntries(filters ?? {}))
  handle('logs:clear', () => { scanRepository.clearLogs(); return true })

  // ── Settings ──────────────────────────────────────────────────────────────
  handle('settings:get', () => settingsService.get())
  handle('settings:update', (_e, partial: Record<string, unknown>) => { settingsService.update(partial as Partial<import('../../shared/types/job.types').AppSettings>); return settingsService.get() })
  handle('settings:reset', () => { settingsService.reset(); return settingsService.get() })
  handle('settings:openDatabaseFolder', () => { void shell.showItemInFolder(db.getPath()); return true })
  handle('settings:exportBackup', async () => {
    const result = await dialog.showSaveDialog({ title: 'Export Database Backup', defaultPath: `job-sentinel-backup-${new Date().toISOString().slice(0,10)}.db`, filters: [{ name: 'SQLite Database', extensions: ['db'] }] })
    if (!result.canceled && result.filePath) {
      db.checkpoint()
      fs.copyFileSync(db.getPath(), result.filePath)
      return { success: true, filePath: result.filePath }
    }
    return { success: false, filePath: null }
  })

  // ── App ───────────────────────────────────────────────────────────────────
  handle('app:getVersion', () => app.getVersion())
  handle('app:quit', () => { app.quit(); return true })

  logger.info('ipc', 'All IPC handlers registered')
}
