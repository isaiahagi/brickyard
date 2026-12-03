import type { ProviderId, RunRequest } from './types'

const BUILTINS = new Set(['claude', 'codex', 'gemini', 'opencode', 'grok', 'nvidia', 'ollama', 'cursor', 'muse', 'pi'])
export const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value)

export function validProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (BUILTINS.has(value) || /^custom-[a-z0-9-]{1,80}$/.test(value))
}

export function validRunRequest(raw: unknown): raw is RunRequest {
  if (!raw || typeof raw !== 'object') return false
  const r = raw as RunRequest
  return validId(r.threadId) && validProviderId(r.providerId) &&
    typeof r.prompt === 'string' && r.prompt.trim().length > 0 && r.prompt.length <= 2_000_000 &&
    (r.cwd === null || (typeof r.cwd === 'string' && r.cwd.length <= 32768 && !r.cwd.includes('\0'))) &&
    (r.sessionId === null || (typeof r.sessionId === 'string' && /^[\w][\w.-]{0,199}$/.test(r.sessionId))) &&
    (r.model === null || (typeof r.model === 'string' && /^[\w.\-/:#[\]@]{1,300}$/.test(r.model))) &&
    ['ask', 'edit', 'full'].includes(r.access) && typeof r.studioMcp === 'boolean' && typeof r.delegate === 'boolean'
}
