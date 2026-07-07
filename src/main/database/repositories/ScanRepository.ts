import { v4 as uuidv4 } from 'uuid'
import { db } from '../database'
import type {
  ScanRecord, ScanError, ProviderHealthRecord, NotificationRecord,
  NotificationChannel, NotificationStatus, LogEntry, LogLevel, LogCategory,
  ProviderId, ProviderStatus
} from '../../../shared/types/job.types'

interface ScanRow {
  id: string; started_at: string; completed_at: string | null; duration_ms: number | null
  providers_scanned: string; providers_succeeded: string; providers_failed: string
  total_jobs_found: number; new_jobs_found: number; duplicates_skipped: number
  notifications_sent: number; errors: string; triggered_by: string
}

function rowToScanRecord(row: ScanRow): ScanRecord {
  return {
    id: row.id, startedAt: row.started_at, completedAt: row.completed_at, durationMs: row.duration_ms,
    providersScanned: JSON.parse(row.providers_scanned) as ProviderId[],
    providersSucceeded: JSON.parse(row.providers_succeeded) as ProviderId[],
    providersFailed: JSON.parse(row.providers_failed) as ProviderId[],
    totalJobsFound: row.total_jobs_found, newJobsFound: row.new_jobs_found,
    duplicatesSkipped: row.duplicates_skipped, notificationsSent: row.notifications_sent,
    errors: JSON.parse(row.errors) as ScanError[], triggeredBy: row.triggered_by as ScanRecord['triggeredBy']
  }
}

interface ProviderHealthRow {
  provider_id: string; status: string; last_scan_at: string | null; last_success_at: string | null
  last_error_at: string | null; last_error_message: string | null; consecutive_failures: number
  total_scans: number; total_jobs_found: number; average_response_time_ms: number
  rate_limit_reset_at: string | null; is_enabled: number
}

function rowToHealth(row: ProviderHealthRow): ProviderHealthRecord {
  return {
    providerId: row.provider_id as ProviderId, status: row.status as ProviderStatus,
    lastScanAt: row.last_scan_at, lastSuccessAt: row.last_success_at,
    lastErrorAt: row.last_error_at, lastErrorMessage: row.last_error_message,
    consecutiveFailures: row.consecutive_failures, totalScans: row.total_scans,
    totalJobsFound: row.total_jobs_found, averageResponseTimeMs: row.average_response_time_ms,
    rateLimitResetAt: row.rate_limit_reset_at, isEnabled: Boolean(row.is_enabled)
  }
}

interface NotifRow {
  id: string; job_id: string | null; profile_id: string | null; channel: string; status: string
  title: string; body: string; sent_at: string | null; failed_at: string | null
  failure_reason: string | null; created_at: string
}

function rowToNotif(row: NotifRow): NotificationRecord {
  return {
    id: row.id, jobId: row.job_id ?? '', profileId: row.profile_id,
    channel: row.channel as NotificationChannel, status: row.status as NotificationStatus,
    title: row.title, body: row.body, sentAt: row.sent_at, failedAt: row.failed_at,
    failureReason: row.failure_reason, createdAt: row.created_at
  }
}

interface LogRow { id: string; level: string; category: string; message: string; data: string | null; provider_id: string | null; scan_id: string | null; created_at: string }

function rowToLog(row: LogRow): LogEntry {
  return {
    id: row.id, level: row.level as LogLevel, category: row.category as LogCategory,
    message: row.message, data: row.data ? JSON.parse(row.data) as Record<string, unknown> : null,
    providerId: row.provider_id as ProviderId | null, scanId: row.scan_id, createdAt: row.created_at
  }
}

class ScanRepository {
  // ── Scan Records ──────────────────────────────────────────────────────────

  createScan(triggeredBy: ScanRecord['triggeredBy']): ScanRecord {
    const id = uuidv4(); const now = new Date().toISOString()
    db.prepare('INSERT INTO scan_records (id,started_at,triggered_by) VALUES (?,?,?)').run(id, now, triggeredBy)
    return this.findScanById(id)!
  }

