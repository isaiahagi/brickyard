import { AlertTriangle, RefreshCw, X } from 'lucide-react'
import { useStore } from '../lib/store'

export function AppNotices(): React.JSX.Element | null {
  const error = useStore((s) => s.saveError)
  const notice = useStore((s) => s.notice)
  const saving = useStore((s) => s.saveStatus === 'saving')
  if (!error && !notice) return null
  return (
    <div role="alert" className="mx-2 mb-2 flex items-start gap-2 rounded-xl bg-ember/[0.08] px-3 py-2 text-xs text-ember-hi ring-1 ring-ember/25">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
      <span className="flex-1 leading-relaxed">{error ?? notice}</span>
      {error ? <button disabled={saving} onClick={() => void useStore.getState().saveNow()} className="flex shrink-0 items-center gap-1 rounded px-1 outline-none focus-visible:ring-2 focus-visible:ring-ember"><RefreshCw className="size-3" />{saving ? 'Saving…' : 'Retry save'}</button>
        : <button aria-label="Dismiss notice" onClick={() => useStore.getState().dismissNotice()}><X className="size-3.5" /></button>}
    </div>
  )
}
