import { ipcMain, dialog, type BrowserWindow } from 'electron'
import { randomUUID } from 'crypto'

/** Finish the renderer's debounced save before a normal window close. Never silently discard. */
export function installCloseGuard(win: BrowserWindow): void {
  let allowed = false
  let token: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  const finish = async (saved: boolean): Promise<void> => {
    if (!token) return
    token = null
    clearTimeout(timer)
    if (win.isDestroyed()) return
    if (!saved) {
      try {
        const answer = await dialog.showMessageBox(win, {
          type: 'warning', title: 'Unsaved workspace changes',
          message: 'Brickyard could not confirm that your latest changes were saved.',
          detail: 'Keep the window open to retry saving. Closing anyway may lose recent messages.',
          buttons: ['Keep open', 'Close without saving'], defaultId: 0, cancelId: 0
        })
        if (answer.response !== 1) return
      } catch { return }
    }
    allowed = true
    if (!win.isDestroyed()) win.close()
  }
  const reply = (event: Electron.IpcMainEvent, id: string, saved: boolean): void => {
    if (event.sender === win.webContents && id === token) void finish(saved === true)
  }
  ipcMain.on('app:close-result', reply)
  win.on('close', (event) => {
    if (allowed) return
    event.preventDefault()
    if (token) return
    token = randomUUID()
    timer = setTimeout(() => void finish(false), 5000)
    win.webContents.send('app:prepare-close', token)
  })
  win.on('closed', () => {
    clearTimeout(timer)
    ipcMain.removeListener('app:close-result', reply)
  })
}
