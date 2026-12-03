const prefix = 'brickyard.composer.'
const memory = new Map<string, string>()

export function readComposerDraft(id: string): string {
  if (memory.has(id)) return memory.get(id)!
  try {
    return localStorage.getItem(prefix + id) ?? ''
  } catch { return '' }
}

export function saveComposerDraft(id: string, text: string): void {
  memory.set(id, text)
  try {
    if (text) localStorage.setItem(prefix + id, text)
    else localStorage.removeItem(prefix + id)
  } catch { /* retain the draft in memory if disk quota is unavailable */ }
}
