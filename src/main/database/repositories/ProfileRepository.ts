import { v4 as uuidv4 } from 'uuid'
import { db } from '../database'
import type { SearchProfile, RemoteType, JobType, ExperienceLevel, ProviderId } from '../../../shared/types/job.types'

interface ProfileRow {
  id: string; name: string; is_enabled: number; created_at: string; updated_at: string
  keywords: string; excluded_keywords: string; title_keywords: string; companies: string
  excluded_companies: string; remote_types: string; states: string; cities: string
  countries: string; job_types: string; experience_levels: string; salary_min: number | null
  salary_currency: string; visa_sponsorship: number | null; posted_within_days: number | null
  provider_ids: string; enable_notifications: number; notification_cooldown_minutes: number
  total_matches: number; last_match_at: string | null
}

function rowToProfile(row: ProfileRow): SearchProfile {
  return {
    id: row.id, name: row.name, isEnabled: Boolean(row.is_enabled),
    createdAt: row.created_at, updatedAt: row.updated_at,
    keywords: JSON.parse(row.keywords) as string[],
    excludedKeywords: JSON.parse(row.excluded_keywords) as string[],
    titleKeywords: JSON.parse(row.title_keywords) as string[],
    companies: JSON.parse(row.companies) as string[],
    excludedCompanies: JSON.parse(row.excluded_companies) as string[],
    remoteTypes: JSON.parse(row.remote_types) as RemoteType[],
    states: JSON.parse(row.states) as string[],
    cities: JSON.parse(row.cities) as string[],
    countries: JSON.parse(row.countries) as string[],
    jobTypes: JSON.parse(row.job_types) as JobType[],
    experienceLevels: JSON.parse(row.experience_levels) as ExperienceLevel[],
    salaryMin: row.salary_min, salaryCurrency: row.salary_currency,
    visaSponsorship: row.visa_sponsorship === null ? null : Boolean(row.visa_sponsorship),
    postedWithinDays: row.posted_within_days,
    providerIds: JSON.parse(row.provider_ids) as ProviderId[],
    enableNotifications: Boolean(row.enable_notifications),
    notificationCooldownMinutes: row.notification_cooldown_minutes,
    totalMatches: row.total_matches, lastMatchAt: row.last_match_at
  }
}

class ProfileRepository {
  getAll(): SearchProfile[] {
    return (db.prepare('SELECT * FROM search_profiles ORDER BY created_at ASC').all() as ProfileRow[]).map(rowToProfile)
  }

  getEnabled(): SearchProfile[] {
    return (db.prepare('SELECT * FROM search_profiles WHERE is_enabled = 1 ORDER BY created_at ASC').all() as ProfileRow[]).map(rowToProfile)
  }

  findById(id: string): SearchProfile | null {
    const row = db.prepare('SELECT * FROM search_profiles WHERE id = ?').get(id) as ProfileRow | undefined
    return row ? rowToProfile(row) : null
  }

