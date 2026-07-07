import { v4 as uuidv4 } from 'uuid'
import type { Job, ProviderConfig } from '../../shared/types/job.types'
import { BaseProvider, type ProviderScanResult, type ScrapeContext } from './BaseProvider'
import type { Page } from 'playwright'

interface AlgoliaHit { objectID: string; title: string }
interface AlgoliaSearchResponse { hits: AlgoliaHit[] }
interface HNItem { id: number; by: string; time: number; text?: string; kids?: number[]; type: string; title?: string }

export class YCombinatorProvider extends BaseProvider {
  constructor(config: ProviderConfig) { super(config) }
  protected async scrapeWithBrowser(_c: ScrapeContext, _p: Page): Promise<ProviderScanResult> { throw new Error('YCombinatorProvider does not use browser scraping') }

  protected async scrapeWithHttp(context: ScrapeContext): Promise<ProviderScanResult> {
    const jobs: Job[] = []; const errors: import('../../shared/types/job.types').ScanError[] = []
    try {
      const threadId = await this.findCurrentHiringThread(context.signal)
      if (!threadId) { return { jobs: [], errors: [{ providerId: this.id, message: 'No Who is Hiring thread found', code: null, stack: null, occurredAt: new Date().toISOString() }], totalFound: 0, pagesScanned: 0 } }
      const thread = await this.get<HNItem>(`https://hacker-news.firebaseio.com/v0/item/${threadId}.json`, undefined, context.signal)
      if (!thread.kids?.length) { return { jobs: [], errors: [], totalFound: 0, pagesScanned: 1 } }
      const commentIds = thread.kids.slice(0, this.config.maxResultsPerScan * 2)
      const batchSize = 10
      for (let i = 0; i < commentIds.length && jobs.length < this.config.maxResultsPerScan; i += batchSize) {
        if (context.signal.aborted) { break }
        const batch = commentIds.slice(i, i + batchSize)
        const comments = await Promise.all(batch.map((id) => this.get<HNItem>(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, undefined, context.signal).catch(() => null)))
        for (const comment of comments) {
          if (!comment?.text) { continue }
          const job = this.parseComment(comment)
          if (job) { jobs.push(job) }
        }
        if (i + batchSize < commentIds.length) { await this.sleep(500, context.signal) }
      }
    } catch (err) {
      if (!context.signal.aborted) { errors.push({ providerId: this.id, message: `YC: ${err instanceof Error ? err.message : String(err)}`, code: null, stack: null, occurredAt: new Date().toISOString() }) }
    }
    return { jobs, errors, totalFound: jobs.length, pagesScanned: 1 }
  }

  private async findCurrentHiringThread(signal: AbortSignal): Promise<number | null> {
    const response = await this.get<AlgoliaSearchResponse>('https://hn.algolia.com/api/v1/search?query=Ask+HN+Who+is+hiring&tags=ask_hn&hitsPerPage=5', undefined, signal)
    for (const hit of response.hits) {
      if (/Ask HN: Who is Hiring/i.test(hit.title)) { return parseInt(hit.objectID, 10) }
    }
    return null
  }

  private parseComment(comment: HNItem): Job | null {
    try {
      const rawText = comment.text ?? ''
      const text = rawText.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim()
      if (text.length < 50) { return null }
      const firstLine = text.split('\n')[0] ?? text.slice(0, 200)
      const parts = firstLine.split('|').map((p) => p.trim())
      const company = parts[0] ?? comment.by
      const title = parts[1] ?? 'Software Engineer'
      if (!company || company.length > 200) { return null }
      const location = parts[2] ?? ''
      const remoteType = this.classifyRemoteType(firstLine + ' ' + text.slice(0, 500), title, text)
      const salaryText = parts.find((p) => /\$|salary|comp/i.test(p)) ?? null
      const salary = salaryText ? this.parseSalary(salaryText) : null
      const sourceUrl = `https://news.ycombinator.com/item?id=${comment.id}`
      const descriptionHash = this.computeDescriptionHash(text)
      const techKeywords = ['React','TypeScript','Python','Go','Rust','Java','Node.js','GraphQL','PostgreSQL','Redis','AWS','GCP','Azure','Docker','Kubernetes','ML','Machine Learning','AI','LLM']
      const tags = techKeywords.filter((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(text))
      const partialJob: Omit<Job, 'id' | 'dedupeHash' | 'scrapedAt'> = {
        providerId: this.id, externalId: String(comment.id), sourceUrl, applyUrl: sourceUrl,
        title: title.slice(0, 200), company: company.slice(0, 200), companyLogoUrl: null,
        location: location || (remoteType === 'remote' ? 'Remote' : 'Unknown'),
        city: location.split(',')[0]?.trim() || null, state: this.extractState(location), country: null,
        remoteType, salary, jobType: 'full_time', experienceLevel: this.classifyExperienceLevel(title, text),
        descriptionHtml: rawText, descriptionText: text, descriptionHash,
        tags, requiredSkills: tags, preferredSkills: [],
        visaSponsorship: /visa|sponsor/i.test(text) ? true : null,
        yearsOfExperienceRequired: this.parseYearsExperience(text),
        postedAt: comment.time ? new Date(comment.time * 1000).toISOString() : null, expiresAt: null,
        status: 'new', userNotes: null, bookmarkedAt: null, appliedAt: null, archivedAt: null, hiddenAt: null,
        matchedProfileIds: [], matchedKeywordIds: [], matchedKeywords: [], isNewMatch: false
      }
      return { ...partialJob, id: uuidv4(), scrapedAt: new Date().toISOString(), dedupeHash: this.computeDedupeHash(partialJob) }
    } catch { return null }
  }
}
