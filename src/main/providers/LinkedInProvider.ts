import { v4 as uuidv4 } from 'uuid'
import type { Job, ProviderConfig, SearchProfile } from '../../shared/types/job.types'
import { BaseProvider, type ProviderScanResult, type ScrapeContext } from './BaseProvider'
import type { Page } from 'playwright'

export class LinkedInProvider extends BaseProvider {
  constructor(config: ProviderConfig) { super(config) }
  protected async scrapeWithHttp(_context: ScrapeContext): Promise<ProviderScanResult> { throw new Error('LinkedInProvider requires browser automation') }

  protected async scrapeWithBrowser(context: ScrapeContext, page: Page): Promise<ProviderScanResult> {
    const jobs: Job[] = []; const errors: import('../../shared/types/job.types').ScanError[] = []
    const queries = this.buildSearchQueries(context.profiles)
    for (const query of queries) {
      if (context.signal.aborted || jobs.length >= this.config.maxResultsPerScan) { break }
      try {
        const queryJobs = await this.scrapeQuery(page, query, context.signal)
        for (const job of queryJobs) {
          if (jobs.length >= this.config.maxResultsPerScan) { break }
          jobs.push(job)
        }
        await this.sleep(2000 + Math.random() * 2000, context.signal)
      } catch (err) {
        if (!context.signal.aborted) { errors.push({ providerId: this.id, message: `LinkedIn query failed: ${err instanceof Error ? err.message : String(err)}`, code: null, stack: null, occurredAt: new Date().toISOString() }) }
      }
    }
    return { jobs, errors, totalFound: jobs.length, pagesScanned: queries.length }
  }

  private async scrapeQuery(page: Page, query: { keywords: string; location: string; remote: boolean }, signal: AbortSignal): Promise<Job[]> {
    const jobs: Job[] = []
    const params = new URLSearchParams({ keywords: query.keywords, location: query.location || 'United States', f_TPR: 'r86400', sortBy: 'DD' })
    if (query.remote) { params.set('f_WT', '2') }
    await page.goto(`https://www.linkedin.com/jobs/search/?${params.toString()}`, { waitUntil: 'domcontentloaded' })
    await this.sleep(2000, signal)
    const hasLoginWall = await page.$('[data-tracking-control-name="auth_wall_desktop_redirect"]') !== null
    if (hasLoginWall) { throw new Error('LinkedIn presented a login wall') }
    await page.waitForSelector('.base-card', { timeout: 15000 }).catch(() => null)
    const jobCards = await page.$$('.base-card.relative')
    for (const card of jobCards.slice(0, 25)) {
      if (signal.aborted) { break }
      try {
        const title = await card.$eval('.base-search-card__title', (el) => el.textContent?.trim() ?? '').catch(() => '')
        const company = await card.$eval('.base-search-card__subtitle', (el) => el.textContent?.trim() ?? '').catch(() => '')
        const location = await card.$eval('.job-search-card__location', (el) => el.textContent?.trim() ?? '').catch(() => '')
        const href = await card.$eval('a.base-card__full-link', (el) => el.getAttribute('href') ?? '').catch(() => '')
        const postedAgo = await card.$eval('time', (el) => el.getAttribute('datetime') ?? '').catch(() => '')
        if (!title || !company || !href) { continue }
        const sourceUrl = this.normalizeUrl(href.split('?')[0] ?? href)
        const externalId = sourceUrl.match(/\/jobs\/view\/(\d+)/)?.[1]
        if (!externalId) { continue }
        const descriptionText = `${title} at ${company} — ${location}`
        const descriptionHash = this.computeDescriptionHash(descriptionText)
        const partialJob: Omit<Job, 'id' | 'dedupeHash' | 'scrapedAt'> = {
          providerId: this.id, externalId, sourceUrl, applyUrl: sourceUrl,
          title, company, companyLogoUrl: null, location,
          city: location.split(',')[0]?.trim() || null, state: this.extractState(location), country: 'United States',
          remoteType: this.classifyRemoteType(location, title, ''), salary: null, jobType: 'full_time',
          experienceLevel: this.classifyExperienceLevel(title, ''), descriptionHtml: '', descriptionText, descriptionHash,
          tags: [], requiredSkills: [], preferredSkills: [], visaSponsorship: null, yearsOfExperienceRequired: null,
          postedAt: postedAgo ? new Date(postedAgo).toISOString() : null, expiresAt: null,
          status: 'new', userNotes: null, bookmarkedAt: null, appliedAt: null, archivedAt: null, hiddenAt: null,
          matchedProfileIds: [], matchedKeywordIds: [], matchedKeywords: [], isNewMatch: false
        }
        jobs.push({ ...partialJob, id: uuidv4(), scrapedAt: new Date().toISOString(), dedupeHash: this.computeDedupeHash(partialJob) })
      } catch { /* skip malformed card */ }
    }
    return jobs
  }

  private buildSearchQueries(profiles: SearchProfile[]): Array<{ keywords: string; location: string; remote: boolean }> {
    const queries = new Map<string, { keywords: string; location: string; remote: boolean }>()
    for (const profile of profiles) {
      if (!profile.isEnabled) { continue }
      const keywords = profile.keywords.slice(0, 5).join(' ') || 'software engineer'
      const location = profile.cities[0] ?? profile.states[0] ?? 'United States'
      const remote = profile.remoteTypes.includes('remote')
      const key = `${keywords}::${location}::${remote}`
      if (!queries.has(key)) { queries.set(key, { keywords, location, remote }) }
    }
    if (queries.size === 0) { queries.set('default', { keywords: 'software engineer', location: 'United States', remote: false }) }
    return Array.from(queries.values())
  }
}
