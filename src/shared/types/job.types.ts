/**
 * Core domain types for Job Sentinel.
 * Shared between main process (Node.js) and renderer (React) via IPC bridge.
 */

// ─── Provider Types ────────────────────────────────────────────────────────────

export type ProviderId =
  | 'linkedin' | 'indeed' | 'greenhouse' | 'lever' | 'workday'
  | 'ashby' | 'smartrecruiters' | 'wellfound' | 'dice' | 'builtin'
  | 'ziprecruiter' | 'glassdoor' | 'simplyhired' | 'remoteok'
  | 'weworkremotely' | 'ycombinator'

export type ProviderStatus = 'idle' | 'scanning' | 'success' | 'error' | 'rate_limited' | 'disabled'

export interface ProviderHealthRecord {
  providerId: ProviderId
  status: ProviderStatus
  lastScanAt: string | null
  lastSuccessAt: string | null
  lastErrorAt: string | null
  lastErrorMessage: string | null
  consecutiveFailures: number
  totalScans: number
  totalJobsFound: number
  averageResponseTimeMs: number
  rateLimitResetAt: string | null
  isEnabled: boolean
}

export interface ProviderConfig {
  id: ProviderId
  name: string
  baseUrl: string
  isEnabled: boolean
  requiresBrowser: boolean
  scanIntervalOverrideMs: number | null
  maxResultsPerScan: number
  concurrencyLimit: number
  requestTimeoutMs: number
  retryAttempts: number
  retryDelayMs: number
  headers: Record<string, string>
  cookies: string | null
  proxy: string | null
  notes: string
}

// ─── Job Types ─────────────────────────────────────────────────────────────────

export type JobType = 'full_time' | 'part_time' | 'contract' | 'internship' | 'freelance' | 'temporary'
export type RemoteType = 'remote' | 'hybrid' | 'onsite'
export type ExperienceLevel = 'internship' | 'entry' | 'mid' | 'senior' | 'lead' | 'executive' | 'new_grad' | 'unknown'
export type JobStatus = 'new' | 'seen' | 'bookmarked' | 'applied' | 'archived' | 'hidden'

export interface SalaryRange {
  min: number | null
  max: number | null
  currency: string
  period: 'hourly' | 'monthly' | 'yearly'
  raw: string
}

export interface Job {
  id: string
  providerId: ProviderId
  externalId: string
  sourceUrl: string
  applyUrl: string | null
  title: string
  company: string
  companyLogoUrl: string | null
  location: string
  city: string | null
  state: string | null
  country: string | null
  remoteType: RemoteType
  salary: SalaryRange | null
  jobType: JobType
  experienceLevel: ExperienceLevel
  descriptionHtml: string
  descriptionText: string
  descriptionHash: string
  tags: string[]
  requiredSkills: string[]
  preferredSkills: string[]
  visaSponsorship: boolean | null
  yearsOfExperienceRequired: number | null
  postedAt: string | null
  scrapedAt: string
  expiresAt: string | null
  status: JobStatus
  userNotes: string | null
  bookmarkedAt: string | null
  appliedAt: string | null
  archivedAt: string | null
  hiddenAt: string | null
  matchedProfileIds: string[]
  matchedKeywordIds: string[]
  matchedKeywords: string[]
  isNewMatch: boolean
  dedupeHash: string
}

export interface JobFilters {
  query?: string
  providerIds?: ProviderId[]
  statuses?: JobStatus[]
  remoteTypes?: RemoteType[]
  jobTypes?: JobType[]
  experienceLevels?: ExperienceLevel[]
  profileIds?: string[]
  keywordGroupIds?: string[]
  states?: string[]
  cities?: string[]
  companies?: string[]
  salaryMin?: number
  visaSponsorship?: boolean
  postedWithinDays?: number
  bookmarkedOnly?: boolean
  newMatchesOnly?: boolean
  sortBy?: JobSortField
  sortDirection?: 'asc' | 'desc'
  page?: number
  pageSize?: number
}

export type JobSortField = 'postedAt' | 'scrapedAt' | 'title' | 'company' | 'salaryMax'

