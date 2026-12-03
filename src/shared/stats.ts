import type { Message, Thread } from './types'
import { reportedNumber } from './usage'

export interface UsageRow {
  threadId: string
  providerId: string
  message: Message
}

export function usageRows(threads: Thread[], provider = 'all', since = 0): UsageRow[] {
  return threads.flatMap((t) => t.messages
    .filter((m) => m.role === 'assistant' && m.at >= since && (provider === 'all' || (m.providerId ?? t.providerId) === provider))
    .map((message) => ({ threadId: t.id, providerId: message.providerId ?? t.providerId, message })))
}

export function summarizeUsage(rows: UsageRow[]): {
  turns: number; input: number; output: number; cached: number; cost: number; tokenReports: number; costReports: number
} {
  return rows.reduce((s, { message: m }) => {
    s.turns++
    const input = reportedNumber(m.usage?.inputTokens)
    const output = reportedNumber(m.usage?.outputTokens)
    s.input += input ?? 0
    s.output += output ?? 0
    s.cached += reportedNumber(m.usage?.cacheReadTokens) ?? 0
    if (input !== undefined || output !== undefined) s.tokenReports++
    const cost = reportedNumber(m.costUsd)
    if (cost !== undefined) { s.cost += cost; s.costReports++ }
    return s
  }, { turns: 0, input: 0, output: 0, cached: 0, cost: 0, tokenReports: 0, costReports: 0 })
}
