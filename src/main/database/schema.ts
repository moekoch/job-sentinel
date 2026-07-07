/**
 * SQLite schema and migrations for Job Sentinel.
 */

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_versions (
  version     INTEGER PRIMARY KEY,
  applied_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  description TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id                        TEXT PRIMARY KEY,
  provider_id               TEXT NOT NULL,
  external_id               TEXT NOT NULL,
  source_url                TEXT NOT NULL,
  apply_url                 TEXT,
  title                     TEXT NOT NULL,
  company                   TEXT NOT NULL,
  company_logo_url          TEXT,
  location                  TEXT NOT NULL DEFAULT '',
  city                      TEXT,
  state                     TEXT,
  country                   TEXT,
  remote_type               TEXT NOT NULL DEFAULT 'onsite',
  salary_min                REAL,
  salary_max                REAL,
  salary_currency           TEXT DEFAULT 'USD',
  salary_period             TEXT,
  salary_raw                TEXT,
  job_type                  TEXT NOT NULL DEFAULT 'full_time',
  experience_level          TEXT NOT NULL DEFAULT 'unknown',
  description_html          TEXT NOT NULL DEFAULT '',
  description_text          TEXT NOT NULL DEFAULT '',
  description_hash          TEXT NOT NULL,
  tags                      TEXT NOT NULL DEFAULT '[]',
  required_skills           TEXT NOT NULL DEFAULT '[]',
  preferred_skills          TEXT NOT NULL DEFAULT '[]',
  visa_sponsorship          INTEGER,
  years_experience_required REAL,
  posted_at                 TEXT,
  scraped_at                TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  expires_at                TEXT,
  status                    TEXT NOT NULL DEFAULT 'new',
  user_notes                TEXT,
  bookmarked_at             TEXT,
  applied_at                TEXT,
  archived_at               TEXT,
  hidden_at                 TEXT,
  matched_profile_ids       TEXT NOT NULL DEFAULT '[]',
  matched_keyword_ids       TEXT NOT NULL DEFAULT '[]',
  matched_keywords          TEXT NOT NULL DEFAULT '[]',
  is_new_match              INTEGER NOT NULL DEFAULT 0,
  dedupe_hash               TEXT NOT NULL,
  UNIQUE(dedupe_hash)
);
CREATE INDEX IF NOT EXISTS idx_jobs_provider_id      ON jobs(provider_id);
CREATE INDEX IF NOT EXISTS idx_jobs_company          ON jobs(company COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_jobs_status           ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_remote_type      ON jobs(remote_type);
CREATE INDEX IF NOT EXISTS idx_jobs_job_type         ON jobs(job_type);
CREATE INDEX IF NOT EXISTS idx_jobs_experience_level ON jobs(experience_level);
CREATE INDEX IF NOT EXISTS idx_jobs_state            ON jobs(state);
CREATE INDEX IF NOT EXISTS idx_jobs_posted_at        ON jobs(posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_scraped_at       ON jobs(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_salary_max       ON jobs(salary_max DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_is_new_match     ON jobs(is_new_match);
CREATE INDEX IF NOT EXISTS idx_jobs_external         ON jobs(provider_id, external_id);

CREATE TABLE IF NOT EXISTS search_profiles (
  id                            TEXT    PRIMARY KEY,
  name                          TEXT    NOT NULL,
  is_enabled                    INTEGER NOT NULL DEFAULT 1,
  created_at                    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at                    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  keywords                      TEXT    NOT NULL DEFAULT '[]',
  excluded_keywords             TEXT    NOT NULL DEFAULT '[]',
  title_keywords                TEXT    NOT NULL DEFAULT '[]',
  companies                     TEXT    NOT NULL DEFAULT '[]',
  excluded_companies            TEXT    NOT NULL DEFAULT '[]',
  remote_types                  TEXT    NOT NULL DEFAULT '[]',
  states                        TEXT    NOT NULL DEFAULT '[]',
  cities                        TEXT    NOT NULL DEFAULT '[]',
  countries                     TEXT    NOT NULL DEFAULT '[]',
  job_types                     TEXT    NOT NULL DEFAULT '[]',
  experience_levels             TEXT    NOT NULL DEFAULT '[]',
  salary_min                    REAL,
  salary_currency               TEXT    NOT NULL DEFAULT 'USD',
  visa_sponsorship              INTEGER,
  posted_within_days            INTEGER,
  provider_ids                  TEXT    NOT NULL DEFAULT '[]',
  enable_notifications          INTEGER NOT NULL DEFAULT 1,
  notification_cooldown_minutes INTEGER NOT NULL DEFAULT 60,
  total_matches                 INTEGER NOT NULL DEFAULT 0,
  last_match_at                 TEXT
);
CREATE INDEX IF NOT EXISTS idx_profiles_is_enabled ON search_profiles(is_enabled);

CREATE TABLE IF NOT EXISTS keyword_groups (
  id            TEXT    PRIMARY KEY,
  name          TEXT    NOT NULL,
  description   TEXT    NOT NULL DEFAULT '',
  color         TEXT    NOT NULL DEFAULT 'blue',
  is_enabled    INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  total_matches INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS keyword_entries (
  id                TEXT    PRIMARY KEY,
  group_id          TEXT    NOT NULL REFERENCES keyword_groups(id) ON DELETE CASCADE,
  keyword           TEXT    NOT NULL,
  is_enabled        INTEGER NOT NULL DEFAULT 1,
  is_case_sensitive INTEGER NOT NULL DEFAULT 0,
  is_whole_word     INTEGER NOT NULL DEFAULT 0,
  match_count       INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_keyword_entries_group_id   ON keyword_entries(group_id);
CREATE INDEX IF NOT EXISTS idx_keyword_entries_is_enabled ON keyword_entries(is_enabled);

CREATE TABLE IF NOT EXISTS provider_health (
  provider_id              TEXT    PRIMARY KEY,
  status                   TEXT    NOT NULL DEFAULT 'idle',
  last_scan_at             TEXT,
  last_success_at          TEXT,
  last_error_at            TEXT,
  last_error_message       TEXT,
  consecutive_failures     INTEGER NOT NULL DEFAULT 0,
  total_scans              INTEGER NOT NULL DEFAULT 0,
  total_jobs_found         INTEGER NOT NULL DEFAULT 0,
  average_response_time_ms REAL    NOT NULL DEFAULT 0,
  rate_limit_reset_at      TEXT,
  is_enabled               INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS provider_configs (
  provider_id               TEXT    PRIMARY KEY,
  is_enabled                INTEGER NOT NULL DEFAULT 1,
  scan_interval_override_ms INTEGER,
  max_results_per_scan      INTEGER NOT NULL DEFAULT 100,
  concurrency_limit         INTEGER NOT NULL DEFAULT 1,
  request_timeout_ms        INTEGER NOT NULL DEFAULT 30000,
  retry_attempts            INTEGER NOT NULL DEFAULT 3,
  retry_delay_ms            INTEGER NOT NULL DEFAULT 2000,
  headers                   TEXT    NOT NULL DEFAULT '{}',
  cookies                   TEXT,
  proxy                     TEXT,
  notes                     TEXT    NOT NULL DEFAULT '',
  updated_at                TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS scan_records (
  id                   TEXT    PRIMARY KEY,
  started_at           TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  completed_at         TEXT,
  duration_ms          INTEGER,
  providers_scanned    TEXT    NOT NULL DEFAULT '[]',
  providers_succeeded  TEXT    NOT NULL DEFAULT '[]',
  providers_failed     TEXT    NOT NULL DEFAULT '[]',
  total_jobs_found     INTEGER NOT NULL DEFAULT 0,
  new_jobs_found       INTEGER NOT NULL DEFAULT 0,
  duplicates_skipped   INTEGER NOT NULL DEFAULT 0,
  notifications_sent   INTEGER NOT NULL DEFAULT 0,
  errors               TEXT    NOT NULL DEFAULT '[]',
  triggered_by         TEXT    NOT NULL DEFAULT 'manual'
);
CREATE INDEX IF NOT EXISTS idx_scan_records_started_at ON scan_records(started_at DESC);

CREATE TABLE IF NOT EXISTS notification_records (
  id             TEXT PRIMARY KEY,
  job_id         TEXT,
  profile_id     TEXT,
  channel        TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending',
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  sent_at        TEXT,
  failed_at      TEXT,
  failure_reason TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_job_id    ON notification_records(job_id);
CREATE INDEX IF NOT EXISTS idx_notifications_status    ON notification_records(status);
CREATE INDEX IF NOT EXISTS idx_notifications_created   ON notification_records(created_at DESC);

CREATE TABLE IF NOT EXISTS log_entries (
  id          TEXT PRIMARY KEY,
  level       TEXT NOT NULL,
  category    TEXT NOT NULL,
  message     TEXT NOT NULL,
  data        TEXT,
  provider_id TEXT,
  scan_id     TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_logs_level      ON log_entries(level);
CREATE INDEX IF NOT EXISTS idx_logs_category   ON log_entries(category);
CREATE INDEX IF NOT EXISTS idx_logs_created_at ON log_entries(created_at DESC);
`

export interface Migration {
  version: number
  description: string
  sql: string
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    description: 'Initial schema',
    sql: `INSERT OR IGNORE INTO schema_versions (version, description) VALUES (1, 'Initial schema')`
  }
]
