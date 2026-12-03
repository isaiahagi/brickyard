import { ArrowRight, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Dialog } from '../components/ui/Overlays'
import { cn } from '../lib/cn'
import { useStore } from '../lib/store'

export function CommandPalette(): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const threads = useStore((s) => s.threads)
  useEffect(() => {
    const show = (): void => {
      useStore.getState().openSettings(null)
      setQuery('')
      setSelected(0)
      setOpen(true)
    }
    const key = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show()
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('brickyard:commands', show)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('brickyard:commands', show)
    }
  }, [])
  const state = useStore.getState()
  const commands = [
    { id: 'new', label: 'New conversation', detail: 'Action · Ctrl N', run: () => state.newThread() },
    { id: 'usage', label: 'Usage & cost', detail: 'Settings', run: () => state.openSettings('usage') },
    { id: 'providers', label: 'Connect providers', detail: 'Settings', run: () => state.openSettings('agents') },
    { id: 'settings', label: 'Appearance settings', detail: 'Settings · Ctrl ,', run: () => state.openSettings('appearance') },
    { id: 'files', label: 'Show project files', detail: 'Panel', run: () => state.setPanel('files') },
    { id: 'changes', label: 'Show git changes', detail: 'Panel', run: () => state.setPanel('changes') },
    ...[...threads].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt).map((t) => ({
      id: `thread-${t.id}`, label: t.title, detail: t.archived ? 'Archived conversation' : t.pinned ? 'Pinned conversation' : 'Conversation', run: () => state.openThread(t.id)
    }))
  ].filter((c) => `${c.label} ${c.detail}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 30)
  const run = (index: number): void => {
    const item = commands[index]
    if (!item) return
    setOpen(false)
    item.run()
  }
  return (
    <Dialog open={open} onOpenChange={setOpen} title="Quick switch" className="w-[min(560px,94vw)]">
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2 rounded-xl bg-black/30 px-3 ring-1 ring-line2 focus-within:ring-ember/60">
          <Search className="size-4 text-fg3" />
          <input autoFocus role="combobox" aria-label="Search commands and conversations" aria-expanded={open} aria-controls="command-results" aria-autocomplete="list" aria-activedescendant={commands[selected] ? `command-${selected}` : undefined}
            value={query} onChange={(e) => { setQuery(e.target.value); setSelected(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                setSelected((i) => commands.length ? (i + (e.key === 'ArrowDown' ? 1 : -1) + commands.length) % commands.length : 0)
              } else if (e.key === 'Enter') { e.preventDefault(); run(selected) }
            }}
            placeholder="Search actions or jump to a conversation…" className="selectable h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-fg3" />
        </div>
        <div id="command-results" role="listbox" aria-label="Commands" className="mt-2 max-h-[340px] space-y-1 overflow-y-auto">
          {commands.map((c, i) => <button id={`command-${i}`} key={c.id} role="option" aria-selected={selected === i} onMouseMove={() => setSelected(i)} onClick={() => run(i)}
            className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ember/60', selected === i ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]')}>
            <div className="min-w-0 flex-1"><div className="truncate text-sm">{c.label}</div><div className="text-[11px] text-fg3">{c.detail}</div></div><ArrowRight className="size-3.5 shrink-0 text-fg3" />
          </button>)}
          {!commands.length && <p role="status" className="p-6 text-center text-xs text-fg3">No matching actions or conversations.</p>}
        </div>
        <p className="mt-3 px-2 text-[10px] text-fg3">↑ ↓ to choose · Enter to open · Escape to close</p>
      </div>
    </Dialog>
  )
}
