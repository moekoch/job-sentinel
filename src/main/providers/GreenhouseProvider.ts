import { v4 as uuidv4 } from 'uuid'
import type { Job, ProviderConfig } from '../../shared/types/job.types'
import { BaseProvider, type ProviderScanResult, type ScrapeContext } from './BaseProvider'
import type { Page } from 'playwright'

interface GreenhouseJob { id: number; title: string; updated_at: string; location: { name: string }; departments: Array<{ name: string }>; absolute_url: string; metadata: Array<{ name: string; value: string | string[] | null }>; content?: string }
interface GreenhouseBoardResponse { jobs: GreenhouseJob[] }

const GREENHOUSE_COMPANIES = [
  'airbnb','stripe','figma','notion','linear','vercel','planetscale','retool','rippling',
  'brex','ramp','deel','mercury','scale-ai','anduril','openai','anthropic','cohere',
  'modal','supabase','neon','databricks','snowflake','dbt-labs','airbyte','fivetran',
  'cockroach-labs','clickhouse','temporal','prefect','astronomer','dagster','hashicorp',
  'pulumi','robinhood','chime','plaid','marqeta','coinbase','kraken','gemini',
  'duolingo','coursera','masterclass','lattice','gusto','pagerduty','datadog',
  'grafana','splunk','loom','miro','airtable','coda'
]

export class GreenhouseProvider extends BaseProvider {
  constructor(config: ProviderConfig) { super(config) }

  protected async scrapeWithBrowser(_context: ScrapeContext, _page: Page): Promise<ProviderScanResult> {
    throw new Error('GreenhouseProvider does not use browser scraping')
  }

  protected async scrapeWithHttp(context: ScrapeContext): Promise<ProviderScanResult> {
    const jobs: Job[] = []; const errors: import('../../shared/types/job.types').ScanError[] = []
    let totalFound = 0; let pagesScanned = 0
    for (const slug of GREENHOUSE_COMPANIES) {
      if (context.signal.aborted || jobs.length >= this.config.maxResultsPerScan) { break }
      try {
        const data = await this.get<GreenhouseBoardResponse>(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, undefined, context.signal)
        pagesScanned++
        for (const raw of data.jobs) {
          if (jobs.length >= this.config.maxResultsPerScan) { break }
          const job = this.mapJob(raw, slug)
          if (job) { jobs.push(job); totalFound++ }
        }
        await this.sleep(300, context.signal)
      } catch (err) {
        if (!context.signal.aborted) { errors.push({ providerId: this.id, message: `Failed ${slug}: ${err instanceof Error ? err.message : String(err)}`, code: null, stack: null, occurredAt: new Date().toISOString() }) }
      }
    }
    return { jobs, errors, totalFound, pagesScanned }
  }

  private mapJob(raw: GreenhouseJob, companySlug: string): Job | null {
    try {
      const title = raw.title?.trim(); if (!title) { return null }
      const company = this.slugToName(companySlug)
      const location = raw.location?.name ?? ''
      const description = raw.content ?? ''
      const descriptionText = this.stripHtml(description)
      const descriptionHash = this.computeDescriptionHash(descriptionText)
      const sourceUrl = this.normalizeUrl(raw.absolute_url)
      const salary = this.extractSalaryFromMetadata(raw.metadata)
      const remoteType = this.classifyRemoteType(location, title, descriptionText)
      const experienceLevel = this.classifyExperienceLevel(title, descriptionText)
      const partialJob: Omit<Job, 'id' | 'dedupeHash' | 'scrapedAt'> = {
        providerId: this.id, externalId: String(raw.id), sourceUrl, applyUrl: sourceUrl,
        title, company, companyLogoUrl: null, location,
        city: location.split(',')[0]?.trim() || null,
        state: this.extractState(location), country: null,
        remoteType, salary, jobType: 'full_time', experienceLevel,
        descriptionHtml: description, descriptionText, descriptionHash,
        tags: raw.departments.map((d) => d.name), requiredSkills: [], preferredSkills: [],
        visaSponsorship: null, yearsOfExperienceRequired: this.parseYearsExperience(descriptionText),
        postedAt: raw.updated_at ? new Date(raw.updated_at).toISOString() : null, expiresAt: null,
        status: 'new', userNotes: null, bookmarkedAt: null, appliedAt: null, archivedAt: null, hiddenAt: null,
        matchedProfileIds: [], matchedKeywordIds: [], matchedKeywords: [], isNewMatch: false
      }
      return { ...partialJob, id: uuidv4(), scrapedAt: new Date().toISOString(), dedupeHash: this.computeDedupeHash(partialJob) }
    } catch { return null }
  }

  private extractSalaryFromMetadata(metadata: Array<{ name: string; value: string | string[] | null }>): Job['salary'] {
    for (const meta of metadata) {
      if (/salary|compensation|pay/i.test(meta.name) && meta.value) {
        const raw = Array.isArray(meta.value) ? meta.value.join(' - ') : meta.value
        return this.parseSalary(raw)
      }
    }
    return null
  }

  private slugToName(slug: string): string { return slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') }
  private stripHtml(html: string): string { return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim() }
}
