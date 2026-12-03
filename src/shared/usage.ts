import type { TokenUsage } from './types'

export function reportedNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

/** API-style input counts include cached tokens; expose those separately, without double counting. */
export function normalizeUsage(raw: unknown): TokenUsage | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const u = raw as Record<string, unknown>
  const detail = u.input_tokens_details as Record<string, unknown> | undefined
  const usage: TokenUsage = {
    inputTokens: reportedNumber(u.input_tokens ?? u.prompt_tokens),
    outputTokens: reportedNumber(u.output_tokens ?? u.completion_tokens),
    cacheReadTokens: reportedNumber(u.cached_input_tokens ?? detail?.cached_tokens),
    cacheWriteTokens: reportedNumber(u.cache_creation_input_tokens)
  }
  // Anthropic reports uncached input separately from cache reads/writes.
  if (u.cache_read_input_tokens !== undefined || u.cache_creation_input_tokens !== undefined) {
    usage.cacheReadTokens = reportedNumber(u.cache_read_input_tokens)
    usage.inputTokens = (usage.inputTokens ?? 0) + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0)
  }
  return Object.values(usage).some((v) => v !== undefined) ? usage : undefined
}

export function addUsage(a: TokenUsage | undefined, b: TokenUsage): TokenUsage {
  const result = { ...a }
  for (const key of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens'] as const) {
    if (b[key] !== undefined) result[key] = (result[key] ?? 0) + b[key]!
  }
  return result
}