  completeScan(id: string, data: {
    completedAt: string; durationMs: number; providersScanned: ProviderId[]
    providersSucceeded: ProviderId[]; providersFailed: ProviderId[]
    totalJobsFound: number; newJobsFound: number; duplicatesSkipped: number
    notificationsSent: number; errors: ScanError[]
  }): void {
    db.prepare(`UPDATE scan_records SET completed_at=?,duration_ms=?,providers_scanned=?,providers_succeeded=?,providers_failed=?,total_jobs_found=?,new_jobs_found=?,duplicates_skipped=?,notifications_sent=?,errors=? WHERE id=?`)
      .run(data.completedAt, data.durationMs, JSON.stringify(data.providersScanned), JSON.stringify(data.providersSucceeded), JSON.stringify(data.providersFailed), data.totalJobsFound, data.newJobsFound, data.duplicatesSkipped, data.notificationsSent, JSON.stringify(data.errors), id)
  }

  findScanById(id: string): ScanRecord | null {
    const row = db.prepare('SELECT * FROM scan_records WHERE id=?').get(id) as ScanRow | undefined
    return row ? rowToScanRecord(row) : null
  }

  getRecentScans(limit = 50): ScanRecord[] {
    return (db.prepare('SELECT * FROM scan_records ORDER BY started_at DESC LIMIT ?').all(limit) as ScanRow[]).map(rowToScanRecord)
  }

  getScanActivity(days = 30): Array<{ date: string; jobsFound: number; newJobs: number; scansRun: number }> {
    const rows = db.prepare(`SELECT DATE(started_at) AS date,SUM(total_jobs_found) AS jobs_found,SUM(new_jobs_found) AS new_jobs,COUNT(*) AS scans_run FROM scan_records WHERE started_at>=datetime('now','-${days} days') AND completed_at IS NOT NULL GROUP BY DATE(started_at) ORDER BY date ASC`).all() as Array<{ date: string; jobs_found: number; new_jobs: number; scans_run: number }>
    return rows.map((r) => ({ date: r.date, jobsFound: r.jobs_found, newJobs: r.new_jobs, scansRun: r.scans_run }))
  }

  // ── Provider Health ───────────────────────────────────────────────────────

  upsertProviderHealth(providerId: ProviderId, updates: Partial<Omit<ProviderHealthRecord, 'providerId'>>): void {
    db.prepare(`INSERT INTO provider_health (provider_id,status,last_scan_at,last_success_at,last_error_at,last_error_message,consecutive_failures,total_scans,total_jobs_found,average_response_time_ms,rate_limit_reset_at,is_enabled) VALUES (@provider_id,@status,@last_scan_at,@last_success_at,@last_error_at,@last_error_message,@consecutive_failures,@total_scans,@total_jobs_found,@average_response_time_ms,@rate_limit_reset_at,@is_enabled) ON CONFLICT(provider_id) DO UPDATE SET status=COALESCE(@status,status),last_scan_at=COALESCE(@last_scan_at,last_scan_at),last_success_at=COALESCE(@last_success_at,last_success_at),last_error_at=COALESCE(@last_error_at,last_error_at),last_error_message=COALESCE(@last_error_message,last_error_message),consecutive_failures=COALESCE(@consecutive_failures,consecutive_failures),total_scans=COALESCE(@total_scans,total_scans),total_jobs_found=COALESCE(@total_jobs_found,total_jobs_found),average_response_time_ms=COALESCE(@average_response_time_ms,average_response_time_ms),rate_limit_reset_at=COALESCE(@rate_limit_reset_at,rate_limit_reset_at),is_enabled=COALESCE(@is_enabled,is_enabled)`)
      .run({
        provider_id: providerId,
        status: updates.status ?? null,
        last_scan_at: updates.lastScanAt ?? null,
        last_success_at: updates.lastSuccessAt ?? null,
        last_error_at: updates.lastErrorAt ?? null,
        last_error_message: updates.lastErrorMessage ?? null,
        consecutive_failures: updates.consecutiveFailures ?? null,
        total_scans: updates.totalScans ?? null,
        total_jobs_found: updates.totalJobsFound ?? null,
        average_response_time_ms: updates.averageResponseTimeMs ?? null,
        rate_limit_reset_at: updates.rateLimitResetAt ?? null,
        is_enabled: updates.isEnabled != null ? (updates.isEnabled ? 1 : 0) : null
      })
  }

