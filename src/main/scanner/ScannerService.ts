import { BrowserWindow } from 'electron'
import type { ScanRecord, SchedulerState, ScanInterval, ProviderId, ScanError, NewJobPayload } from '../../shared/types/job.types'
import { SCAN_INTERVAL_OPTIONS } from '../../shared/constants'
import { providerRegistry } from '../providers/ProviderRegistry'
import { jobRepository } from '../database/repositories/JobRepository'
import { profileRepository } from '../database/repositories/ProfileRepository'
import { keywordRepository } from '../database/repositories/KeywordRepository'
import { scanRepository } from '../database/repositories/ScanRepository'
import { matchingEngine } from '../services/matchingEngine'
import { notificationService } from '../notifications/NotificationService'
import { logger } from '../services/logger'

class ScannerService {
  private schedulerTimer: NodeJS.Timeout | null = null
  private currentScanAbortController: AbortController | null = null
  private currentScanId: string | null = null
  private isScanning = false
  private isPaused = false

  private state: SchedulerState = {
    isRunning: false, interval: '15m', customIntervalMinutes: 20,
    lastScanAt: null, nextScanAt: null, currentScanId: null, isPaused: false
  }

  getState(): SchedulerState { return { ...this.state } }

  start(interval: ScanInterval, customIntervalMinutes: number, startNow = false): void {
    this.stop()
    this.state.isRunning = true
    this.state.interval = interval
    this.state.customIntervalMinutes = customIntervalMinutes
    this.state.isPaused = false
    const intervalMs = this.resolveIntervalMs(interval, customIntervalMinutes)
    if (intervalMs === null) {
      if (startNow) { void this.triggerScan('manual') }
      return
    }
    if (startNow) { void this.triggerScan('scheduler') }
    this.schedulerTimer = setInterval(() => {
      if (!this.isPaused && !this.isScanning) { void this.triggerScan('scheduler') }
    }, intervalMs)
    this.state.nextScanAt = new Date(Date.now() + intervalMs).toISOString()
    logger.info('scheduler', `Scheduler started: ${interval}`)
  }

  stop(): void {
    if (this.schedulerTimer) { clearInterval(this.schedulerTimer); this.schedulerTimer = null }
    this.state.isRunning = false; this.state.nextScanAt = null
  }

  pause(): void { this.isPaused = true; this.state.isPaused = true }
  resume(): void { this.isPaused = false; this.state.isPaused = false }
  async triggerManual(): Promise<ScanRecord> { return this.triggerScan('manual') }

  cancelCurrentScan(): void {
    if (this.currentScanAbortController) { this.currentScanAbortController.abort() }
  }

