/**
 * User-added providers: any OpenAI-compatible endpoint (OpenRouter, Groq, LM Studio, a company
 * gateway...). Like NVIDIA they run through OpenCode. Definitions live in custom-providers.json;
 * keys live encrypted in keys.json and are never written to the definitions file.
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import type { CustomProvider, CustomProviderInput, ModelInfo } from '../shared/types'
import { openAIModels } from './hosted'
import { getKey, setKey } from './keys'
import { cleanProviderURL as cleanURL } from '../shared/provider-url'
import { serialQueue } from './serial'

interface Stored {
  id: `custom-${string}`
  name: string
  baseURL: string
  models: string[]
}

const file = (): string => join(app.getPath('userData'), 'custom-providers.json')
const keyName = (id: string): string => `custom:${id}`

function readAll(strict = false): Stored[] {
  try {
    const d = existsSync(file()) ? JSON.parse(readFileSync(file(), 'utf8')) : []
    if (!Array.isArray(d) || d.some((p) => !p || typeof p.name !== 'string' ||
      typeof p.id !== 'string' || !/^custom-[a-z0-9-]{1,80}$/.test(p.id) ||
      !cleanURL(p.baseURL) || !Array.isArray(p.models) || p.models.some((m: unknown) => typeof m !== 'string')))
      throw new Error('Invalid provider store')
    return d
  } catch {
    if (strict) throw new Error('The provider store could not be read. It was left untouched; back it up before repairing it.')
    return []
  }
}

function writeAll(list: Stored[]): void {
  mkdirSync(dirname(file()), { recursive: true })
  writeFileSync(file() + '.tmp', JSON.stringify(list, null, 2))
  renameSync(file() + '.tmp', file())
}

export function listCustom(): CustomProvider[] {
  return readAll().map((p) => ({ ...p, hasKey: getKey(keyName(p.id)) !== null }))
}

export function getCustom(id: string): (Stored & { apiKey: string | null }) | null {
  const p = readAll().find((x) => x.id === id)
  return p ? { ...p, apiKey: getKey(keyName(p.id)) } : null
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'provider'
  )
}

export async function testCustom(
  baseURL: string,
  apiKey: string | null
): Promise<{ ok: boolean; message: string; count: number }> {
  const url = cleanURL(baseURL)
  if (!url)
    return { ok: false, message: 'Enter a full URL, like https://openrouter.ai/api/v1', count: 0 }
  try {
    const models = await openAIModels(url, apiKey)
    return {
      ok: true,
      message: models.length
        ? `Model list reachable. ${models.length} model${models.length === 1 ? '' : 's'} found. Chat access and billing are not verified.`
        : 'Model list reachable, but empty. Add model ids by hand. Chat access is not verified.',
      count: models.length
    }
  } catch (e) {
    const status = (e as { status?: number }).status
    if (status === 401 || status === 403)
      return { ok: false, message: 'The endpoint rejected the API key.', count: 0 }
    return {
      ok: false,
      message: `Could not list models: ${(e as Error).message}. You can still add model ids by hand.`,
      count: 0
    }
  }
}

const mutate = serialQueue()

export function saveCustom(input: CustomProviderInput): Promise<{ ok: boolean; message: string; provider?: CustomProvider }> {
  return mutate(() => saveCustomUnlocked(input))
}

async function saveCustomUnlocked(
  input: CustomProviderInput
): Promise<{ ok: boolean; message: string; provider?: CustomProvider }> {
  if (!input || typeof input.name !== 'string' || !Array.isArray(input.models) ||
      input.models.length > 200 || input.models.some((m) => typeof m !== 'string' || m.length > 300) ||
      (input.apiKey != null && (typeof input.apiKey !== 'string' || input.apiKey.length > 16384)) ||
      (input.id !== undefined && (typeof input.id !== 'string' || !/^custom-[a-z0-9-]{1,80}$/.test(input.id))))
    return { ok: false, message: 'Invalid provider configuration.' }
  const name = input.name.trim().slice(0, 80)
  if (!name) return { ok: false, message: 'Give the provider a name.' }
  const baseURL = cleanURL(input.baseURL)
  if (!baseURL) return { ok: false, message: 'Use HTTPS for remote providers or HTTP on localhost. Remove credentials, query parameters and fragments from the URL.' }
  const models = [
    ...new Set(input.models.map((m) => m.trim()).filter((m) => /^[\w.\-/:#[\]@]+$/.test(m)))
  ]
  const list = readAll(true)
  let id = input.id ?? (`custom-${slug(name)}` as const)
  if (!input.id)
    for (let n = 2; list.some((p) => p.id === id); n++) id = `custom-${slug(name)}-${n}`
  const existingKey = getKey(keyName(id))
  const previous = list.find((p) => p.id === id)
  if (input.id && !previous) return { ok: false, message: 'This provider no longer exists. Add it again.' }
  if (previous && previous.baseURL !== baseURL && existingKey && input.apiKey === undefined)
    return { ok: false, message: 'The endpoint changed. Re-enter its API key or explicitly remove the old key before saving.' }
  const apiKey = input.apiKey === undefined ? existingKey : input.apiKey
  // Without any model the provider is unusable, so require the endpoint to list some or the user to type them.
  if (!models.length) {
    const t = await testCustom(baseURL, apiKey)
    if (!t.ok) return { ok: false, message: t.message }
    if (!t.count)
      return { ok: false, message: 'The endpoint listed no models. Type at least one model id.' }
  }
  const stored: Stored = { id, name, baseURL, models }
  // Do not leave a provider claiming it has a key when encryption fails.
  if (input.apiKey !== undefined) setKey(keyName(id), input.apiKey?.trim() || null)
  try {
    writeAll([...list.filter((p) => p.id !== id), stored])
  } catch (e) {
    if (input.apiKey !== undefined) setKey(keyName(id), existingKey)
    throw e
  }
  return { ok: true, message: `${name} added.`, provider: { ...stored, hasKey: !!apiKey } }
}

export function removeCustom(id: string): Promise<void> {
  return mutate(() => {
    if (!/^custom-[a-z0-9-]{1,80}$/.test(id)) throw new Error('Invalid provider id.')
    const list = readAll(true)
    const previousKey = getKey(keyName(id))
    setKey(keyName(id), null)
    try {
      writeAll(list.filter((p) => p.id !== id))
    } catch (e) {
      setKey(keyName(id), previousKey)
      throw e
    }
  })
}

/** Models for a custom provider: what the endpoint lists, plus anything typed by hand. */
export async function customModels(id: string): Promise<ModelInfo[]> {
  const p = getCustom(id)
  if (!p) return []
  const manual: ModelInfo[] = p.models.map((m) => ({ id: m, name: m, hint: 'added by you' }))
  try {
    const listed = await openAIModels(p.baseURL, p.apiKey)
    return [...manual, ...listed.filter((m) => !p.models.includes(m.id))]
  } catch {
    return manual
  }
}
