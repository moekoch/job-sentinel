import { v4 as uuidv4 } from 'uuid'
import type { Job, ProviderConfig } from '../../shared/types/job.types'
import { BaseProvider, type ProviderScanResult, type ScrapeContext } from './BaseProvider'
import type { Page } from 'playwright'

interface RemoteOKJob { id: string; url: string; title: string; company: string; company_logo: string; location: string; tags: string[]; description: string; salary_min: number | null; salary_max: number | null; currency: string | null; date: string; apply_url?: string }

export class RemoteOKProvider extends BaseProvider {
  constructor(config: ProviderConfig) { super(config) }
  protected async scrapeWithBrowser(_c: ScrapeContext, _p: Page): Promise<ProviderScanResult> { throw new Error('RemoteOKProvider does not use browser scraping') }

  protected async scrapeWithHttp(context: ScrapeContext): Promise<ProviderScanResult> {
    const jobs: Job[] = []; const errors: import('../../shared/types/job.types').ScanError[] = []
    try {
      await this.sleep(1000, context.signal)
      const data = await this.get<RemoteOKJob[]>('https://remoteok.com/api', { headers: { 'User-Agent': 'Job Sentinel Bot', 'Accept': 'application/json' } }, context.signal)
      const rawJobs = Array.isArray(data) ? data.filter((item): item is RemoteOKJob => typeof item === 'object' && 'title' in item) : []
      for (const raw of rawJobs.slice(0, this.config.maxResultsPerScan)) {
        const job = this.mapJob(raw)
        if (job) { jobs.push(job) }
      }
    } catch (err) {
      if (!context.signal.aborted) { errors.push({ providerId: this.id, message: `RemoteOK: ${err instanceof Error ? err.message : String(err)}`, code: null, stack: null, occurredAt: new Date().toISOString() }) }
    }
    return { jobs, errors, totalFound: jobs.length, pagesScanned: 1 }
  }

  private mapJob(raw: RemoteOKJob): Job | null {
    try {
      if (!raw.title || !raw.company) { return null }
      const descriptionText = raw.description?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() ?? ''
      const descriptionHash = this.computeDescriptionHash(descriptionText)
      const sourceUrl = this.normalizeUrl(raw.url)
      const salary: Job['salary'] = raw.salary_min || raw.salary_max ? { min: raw.salary_min, max: raw.salary_max, currency: raw.currency ?? 'USD', period: 'yearly', raw: `${raw.salary_min ?? '?'} - ${raw.salary_max ?? '?'} ${raw.currency ?? 'USD'}` } : null
      const partialJob: Omit<Job, 'id' | 'dedupeHash' | 'scrapedAt'> = {
        providerId: this.id, externalId: raw.id, sourceUrl, applyUrl: raw.apply_url ?? sourceUrl,
        title: raw.title.trim(), company: raw.company.trim(), companyLogoUrl: raw.company_logo ?? null,
        location: raw.location ?? 'Remote', city: null, state: null, country: null, remoteType: 'remote',
        salary, jobType: 'full_time', experienceLevel: this.classifyExperienceLevel(raw.title, descriptionText),
        descriptionHtml: raw.description ?? '', descriptionText, descriptionHash,
        tags: raw.tags ?? [], requiredSkills: raw.tags ?? [], preferredSkills: [], visaSponsorship: null,
        yearsOfExperienceRequired: this.parseYearsExperience(descriptionText),
        postedAt: raw.date ? new Date(raw.date).toISOString() : null, expiresAt: null,
        status: 'new', userNotes: null, bookmarkedAt: null, appliedAt: null, archivedAt: null, hiddenAt: null,
        matchedProfileIds: [], matchedKeywordIds: [], matchedKeywords: [], isNewMatch: false
      }
      return { ...partialJob, id: uuidv4(), scrapedAt: new Date().toISOString(), dedupeHash: this.computeDedupeHash(partialJob) }
    } catch { return null }
  }
}
