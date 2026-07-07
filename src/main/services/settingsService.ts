import ElectronStore from 'electron-store'
import { app, safeStorage } from 'electron'
import path from 'path'
import type { AppSettings } from '../../shared/types/job.types'
import { DEFAULT_APP_SETTINGS } from '../../shared/constants'
import { logger } from './logger'

const ENCRYPTED_KEYS = [
  'notifications.emailPassword',
  'notifications.discordWebhookUrl',
  'notifications.slackWebhookUrl',
  'notifications.pushbulletApiKey'
] as const

type EncryptedKey = typeof ENCRYPTED_KEYS[number]

class SettingsService {
  private store: ElectronStore<Record<string, unknown>>
  private encryptedStore: ElectronStore<Record<string, string>>

  constructor() {
    this.store = new ElectronStore<Record<string, unknown>>({ name: 'app-settings', defaults: this.flatten(DEFAULT_APP_SETTINGS as unknown as Record<string, unknown>) })
    this.encryptedStore = new ElectronStore<Record<string, string>>({ name: 'app-credentials', encryptionKey: 'job-sentinel-v1' })
  }

  initialize(): void {
    const userData = app.getPath('userData')
    if (!this.store.get('databasePath')) { this.store.set('databasePath', path.join(userData, 'job-sentinel.db')) }
    if (!this.store.get('backupPath')) { this.store.set('backupPath', path.join(userData, 'backups')) }
    if (!this.store.get('logFilePath')) { this.store.set('logFilePath', path.join(userData, 'logs', 'job-sentinel.log')) }
    logger.info('system', 'Settings service initialized')
  }

  get(): AppSettings {
    const flat = this.store.store as Record<string, unknown>
    const settings = this.unflatten(flat) as AppSettings
    for (const key of ENCRYPTED_KEYS) {
      const parts = key.split('.')
      let obj: Record<string, unknown> = settings as unknown as Record<string, unknown>
      for (let i = 0; i < parts.length - 1; i++) { obj = obj[parts[i]] as Record<string, unknown> }
      obj[parts[parts.length - 1]] = this.encryptedStore.get(key) ? '••••••••' : ''
    }
    return settings
  }

  update(partial: Partial<AppSettings>): void {
    const flat = this.flatten(partial as Record<string, unknown>)
    for (const [key, value] of Object.entries(flat)) {
      if (ENCRYPTED_KEYS.includes(key as EncryptedKey) && typeof value === 'string' && value !== '••••••••') {
        const encrypted = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(value).toString('base64') : value
        this.encryptedStore.set(key, encrypted)
      } else if (!ENCRYPTED_KEYS.includes(key as EncryptedKey)) {
        this.store.set(key, value)
      }
    }
    logger.info('system', 'Settings updated', { keys: Object.keys(flat) })
  }

  getDecrypted(key: EncryptedKey): string {
    const stored = this.encryptedStore.get(key, '')
    if (!stored) { return '' }
    try {
      return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(Buffer.from(stored, 'base64')) : stored
    } catch { return '' }
  }

  reset(): void { this.store.clear(); this.encryptedStore.clear(); this.initialize() }

  private flatten(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(obj)) {
      const fullKey = prefix ? `${prefix}.${key}` : key
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        Object.assign(result, this.flatten(value as Record<string, unknown>, fullKey))
      } else { result[fullKey] = value }
    }
    return result
  }

  private unflatten(flat: Record<string, unknown>): Record<string, unknown> {
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(flat)) {
      const parts = key.split('.')
      let obj = result
      for (let i = 0; i < parts.length - 1; i++) {
        if (!obj[parts[i]] || typeof obj[parts[i]] !== 'object') { obj[parts[i]] = {} }
        obj = obj[parts[i]] as Record<string, unknown>
      }
      obj[parts[parts.length - 1]] = value
    }
    return result
  }
}

export const settingsService = new SettingsService()
