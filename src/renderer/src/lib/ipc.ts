import type {
  Job, JobFilters, PaginatedJobs, JobStatus, SearchProfile, KeywordGroup, KeywordEntry,
  ProviderId, ProviderConfig, ProviderHealthRecord, NotificationChannel, NotificationRecord,
  NotificationSettings, LogEntry, LogLevel, LogCategory, ScanRecord, SchedulerState,
  DashboardStats, AppSettings, IpcPushEvent
} from '../../../shared/types/job.types'

declare global {
  interface Window {
    ipc: {
      invoke: <T = unknown>(channel: string, ...args: unknown[]) => Promise<{ success: true; data: T } | { success: false; error: string }>
      on: (channel: IpcPushEvent, listener: (payload: unknown) => void) => () => void
      once: (channel: IpcPushEvent, listener: (payload: unknown) => void) => void
      platform: NodeJS.Platform
      isDev: boolean
    }
  }
}

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const response = await window.ipc.invoke<T>(channel, ...args)
  if (!response.success) { throw new Error(response.error) }
  return response.data
}

export const jobsApi = {
  query: (filters: JobFilters) => invoke<PaginatedJobs>('jobs:query', filters),
  getById: (id: string) => invoke<Job | null>('jobs:getById', id),
  updateStatus: (id: string, status: JobStatus) => invoke<boolean>('jobs:updateStatus', id, status),
  updateNotes: (id: string, notes: string) => invoke<boolean>('jobs:updateNotes', id, notes),
  exportCsv: (filters: JobFilters) => invoke<{ exported: number; filePath: string | null }>('jobs:exportCsv', filters),
  exportJson: (filters: JobFilters) => invoke<{ exported: number; filePath: string | null }>('jobs:exportJson', filters),
  delete: (id: string) => invoke<boolean>('jobs:delete', id)
}

export const profilesApi = {
  getAll: () => invoke<SearchProfile[]>('profiles:getAll'),
  create: (profile: Omit<SearchProfile, 'id' | 'createdAt' | 'updatedAt' | 'totalMatches' | 'lastMatchAt'>) => invoke<SearchProfile>('profiles:create', profile),
  update: (id: string, updates: Partial<SearchProfile>) => invoke<SearchProfile | null>('profiles:update', id, updates),
  delete: (id: string) => invoke<boolean>('profiles:delete', id),
  toggle: (id: string, isEnabled: boolean) => invoke<boolean>('profiles:toggle', id, isEnabled)
}

export const keywordsApi = {
  getAll: () => invoke<KeywordGroup[]>('keywords:getAll'),
  createGroup: (data: { name: string; description: string; color: string; isEnabled: boolean }) => invoke<KeywordGroup>('keywords:createGroup', data),
  updateGroup: (id: string, data: Partial<KeywordGroup>) => invoke<KeywordGroup | null>('keywords:updateGroup', id, data),
  deleteGroup: (id: string) => invoke<boolean>('keywords:deleteGroup', id),
  addKeyword: (groupId: string, data: { keyword: string; isEnabled: boolean; isCaseSensitive: boolean; isWholeWord: boolean }) => invoke<KeywordEntry>('keywords:addKeyword', groupId, data),
  updateKeyword: (id: string, data: Partial<KeywordEntry>) => invoke<KeywordEntry | null>('keywords:updateKeyword', id, data),
  deleteKeyword: (id: string) => invoke<boolean>('keywords:deleteKeyword', id),
  toggleGroup: (id: string, isEnabled: boolean) => invoke<boolean>('keywords:toggleGroup', id, isEnabled),
  toggleKeyword: (id: string, isEnabled: boolean) => invoke<boolean>('keywords:toggleKeyword', id, isEnabled)
}

export const providersApi = {
  getAll: () => invoke<ProviderConfig[]>('providers:getAll'),
  getHealth: () => invoke<ProviderHealthRecord[]>('providers:getHealth'),
  update: (id: ProviderId, config: Partial<ProviderConfig>) => invoke<ProviderConfig>('providers:update', id, config),
  toggle: (id: ProviderId, isEnabled: boolean) => invoke<boolean>('providers:toggle', id, isEnabled)
}

export const scannerApi = {
  start: (interval: string, customMinutes: number, startNow: boolean) => invoke<SchedulerState>('scanner:start', interval, customMinutes, startNow),
  stop: () => invoke<SchedulerState>('scanner:stop'),
  pause: () => invoke<SchedulerState>('scanner:pause'),
  resume: () => invoke<SchedulerState>('scanner:resume'),
  triggerManual: () => invoke<ScanRecord>('scanner:triggerManual'),
  getState: () => invoke<SchedulerState>('scanner:getState'),
  getScanHistory: (limit?: number) => invoke<ScanRecord[]>('scanner:getScanHistory', limit)
}

export const notificationsApi = {
  getSettings: () => invoke<NotificationSettings>('notifications:getSettings'),
  updateSettings: (settings: NotificationSettings) => invoke<boolean>('notifications:updateSettings', settings),
  test: (channel: NotificationChannel) => invoke<{ success: boolean; error: string | null }>('notifications:test', channel),
  getHistory: (limit?: number) => invoke<NotificationRecord[]>('notifications:getHistory', limit)
}

export const dashboardApi = {
  getStats: () => invoke<DashboardStats>('dashboard:getStats')
}

export const logsApi = {
  getEntries: (filters?: { level?: LogLevel; category?: LogCategory; limit?: number; offset?: number }) => invoke<{ entries: LogEntry[]; total: number }>('logs:getEntries', filters ?? {}),
  clear: () => invoke<boolean>('logs:clear')
}

export const settingsApi = {
  get: () => invoke<AppSettings>('settings:get'),
  update: (partial: Partial<AppSettings>) => invoke<AppSettings>('settings:update', partial),
  reset: () => invoke<AppSettings>('settings:reset'),
  openDatabaseFolder: () => invoke<boolean>('settings:openDatabaseFolder'),
  exportBackup: () => invoke<{ success: boolean; filePath: string | null }>('settings:exportBackup')
}

export const appApi = {
  getVersion: () => invoke<string>('app:getVersion'),
  quit: () => invoke<boolean>('app:quit')
}

export const ipcEvents = {
  on: window.ipc.on.bind(window.ipc),
  once: window.ipc.once.bind(window.ipc)
}

export const platform = window.ipc.platform
export const isDev = window.ipc.isDev
