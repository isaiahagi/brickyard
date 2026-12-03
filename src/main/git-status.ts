import type { GitChange } from '../shared/types'

/** Porcelain -z preserves quotes, Unicode and embedded newlines in file names. */
export function parseGitStatus(output: string): GitChange[] {
  const entries = output.split('\0')
  const changes: GitChange[] = []
  for (let i = 0; i < entries.length && changes.length < 400; i++) {
    const entry = entries[i]
    if (entry.length < 4) continue
    const status = entry.slice(0, 2)
    changes.push({ status: status.trim() || '?', path: entry.slice(3) })
    if (/[RC]/.test(status)) i++ // source follows destination for renames/copies
  }
  return changes
}
