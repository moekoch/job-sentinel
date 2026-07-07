import crypto from 'crypto'
import type { Job } from '../../shared/types/job.types'
import { DEDUPE_HASH_ALGO } from '../../shared/constants'

export class DeduplicationService {
  computeDedupeHash(job: Omit<Job, 'id' | 'dedupeHash' | 'scrapedAt'>): string {
    const company = job.company.trim().toLowerCase()
    const title = this.normalizeTitle(job.title)
    const location = job.location.trim().toLowerCase()
    const primaryKey = `${job.providerId}::${job.externalId}`
    const contentKey = `${company}::${title}::${location}`
    return this.sha256(`${primaryKey}::${contentKey}`)
  }

  computeDescriptionHash(descriptionText: string): string {
    return this.sha256(descriptionText.trim().toLowerCase().replace(/\s+/g, ' '))
  }

  normalizeUrl(rawUrl: string): string {
    try {
      const url = new URL(rawUrl)
      const trackingParams = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','ref','referer','referrer','trk','source','origin','gclid','fbclid']
      for (const p of trackingParams) { url.searchParams.delete(p) }
      return url.origin + url.pathname + (url.search ? url.search : '')
    } catch { return rawUrl }
  }

  private normalizeTitle(title: string): string {
    return title.trim().toLowerCase().replace(/\s*[-–|]\s*.*/g, '').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim()
  }

  private sha256(input: string): string {
    return crypto.createHash(DEDUPE_HASH_ALGO).update(input, 'utf8').digest('hex')
  }
}

export const deduplicationService = new DeduplicationService()