  create(profile: Omit<SearchProfile, 'id' | 'createdAt' | 'updatedAt' | 'totalMatches' | 'lastMatchAt'>): SearchProfile {
    const id = uuidv4()
    const now = new Date().toISOString()
    db.prepare(`
      INSERT INTO search_profiles (
        id,name,is_enabled,created_at,updated_at,keywords,excluded_keywords,title_keywords,
        companies,excluded_companies,remote_types,states,cities,countries,job_types,
        experience_levels,salary_min,salary_currency,visa_sponsorship,posted_within_days,
        provider_ids,enable_notifications,notification_cooldown_minutes
      ) VALUES (
        @id,@name,@is_enabled,@created_at,@updated_at,@keywords,@excluded_keywords,@title_keywords,
        @companies,@excluded_companies,@remote_types,@states,@cities,@countries,@job_types,
        @experience_levels,@salary_min,@salary_currency,@visa_sponsorship,@posted_within_days,
        @provider_ids,@enable_notifications,@notification_cooldown_minutes
      )
    `).run({
      id, name: profile.name, is_enabled: profile.isEnabled ? 1 : 0,
      created_at: now, updated_at: now,
      keywords: JSON.stringify(profile.keywords),
      excluded_keywords: JSON.stringify(profile.excludedKeywords),
      title_keywords: JSON.stringify(profile.titleKeywords),
      companies: JSON.stringify(profile.companies),
      excluded_companies: JSON.stringify(profile.excludedCompanies),
      remote_types: JSON.stringify(profile.remoteTypes),
      states: JSON.stringify(profile.states), cities: JSON.stringify(profile.cities),
      countries: JSON.stringify(profile.countries), job_types: JSON.stringify(profile.jobTypes),
      experience_levels: JSON.stringify(profile.experienceLevels),
      salary_min: profile.salaryMin, salary_currency: profile.salaryCurrency,
      visa_sponsorship: profile.visaSponsorship === null ? null : profile.visaSponsorship ? 1 : 0,
      posted_within_days: profile.postedWithinDays,
      provider_ids: JSON.stringify(profile.providerIds),
      enable_notifications: profile.enableNotifications ? 1 : 0,
      notification_cooldown_minutes: profile.notificationCooldownMinutes
    })
    return this.findById(id)!
  }

  update(id: string, updates: Partial<Omit<SearchProfile, 'id' | 'createdAt' | 'totalMatches' | 'lastMatchAt'>>): SearchProfile | null {
    const existing = this.findById(id)
    if (!existing) { return null }
    const m = { ...existing, ...updates }
    db.prepare(`
      UPDATE search_profiles SET
        name=@name,is_enabled=@is_enabled,updated_at=@updated_at,
        keywords=@keywords,excluded_keywords=@excluded_keywords,title_keywords=@title_keywords,
        companies=@companies,excluded_companies=@excluded_companies,remote_types=@remote_types,
        states=@states,cities=@cities,countries=@countries,job_types=@job_types,
        experience_levels=@experience_levels,salary_min=@salary_min,salary_currency=@salary_currency,
        visa_sponsorship=@visa_sponsorship,posted_within_days=@posted_within_days,
        provider_ids=@provider_ids,enable_notifications=@enable_notifications,
        notification_cooldown_minutes=@notification_cooldown_minutes
      WHERE id=@id
    `).run({
      id, name: m.name, is_enabled: m.isEnabled ? 1 : 0, updated_at: new Date().toISOString(),
      keywords: JSON.stringify(m.keywords), excluded_keywords: JSON.stringify(m.excludedKeywords),
      title_keywords: JSON.stringify(m.titleKeywords), companies: JSON.stringify(m.companies),
      excluded_companies: JSON.stringify(m.excludedCompanies), remote_types: JSON.stringify(m.remoteTypes),
      states: JSON.stringify(m.states), cities: JSON.stringify(m.cities),
      countries: JSON.stringify(m.countries), job_types: JSON.stringify(m.jobTypes),
      experience_levels: JSON.stringify(m.experienceLevels),
      salary_min: m.salaryMin, salary_currency: m.salaryCurrency,
      visa_sponsorship: m.visaSponsorship === null ? null : m.visaSponsorship ? 1 : 0,
      posted_within_days: m.postedWithinDays, provider_ids: JSON.stringify(m.providerIds),
      enable_notifications: m.enableNotifications ? 1 : 0,
      notification_cooldown_minutes: m.notificationCooldownMinutes
    })
    return this.findById(id)
  }

  toggle(id: string, isEnabled: boolean): void {
    db.prepare('UPDATE search_profiles SET is_enabled=?,updated_at=? WHERE id=?')
      .run(isEnabled ? 1 : 0, new Date().toISOString(), id)
  }

  delete(id: string): void {
    db.prepare('DELETE FROM search_profiles WHERE id=?').run(id)
  }

  incrementMatchCount(id: string): void {
    db.prepare('UPDATE search_profiles SET total_matches=total_matches+1,last_match_at=? WHERE id=?')
      .run(new Date().toISOString(), id)
  }
}

export const profileRepository = new ProfileRepository()