export interface PaginatedJobs {
  jobs: Job[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

// ─── Search Profile Types ──────────────────────────────────────────────────────

export interface SearchProfile {
  id: string
  name: string
  isEnabled: boolean
  createdAt: string
  updatedAt: string
  keywords: string[]
  excludedKeywords: string[]
  titleKeywords: string[]
  companies: string[]
  excludedCompanies: string[]
  remoteTypes: RemoteType[]
  states: string[]
  cities: string[]
  countries: string[]
  jobTypes: JobType[]
  experienceLevels: ExperienceLevel[]
  salaryMin: number | null
  salaryCurrency: string
  visaSponsorship: boolean | null
  postedWithinDays: number | null
  providerIds: ProviderId[]
  enableNotifications: boolean
  notificationCooldownMinutes: number
  totalMatches: number
  lastMatchAt: string | null
}

// ─── Keyword Group Types ───────────────────────────────────────────────────────

export type KeywordGroupColor =
  | 'blue' | 'green' | 'red' | 'yellow' | 'purple'
  | 'pink' | 'orange' | 'teal' | 'indigo' | 'cyan'

export interface KeywordEntry {
  id: string
  groupId: string
  keyword: string
  isEnabled: boolean
  isCaseSensitive: boolean
  isWholeWord: boolean
  matchCount: number
  createdAt: string
}

export interface KeywordGroup {
  id: string
  name: string
  description: string
  color: KeywordGroupColor
  isEnabled: boolean
  keywords: KeywordEntry[]
  createdAt: string
  updatedAt: string
  totalMatches: number
}

// ─── Notification Types ────────────────────────────────────────────────────────

export type NotificationChannel = 'desktop' | 'email' | 'discord' | 'slack' | 'pushbullet' | 'sound'
export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'suppressed'

export interface NotificationRecord {
  id: string
  jobId: string
  profileId: string | null
  channel: NotificationChannel
  status: NotificationStatus
  title: string
  body: string
  sentAt: string | null
  failedAt: string | null
  failureReason: string | null
  createdAt: string
}

export interface NotificationSettings {
  desktopEnabled: boolean
  desktopSoundEnabled: boolean
  desktopSoundFile: string | null
  emailEnabled: boolean
  emailHost: string
  emailPort: number
  emailSecure: boolean
  emailUser: string
  emailPassword: string
  emailFrom: string
  emailTo: string[]
  discordEnabled: boolean
  discordWebhookUrl: string
  slackEnabled: boolean
  slackWebhookUrl: string
  pushbulletEnabled: boolean
  pushbulletApiKey: string
  globalCooldownMinutes: number
  batchNotifications: boolean
  batchWindowMinutes: number
}

// ─── Scheduler Types ───────────────────────────────────────────────────────────

export type ScanInterval =
  | 'manual' | '1m' | '5m' | '10m' | '15m' | '30m'
  | '1h' | '2h' | '4h' | '6h' | '12h' | 'custom'

export interface SchedulerState {
  isRunning: boolean
  interval: ScanInterval
  customIntervalMinutes: number
  lastScanAt: string | null
  nextScanAt: string | null
  currentScanId: string | null
  isPaused: boolean
}

export interface ScanError {
  providerId: ProviderId
  message: string
  code: string | null
  stack: string | null
  occurredAt: string
}

export interface ScanRecord {
  id: string
  startedAt: string
  completedAt: string | null
  durationMs: number | null
  providersScanned: ProviderId[]
  providersSucceeded: ProviderId[]
  providersFailed: ProviderId[]
  totalJobsFound: number
  newJobsFound: number
  duplicatesSkipped: number
  notificationsSent: number
  errors: ScanError[]
  triggeredBy: 'scheduler' | 'manual' | 'profile'
}

// ─── Log Types ─────────────────────────────────────────────────────────────────

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type LogCategory =
  | 'system' | 'scan' | 'provider' | 'database'
  | 'notification' | 'scheduler' | 'ipc' | 'performance'

export interface LogEntry {
  id: string
  level: LogLevel
  category: LogCategory
  message: string
  data: Record<string, unknown> | null
  providerId: ProviderId | null
  scanId: string | null
  createdAt: string
}

// ─── Dashboard Types ───────────────────────────────────────────────────────────

export interface DashboardStats {
  totalJobs: number
  jobsToday: number
  jobsThisWeek: number
  newMatches: number
  pendingNotifications: number
  topCompanies: Array<{ company: string; count: number }>
  topKeywords: Array<{ keyword: string; groupName: string; groupColor: string; matchCount: number }>
  recentAlerts: NotificationRecord[]
  scanActivity: Array<{ date: string; jobsFound: number; newJobs: number; scansRun: number }>
  providerHealth: ProviderHealthRecord[]
}

// ─── App Settings ──────────────────────────────────────────────────────────────

export interface AppSettings {
  theme: 'light' | 'dark' | 'system'
  language: string
  databasePath: string
  backupPath: string
  logFilePath: string
  logLevel: LogLevel
  scheduler: {
    interval: ScanInterval
    customIntervalMinutes: number
    autoStartOnLaunch: boolean
    scanOnStartup: boolean
  }
  concurrency: {
    maxProviderConcurrency: number
    requestTimeoutMs: number
    retryAttempts: number
    retryDelayMs: number
  }
  notifications: NotificationSettings
  autoUpdate: boolean
  minimizeToTray: boolean
  startMinimized: boolean
}

// ─── IPC Payload Types ─────────────────────────────────────────────────────────

export interface NewJobPayload {
  job: Job
  matchedProfileIds: string[]
  matchedKeywordIds: string[]
  matchedKeywords: string[]
}

// ─── IPC Channel Types ─────────────────────────────────────────────────────────

export type IpcChannel =
  | 'jobs:query' | 'jobs:getById' | 'jobs:updateStatus' | 'jobs:updateNotes'
  | 'jobs:exportCsv' | 'jobs:exportJson' | 'jobs:delete'
  | 'profiles:getAll' | 'profiles:create' | 'profiles:update' | 'profiles:delete' | 'profiles:toggle'
  | 'keywords:getAll' | 'keywords:createGroup' | 'keywords:updateGroup' | 'keywords:deleteGroup'
  | 'keywords:addKeyword' | 'keywords:updateKeyword' | 'keywords:deleteKeyword'
  | 'keywords:toggleGroup' | 'keywords:toggleKeyword'
  | 'providers:getAll' | 'providers:getHealth' | 'providers:update' | 'providers:toggle'
  | 'scanner:start' | 'scanner:stop' | 'scanner:pause' | 'scanner:resume'
  | 'scanner:triggerManual' | 'scanner:getState' | 'scanner:getScanHistory'
  | 'notifications:getSettings' | 'notifications:updateSettings'
  | 'notifications:test' | 'notifications:getHistory'
  | 'dashboard:getStats'
  | 'logs:getEntries' | 'logs:clear'
  | 'settings:get' | 'settings:update' | 'settings:reset'
  | 'settings:openDatabaseFolder' | 'settings:exportBackup'
  | 'app:getVersion' | 'app:quit'

export type IpcPushEvent =
  | 'scanner:scanStarted'
  | 'scanner:scanCompleted'
  | 'scanner:providerStarted'
  | 'scanner:providerCompleted'
  | 'scanner:progress'
  | 'jobs:newMatchFound'
  | 'app:updateAvailable'
