import { summarizeUsage, type UsageRow } from './stats'

function dayKey(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function dailyUsage(rows: UsageRow[], now: number, days = 14): { date: string; tokens: number | null; cost: number | null; turns: number }[] {
  const groups = new Map<string, UsageRow[]>()
  for (const row of rows) {
    if (row.message.at > now) continue
    const key = dayKey(row.message.at)
    const group = groups.get(key) ?? []
    group.push(row)
    groups.set(key, group)
  }
  return Array.from({ length: Math.max(1, Math.min(days, 90)) }, (_, i) => {
    const date = new Date(now)
    date.setDate(date.getDate() - (Math.max(1, Math.min(days, 90)) - 1 - i))
    const key = dayKey(date.getTime())
    const summary = summarizeUsage(groups.get(key) ?? [])
    return { date: key, tokens: summary.tokenReports ? summary.input + summary.output : null, cost: summary.costReports ? summary.cost : null, turns: summary.turns }
  })
}
