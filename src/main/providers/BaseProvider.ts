import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'
import type { Job, ProviderId, SearchProfile, ScanError, ProviderConfig } from '../../shared/types/job.types'
import { PROVIDER_METADATA, PLAYWRIGHT_TIMEOUT_MS } from '../../shared/constants'
import { logger } from '../services/logger'
import { deduplicationService } from '../services/deduplicationService'

export interface ProviderScanResult {
  jobs: Job[]
  errors: ScanError[]
  totalFound: number
  pagesScanned: number
}

export interface ScrapeContext {
  profiles: SearchProfile[]
  scanId: string
  signal: AbortSignal
}

export abstract class BaseProvider {
  public readonly id: ProviderId
  public readonly name: string
  public readonly requiresBrowser: boolean
  protected config: ProviderConfig
  protected http: AxiosInstance
  private lastRequestAt = 0

  constructor(config: ProviderConfig) {
    this.config = config
    this.id = config.id
    this.name = config.name
    this.requiresBrowser = PROVIDER_METADATA[config.id].requiresBrowser
    this.http = axios.create({
      timeout: config.requestTimeoutMs,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/html, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        ...config.headers
      }
    })
  }

  async scan(context: ScrapeContext): Promise<ProviderScanResult> {
    if (!this.config.isEnabled) { return { jobs: [], errors: [], totalFound: 0, pagesScanned: 0 } }
    logger.info('provider', `Starting scan`, { scanId: context.scanId }, { providerId: this.id })
    try {
      const result = this.requiresBrowser ? await this.runWithBrowser(context) : await this.runWithHttp(context)
      logger.info('provider', `Scan completed: ${result.jobs.length} jobs`, {}, { providerId: this.id })
      return result
    } catch (err) {
      const scanError = this.normalizeError(err)
      logger.error('provider', `Scan failed: ${scanError.message}`, {}, { providerId: this.id })
      return { jobs: [], errors: [scanError], totalFound: 0, pagesScanned: 0 }
    }
  }

  updateConfig(config: ProviderConfig): void {
    this.config = config
    this.http.defaults.timeout = config.requestTimeoutMs
    Object.assign(this.http.defaults.headers, config.headers)
  }

  protected abstract scrapeWithHttp(context: ScrapeContext): Promise<ProviderScanResult>
  protected abstract scrapeWithBrowser(context: ScrapeContext, page: Page): Promise<ProviderScanResult>

  protected async get<T>(url: string, config?: AxiosRequestConfig, signal?: AbortSignal): Promise<T> {
    return this.withRetry(async () => {
      await this.enforceRateLimit()
      if (signal?.aborted) { throw new Error('Aborted') }
      const response = await this.http.get<T>(url, { ...config, signal: signal as AbortSignal | undefined })
      return response.data
    })
  }

  protected async post<T>(url: string, data: unknown, config?: AxiosRequestConfig, signal?: AbortSignal): Promise<T> {
    return this.withRetry(async () => {
      await this.enforceRateLimit()
      if (signal?.aborted) { throw new Error('Aborted') }
      const response = await this.http.post<T>(url, data, { ...config, signal: signal as AbortSignal | undefined })
      return response.data
    })
  }

  protected computeDedupeHash(job: Omit<Job, 'id' | 'dedupeHash' | 'scrapedAt'>): string {
    return deduplicationService.computeDedupeHash(job)
  }

  protected computeDescriptionHash(text: string): string {
    return deduplicationService.computeDescriptionHash(text)
  }

  protected normalizeUrl(url: string): string {
    return deduplicationService.normalizeUrl(url)
  }

  protected sleep(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(new Error('Aborted')); return }
      const timer = setTimeout(resolve, ms)
      signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('Aborted')) })
    })
  }

  protected parseSalary(raw: string | null | undefined): import('../../shared/types/job.types').SalaryRange | null {
    if (!raw || !raw.trim()) { return null }
    try {
      const cleaned = raw.replace(/,/g, '').replace(/\s+/g, ' ').trim()
      const numbers = cleaned.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? []
      if (numbers.length === 0) { return null }
      const currency = cleaned.includes('£') ? 'GBP' : cleaned.includes('€') ? 'EUR' : 'USD'
      const period: 'hourly' | 'monthly' | 'yearly' = /hour|hr/i.test(cleaned) ? 'hourly' : /month/i.test(cleaned) ? 'monthly' : 'yearly'
      const multiplier = period === 'hourly' ? 2080 : period === 'monthly' ? 12 : 1
      const min = numbers.length >= 1 ? numbers[0] * multiplier : null
      const max = numbers.length >= 2 ? numbers[1] * multiplier : null
      return { min, max, currency, period, raw }
    } catch { return null }
  }

  protected parseYearsExperience(text: string | null | undefined): number | null {
    if (!text) { return null }
    const match = text.match(/(\d+)\+?\s*(?:year|yr)/i)
    return match ? parseInt(match[1], 10) : null
  }

  protected classifyRemoteType(location: string, title: string, description: string): import('../../shared/types/job.types').RemoteType {
    const combined = `${location} ${title} ${description.slice(0, 500)}`.toLowerCase()
    if (/\bhybrid\b/.test(combined)) { return 'hybrid' }
    if (/\bremote\b/.test(combined)) { return 'remote' }
    return 'onsite'
  }

  protected classifyExperienceLevel(title: string, description: string): import('../../shared/types/job.types').ExperienceLevel {
    const combined = `${title} ${description.slice(0, 300)}`.toLowerCase()
    if (/intern(ship)?/.test(combined)) { return 'internship' }
    if (/new\s*grad|new\s*graduate|entry.?level|associate/.test(combined)) { return 'new_grad' }
    if (/junior|entry/.test(combined)) { return 'entry' }
    if (/\bstaff\b|\bprincipal\b|\blead\b/.test(combined)) { return 'lead' }
    if (/senior|sr\./.test(combined)) { return 'senior' }
    if (/director|vp\b|vice president|cto|ceo/.test(combined)) { return 'executive' }
    if (/mid.?level|ii\b|iii\b/.test(combined)) { return 'mid' }
    return 'unknown'
  }

  protected extractState(location: string): string | null {
    if (!location) { return null }
    const usStatePattern = /\b([A-Z]{2})\b/
    const match = location.match(usStatePattern)
    if (match) { return match[1] }
    const parts = location.split(',')
    if (parts.length >= 2) { return parts[parts.length - 1].trim() || null }
    return null
  }

  private async runWithHttp(context: ScrapeContext): Promise<ProviderScanResult> {
    return this.scrapeWithHttp(context)
  }

  private async runWithBrowser(context: ScrapeContext): Promise<ProviderScanResult> {
    let browser: Browser | null = null
    let browserContext: BrowserContext | null = null
    try {
      browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] })
      browserContext = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport: { width: 1280, height: 800 },
        locale: 'en-US'
      })
      const page = await browserContext.newPage()
      page.setDefaultTimeout(PLAYWRIGHT_TIMEOUT_MS)
      const result = await this.scrapeWithBrowser(context, page)
      return result
    } finally {
      if (browserContext) { await browserContext.close().catch(() => undefined) }
      if (browser) { await browser.close().catch(() => undefined) }
    }
  }

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: unknown
    for (let attempt = 0; attempt <= this.config.retryAttempts; attempt++) {
      try { return await fn() } catch (err) {
        lastError = err
        if (attempt < this.config.retryAttempts) {
          const delay = this.config.retryDelayMs * Math.pow(2, attempt) + Math.random() * 500
          await this.sleep(delay)
        }
      }
    }
    throw lastError
  }

  private async enforceRateLimit(): Promise<void> {
    const minGap = 1000
    const now = Date.now()
    const elapsed = now - this.lastRequestAt
    if (elapsed < minGap) { await this.sleep(minGap - elapsed) }
    this.lastRequestAt = Date.now()
  }

  protected normalizeError(err: unknown): ScanError {
    const message = err instanceof Error ? err.message : String(err)
    const stack = err instanceof Error ? (err.stack ?? null) : null
    return { providerId: this.id, message, code: null, stack, occurredAt: new Date().toISOString() }
  }
}
