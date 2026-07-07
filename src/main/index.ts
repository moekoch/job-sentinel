import { app, BrowserWindow, shell, ipcMain } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { registerIpcHandlers } from './ipc/handlers'
import { db } from './database/database'
import { logger } from './services/logger'
import { scanRepository } from './database/repositories/ScanRepository'
import { providerRegistry } from './providers/ProviderRegistry'
import { scannerService } from './scanner/ScannerService'
import { settingsService } from './services/settingsService'

let mainWindow: BrowserWindow | null = null

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.on('ready-to-show', () => {
    const settings = settingsService.get()
    if (!settings.startMinimized) {
      win.show()
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

app.whenReady().then(() => {
  // Initialize services in order
  settingsService.initialize()

  const settings = settingsService.get()
  db.initialize(settings.databasePath || undefined)

  // Connect logger to database after DB is ready
  logger.connectDatabase((entry) => {
    scanRepository.createLogEntry(entry)
  })

  logger.setMinLevel(settings.logLevel)
  logger.info('system', 'App starting up', { version: app.getVersion() })

  // Initialize providers
  providerRegistry.initialize()

  // Register all IPC handlers
  registerIpcHandlers()

  // Create window
  mainWindow = createWindow()

  // Auto-start scanner if configured
  if (settings.scheduler.autoStartOnLaunch) {
    scannerService.start(
      settings.scheduler.interval,
      settings.scheduler.customIntervalMinutes,
      settings.scheduler.scanOnStartup
    )
    logger.info('scheduler', 'Auto-started scanner on launch')
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow()
    }
  })
}).catch((err) => {
  console.error('Fatal startup error:', err)
  app.quit()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    logger.info('system', 'All windows closed — quitting')
    scannerService.stop()
    db.close()
    app.quit()
  }
})

app.on('before-quit', () => {
  logger.info('system', 'App quitting')
  scannerService.stop()
  db.close()
})

// Prevent multiple instances
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) { mainWindow.restore() }
      mainWindow.focus()
    }
  })
}
