import type { ProviderConfig, ProviderId } from '../../shared/types/job.types'
import { PROVIDER_METADATA, ALL_PROVIDER_IDS } from '../../shared/constants'
import { BaseProvider } from './BaseProvider'
import { GreenhouseProvider } from './GreenhouseProvider'
import { LeverProvider } from './LeverProvider'
import { RemoteOKProvider } from './RemoteOKProvider'
import { YCombinatorProvider } from './YCombinatorProvider'
import { LinkedInProvider } from './LinkedInProvider'
import { AshbyProvider } from './AshbyProvider'
import { db } from '../database/database'
import { logger } from '../services/logger'

class ProviderRegistry {
  private providers = new Map<ProviderId, BaseProvider>()

  initialize(): void {
    const configs = this.loadAllConfigs()
    for (const config of configs) {
      const provider = this.createProvider(config)
      if (provider) {
        this.providers.set(config.id, provider)
        logger.info('system', `Registered provider: ${config.name}`, { enabled: config.isEnabled })
      }
    }
    logger.info('system', `Provider registry initialized with ${this.providers.size} providers`)
  }

  get(id: ProviderId): BaseProvider | null { return this.providers.get(id) ?? null }
  getEnabled(): BaseProvider[] { return Array.from(this.providers.values()).filter((p) => (p as unknown as { config: ProviderConfig }).config.isEnabled) }
  getAll(): BaseProvider[] { return Array.from(this.providers.values()) }

  updateConfig(id: ProviderId, config: ProviderConfig): void {
    const provider = this.providers.get(id)
    if (provider) { provider.updateConfig(config); this.persistConfig(config) }
  }

  toggleProvider(id: ProviderId, isEnabled: boolean): void {
    const provider = this.providers.get(id)
    if (provider) {
      const config = { ...(provider as unknown as { config: ProviderConfig }).config, isEnabled }
      provider.updateConfig(config); this.persistConfig(config)
    }
  }

  getAllConfigs(): ProviderConfig[] { return this.loadAllConfigs() }

  private createProvider(config: ProviderConfig): BaseProvider | null {
    switch (config.id) {
      case 'greenhouse': return new GreenhouseProvider(config)
      case 'lever': return new LeverProvider(config)
      case 'remoteok': return new RemoteOKProvider(config)
      case 'ycombinator': return new YCombinatorProvider(config)
      case 'linkedin': return new LinkedInProvider(config)
      case 'ashby': return new AshbyProvider(config)
      default: return null
    }
  }

  private loadAllConfigs(): ProviderConfig[] {
    const configs: ProviderConfig[] = []
    for (const id of ALL_PROVIDER_IDS) {
      const meta = PROVIDER_METADATA[id]
      const row = db.prepare('SELECT * FROM provider_configs WHERE provider_id=?').get(id) as Record<string, unknown> | undefined
      const config: ProviderConfig = {
        id, name: meta.name, baseUrl: meta.baseUrl,
        isEnabled: row ? Boolean(row['is_enabled']) : meta.defaultEnabled,
        requiresBrowser: meta.requiresBrowser,
        scanIntervalOverrideMs: row ? (row['scan_interval_override_ms'] as number | null) : null,
        maxResultsPerScan: row ? (row['max_results_per_scan'] as number) : 100,
        concurrencyLimit: row ? (row['concurrency_limit'] as number) : 1,
        requestTimeoutMs: row ? (row['request_timeout_ms'] as number) : 30_000,
        retryAttempts: row ? (row['retry_attempts'] as number) : 3,
        retryDelayMs: row ? (row['retry_delay_ms'] as number) : 2000,
        headers: row ? JSON.parse(row['headers'] as string) as Record<string, string> : {},
        cookies: row ? (row['cookies'] as string | null) : null,
        proxy: row ? (row['proxy'] as string | null) : null,
        notes: row ? (row['notes'] as string) : ''
      }
      configs.push(config)
      if (!row) { this.persistConfig(config) }
    }
    return configs
  }

  private persistConfig(config: ProviderConfig): void {
    db.prepare(`INSERT INTO provider_configs (provider_id,is_enabled,scan_interval_override_ms,max_results_per_scan,concurrency_limit,request_timeout_ms,retry_attempts,retry_delay_ms,headers,cookies,proxy,notes,updated_at) VALUES (@provider_id,@is_enabled,@scan_interval_override_ms,@max_results_per_scan,@concurrency_limit,@request_timeout_ms,@retry_attempts,@retry_delay_ms,@headers,@cookies,@proxy,@notes,@updated_at) ON CONFLICT(provider_id) DO UPDATE SET is_enabled=@is_enabled,scan_interval_override_ms=@scan_interval_override_ms,max_results_per_scan=@max_results_per_scan,concurrency_limit=@concurrency_limit,request_timeout_ms=@request_timeout_ms,retry_attempts=@retry_attempts,retry_delay_ms=@retry_delay_ms,headers=@headers,cookies=@cookies,proxy=@proxy,notes=@notes,updated_at=@updated_at`)
      .run({ provider_id: config.id, is_enabled: config.isEnabled ? 1 : 0, scan_interval_override_ms: config.scanIntervalOverrideMs, max_results_per_scan: config.maxResultsPerScan, concurrency_limit: config.concurrencyLimit, request_timeout_ms: config.requestTimeoutMs, retry_attempts: config.retryAttempts, retry_delay_ms: config.retryDelayMs, headers: JSON.stringify(config.headers), cookies: config.cookies, proxy: config.proxy, notes: config.notes, updated_at: new Date().toISOString() })
  }
}

export const providerRegistry = new ProviderRegistry()
