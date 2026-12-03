import { dailyUsage } from '../../../shared/daily-usage'
import type { UsageRow } from '../../../shared/stats'

export function UsageActivity({ rows, now }: { rows: UsageRow[]; now: number }): React.JSX.Element {
  const days = dailyUsage(rows, now)
  const maximum = Math.max(1, ...days.map((d) => d.tokens ?? 0))
  return (
    <figure className="rounded-xl p-4 ring-1 ring-line">
      <figcaption className="flex items-baseline justify-between gap-2"><span className="text-xs font-medium">Daily activity</span><span className="text-[10px] text-fg3">Last 14 days · current filters</span></figcaption>
      <div role="list" aria-label="Daily reported tokens" className="mt-4 flex h-24 items-end gap-1.5">
        {days.map((d) => <div key={d.date} role="listitem" aria-label={`${d.date}: ${d.tokens === null ? 'tokens not reported' : `${d.tokens} reported tokens`}, ${d.turns} turns`} title={`${d.date} · ${d.tokens?.toLocaleString() ?? 'Not reported'} tokens`} className="flex h-full min-w-0 flex-1 items-end">
          <span className={d.tokens === null ? 'w-full rounded-t bg-white/[0.05]' : 'w-full rounded-t bg-ember/70'} style={{ height: d.tokens === null ? 2 : Math.max(3, d.tokens / maximum * 96) }} />
        </div>)}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-fg3"><span>{days[0].date.slice(5)}</span><span>{days[days.length - 1].date.slice(5)}</span></div>
      <details className="mt-3 text-[11px] text-fg3">
        <summary className="cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-ember">Show daily values</summary>
        <table className="mt-2 w-full text-left tabular-nums"><thead><tr><th scope="col">Local date</th><th scope="col">Reported tokens</th><th scope="col">Reported USD</th></tr></thead>
          <tbody>{days.map((d) => <tr key={d.date}><th scope="row" className="py-1 font-normal">{d.date}</th><td>{d.tokens?.toLocaleString() ?? '—'}</td><td>{d.cost === null ? '—' : `$${d.cost.toFixed(4)}`}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  )
}
