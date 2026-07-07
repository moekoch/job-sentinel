import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import { app } from 'electron'
import { SCHEMA_SQL, MIGRATIONS } from './schema'
import { DB_SCHEMA_VERSION } from '../../shared/constants'
import { logger } from '../services/logger'

class DatabaseService {
  private db: Database.Database | null = null
  private statementCache: Map<string, Database.Statement> = new Map()

  initialize(customPath?: string): void {
    const dbPath = this.resolveDbPath(customPath)
    this.ensureDirectoryExists(path.dirname(dbPath))
    logger.info('database', `Opening database at ${dbPath}`)
    this.db = new Database(dbPath)
    this.configurePragmas()
    this.runSchema()
    this.runMigrations()
    logger.info('database', 'Database initialized successfully')
  }

  prepare(sql: string): Database.Statement {
    if (!this.db) { throw new Error('Database not initialized') }
    let stmt = this.statementCache.get(sql)
    if (!stmt) {
      stmt = this.db.prepare(sql)
      this.statementCache.set(sql, stmt)
    }
    return stmt
  }

  transaction<T>(fn: () => T): T {
    if (!this.db) { throw new Error('Database not initialized') }
    return this.db.transaction(fn)()
  }

  exec(sql: string): void {
    if (!this.db) { throw new Error('Database not initialized') }
    this.db.exec(sql)
  }

  raw(): Database.Database {
    if (!this.db) { throw new Error('Database not initialized') }
    return this.db
  }

  getPath(): string {
    if (!this.db) { throw new Error('Database not initialized') }
    return this.db.name
  }

  checkpoint(): void {
    this.prepare('PRAGMA wal_checkpoint(TRUNCATE)').run()
  }

  close(): void {
    if (this.db) {
      this.checkpoint()
      this.statementCache.clear()
      this.db.close()
      this.db = null
      logger.info('database', 'Database closed')
    }
  }

  private resolveDbPath(customPath?: string): string {
    if (customPath && customPath.trim().length > 0) { return customPath }
    return path.join(app.getPath('userData'), 'job-sentinel.db')
  }

  private ensureDirectoryExists(dirPath: string): void {
    if (!fs.existsSync(dirPath)) { fs.mkdirSync(dirPath, { recursive: true }) }
  }

  private configurePragmas(): void {
    if (!this.db) { return }
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('synchronous = NORMAL')
    this.db.pragma('foreign_keys = ON')
    this.db.pragma('cache_size = -65536')
    this.db.pragma('temp_store = MEMORY')
    this.db.pragma('mmap_size = 268435456')
  }

  private runSchema(): void {
    this.exec(SCHEMA_SQL)
  }

  private runMigrations(): void {
    const appliedVersions = new Set<number>(
      (this.prepare('SELECT version FROM schema_versions').all() as Array<{ version: number }>)
        .map((r) => r.version)
    )
    for (const migration of MIGRATIONS) {
      if (!appliedVersions.has(migration.version)) {
        logger.info('database', `Applying migration v${migration.version}: ${migration.description}`)
        this.transaction(() => { this.exec(migration.sql) })
        appliedVersions.add(migration.version)
      }
    }
    const maxVersion = Math.max(0, ...Array.from(appliedVersions))
    if (maxVersion > DB_SCHEMA_VERSION) {
      logger.warn('database', `DB schema v${maxVersion} is newer than expected v${DB_SCHEMA_VERSION}`)
    }
  }
}

export const db = new DatabaseService()
