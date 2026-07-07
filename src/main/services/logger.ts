import electronLog from 'electron-log'
import type { LogLevel, LogCategory, ProviderId } from '../../shared/types/job.types'

class LoggerService {
  private dbWriter: ((entry: { level: LogLevel; category: LogCategory; message: string; data?: Record<string, unknown>; providerId?: ProviderId; scanId?: string }) => void) | null = null
  private minLevel: LogLevel = 'info'
  private readonly levelOrder: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 }

  connectDatabase(writer: (entry: { level: LogLevel; category: LogCategory; message: string; data?: Record<string, unknown>; providerId?: ProviderId; scanId?: string }) => void): void {
    this.dbWriter = writer
  }

  setMinLevel(level: LogLevel): void { this.minLevel = level }

  debug(category: LogCategory, message: string, data?: Record<string, unknown>, options?: { providerId?: ProviderId; scanId?: string }): void {
    this.log('debug', category, message, data, options)
  }
  info(category: LogCategory, message: string, data?: Record<string, unknown>, options?: { providerId?: ProviderId; scanId?: string }): void {
    this.log('info', category, message, data, options)
  }
  warn(category: LogCategory, message: string, data?: Record<string, unknown>, options?: { providerId?: ProviderId; scanId?: string }): void {
    this.log('warn', category, message, data, options)
  }
  error(category: LogCategory, message: string, data?: Record<string, unknown>, options?: { providerId?: ProviderId; scanId?: string }): void {
    this.log('error', category, message, data, options)
  }
  exception(category: LogCategory, message: string, err: unknown, options?: { providerId?: ProviderId; scanId?: string }): void {
    const errData: Record<string, unknown> = err instanceof Error ? { errorMessage: err.message, stack: err.stack, name: err.name } : { raw: String(err) }
    this.log('error', category, message, errData, options)
  }

  private log(level: LogLevel, category: LogCategory, message: string, data?: Record<string, unknown>, options?: { providerId?: ProviderId; scanId?: string }): void {
    if (this.levelOrder[level] < this.levelOrder[this.minLevel]) { return }
    const prefix = `[${category.toUpperCase()}]`
    const fullMessage = `${prefix} ${message}`
    switch (level) {
      case 'debug': electronLog.debug(fullMessage, data ?? ''); break
      case 'info': electronLog.info(fullMessage, data ?? ''); break
      case 'warn': electronLog.warn(fullMessage, data ?? ''); break
      case 'error': electronLog.error(fullMessage, data ?? ''); break
    }
    if (this.dbWriter) {
      try { this.dbWriter({ level, category, message, data, providerId: options?.providerId, scanId: options?.scanId }) } catch { /* swallow */ }
    }
  }
}

export const logger = new LoggerService()
