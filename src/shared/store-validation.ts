import type { StoreData } from './types'
import { validId, validProviderId } from './validation'

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max = 2_000_000): v is string => typeof v === 'string' && v.length <= max
const nullableText = (v: unknown): boolean => v === null || text(v)

export function validStoreData(value: unknown): value is StoreData {
  if (!record(value) || !Array.isArray(value.projects) || !Array.isArray(value.threads) ||
    value.projects.length > 10000 || value.threads.length > 10000) return false
  if (!value.projects.every((p) => record(p) && validId(p.id) && text(p.name, 1000) && text(p.path, 32768))) return false
  const projectIds = value.projects.map((p) => p.id)
  if (new Set(projectIds).size !== projectIds.length) return false
  const ids = new Set()
  return value.threads.every((t) => {
    if (!record(t) || !validId(t.id) || ids.has(t.id) || !text(t.title, 1000) ||
      !validProviderId(t.providerId) || !nullableText(t.model) || !nullableText(t.sessionId) ||
      !(t.projectId === null || validId(t.projectId)) || !['ask', 'edit', 'full'].includes(String(t.access)) ||
      typeof t.updatedAt !== 'number' || !Number.isFinite(t.updatedAt) || !Array.isArray(t.messages) || t.messages.length > 100000) return false
    ids.add(t.id)
    return t.messages.every((m) => record(m) && validId(m.id) && ['user', 'assistant'].includes(String(m.role)) &&
      typeof m.at === 'number' && Number.isFinite(m.at) && Array.isArray(m.parts) && m.parts.every((p) =>
        record(p) && ((['text', 'thinking'].includes(String(p.type)) && text(p.text)) ||
        (p.type === 'tool' && text(p.id, 1000) && text(p.name, 1000) && typeof p.done === 'boolean' &&
          (p.output === undefined || text(p.output, 10_000_000))))))
  })
}