  getAllProviderHealth(): ProviderHealthRecord[] {
    return (db.prepare('SELECT * FROM provider_health').all() as ProviderHealthRow[]).map(rowToHealth)
  }

  getProviderHealth(providerId: ProviderId): ProviderHealthRecord | null {
    const row = db.prepare('SELECT * FROM provider_health WHERE provider_id=?').get(providerId) as ProviderHealthRow | undefined
    return row ? rowToHealth(row) : null
  }

  // ── Notifications ─────────────────────────────────────────────────────────

  createNotification(data: { jobId: string; profileId: string | null; channel: NotificationChannel; title: string; body: string }): NotificationRecord {
    const id = uuidv4(); const now = new Date().toISOString()
    db.prepare('INSERT INTO notification_records (id,job_id,profile_id,channel,status,title,body,created_at) VALUES (?,?,?,?,?,?,?,?)').run(id, data.jobId, data.profileId, data.channel, 'pending', data.title, data.body, now)
    return rowToNotif(db.prepare('SELECT * FROM notification_records WHERE id=?').get(id) as NotifRow)
  }

  markNotificationSent(id: string): void {
    db.prepare('UPDATE notification_records SET status=?,sent_at=? WHERE id=?').run('sent', new Date().toISOString(), id)
  }

  markNotificationFailed(id: string, reason: string): void {
    db.prepare('UPDATE notification_records SET status=?,failed_at=?,failure_reason=? WHERE id=?').run('failed', new Date().toISOString(), reason, id)
  }

  hasJobBeenNotified(jobId: string, channel: NotificationChannel): boolean {
    return db.prepare('SELECT 1 FROM notification_records WHERE job_id=? AND channel=? AND status=? LIMIT 1').get(jobId, channel, 'sent') !== undefined
  }

  getRecentNotifications(limit = 50): NotificationRecord[] {
    return (db.prepare('SELECT * FROM notification_records ORDER BY created_at DESC LIMIT ?').all(limit) as NotifRow[]).map(rowToNotif)
  }

  getPendingNotificationsCount(): number {
    return (db.prepare("SELECT COUNT(*) as c FROM notification_records WHERE status='pending'").get() as { c: number }).c
  }

  // ── Logs ──────────────────────────────────────────────────────────────────

  createLogEntry(entry: {
    level: LogLevel; category: LogCategory; message: string
    data?: Record<string, unknown>; providerId?: ProviderId; scanId?: string
  }): void {
    const id = uuidv4(); const now = new Date().toISOString()
    db.prepare('INSERT INTO log_entries (id,level,category,message,data,provider_id,scan_id,created_at) VALUES (?,?,?,?,?,?,?,?)').run(id, entry.level, entry.category, entry.message, entry.data ? JSON.stringify(entry.data) : null, entry.providerId ?? null, entry.scanId ?? null, now)
  }

  getLogEntries(filters: { level?: LogLevel; category?: LogCategory; limit?: number; offset?: number }): { entries: LogEntry[]; total: number } {
    const conditions: string[] = []
    const params: unknown[] = []
    if (filters.level) { conditions.push('level=?'); params.push(filters.level) }
    if (filters.category) { conditions.push('category=?'); params.push(filters.category) }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const limit = filters.limit ?? 100
    const offset = filters.offset ?? 0
    const total = (db.prepare(`SELECT COUNT(*) as c FROM log_entries ${where}`).get(...params) as { c: number }).c
    const entries = (db.prepare(`SELECT * FROM log_entries ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, limit, offset) as LogRow[]).map(rowToLog)
    return { entries, total }
  }

  clearLogs(): void {
    db.prepare('DELETE FROM log_entries').run()
  }
}

export const scanRepository = new ScanRepository()
