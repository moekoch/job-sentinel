/**
 * Application-wide constants shared between main and renderer processes.
 */
import type { ProviderId, ScanInterval, AppSettings } from '../types/job.types'

// ─── Database ──────────────────────────────────────────────────────────────────

export const DB_SCHEMA_VERSION = 1
export const DEDUPE_HASH_ALGO = 'sha256'
export const JOB_TABLE_PAGE_SIZE = 50

// ─── Playwright ────────────────────────────────────────────────────────────────

export const PLAYWRIGHT_TIMEOUT_MS = 30_000

// ─── Provider Metadata ─────────────────────────────────────────────────────────

export interface ProviderMeta {
  id: ProviderId
  name: string
  baseUrl: string
  requiresBrowser: boolean
  defaultEnabled: boolean
  description: string
  logoUrl: string | null
}

export const PROVIDER_METADATA: Record<ProviderId, ProviderMeta> = {
  greenhouse: {
    id: 'greenhouse',
    name: 'Greenhouse',
    baseUrl: 'https://boards-api.greenhouse.io',
    requiresBrowser: false,
    defaultEnabled: true,
    description: 'ATS used by many top tech companies. Public API available.',
    logoUrl: null
  },
  lever: {
    id: 'lever',
    name: 'Lever',
    baseUrl: 'https://api.lever.co',
    requiresBrowser: false,
    defaultEnabled: true,
    description: 'ATS with a public JSON API for job postings.',
    logoUrl: null
  },
  ashby: {
    id: 'ashby',
    name: 'Ashby',
    baseUrl: 'https://api.ashbyhq.com',
    requiresBrowser: false,
    defaultEnabled: true,
    description: 'Modern ATS popular among YC-backed startups.',
    logoUrl: null
  },
  remoteok: {
    id: 'remoteok',
    name: 'Remote OK',
    baseUrl: 'https://remoteok.com',
    requiresBrowser: false,
    defaultEnabled: true,
    description: 'Remote-focused job board with a public JSON API.',
    logoUrl: null
  },
  ycombinator: {
    id: 'ycombinator',
    name: 'Y Combinator',
    baseUrl: 'https://news.ycombinator.com',
    requiresBrowser: false,
    defaultEnabled: true,
    description: 'HN "Who is Hiring?" monthly thread parsed via Algolia.',
    logoUrl: null
  },
  linkedin: {
    id: 'linkedin',
    name: 'LinkedIn',
    baseUrl: 'https://www.linkedin.com',
    requiresBrowser: true,
    defaultEnabled: false,
    description: 'Largest professional network. Requires browser automation.',
    logoUrl: null
  },
  indeed: {
    id: 'indeed',
    name: 'Indeed',
    baseUrl: 'https://www.indeed.com',
    requiresBrowser: true,
    defaultEnabled: false,
    description: 'One of the largest general job boards.',
    logoUrl: null
  },
  workday: {
    id: 'workday',
    name: 'Workday',
    baseUrl: 'https://workday.com',
    requiresBrowser: true,
    defaultEnabled: false,
    description: 'Enterprise ATS used by large corporations.',
    logoUrl: null
  },
  smartrecruiters: {
    id: 'smartrecruiters',
    name: 'SmartRecruiters',
    baseUrl: 'https://careers.smartrecruiters.com',
    requiresBrowser: false,
    defaultEnabled: false,
    description: 'ATS with a public job posting API.',
    logoUrl: null
  },
  wellfound: {
    id: 'wellfound',
    name: 'Wellfound',
    baseUrl: 'https://wellfound.com',
    requiresBrowser: true,
    defaultEnabled: false,
    description: 'Startup-focused job board (formerly AngelList Talent).',
    logoUrl: null
  },
  dice: {
    id: 'dice',
    name: 'Dice',
    baseUrl: 'https://www.dice.com',
    requiresBrowser: false,
    defaultEnabled: false,
    description: 'Tech-focused job board with API access.',
    logoUrl: null
  },
  builtin: {
    id: 'builtin',
    name: 'Built In',
    baseUrl: 'https://builtin.com',
    requiresBrowser: false,
    defaultEnabled: false,
    description: 'Tech community job board with city-specific boards.',
    logoUrl: null
  },
  ziprecruiter: {
    id: 'ziprecruiter',
    name: 'ZipRecruiter',
    baseUrl: 'https://www.ziprecruiter.com',
    requiresBrowser: true,
    defaultEnabled: false,
    description: 'AI-powered job marketplace.',
    logoUrl: null
  },
  glassdoor: {
    id: 'glassdoor',
    name: 'Glassdoor',
    baseUrl: 'https://www.glassdoor.com',
    requiresBrowser: true,
    defaultEnabled: false,
    description: 'Job board with company reviews and salary data.',
    logoUrl: null
  },
  simplyhired: {
    id: 'simplyhired',
    name: 'SimplyHired',
    baseUrl: 'https://www.simplyhired.com',
    requiresBrowser: false,
    defaultEnabled: false,
    description: 'General job aggregator.',
    logoUrl: null
  },
  weworkremotely: {
    id: 'weworkremotely',
    name: 'We Work Remotely',
    baseUrl: 'https://weworkremotely.com',
    requiresBrowser: false,
    defaultEnabled: false,
    description: 'Remote-only job board with RSS feeds.',
    logoUrl: null
  }
}

