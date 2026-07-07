import type { Job, SearchProfile, KeywordEntry, KeywordGroup } from '../../shared/types/job.types'

export interface MatchResult {
  isMatch: boolean
  matchedProfileIds: string[]
  matchedKeywordIds: string[]
  matchedKeywords: string[]
}

export class MatchingEngine {
  evaluate(job: Job, profiles: SearchProfile[], keywordGroups: KeywordGroup[]): MatchResult {
    const searchableText = this.buildSearchableText(job)
    const allEnabledEntries = keywordGroups.filter((g) => g.isEnabled).flatMap((g) => g.keywords.filter((k) => k.isEnabled))
    const { matchedKeywordIds, matchedKeywords } = this.matchKeywordEntries(searchableText, allEnabledEntries)
    const matchedProfileIds: string[] = []
    for (const profile of profiles) {
      if (!profile.isEnabled) { continue }
      if (this.profileMatches(job, profile, searchableText)) { matchedProfileIds.push(profile.id) }
    }
    return { isMatch: matchedProfileIds.length > 0 || matchedKeywordIds.length > 0, matchedProfileIds, matchedKeywordIds, matchedKeywords }
  }

  private buildSearchableText(job: Job): string {
    return [job.title, job.company, job.descriptionText, job.location, job.tags.join(' '), job.requiredSkills.join(' '), job.preferredSkills.join(' ')].filter(Boolean).join('\n').toLowerCase()
  }

  private matchKeywordEntries(searchableText: string, entries: KeywordEntry[]): { matchedKeywordIds: string[]; matchedKeywords: string[] } {
    const matchedKeywordIds: string[] = []
    const matchedKeywords: string[] = []
    for (const entry of entries) {
      const text = entry.isCaseSensitive ? searchableText : searchableText.toLowerCase()
      const keyword = entry.isCaseSensitive ? entry.keyword : entry.keyword.toLowerCase()
      let matched = false
      if (entry.isWholeWord) {
        const pattern = new RegExp(`\\b${this.escapeRegex(keyword)}\\b`, entry.isCaseSensitive ? '' : 'i')
        matched = pattern.test(text)
      } else { matched = text.includes(keyword) }
      if (matched) { matchedKeywordIds.push(entry.id); matchedKeywords.push(entry.keyword) }
    }
    return { matchedKeywordIds, matchedKeywords }
  }

  private profileMatches(job: Job, profile: SearchProfile, searchableText: string): boolean {
    if (profile.keywords.length > 0 && !profile.keywords.some((kw) => searchableText.includes(kw.toLowerCase()))) { return false }
    if (profile.titleKeywords.length > 0 && !profile.titleKeywords.some((kw) => job.title.toLowerCase().includes(kw.toLowerCase()))) { return false }
    if (profile.excludedKeywords.length > 0 && profile.excludedKeywords.some((kw) => searchableText.includes(kw.toLowerCase()))) { return false }
    if (profile.companies.length > 0 && !profile.companies.some((c) => job.company.toLowerCase().includes(c.toLowerCase()))) { return false }
    if (profile.excludedCompanies.length > 0 && profile.excludedCompanies.some((c) => job.company.toLowerCase().includes(c.toLowerCase()))) { return false }
    if (profile.remoteTypes.length > 0 && !profile.remoteTypes.includes(job.remoteType)) { return false }
    if (profile.jobTypes.length > 0 && !profile.jobTypes.includes(job.jobType)) { return false }
    if (profile.experienceLevels.length > 0 && job.experienceLevel !== 'unknown' && !profile.experienceLevels.includes(job.experienceLevel)) { return false }
    if (profile.salaryMin !== null && profile.salaryMin > 0 && job.salary !== null) {
      const maxSalary = job.salary.max ?? job.salary.min ?? 0
      if (maxSalary < profile.salaryMin) { return false }
    }
    if (profile.visaSponsorship !== null && job.visaSponsorship !== null && profile.visaSponsorship && !job.visaSponsorship) { return false }
    if (profile.postedWithinDays !== null && job.postedAt) {
      const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - profile.postedWithinDays)
      if (new Date(job.postedAt) < cutoff) { return false }
    }
    if (profile.providerIds.length > 0 && !profile.providerIds.includes(job.providerId)) { return false }
    return true
  }

  private escapeRegex(str: string): string { return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }
}

export const matchingEngine = new MatchingEngine()
