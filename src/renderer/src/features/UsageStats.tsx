import { useEffect, useMemo, useState } from 'react'
import { Activity } from 'lucide-react'
import { usageRows, summarizeUsage } from '../../../shared/stats'
import { usageCsv } from '../../../shared/usage-export'
import { Button } from '../components/ui/Button'
import { useStore } from '../lib/store'
import { downloadText } from '../lib/download'
import { UsageActivity } from './UsageActivity'

const number = new Intl.NumberFormat()
const money = (n: number): string => n === 0 ? '$0.00' : n < 0.01 ? `$${n.toFixed(5)}` : `$${n.toFixed(2)}`

export function UsageStats(): React.JSX.Element {
  const threads = useStore((s) => s.threads)
  const providers = useStore((s) => s.providers)
  const projects = useStore((s) => s.projects)
  const [provider, setProvider] = useState('all')
  const [period, setPeriod] = useState('all')
  const [project, setProject] = useState('all')
  const [model, setModel] = useState('all')
  const allRows = useMemo(() => usageRows(threads), [threads])
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  const rows = useMemo(() => {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    const since = period === 'today' ? start.getTime() : period === 'all' ? 0 : now - Number(period) * 86400000
    return usageRows(threads, provider, since, {
      projectId: project === 'all' ? undefined : project === 'none' ? null : project,
      model: model === 'all' ? undefined : model === 'unknown' ? null : model
    })
  }, [threads, provider, period, now, project, model])
  const summary = summarizeUsage(rows)
  const ids = [...new Set([...providers.map((p) => p.id), ...allRows.map((r) => r.providerId)])]
  const models = [...new Set(allRows.filter((r) => provider === 'all' || r.providerId === provider).map((r) => r.message.model).filter((m): m is string => !!m))]
  const name = (id: string): string => providers.find((p) => p.id === id)?.name ?? id
  const select = 'h-9 rounded-lg bg-raised px-3 text-xs text-fg ring-1 ring-line2 outline-none focus-visible:ring-ember'
  return (
    <div className="space-y-5">
      <header>
        <div className="mb-2 flex items-center gap-2 text-ember-hi"><Activity className="size-4" /><span className="label !text-ember-hi">Local activity</span></div>
        <h2 className="text-xl font-semibold tracking-tight">Usage & cost</h2>
        <p className="mt-1 text-xs leading-relaxed text-fg2">Provider-reported usage from conversations saved on this device. Not an account balance or invoice.</p>
      </header>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="ml-auto order-last" disabled={!rows.length} onClick={() => {
          downloadText('brickyard-usage.csv', usageCsv(rows), 'text/csv;charset=utf-8')
        }}>Export CSV</Button>
        <select aria-label="Usage provider" value={provider} onChange={(e) => { setProvider(e.target.value); setModel('all') }} className={select}>
          <option value="all">All providers</option>
          {ids.map((id) => <option key={id} value={id}>{name(id)}</option>)}
        </select>
        <select aria-label="Usage project" value={project} onChange={(e) => setProject(e.target.value)} className={select}>
          <option value="all">All projects</option><option value="none">No project</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Usage model" value={model} onChange={(e) => setModel(e.target.value)} className={select + ' max-w-full'}>
          <option value="all">All models</option><option value="unknown">Model not reported</option>
          {models.map((id) => <option key={id} value={id}>{id}</option>)}
        </select>
        <select aria-label="Usage period" value={period} onChange={(e) => setPeriod(e.target.value)} className={select}>
          <option value="all">All time</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
        </select>
        {(provider !== 'all' || period !== 'all' || project !== 'all' || model !== 'all') && <button className="rounded-lg px-2 text-xs text-fg2 outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-ember" onClick={() => { setProvider('all'); setPeriod('all'); setProject('all'); setModel('all') }}>Reset filters</button>}
      </div>
      <div className="grid grid-cols-2 gap-3" aria-live="polite">
        {[
          ['Total tokens', summary.tokenReports ? number.format(summary.input + summary.output) : 'Not reported'],
          ['Reported cost', summary.costReports ? money(summary.cost) : 'Not reported'],
          ['Input / output', summary.tokenReports ? `${number.format(summary.input)} / ${number.format(summary.output)}` : 'Not reported'],
          ['Cached input', rows.some((r) => r.message.usage?.cacheReadTokens !== undefined) ? number.format(summary.cached) : 'Not reported']
        ].map(([label, value]) => <div key={label} className="lit rounded-xl p-4"><div className="text-xs text-fg2">{label}</div><div className="mt-2 break-words text-lg font-semibold tabular-nums tracking-tight">{value}</div></div>)}
      </div>
      <UsageActivity rows={rows} now={now} />
      {rows.length === 0 ? <div className="rounded-xl border border-dashed border-line2 p-6 text-center text-xs text-fg2">No activity in this selection. Start a conversation with a connected provider.</div> : (
        <div className="overflow-hidden rounded-xl ring-1 ring-line">
          <table className="w-full text-left text-xs">
            <caption className="p-3 text-left text-fg2">By provider</caption>
            <thead className="border-y border-line bg-white/[0.03] text-fg2"><tr><th scope="col" className="p-3">Provider</th><th scope="col">Turns</th><th scope="col">Tokens</th><th scope="col" className="pr-3">USD</th></tr></thead>
            <tbody>{[...new Set(rows.map((r) => r.providerId))].map((id) => {
              const s = summarizeUsage(rows.filter((r) => r.providerId === id))
              return <tr key={id} className="border-b border-line last:border-0"><th scope="row" className="p-3 font-medium">{name(id)}</th><td>{s.turns}</td><td className="tabular-nums">{s.tokenReports ? number.format(s.input + s.output) : '—'}</td><td className="pr-3 tabular-nums">{s.costReports ? money(s.cost) : '—'}</td></tr>
            })}</tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-fg3">Coverage: {summary.tokenReports}/{summary.turns} turns report tokens; {summary.costReports}/{summary.turns} report cost. Missing data is not free usage. Cached input is included in input totals. Deleted threads and activity outside Brickyard are excluded. Subscription pricing and delegated calls may not be reported by the CLI.</p>
    </div>
  )
}
