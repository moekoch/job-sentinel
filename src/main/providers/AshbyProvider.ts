import { v4 as uuidv4 } from 'uuid'
import type { Job, ProviderConfig } from '../../shared/types/job.types'
import { BaseProvider, type ProviderScanResult, type ScrapeContext } from './BaseProvider'
import type { Page } from 'playwright'

interface AshbyJobPostingResponse { results: AshbyJob[] }
interface AshbyJob { id: string; title: string; teamName: string; locationName: string; employmentType: string; isRemote: boolean; publishedDate: string; jobUrl: string; applyUrl: string; descriptionHtml: string; descriptionPlain: string; compensationTierSummary: string | null }

const ASHBY_COMPANIES = [
  'arc','browserbase','codeium','cursor','dbt-labs','dust','exa','fireworks-ai','fixie',
  'hightouch','incident-io','lago','langchain','modal','motherduck','nango','orb',
  'phospho','portkey','qawolf','replicate','roboflow','sourcegraph','speakeasy',
  'stackblitz','stytch','tembo','trigger','val-town','viam','warp','workos','zed'
]

export class AshbyProvider extends BaseProvider {
  constructor(config: ProviderConfig) { super(config) }
  protected async scrapeWithBrowser(_c: ScrapeContext, _p: Page): Promise<ProviderScanResult> { throw new Error('AshbyProvider does not use browser scraping') }

  protected async scrapeWithHttp(context: ScrapeContext): Promise<ProviderScanResult> {
    const jobs: Job[] = []; const errors: import('../../shared/types/job.types').ScanError[] = []
    let totalFound = 0; let pagesScanned = 0
    for (const slug of ASHBY_COMPANIES) {
      if (context.signal.aborted || jobs.length >= this.config.maxResultsPerScan) { break }
      try {
        const data = await this.post<AshbyJobPostingResponse>(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, { includeCompensation: true }, { headers: { 'Content-Type': 'application/json' } }, context.signal)
        pagesScanned++
        for (const posting of data.results) {
          if (jobs.length >= this.config.maxResultsPerScan) { break }
          const job = this.mapJob(posting, slug)
          if (job) { jobs.push(job); totalFound++ }
        }
        await this.sleep(300, context.signal)
      } catch (err) {
        if (!context.signal.aborted) { errors.push({ providerId: this.id, message: `Ashby ${slug}: ${err instanceof Error ? err.message : String(err)}`, code: null, stack: null, occurredAt: new Date().toISOString() }) }
      }
    }
    return { jobs, errors, totalFound, pagesScanned }
  }

  private mapJob(raw: AshbyJob, slug: string): Job | null {
    try {
      if (!raw.title) { return null }
      const company = slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
      const location = raw.locationName ?? ''
      const descriptionText = raw.descriptionPlain ?? raw.descriptionHtml?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() ?? ''
      const descriptionHash = this.computeDescriptionHash(descriptionText)
      const sourceUrl = this.normalizeUrl(raw.jobUrl)
      const remoteType = raw.isRemote ? 'remote' : this.classifyRemoteType(location, raw.title, descriptionText)
      const t = (raw.employmentType ?? '').toLowerCase()
      const jobType: Job['jobType'] = t.includes('intern') ? 'internship' : t.includes('contract') ? 'contract' : t.includes('part') ? 'part_time' : 'full_time'
      const partialJob: Omit<Job, 'id' | 'dedupeHash' | 'scrapedAt'> = {
        providerId: this.id, externalId: raw.id, sourceUrl, applyUrl: raw.applyUrl ?? sourceUrl,
        title: raw.title.trim(), company, companyLogoUrl: null, location,
        city: location.split(',')[0]?.trim() || null, state: this.extractState(location), country: null,
        remoteType, salary: raw.compensationTierSummary ? this.parseSalary(raw.compensationTierSummary) : null,
        jobType, experienceLevel: this.classifyExperienceLevel(raw.title, descriptionText),
        descriptionHtml: raw.descriptionHtml ?? '', descriptionText, descriptionHash,
        tags: raw.teamName ? [raw.teamName] : [], requiredSkills: [], preferredSkills: [], visaSponsorship: null,
        yearsOfExperienceRequired: this.parseYearsExperience(descriptionText),
        postedAt: raw.publishedDate ? new Date(raw.publishedDate).toISOString() : null, expiresAt: null,
        status: 'new', userNotes: null, bookmarkedAt: null, appliedAt: null, archivedAt: null, hiddenAt: null,
        matchedProfileIds: [], matchedKeywordIds: [], matchedKeywords: [], isNewMatch: false
      }
      return { ...partialJob, id: uuidv4(), scrapedAt: new Date().toISOString(), dedupeHash: this.computeDedupeHash(partialJob) }
    } catch { return null }
  }
}
