import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { formatDistanceToNow, format, isToday, isYesterday, parseISO } from 'date-fns'
import type { Job, SalaryRange } from '../../../shared/types/job.types'

export function cn(...inputs: ClassValue[]): string { return twMerge(clsx(inputs)) }

export function formatRelativeDate(dateString: string | null | undefined): string {
  if (!dateString) { return 'Unknown date' }
  try {
    const date = parseISO(dateString)
    if (isToday(date)) { return 'Today' }
    if (isYesterday(date)) { return 'Yesterday' }
    const daysAgo = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24))
    if (daysAgo < 30) { return `${daysAgo}d ago` }
    return format(date, 'MMM d, yyyy')
  } catch { return 'Invalid date' }
}

export function formatDistanceFromNow(dateString: string | null | undefined): string {
  if (!dateString) { return 'Unknown' }
  try { return formatDistanceToNow(parseISO(dateString), { addSuffix: true }) } catch { return 'Unknown' }
}

export function formatDateTime(dateString: string | null | undefined): string {
  if (!dateString) { return '—' }
  try { return format(parseISO(dateString), 'MMM d, yyyy h:mm a') } catch { return '—' }
}

export function formatDate(dateString: string | null | undefined): string {
  if (!dateString) { return '—' }
  try { return format(parseISO(dateString), 'MMM d, yyyy') } catch { return '—' }
}

export function formatNumber(n: number): string { return new Intl.NumberFormat('en-US').format(n) }

export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) { return `${(n / 1_000_000).toFixed(1)}M` }
  if (n >= 1_000) { return `${(n / 1_000).toFixed(1)}K` }
  return String(n)
}

export function formatSalary(salary: SalaryRange | null | undefined): string {
  if (!salary) { return 'Not specified' }
  if (salary.raw && salary.raw.length < 50) { return salary.raw }
  const currency = salary.currency === 'USD' ? '$' : salary.currency
  const period = salary.period === 'hourly' ? '/hr' : salary.period === 'monthly' ? '/mo' : '/yr'
  if (salary.min && salary.max) { return `${currency}${formatCompactNumber(salary.min)} – ${currency}${formatCompactNumber(salary.max)}${period}` }
  if (salary.max) { return `Up to ${currency}${formatCompactNumber(salary.max)}${period}` }
  if (salary.min) { return `${currency}${formatCompactNumber(salary.min)}+${period}` }
  return salary.raw || 'Not specified'
}

export function formatRemoteType(type: Job['remoteType']): string {
  const map: Record<Job['remoteType'], string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' }
  return map[type] ?? type
}

export function formatJobType(type: Job['jobType']): string {
  const map: Record<Job['jobType'], string> = { full_time: 'Full-time', part_time: 'Part-time', contract: 'Contract', internship: 'Internship', freelance: 'Freelance', temporary: 'Temporary' }
  return map[type] ?? type
}

export function formatExperienceLevel(level: Job['experienceLevel']): string {
  const map: Record<Job['experienceLevel'], string> = { internship: 'Internship', entry: 'Entry Level', new_grad: 'New Grad', mid: 'Mid Level', senior: 'Senior', lead: 'Lead / Staff', executive: 'Executive', unknown: 'Not specified' }
  return map[level] ?? level
}

export function formatProviderName(id: string): string {
  const map: Record<string, string> = { linkedin: 'LinkedIn', indeed: 'Indeed', greenhouse: 'Greenhouse', lever: 'Lever', workday: 'Workday', ashby: 'Ashby', smartrecruiters: 'SmartRecruiters', wellfound: 'Wellfound', dice: 'Dice', builtin: 'Built In', ziprecruiter: 'ZipRecruiter', glassdoor: 'Glassdoor', simplyhired: 'SimplyHired', remoteok: 'Remote OK', weworkremotely: 'We Work Remotely', ycombinator: 'Y Combinator' }
  return map[id] ?? id
}

export function truncate(str: string, maxLength: number): string { return str.length <= maxLength ? str : `${str.slice(0, maxLength - 3)}...` }
export function capitalize(str: string): string { return str ? str.charAt(0).toUpperCase() + str.slice(1) : '' }
export function unique<T>(arr: T[]): T[] { return Array.from(new Set(arr)) }

export function debounce<T extends (...args: unknown[]) => void>(fn: T, delay: number): T {
  let timer: NodeJS.Timeout
  return ((...args: unknown[]) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay) }) as T
}
