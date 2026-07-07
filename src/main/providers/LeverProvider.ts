import { v4 as uuidv4 } from 'uuid'
import type { Job, ProviderConfig } from '../../shared/types/job.types'
import { BaseProvider, type ProviderScanResult, type ScrapeContext } from './BaseProvider'
import type { Page } from 'playwright'

interface LeverPosting { id: string; text: string; categories: { commitment?: string; department?: string; location?: string; team?: string }; tags: string[]; descriptionPlain: string; description: string; lists: Array<{ text: string; content: string }>; additional: string; additionalPlain: string; hostedUrl: string; applyUrl: string; createdAt: number }

const LEVER_COMPANIES = [
  'netflix','pinterest','reddit','discord','canva','shopify','atlassian','zendesk',
  'twilio','cloudflare','box','dropbox','hubspot','intercom','amplitude','mixpanel',
  'segment','sentry','postman','gitlab','onepassword','carta','elastic','mongodb',
  'scale','weights-biases','replit'
]

export class LeverProvider extends BaseProvider {
  constructor(config: ProviderConfig) { super(config) }
  protected async scrapeWithBrowser(_c: ScrapeContext, _p: Page): Promise<ProviderScanResult> { throw new Error('LeverProvider does not use browser scraping') }

  protected async scrapeWithHttp(context: ScrapeContext): Promise<ProviderScanResult> {
    const jobs: Job[] = []; const errors: import('../../shared/types/job.types').ScanError[] = []
    let totalFound = 0; let pagesScanned = 0
    for (const slug of LEVER_COMPANIES) {
      if (context.signal.aborted || jobs.length >= this.config.maxResultsPerScan) { break }
      try {
        const postings = await this.get<LeverPosting[]>(`https://api.lever.co/v0/postings/${slug}?mode=json&limit=250`, undefined, context.signal)
        pagesScanned++
        for (const posting of postings) {
          if (jobs.length >= this.config.maxResultsPerScan) { break }
          const job = this.mapPosting(posting, slug)
          if (job) { jobs.push(job); totalFound++ }
        }
        await this.sleep(400, context.signal)
      } catch (err) {
        if (!context.signal.aborted) { errors.push({ providerId: this.id, message: `Lever ${slug}: ${err instanceof Error ? err.message : String(err)}`, code: null, stack: null, occurredAt: new Date().toISOString() }) }
      }
    }
    return { jobs, errors, totalFound, pagesScanned }
  }

  private mapPosting(raw: LeverPosting, slug: string): Job | null {
    try {
      const title = raw.text?.trim(); if (!title) { return null }
      const company = slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
      const location = raw.categories?.location ?? ''
      const descriptionText = [raw.descriptionPlain, ...raw.lists.map((l) => `${l.text}: ${l.content.replace(/<[^>]*>/g,' ')}`), raw.additionalPlain].filter(Boolean).join('\n')
      const descriptionHtml = [raw.description, ...raw.lists.map((l) => l.content), raw.additional].filter(Boolean).join('\n')
      const descriptionHash = this.computeDescriptionHash(descriptionText)
      const sourceUrl = this.normalizeUrl(raw.hostedUrl)
      const c = (raw.categories?.commitment ?? '').toLowerCase()
      const jobType: Job['jobType'] = c.includes('intern') ? 'internship' : c.includes('contract') ? 'contract' : c.includes('part') ? 'part_time' : 'full_time'
      const partialJob: Omit<Job, 'id' | 'dedupeHash' | 'scrapedAt'> = {
        providerId: this.id, externalId: raw.id, sourceUrl, applyUrl: raw.applyUrl ?? sourceUrl,
        title, company, companyLogoUrl: null, location,
        city: location.split(',')[0]?.trim() || null, state: this.extractState(location), country: null,
        remoteType: this.classifyRemoteType(location, title, descriptionText), salary: null,
        jobType, experienceLevel: this.classifyExperienceLevel(title, descriptionText),
        descriptionHtml, descriptionText, descriptionHash,
        tags: [...raw.tags, raw.categories?.department ?? '', raw.categories?.team ?? ''].filter(Boolean),
        requiredSkills: [], preferredSkills: [], visaSponsorship: null,
        yearsOfExperienceRequired: this.parseYearsExperience(descriptionText),
        postedAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : null, expiresAt: null,
        status: 'new', userNotes: null, bookmarkedAt: null, appliedAt: null, archivedAt: null, hiddenAt: null,
        matchedProfileIds: [], matchedKeywordIds: [], matchedKeywords: [], isNewMatch: false
      }
      return { ...partialJob, id: uuidv4(), scrapedAt: new Date().toISOString(), dedupeHash: this.computeDedupeHash(partialJob) }
    } catch { return null }
  }
}
