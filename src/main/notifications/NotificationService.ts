import { Notification, shell } from 'electron'
import nodemailer from 'nodemailer'
import axios from 'axios'
import type { Job, SearchProfile, NotificationChannel, NotificationSettings } from '../../shared/types/job.types'
import { scanRepository } from '../database/repositories/ScanRepository'
import { settingsService } from '../services/settingsService'
import { logger } from '../services/logger'

class NotificationService {
  private cooldownMap = new Map<string, number>()

  async notifyNewMatch(job: Job, profiles: SearchProfile[]): Promise<number> {
    const settings = this.getSettings()
    let sent = 0
    const matchingProfiles = profiles.filter((p) => job.matchedProfileIds.includes(p.id) && p.enableNotifications)
    const cooldownMinutes = matchingProfiles.length > 0 ? Math.min(...matchingProfiles.map((p) => p.notificationCooldownMinutes)) : settings.globalCooldownMinutes
    const title = `New Match: ${job.title}`
    const body = `${job.company} • ${job.location}\n${job.matchedKeywords.slice(0, 5).join(', ')}`
    const channels: NotificationChannel[] = []
    if (settings.desktopEnabled) { channels.push('desktop') }
    if (settings.emailEnabled) { channels.push('email') }
    if (settings.discordEnabled) { channels.push('discord') }
    if (settings.slackEnabled) { channels.push('slack') }
    if (settings.pushbulletEnabled) { channels.push('pushbullet') }
    for (const channel of channels) {
      if (this.isOnCooldown(job.id, channel, cooldownMinutes)) { continue }
      if (scanRepository.hasJobBeenNotified(job.id, channel)) { continue }
      const record = scanRepository.createNotification({ jobId: job.id, profileId: matchingProfiles[0]?.id ?? null, channel, title, body })
      try {
        await this.sendToChannel(channel, title, body, job, settings)
        scanRepository.markNotificationSent(record.id)
        this.setCooldown(job.id, channel)
        sent++
        logger.info('notification', `Sent ${channel} notification for "${job.title}"`)
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err)
        scanRepository.markNotificationFailed(record.id, errMsg)
        logger.error('notification', `Failed ${channel}: ${errMsg}`)
      }
    }
    return sent
  }

  async sendTest(channel: NotificationChannel): Promise<{ success: boolean; error: string | null }> {
    const settings = this.getSettings()
    try {
      await this.sendToChannel(channel, 'Job Sentinel — Test Notification', 'Your notification settings are working correctly!', null, settings)
      return { success: true, error: null }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  private async sendToChannel(channel: NotificationChannel, title: string, body: string, job: Job | null, settings: NotificationSettings): Promise<void> {
    switch (channel) {
      case 'desktop': await this.sendDesktop(title, body, job, settings); break
      case 'email': await this.sendEmail(title, body, job, settings); break
      case 'discord': await this.sendDiscord(title, body, job, settings); break
      case 'slack': await this.sendSlack(title, body, job, settings); break
      case 'pushbullet': await this.sendPushbullet(title, body, settings); break
      case 'sound': break
    }
  }

  private async sendDesktop(title: string, body: string, job: Job | null, settings: NotificationSettings): Promise<void> {
    if (!Notification.isSupported()) { throw new Error('Desktop notifications not supported') }
    const notification = new Notification({ title, body, silent: !settings.desktopSoundEnabled })
    notification.on('click', () => { if (job?.sourceUrl) { void shell.openExternal(job.sourceUrl) } })
    notification.show()
  }

  private async sendEmail(title: string, body: string, job: Job | null, settings: NotificationSettings): Promise<void> {
    const password = settingsService.getDecrypted('notifications.emailPassword')
    const transporter = nodemailer.createTransport({ host: settings.emailHost, port: settings.emailPort, secure: settings.emailSecure, auth: { user: settings.emailUser, pass: password }, connectionTimeout: 10_000 })
    const jobDetails = job ? `<h3>${job.title}</h3><p><strong>Company:</strong> ${job.company}</p><p><strong>Location:</strong> ${job.location}</p><p><a href="${job.sourceUrl}">View Job Posting</a></p>` : ''
    await transporter.sendMail({ from: settings.emailFrom, to: settings.emailTo.join(', '), subject: title, text: body, html: `<p>${body.replace(/\n/g, '<br>')}</p>${jobDetails}` })
  }

  private async sendDiscord(title: string, body: string, job: Job | null, settings: NotificationSettings): Promise<void> {
    const webhookUrl = settingsService.getDecrypted('notifications.discordWebhookUrl')
    if (!webhookUrl) { throw new Error('Discord webhook URL not configured') }
    const embed: Record<string, unknown> = { title, description: body, color: 0x5865f2, timestamp: new Date().toISOString() }
    if (job) {
      embed['fields'] = [{ name: 'Company', value: job.company, inline: true }, { name: 'Location', value: job.location || 'Not specified', inline: true }, { name: 'Matched Keywords', value: job.matchedKeywords.slice(0, 10).join(', ') || 'None', inline: false }]
      embed['url'] = job.sourceUrl
    }
    await axios.post(webhookUrl, { username: 'Job Sentinel', embeds: [embed] }, { timeout: 10_000 })
  }

  private async sendSlack(title: string, body: string, job: Job | null, _settings: NotificationSettings): Promise<void> {
    const webhookUrl = settingsService.getDecrypted('notifications.slackWebhookUrl')
    if (!webhookUrl) { throw new Error('Slack webhook URL not configured') }
    const blocks: unknown[] = [{ type: 'header', text: { type: 'plain_text', text: title } }, { type: 'section', text: { type: 'mrkdwn', text: body } }]
    if (job) {
      blocks.push({ type: 'section', fields: [{ type: 'mrkdwn', text: `*Company:*\n${job.company}` }, { type: 'mrkdwn', text: `*Location:*\n${job.location || 'Not specified'}` }] })
      blocks.push({ type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'View Job' }, url: job.sourceUrl, style: 'primary' }] })
    }
    await axios.post(webhookUrl, { blocks }, { timeout: 10_000 })
  }

  private async sendPushbullet(title: string, body: string, _settings: NotificationSettings): Promise<void> {
    const apiKey = settingsService.getDecrypted('notifications.pushbulletApiKey')
    if (!apiKey) { throw new Error('Pushbullet API key not configured') }
    await axios.post('https://api.pushbullet.com/v2/pushes', { type: 'note', title, body }, { headers: { 'Access-Token': apiKey, 'Content-Type': 'application/json' }, timeout: 10_000 })
  }

  private isOnCooldown(jobId: string, channel: NotificationChannel, cooldownMinutes: number): boolean {
    const key = `${jobId}::${channel}`
    const lastSent = this.cooldownMap.get(key)
    if (!lastSent) { return false }
    return Date.now() - lastSent < cooldownMinutes * 60_000
  }

  private setCooldown(jobId: string, channel: NotificationChannel): void {
    this.cooldownMap.set(`${jobId}::${channel}`, Date.now())
  }

  private getSettings(): NotificationSettings {
    return settingsService.get().notifications
  }
}

export const notificationService = new NotificationService()
