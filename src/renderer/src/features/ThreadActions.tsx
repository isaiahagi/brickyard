import { Archive, ArchiveRestore, Download, MoreHorizontal, Pencil, Pin, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Thread } from '../../../shared/types'
import { Dialog, Popover } from '../components/ui/Overlays'
import { Button } from '../components/ui/Button'
import { useSettings } from '../lib/settings'
import { useStore } from '../lib/store'
import { threadMarkdown, transcriptFilename } from '../../../shared/thread-export'
import { downloadText } from '../lib/download'

const row = 'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs outline-none hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-ember/60 disabled:opacity-40'

export function ThreadActions({ thread }: { thread: Thread }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(thread.title)
  const running = useStore((s) => !!s.running[thread.id])
  const close = (fn: () => void): void => { setOpen(false); fn() }
  return (
    <>
      <Popover open={open} onOpenChange={setOpen} className="w-[200px]" trigger={
        <button aria-label={`Conversation actions for ${thread.title}`} className="grid size-6 place-items-center rounded-md text-fg3 outline-none hover:bg-white/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-ember/60"><MoreHorizontal className="size-3.5" /></button>
      }>
        <button className={row} onClick={() => close(() => { setTitle(thread.title); setRenaming(true) })}><Pencil className="size-3.5" /> Rename</button>
        <button className={row} onClick={() => close(() => useStore.getState().togglePin(thread.id))}><Pin className="size-3.5" /> {thread.pinned ? 'Unpin' : 'Pin conversation'}</button>
        <button className={row} onClick={() => close(() => downloadText(transcriptFilename(thread.title), threadMarkdown(thread), 'text/markdown;charset=utf-8'))}><Download className="size-3.5" /> Export Markdown</button>
        <button className={row} disabled={running} onClick={() => close(() => useStore.getState().setArchived(thread.id, !thread.archived))}>
          {thread.archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />}{thread.archived ? 'Restore conversation' : 'Archive conversation'}
        </button>
        <button disabled={running} title={running ? 'Stop the run before deleting' : undefined} className={row + ' text-bad'} onClick={() => close(() => {
          if (!useSettings.getState().confirmDelete || window.confirm(`Delete "${thread.title}"? Its local usage history will also be removed.`)) useStore.getState().deleteThread(thread.id)
        })}><Trash2 className="size-3.5" /> Delete conversation</button>
      </Popover>
      <Dialog open={renaming} onOpenChange={setRenaming} title="Rename conversation" className="w-[420px]">
        <form className="space-y-4 border-t border-line p-5" onSubmit={(e) => { e.preventDefault(); useStore.getState().renameThread(thread.id, title); setRenaming(false) }}>
          <label className="block text-xs text-fg2">Conversation title
            <input autoFocus value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className="selectable mt-2 h-10 w-full rounded-lg bg-black/30 px-3 text-sm outline-none ring-1 ring-line2 focus:ring-ember" />
          </label>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setRenaming(false)}>Cancel</Button><Button type="submit" disabled={!title.trim()}>Save title</Button></div>
        </form>
      </Dialog>
    </>
  )
}