  private async triggerScan(triggeredBy: ScanRecord['triggeredBy']): Promise<ScanRecord> {
    if (this.isScanning) { return scanRepository.findScanById(this.currentScanId ?? '')! }
    this.isScanning = true
    this.currentScanAbortController = new AbortController()
    const scanRecord = scanRepository.createScan(triggeredBy)
    this.currentScanId = scanRecord.id
    this.state.currentScanId = scanRecord.id
    logger.info('scanner', `Starting scan ${scanRecord.id}`, { triggeredBy })
    this.emit('scanner:scanStarted', { scanId: scanRecord.id, triggeredBy })
    const startAt = Date.now()
    const providersScanned: ProviderId[] = []
    const providersSucceeded: ProviderId[] = []
    const providersFailed: ProviderId[] = []
    const allErrors: ScanError[] = []
    let totalJobsFound = 0; let newJobsFound = 0; let duplicatesSkipped = 0; let notificationsSent = 0
    try {
      const enabledProviders = providerRegistry.getEnabled()
      const profiles = profileRepository.getEnabled()
      const keywordGroups = keywordRepository.getAll()
      const signal = this.currentScanAbortController.signal
      const concurrencyLimit = 3
      const providerBatches = this.chunkArray(enabledProviders, concurrencyLimit)
      for (const batch of providerBatches) {
        if (signal.aborted) { break }
        await Promise.all(batch.map(async (provider) => {
          this.emit('scanner:providerStarted', { providerId: provider.id, scanId: scanRecord.id })
          scanRepository.upsertProviderHealth(provider.id, { status: 'scanning', lastScanAt: new Date().toISOString() })
          providersScanned.push(provider.id)
          const providerStart = Date.now()
          try {
            const result = await provider.scan({ profiles, scanId: scanRecord.id, signal })
            const durationMs = Date.now() - providerStart
            let providerNewJobs = 0; let providerDuplicates = 0
            for (const job of result.jobs) {
              if (signal.aborted) { break }
              if (jobRepository.existsByDedupeHash(job.dedupeHash)) { providerDuplicates++; continue }
              const matchResult = matchingEngine.evaluate(job, profiles, keywordGroups)
              const enrichedJob = { ...job, matchedProfileIds: matchResult.matchedProfileIds, matchedKeywordIds: matchResult.matchedKeywordIds, matchedKeywords: matchResult.matchedKeywords, isNewMatch: matchResult.isMatch }
              const wasInserted = jobRepository.insert(enrichedJob)
              if (!wasInserted) { providerDuplicates++; continue }
              providerNewJobs++
              if (matchResult.isMatch) {
                for (const profileId of matchResult.matchedProfileIds) { profileRepository.incrementMatchCount(profileId) }
                for (const keywordId of matchResult.matchedKeywordIds) { keywordRepository.incrementMatchCount(keywordId) }
                const payload: NewJobPayload = { job: enrichedJob, matchedProfileIds: matchResult.matchedProfileIds, matchedKeywordIds: matchResult.matchedKeywordIds, matchedKeywords: matchResult.matchedKeywords }
                this.emit('jobs:newMatchFound', payload)
                try {
                  const sent = await notificationService.notifyNewMatch(enrichedJob, profiles.filter((p) => matchResult.matchedProfileIds.includes(p.id)))
                  notificationsSent += sent
                } catch (notifErr) {
                  logger.error('notification', `Notification failed: ${notifErr instanceof Error ? notifErr.message : String(notifErr)}`)
                }
              }
            }
            totalJobsFound += result.jobs.length
            newJobsFound += providerNewJobs
            duplicatesSkipped += providerDuplicates
            allErrors.push(...result.errors)
            if (result.errors.length === 0) {
              providersSucceeded.push(provider.id)
              scanRepository.upsertProviderHealth(provider.id, { status: 'success', lastSuccessAt: new Date().toISOString(), consecutiveFailures: 0, totalScans: 0, averageResponseTimeMs: durationMs, totalJobsFound: providerNewJobs })
            } else {
              providersFailed.push(provider.id)
              scanRepository.upsertProviderHealth(provider.id, { status: 'error', lastErrorAt: new Date().toISOString(), lastErrorMessage: result.errors[0]?.message ?? 'Unknown error' })
            }
            this.emit('scanner:providerCompleted', { providerId: provider.id, jobsFound: result.jobs.length, newJobs: providerNewJobs, errors: result.errors.length })
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err)
            providersFailed.push(provider.id)
            allErrors.push({ providerId: provider.id, message: errMsg, code: null, stack: null, occurredAt: new Date().toISOString() })
            scanRepository.upsertProviderHealth(provider.id, { status: 'error', lastErrorAt: new Date().toISOString(), lastErrorMessage: errMsg })
          }
        }))
      }
    } finally {
      const durationMs = Date.now() - startAt
      const completedAt = new Date().toISOString()
      scanRepository.completeScan(scanRecord.id, { completedAt, durationMs, providersScanned, providersSucceeded, providersFailed, totalJobsFound, newJobsFound, duplicatesSkipped, notificationsSent, errors: allErrors })
      this.state.lastScanAt = completedAt
      if (this.state.isRunning) {
        const intervalMs = this.resolveIntervalMs(this.state.interval, this.state.customIntervalMinutes)
        if (intervalMs) { this.state.nextScanAt = new Date(Date.now() + intervalMs).toISOString() }
      }
      this.isScanning = false
      this.currentScanId = null
      this.state.currentScanId = null
      this.emit('scanner:scanCompleted', { scanId: scanRecord.id, totalJobsFound, newJobsFound, durationMs, errors: allErrors.length })
      logger.info('scanner', `Scan completed: ${newJobsFound} new jobs in ${durationMs}ms`)
    }
    return scanRepository.findScanById(scanRecord.id) ?? scanRecord
  }

  private emit(channel: string, payload: unknown): void {
    const wins = BrowserWindow.getAllWindows()
    for (const win of wins) {
      if (!win.isDestroyed()) { win.webContents.send(channel, payload) }
    }
  }

  private chunkArray<T>(arr: T[], size: number): T[][] {
    const chunks: T[][] = []
    for (let i = 0; i < arr.length; i += size) { chunks.push(arr.slice(i, i + size)) }
    return chunks
  }

  private resolveIntervalMs(interval: ScanInterval, customMinutes: number): number | null {
    if (interval === 'custom') { return customMinutes * 60_000 }
    const option = SCAN_INTERVAL_OPTIONS.find((o) => o.value === interval)
    return option?.ms ?? null
  }
}

export const scannerService = new ScannerService()
