import { v4 as uuidv4 } from 'uuid'
import { db } from '../database'
import type { Job, JobFilters, PaginatedJobs, JobStatus, ProviderId, SalaryRange } from '../../../shared/types/job.types'
import { JOB_TABLE_PAGE_SIZE } from '../../../shared/constants'
import { logger } from '../../services/logger'

interface JobRow {
  id: string; provider_id: string; external_id: string; source_url: string; apply_url: string | null
  title: string; company: string; company_logo_url: string | null; location: string
  city: string | null; state: string | null; country: string | null; remote_type: string
  salary_min: number | null; salary_max: number | null; salary_currency: string | null
  salary_period: string | null; salary_raw: string | null; job_type: string; experience_level: string
  description_html: string; description_text: string; description_hash: string
  tags: string; required_skills: string; preferred_skills: string
  visa_sponsorship: number | null; years_experience_required: number | null
  posted_at: string | null; scraped_at: string; expires_at: string | null
  status: string; user_notes: string | null; bookmarked_at: string | null
  applied_at: string | null; archived_at: string | null; hidden_at: string | null
  matched_profile_ids: string; matched_keyword_ids: string; matched_keywords: string
  is_new_match: number; dedupe_hash: string
}

function rowToJob(row: JobRow): Job {
  const salary: SalaryRange | null = row.salary_raw
    ? { min: row.salary_min, max: row.salary_max, currency: row.salary_currency ?? 'USD', period: (row.salary_period ?? 'yearly') as SalaryRange['period'], raw: row.salary_raw }
    : null
  return {
    id: row.id, providerId: row.provider_id as ProviderId, externalId: row.external_id,
    sourceUrl: row.source_url, applyUrl: row.apply_url, title: row.title, company: row.company,
    companyLogoUrl: row.company_logo_url, location: row.location, city: row.city, state: row.state,
    country: row.country, remoteType: row.remote_type as Job['remoteType'], salary,
    jobType: row.job_type as Job['jobType'], experienceLevel: row.experience_level as Job['experienceLevel'],
    descriptionHtml: row.description_html, descriptionText: row.description_text,
    descriptionHash: row.description_hash, tags: JSON.parse(row.tags) as string[],
    requiredSkills: JSON.parse(row.required_skills) as string[],
    preferredSkills: JSON.parse(row.preferred_skills) as string[],
    visaSponsorship: row.visa_sponsorship === null ? null : Boolean(row.visa_sponsorship),
    yearsOfExperienceRequired: row.years_experience_required,
    postedAt: row.posted_at, scrapedAt: row.scraped_at, expiresAt: row.expires_at,
    status: row.status as JobStatus, userNotes: row.user_notes, bookmarkedAt: row.bookmarked_at,
    appliedAt: row.applied_at, archivedAt: row.archived_at, hiddenAt: row.hidden_at,
    matchedProfileIds: JSON.parse(row.matched_profile_ids) as string[],
    matchedKeywordIds: JSON.parse(row.matched_keyword_ids) as string[],
    matchedKeywords: JSON.parse(row.matched_keywords) as string[],
    isNewMatch: Boolean(row.is_new_match), dedupeHash: row.dedupe_hash
  }
}

function jobToParams(job: Job): Record<string, unknown> {
  return {
    id: job.id, provider_id: job.providerId, external_id: job.externalId,
    source_url: job.sourceUrl, apply_url: job.applyUrl, title: job.title,
    company: job.company, company_logo_url: job.companyLogoUrl, location: job.location,
    city: job.city, state: job.state, country: job.country, remote_type: job.remoteType,
    salary_min: job.salary?.min ?? null, salary_max: job.salary?.max ?? null,
    salary_currency: job.salary?.currency ?? null, salary_period: job.salary?.period ?? null,
    salary_raw: job.salary?.raw ?? null, job_type: job.jobType, experience_level: job.experienceLevel,
    description_html: job.descriptionHtml, description_text: job.descriptionText,
    description_hash: job.descriptionHash, tags: JSON.stringify(job.tags),
    required_skills: JSON.stringify(job.requiredSkills), preferred_skills: JSON.stringify(job.preferredSkills),
    visa_sponsorship: job.visaSponsorship === null ? null : job.visaSponsorship ? 1 : 0,
    years_experience_required: job.yearsOfExperienceRequired,
    posted_at: job.postedAt, scraped_at: job.scrapedAt, expires_at: job.expiresAt,
    status: job.status, user_notes: job.userNotes, bookmarked_at: job.bookmarkedAt,
    applied_at: job.appliedAt, archived_at: job.archivedAt, hidden_at: job.hiddenAt,
    matched_profile_ids: JSON.stringify(job.matchedProfileIds),
    matched_keyword_ids: JSON.stringify(job.matchedKeywordIds),
    matched_keywords: JSON.stringify(job.matchedKeywords),
    is_new_match: job.isNewMatch ? 1 : 0, dedupe_hash: job.dedupeHash
  }
}

