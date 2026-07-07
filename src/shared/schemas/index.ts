/**
 * Zod validation schemas for all user-facing forms and IPC inputs.
 */
import { z } from 'zod'

// ─── Profile schema ────────────────────────────────────────────────────────────

export const searchProfileSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  isEnabled: z.boolean().default(true),
  keywords: z.array(z.string().min(1)).default([]),
  excludedKeywords: z.array(z.string().min(1)).default([]),
  titleKeywords: z.array(z.string().min(1)).default([]),
  companies: z.array(z.string().min(1)).default([]),
  excludedCompanies: z.array(z.string().min(1)).default([]),
  remoteTypes: z.array(z.enum(['remote', 'hybrid', 'onsite'])).default([]),
  states: z.array(z.string()).default([]),
  cities: z.array(z.string()).default([]),
  countries: z.array(z.string()).default([]),
  jobTypes: z.array(z.enum(['full_time', 'part_time', 'contract', 'internship', 'freelance', 'temporary'])).default([]),
  experienceLevels: z.array(z.enum(['internship', 'entry', 'mid', 'senior', 'lead', 'executive', 'new_grad', 'unknown'])).default([]),
  salaryMin: z.number().min(0).nullable().default(null),
  salaryCurrency: z.string().default('USD'),
  visaSponsorship: z.boolean().nullable().default(null),
  postedWithinDays: z.number().int().positive().nullable().default(null),
  providerIds: z.array(z.string()).default([]),
  enableNotifications: z.boolean().default(true),
  notificationCooldownMinutes: z.number().int().min(0).default(60)
})

export type SearchProfileFormData = z.infer<typeof searchProfileSchema>

// ─── Keyword group schema ──────────────────────────────────────────────────────

export const keywordGroupSchema = z.object({
  name: z.string().min(1, 'Name is required').max(80),
  description: z.string().max(300).default(''),
  color: z.enum(['blue', 'green', 'red', 'yellow', 'purple', 'pink', 'orange', 'teal', 'indigo', 'cyan']).default('blue'),
  isEnabled: z.boolean().default(true)
})

export type KeywordGroupFormData = z.infer<typeof keywordGroupSchema>

export const keywordEntrySchema = z.object({
  keyword: z.string().min(1, 'Keyword is required').max(100),
  isEnabled: z.boolean().default(true),
  isCaseSensitive: z.boolean().default(false),
  isWholeWord: z.boolean().default(false)
})

export type KeywordEntryFormData = z.infer<typeof keywordEntrySchema>

// ─── Notification settings schema ──────────────────────────────────────────────

export const notificationSettingsSchema = z.object({
  desktopEnabled: z.boolean(),
  desktopSoundEnabled: z.boolean(),
  desktopSoundFile: z.string().nullable(),
  emailEnabled: z.boolean(),
  emailHost: z.string(),
  emailPort: z.number().int().min(1).max(65535),
  emailSecure: z.boolean(),
  emailUser: z.string(),
  emailPassword: z.string(),
  emailFrom: z.string(),
  emailTo: z.array(z.string().email()),
  discordEnabled: z.boolean(),
  discordWebhookUrl: z.string(),
  slackEnabled: z.boolean(),
  slackWebhookUrl: z.string(),
  pushbulletEnabled: z.boolean(),
  pushbulletApiKey: z.string(),
  globalCooldownMinutes: z.number().int().min(0),
  batchNotifications: z.boolean(),
  batchWindowMinutes: z.number().int().min(1)
})

// ─── Job filters schema ────────────────────────────────────────────────────────

export const jobFiltersSchema = z.object({
  query: z.string().optional(),
  providerIds: z.array(z.string()).optional(),
  statuses: z.array(z.string()).optional(),
  remoteTypes: z.array(z.string()).optional(),
  jobTypes: z.array(z.string()).optional(),
  experienceLevels: z.array(z.string()).optional(),
  salaryMin: z.number().optional(),
  visaSponsorship: z.boolean().optional(),
  postedWithinDays: z.number().optional(),
  bookmarkedOnly: z.boolean().optional(),
  newMatchesOnly: z.boolean().optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(200).optional()
})
