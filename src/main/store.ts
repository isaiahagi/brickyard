import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync, openSync, fsyncSync, closeSync } from 'fs'
import { dirname, join } from 'path'
import type { StoreData } from '../shared/types'
import { validStoreData } from '../shared/store-validation'

const file = (): string => join(app.getPath('userData'), 'brickyard-store.json')

export function loadStore(): StoreData {
  const f = file()
  if (!existsSync(f) && !existsSync(f + '.bak')) return { projects: [], threads: [] }
  try {
    const data = JSON.parse(readFileSync(f, 'utf8'))
    if (validStoreData(data)) return data
  } catch { /* try the last known-good snapshot */ }
  try {
    const backup = JSON.parse(readFileSync(f + '.bak', 'utf8'))
    if (validStoreData(backup)) return { ...backup, recoveryWarning: 'Recovered the last saved backup. The damaged store will be preserved separately on the next save.' }
  } catch { /* do not silently replace user data with an empty store */ }
  throw new Error('Conversation storage could not be read. Your files were left untouched. Back up the data folder before repairing the store.')
}

/** Atomic write: a crash mid-save can never leave a half-written store. */
export function saveStore(data: StoreData): void {
  if (!validStoreData(data)) throw new Error('Invalid conversation data; nothing was saved.')
  const f = file()
  mkdirSync(dirname(f), { recursive: true })
  const tmp = f + '.tmp'
  if (existsSync(f)) {
    let valid = false
    try { valid = validStoreData(JSON.parse(readFileSync(f, 'utf8'))) } catch { /* preserve below */ }
    if (valid) copyFileSync(f, f + '.bak')
    else copyFileSync(f, f + `.corrupt-${Date.now()}`)
  }
  const fd = openSync(tmp, 'w')
  try {
    writeFileSync(fd, JSON.stringify({ projects: data.projects, threads: data.threads }))
    fsyncSync(fd)
  } finally { closeSync(fd) }
  renameSync(tmp, f)
}