const INSERT_SQL = `
INSERT OR IGNORE INTO jobs (
  id,provider_id,external_id,source_url,apply_url,title,company,company_logo_url,
  location,city,state,country,remote_type,salary_min,salary_max,salary_currency,
  salary_period,salary_raw,job_type,experience_level,description_html,description_text,
  description_hash,tags,required_skills,preferred_skills,visa_sponsorship,
  years_experience_required,posted_at,scraped_at,expires_at,status,user_notes,
  bookmarked_at,applied_at,archived_at,hidden_at,matched_profile_ids,matched_keyword_ids,
  matched_keywords,is_new_match,dedupe_hash
) VALUES (
  @id,@provider_id,@external_id,@source_url,@apply_url,@title,@company,@company_logo_url,
  @location,@city,@state,@country,@remote_type,@salary_min,@salary_max,@salary_currency,
  @salary_period,@salary_raw,@job_type,@experience_level,@description_html,@description_text,
  @description_hash,@tags,@required_skills,@preferred_skills,@visa_sponsorship,
  @years_experience_required,@posted_at,@scraped_at,@expires_at,@status,@user_notes,
  @bookmarked_at,@applied_at,@archived_at,@hidden_at,@matched_profile_ids,@matched_keyword_ids,
  @matched_keywords,@is_new_match,@dedupe_hash
)`

class JobRepository {
  insert(job: Job): boolean {
    const result = db.prepare(INSERT_SQL).run(jobToParams(job))
    return result.changes > 0
  }

  insertMany(jobs: Job[]): number {
    let inserted = 0
    db.transaction(() => {
      const stmt = db.prepare(INSERT_SQL)
      for (const job of jobs) {
        if (stmt.run(jobToParams(job)).changes > 0) { inserted++ }
      }
    })
    logger.info('database', `Bulk inserted ${inserted}/${jobs.length} jobs`)
    return inserted
  }

  existsByDedupeHash(hash: string): boolean {
    return db.prepare('SELECT 1 FROM jobs WHERE dedupe_hash = ? LIMIT 1').get(hash) !== undefined
  }

  existsByExternalId(providerId: ProviderId, externalId: string): boolean {
    return db.prepare('SELECT 1 FROM jobs WHERE provider_id = ? AND external_id = ? LIMIT 1')
      .get(providerId, externalId) !== undefined
  }

  findById(id: string): Job | null {
    const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as JobRow | undefined
    return row ? rowToJob(row) : null
  }

