import type { UsageRow } from './stats'

/** Quotes every cell and neutralizes spreadsheet formulas in user-controlled identifiers. */
export function usageCsv(rows: UsageRow[]): string {
  const cell = (value: unknown): string => {
    let text = value === undefined || value === null ? '' : String(value)
    if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text
    return `"${text.replace(/"/g, '""')}"`
  }
  return [
    ['timestamp', 'provider', 'model', 'input_tokens', 'output_tokens', 'cache_read_tokens', 'cost_usd'],
    ...rows.map(({ providerId, message: m }) => [
      new Date(m.at).toISOString(), providerId, m.model, m.usage?.inputTokens,
      m.usage?.outputTokens, m.usage?.cacheReadTokens, m.costUsd
    ])
  ].map((row) => row.map(cell).join(',')).join('\r\n')
}
