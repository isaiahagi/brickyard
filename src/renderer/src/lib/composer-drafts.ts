const prefix = 'brickyard.composer.'
const memory = new Map<string, string>()
const versions = new Map<string, number>()
export const composerDraftVersion = (id: string): number => versions.get(id) ?? 0

export function readComposerDraft(id: string): string {
  if (memory.has(id)) return memory.get(id)!
  try {
    return localStorage.getItem(prefix + id) ?? ''
  } catch { return '' }
}

export function saveComposerDraft(id: string, text: string, version = composerDraftVersion(id)): void {
  if (version !== composerDraftVersion(id)) return
  memory.set(id, text)
  try {
    if (text) localStorage.setItem(prefix + id, text)
    else localStorage.removeItem(prefix + id)
  } catch { /* retain the draft in memory if disk quota is unavailable */ }
}

export function discardComposerDraft(id: string): void {
  versions.set(id, composerDraftVersion(id) + 1)
  saveComposerDraft(id, '')
}
