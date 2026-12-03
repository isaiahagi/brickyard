import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { basename, join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import type { ProviderId, RunRequest, StoreData } from '../shared/types'
import { cancelAll, cancelRun, runTurn } from './agents'
import { approveProjectRoot, gitChanges, gitDiff, listDir, readText } from './files'
import { invalidateModels, listModels } from './models'
import { checkNvidiaKey } from './hosted'
import { listCustom, removeCustom, saveCustom, testCustom } from './custom'
import type { CustomProviderInput } from '../shared/types'
import { checkForUpdate, currentVersion, isReleaseUrl } from './updates'
import { setKey, hasKey } from './keys'
import { detectProviders, setCustomSource, setKeyCheck, studioStatus } from './providers'
import { loadStore, saveStore } from './store'
import { validId, validProviderId, validRunRequest } from '../shared/validation'
import { installCloseGuard } from './close-guard'

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 940,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#050505',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#8a8a8a', height: 44 },
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  win.on('ready-to-show', () => win.show())
  installCloseGuard(win)
  win.webContents.setWindowOpenHandler((d) => {
    if (/^https?:/.test(d.url)) shell.openExternal(d.url)
    return { action: 'deny' }
  })
  // Links in agent output must never navigate the app window itself.
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) {
      e.preventDefault()
      if (/^https?:/.test(url)) shell.openExternal(url)
    }
  })
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

// Unpackaged runs (npm run dev, testing) get their own data folder, so they never touch
// a real install's threads or keys and can run beside it. The lock below is per folder.
if (!app.isPackaged) app.setPath('userData', app.getPath('userData') + '-dev')

// One window owns the store file; a second launch just focuses the first.
if (!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance', () => {
  const w = BrowserWindow.getAllWindows()[0]
  if (w) {
    if (w.isMinimized()) w.restore()
    w.focus()
  }
})

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('dev.brickyard.app')
  ipcMain.handle('app:close-window', (event) => BrowserWindow.fromWebContents(event.sender)?.close())
  app.on('browser-window-created', (_, w) => optimizer.watchWindowShortcuts(w))

  setKeyCheck((id) => id === 'nvidia' && hasKey('nvidia'))
  setCustomSource(() => listCustom())
  try {
    for (const project of loadStore().projects) await approveProjectRoot(project.path)
  } catch { /* the renderer displays a recoverable startup error */ }
  ipcMain.handle('custom:list', () => listCustom())
  ipcMain.handle('custom:test', (_e, baseURL: string, apiKey: string | null) => testCustom(String(baseURL ?? ''), apiKey ? String(apiKey) : null))
  ipcMain.handle('custom:save', async (_e, input: CustomProviderInput) => {
    try {
      const result = await saveCustom(input)
      if (result.provider) invalidateModels(result.provider.id)
      return result
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  })
  ipcMain.handle('custom:remove', async (_e, id: string) => {
    await removeCustom(String(id))
    if (validProviderId(id)) invalidateModels(id)
  })
  ipcMain.handle('providers:list', () => detectProviders())
  ipcMain.handle('keys:test', (_e, _name: 'nvidia', key: string) => checkNvidiaKey(String(key ?? '').trim()))
  ipcMain.handle('keys:set', async (_e, name: 'nvidia', key: string | null) => {
    try {
      if (key) {
        const check = await checkNvidiaKey(key.trim())
        if (!check.ok) return check
        setKey(name, key)
        invalidateModels('nvidia')
        return check
      }
      setKey(name, null)
      invalidateModels('nvidia')
      return { ok: true, message: 'Key removed.' }
    } catch (e) {
      return { ok: false, message: (e as Error).message }
    }
  })
  ipcMain.handle('studio:status', () => studioStatus())
  ipcMain.handle('app:info', () => ({ version: currentVersion(), dataDir: app.getPath('userData') }))
  ipcMain.handle('updates:check', () => checkForUpdate())
  ipcMain.handle('updates:open', (_e, url: string) => {
    if (typeof url === 'string' && isReleaseUrl(url)) void shell.openExternal(url)
  })
  ipcMain.handle('models:list', (_e, id: ProviderId, refresh?: boolean) => {
    if (!validProviderId(id)) throw new Error('Unknown provider.')
    return listModels(id, refresh === true)
  })
  ipcMain.handle('store:load', () => loadStore())
  ipcMain.handle('store:save', (_e, data: StoreData) => saveStore(data))
  ipcMain.handle('dialog:folder', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory'], title: 'Open a Roblox project folder' })
    if (r.canceled || !r.filePaths[0]) return null
    await approveProjectRoot(r.filePaths[0])
    return { name: basename(r.filePaths[0]), path: r.filePaths[0] }
  })
  ipcMain.handle('agent:run', (e, req: RunRequest) => {
    if (!validRunRequest(req)) throw new Error('Invalid agent request.')
    const wc = e.sender
    void runTurn(req, (ev) => {
      if (!wc.isDestroyed()) wc.send('agent:event', req.threadId, ev)
    })
  })
  ipcMain.handle('agent:cancel', (_e, threadId: string) => {
    if (validId(threadId)) cancelRun(threadId)
  })
  ipcMain.handle('fs:list', (_e, root: string, dir: string) => listDir(root, dir))
  ipcMain.handle('fs:read', (_e, root: string, file: string) => readText(root, file))
  ipcMain.handle('git:changes', (_e, root: string) => gitChanges(root))
  ipcMain.handle('git:diff', (_e, root: string, file: string) => gitDiff(root, file))

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => cancelAll())
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
