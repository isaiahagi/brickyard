import { execFile } from 'child_process'
import { readdir, open, realpath, stat } from 'fs/promises'
import { isAbsolute, join, relative, resolve } from 'path'
import { promisify } from 'util'
import type { DirEntry, GitChange } from '../shared/types'
import { parseGitStatus } from './git-status'

const run = promisify(execFile)
const SKIP = new Set(['node_modules', '.git', 'out', 'dist', '.next', 'Packages', 'DevPackages', '.venv', '__pycache__'])
const MAX = 400_000
const approvedRoots = new Map<string, string>()

/** Only the main process folder picker and saved project loader may approve roots. */
export async function approveProjectRoot(root: string): Promise<void> {
  try {
    // Use the same native async canonicalization for roots and targets. Mixing
    // sync/async APIs can disagree on Windows short-name and junction aliases.
    if (typeof root === 'string' && isAbsolute(root) && (await stat(root)).isDirectory())
      approvedRoots.set(resolve(root), await realpath(root))
  } catch { /* removed or unavailable project */ }
}

/** Every path from the renderer must stay inside a project root the user opened. */
async function inside(root: string, target: string): Promise<string | null> {
  if (typeof root !== 'string' || typeof target !== 'string') return null
  const canonicalRoot = approvedRoots.get(resolve(root))
  if (!canonicalRoot) return null
  try {
    const abs = await realpath(resolve(root, target))
    const rel = relative(canonicalRoot, abs)
    if (rel === '..' || rel.startsWith('..\\') || rel.startsWith('../') || isAbsolute(rel)) return null
    return abs
  } catch {
    return null
  }
}

export async function listDir(root: string, dir: string): Promise<DirEntry[]> {
  const abs = await inside(root, dir)
  if (!abs) return []
  try {
    const items = await readdir(abs, { withFileTypes: true })
    return items
      .filter((i) => !SKIP.has(i.name))
      .map((i) => ({ name: i.name, path: join(abs, i.name), dir: i.isDirectory() }))
      .sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
  } catch {
    return []
  }
}

export async function readText(root: string, file: string): Promise<{ text: string; truncated: boolean } | { error: string }> {
  const abs = await inside(root, file)
  if (!abs) return { error: 'Outside the project folder.' }
  try {
    const handle = await open(abs, 'r')
    try {
      const s = await handle.stat()
      if (!s.isFile()) return { error: 'Not a file.' }
      const buffer = Buffer.alloc(MAX + 1)
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
      const buf = buffer.subarray(0, bytesRead)
      if (buf.subarray(0, 8000).includes(0)) return { error: 'Binary file. Brickyard only previews text.' }
      return { text: buf.subarray(0, MAX).toString('utf8'), truncated: s.size > MAX || bytesRead > MAX }
    } finally {
      await handle.close()
    }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

export async function gitChanges(root: string): Promise<{ repo: boolean; changes: GitChange[] }> {
  if (!await inside(root, '.')) return { repo: false, changes: [] }
  try {
    const { stdout } = await run('git', ['status', '--porcelain', '-z', '-uall'], { cwd: root, timeout: 8000, windowsHide: true, maxBuffer: 4e6 })
    const changes = parseGitStatus(stdout)
    return { repo: true, changes }
  } catch {
    return { repo: false, changes: [] }
  }
}

export async function gitDiff(root: string, file: string): Promise<string> {
  const abs = await inside(root, file)
  if (!abs) return ''
  try {
    const { stdout } = await run('git', ['diff', 'HEAD', '--no-color', '--', file], { cwd: root, timeout: 8000, windowsHide: true, maxBuffer: 4e6 })
    if (stdout.trim()) return stdout
    try {
      await run('git', ['ls-files', '--error-unmatch', '--', file], { cwd: root, timeout: 8000, windowsHide: true })
      return '' // tracked and unchanged, not an all-added untracked file
    } catch { /* untracked */ }
    // Untracked file: show it as all additions.
    const r = await readText(root, file)
    if ('text' in r) return r.text.split('\n').map((l) => '+' + l).join('\n')
    return ''
  } catch {
    return ''
  }
}
