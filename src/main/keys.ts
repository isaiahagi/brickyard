/**
 * API keys Brickyard holds itself (only NVIDIA for now).
 * Encrypted with the OS keychain via Electron safeStorage (DPAPI on Windows).
 * The renderer can set, test or clear a key, but can never read one back.
 */
import { app, safeStorage } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'

/** 'nvidia', or 'custom:<provider id>' for user-added providers. */
type KeyName = string
const file = (): string => join(app.getPath('userData'), 'keys.json')

function readAll(strict = false): Partial<Record<KeyName, string>> {
  try {
    const data = existsSync(file()) ? JSON.parse(readFileSync(file(), 'utf8')) : {}
    if (!data || Array.isArray(data) || typeof data !== 'object' || Object.values(data).some((v) => typeof v !== 'string'))
      throw new Error('Invalid key store')
    return data
  } catch {
    if (strict) throw new Error('The key store could not be read. It was left untouched; back it up before repairing it.')
    return {}
  }
}

function writeAll(data: Partial<Record<KeyName, string>>): void {
  mkdirSync(dirname(file()), { recursive: true })
  const tmp = file() + '.tmp'
  writeFileSync(tmp, JSON.stringify(data))
  renameSync(tmp, file())
}

export function setKey(name: KeyName, key: string | null): void {
  if (!/^(nvidia|custom:custom-[a-z0-9-]{1,80})$/.test(name)) throw new Error('Unknown key name.')
  const all = readAll(true)
  if (!key) delete all[name]
  else {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('This PC cannot encrypt secrets, so the key was not saved.')
    if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
      throw new Error('Set up an OS keyring before saving API keys. Plain-text fallback is not allowed.')
    all[name] = safeStorage.encryptString(key.trim()).toString('base64')
  }
  writeAll(all)
}

export function getKey(name: KeyName): string | null {
  const enc = readAll()[name]
  if (!enc) return null
  try {
    return safeStorage.decryptString(Buffer.from(enc, 'base64'))
  } catch {
    return null
  }
}

export const hasKey = (name: KeyName): boolean => getKey(name) !== null
