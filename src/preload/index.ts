import { contextBridge, ipcRenderer } from 'electron'
import type { IpcChannel, IpcPushEvent } from '../shared/types/job.types'

export type IpcBridge = typeof ipcBridge

const ipcBridge = {
  invoke: <T = unknown>(channel: IpcChannel, ...args: unknown[]): Promise<{ success: true; data: T } | { success: false; error: string }> => {
    return ipcRenderer.invoke(channel, ...args) as Promise<{ success: true; data: T } | { success: false; error: string }>
  },
  on: (channel: IpcPushEvent, listener: (payload: unknown) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: unknown): void => { listener(payload) }
    ipcRenderer.on(channel, handler)
    return () => { ipcRenderer.removeListener(channel, handler) }
  },
  once: (channel: IpcPushEvent, listener: (payload: unknown) => void): void => {
    ipcRenderer.once(channel, (_event, payload) => { listener(payload as unknown) })
  },
  platform: process.platform as NodeJS.Platform,
  isDev: process.env.NODE_ENV === 'development'
}

contextBridge.exposeInMainWorld('ipc', ipcBridge)