export const ALL_PROVIDER_IDS: ProviderId[] = Object.keys(PROVIDER_METADATA) as ProviderId[]

// ─── Scan Intervals ────────────────────────────────────────────────────────────

export const SCAN_INTERVAL_OPTIONS: Array<{ value: ScanInterval; label: string; ms: number | null }> = [
  { value: 'manual', label: 'Manual only', ms: null },
  { value: '1m', label: 'Every 1 minute', ms: 60_000 },
  { value: '5m', label: 'Every 5 minutes', ms: 5 * 60_000 },
  { value: '10m', label: 'Every 10 minutes', ms: 10 * 60_000 },
  { value: '15m', label: 'Every 15 minutes', ms: 15 * 60_000 },
  { value: '30m', label: 'Every 30 minutes', ms: 30 * 60_000 },
  { value: '1h', label: 'Every hour', ms: 60 * 60_000 },
  { value: '2h', label: 'Every 2 hours', ms: 2 * 60 * 60_000 },
  { value: '4h', label: 'Every 4 hours', ms: 4 * 60 * 60_000 },
  { value: '6h', label: 'Every 6 hours', ms: 6 * 60 * 60_000 },
  { value: '12h', label: 'Every 12 hours', ms: 12 * 60 * 60_000 },
  { value: 'custom', label: 'Custom interval', ms: null }
]

// ─── Default App Settings ──────────────────────────────────────────────────────

export const DEFAULT_NOTIFICATION_SETTINGS = {
  desktopEnabled: true,
  desktopSoundEnabled: true,
  desktopSoundFile: null,
  emailEnabled: false,
  emailHost: '',
  emailPort: 587,
  emailSecure: false,
  emailUser: '',
  emailPassword: '',
  emailFrom: '',
  emailTo: [],
  discordEnabled: false,
  discordWebhookUrl: '',
  slackEnabled: false,
  slackWebhookUrl: '',
  pushbulletEnabled: false,
  pushbulletApiKey: '',
  globalCooldownMinutes: 60,
  batchNotifications: false,
  batchWindowMinutes: 5
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'en',
  databasePath: '',
  backupPath: '',
  logFilePath: '',
  logLevel: 'info',
  scheduler: {
    interval: '15m',
    customIntervalMinutes: 20,
    autoStartOnLaunch: true,
    scanOnStartup: true
  },
  concurrency: {
    maxProviderConcurrency: 3,
    requestTimeoutMs: 30_000,
    retryAttempts: 3,
    retryDelayMs: 2_000
  },
  notifications: DEFAULT_NOTIFICATION_SETTINGS,
  autoUpdate: true,
  minimizeToTray: true,
  startMinimized: false
}

// ─── Keyboard Shortcuts ────────────────────────────────────────────────────────

export const KEYBOARD_SHORTCUTS = {
  MANUAL_SCAN: 'CommandOrControl+Shift+S',
  TOGGLE_SIDEBAR: 'CommandOrControl+B',
  FOCUS_SEARCH: 'CommandOrControl+F',
  GO_DASHBOARD: 'CommandOrControl+1',
  GO_JOBS: 'CommandOrControl+2',
  GO_PROFILES: 'CommandOrControl+3',
  GO_KEYWORDS: 'CommandOrControl+4',
  GO_SETTINGS: 'CommandOrControl+,',
  QUIT: 'CommandOrControl+Q'
} as const