  query(filters: JobFilters): PaginatedJobs {
    const conditions: string[] = []
    const params: Record<string, unknown> = {}
    const page = filters.page ?? 1
    const pageSize = filters.pageSize ?? JOB_TABLE_PAGE_SIZE

    if (filters.query) {
      conditions.push(`(title LIKE @query OR company LIKE @query OR description_text LIKE @query)`)
      params['query'] = `%${filters.query}%`
    }
    if (filters.providerIds?.length) {
      const placeholders = filters.providerIds.map((_, i) => `@pid${i}`).join(',')
      filters.providerIds.forEach((v, i) => { params[`pid${i}`] = v })
      conditions.push(`provider_id IN (${placeholders})`)
    }
    if (filters.statuses?.length) {
      const placeholders = filters.statuses.map((_, i) => `@st${i}`).join(',')
      filters.statuses.forEach((v, i) => { params[`st${i}`] = v })
      conditions.push(`status IN (${placeholders})`)
    }
    if (filters.remoteTypes?.length) {
      const placeholders = filters.remoteTypes.map((_, i) => `@rt${i}`).join(',')
      filters.remoteTypes.forEach((v, i) => { params[`rt${i}`] = v })
      conditions.push(`remote_type IN (${placeholders})`)
    }
    if (filters.jobTypes?.length) {
      const placeholders = filters.jobTypes.map((_, i) => `@jt${i}`).join(',')
      filters.jobTypes.forEach((v, i) => { params[`jt${i}`] = v })
      conditions.push(`job_type IN (${placeholders})`)
    }
    if (filters.experienceLevels?.length) {
      const placeholders = filters.experienceLevels.map((_, i) => `@el${i}`).join(',')
      filters.experienceLevels.forEach((v, i) => { params[`el${i}`] = v })
      conditions.push(`experience_level IN (${placeholders})`)
    }
    if (filters.salaryMin != null) {
      conditions.push(`(salary_max >= @salaryMin OR salary_min >= @salaryMin)`)
      params['salaryMin'] = filters.salaryMin
    }
    if (filters.visaSponsorship != null) {
      conditions.push(`visa_sponsorship = @visaSponsorship`)
      params['visaSponsorship'] = filters.visaSponsorship ? 1 : 0
    }
    if (filters.postedWithinDays != null) {
      conditions.push(`posted_at >= datetime('now', @postedWithin)`)
      params['postedWithin'] = `-${filters.postedWithinDays} days`
    }
    if (filters.bookmarkedOnly) {
      conditions.push(`bookmarked_at IS NOT NULL`)
    }
    if (filters.newMatchesOnly) {
      conditions.push(`is_new_match = 1`)
    }
    if (filters.companies?.length) {
      const placeholders = filters.companies.map((_, i) => `@co${i}`).join(',')
      filters.companies.forEach((v, i) => { params[`co${i}`] = v })
      conditions.push(`company IN (${placeholders})`)
    }
    if (filters.states?.length) {
      const placeholders = filters.states.map((_, i) => `@s${i}`).join(',')
      filters.states.forEach((v, i) => { params[`s${i}`] = v })
      conditions.push(`state IN (${placeholders})`)
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const sortField = this.resolveSortField(filters.sortBy ?? 'scrapedAt')
    const sortDir = filters.sortDirection === 'asc' ? 'ASC' : 'DESC'
    const offset = (page - 1) * pageSize

    const totalRow = db.prepare(`SELECT COUNT(*) as total FROM jobs ${where}`).get(params) as { total: number }
    const total = totalRow.total

    const rows = db.prepare(
      `SELECT * FROM jobs ${where} ORDER BY ${sortField} ${sortDir} LIMIT @limit OFFSET @offset`
    ).all({ ...params, limit: pageSize, offset }) as JobRow[]

    return { jobs: rows.map(rowToJob), total, page, pageSize, totalPages: Math.ceil(total / pageSize) }
  }

  updateStatus(id: string, status: JobStatus): void {
    const now = new Date().toISOString()
    const extra: Record<JobStatus, string> = {
      bookmarked: ', bookmarked_at = ?',
      applied: ', applied_at = ?',
      archived: ', archived_at = ?',
      hidden: ', hidden_at = ?',
      new: '', seen: ''
    }
    const extraSql = extra[status] ?? ''
    if (extraSql) {
      db.prepare(`UPDATE jobs SET status = ?, is_new_match = 0${extraSql} WHERE id = ?`).run(status, now, id)
    } else {
      db.prepare(`UPDATE jobs SET status = ?, is_new_match = 0 WHERE id = ?`).run(status, id)
    }
  }

  updateNotes(id: string, notes: string): void {
    db.prepare('UPDATE jobs SET user_notes = ? WHERE id = ?').run(notes, id)
  }

  markSeen(id: string): void {
    db.prepare(`UPDATE jobs SET status = 'seen', is_new_match = 0 WHERE id = ? AND status = 'new'`).run(id)
  }

  clearNewMatchFlag(id: string): void {
    db.prepare('UPDATE jobs SET is_new_match = 0 WHERE id = ?').run(id)
  }

  delete(id: string): void {
    db.prepare('DELETE FROM jobs WHERE id = ?').run(id)
  }

  exportAll(filters: JobFilters): Job[] {
    const unlimitedFilters = { ...filters, page: 1, pageSize: 100_000 }
    return this.query(unlimitedFilters).jobs
  }

  getDashboardStats(): {
    totalJobs: number; jobsToday: number; jobsThisWeek: number; newMatches: number
    topCompanies: Array<{ company: string; count: number }>
  } {
    const totalJobs = (db.prepare('SELECT COUNT(*) as c FROM jobs').get() as { c: number }).c
    const jobsToday = (db.prepare(`SELECT COUNT(*) as c FROM jobs WHERE DATE(scraped_at) = DATE('now')`).get() as { c: number }).c
    const jobsThisWeek = (db.prepare(`SELECT COUNT(*) as c FROM jobs WHERE scraped_at >= datetime('now', '-7 days')`).get() as { c: number }).c
    const newMatches = (db.prepare(`SELECT COUNT(*) as c FROM jobs WHERE is_new_match = 1`).get() as { c: number }).c
    const topCompanies = db.prepare(
      `SELECT company, COUNT(*) as count FROM jobs GROUP BY company ORDER BY count DESC LIMIT 10`
    ).all() as Array<{ company: string; count: number }>
    return { totalJobs, jobsToday, jobsThisWeek, newMatches, topCompanies }
  }

  private resolveSortField(field: string): string {
    const map: Record<string, string> = {
      postedAt: 'posted_at', scrapedAt: 'scraped_at',
      title: 'title', company: 'company', salaryMax: 'salary_max'
    }
    return map[field] ?? 'scraped_at'
  }
}

export const jobRepository = new JobRepository()
