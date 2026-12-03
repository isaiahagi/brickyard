import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './load-ts.mjs'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'

const { validProviderId, validRunRequest } = load('src/shared/validation.ts')
const request = { threadId: 'thread-1', providerId: 'claude', prompt: 'hi', cwd: null, sessionId: null, model: null, access: 'ask', studioMcp: false, delegate: false }
test('mutation queue preserves order and recovers after failure', async () => {
  const { serialQueue } = load('src/main/serial.ts')
  const queue = serialQueue()
  const order = []
  const a = queue(async () => { await new Promise((r) => setTimeout(r, 5)); order.push('a'); throw new Error('disk') })
  const b = queue(() => { order.push('b'); return 42 })
  await assert.rejects(a, /disk/)
  assert.equal(await b, 42)
  assert.deepEqual(order, ['a', 'b'])
})
test('model discovery coalesces concurrent requests and invalidates after edits', async () => {
  let calls = 0
  const models = load('src/main/models.ts', {
    './custom': { customModels: async () => { calls++; return [{ id: `model-${calls}`, name: 'Model' }] } },
    './keys': {}, './hosted': {}, './providers': {}
  })
  const [a, b] = await Promise.all([models.listModels('custom-test'), models.listModels('custom-test')])
  assert.equal(calls, 1)
  assert.equal(a[0].id, b[0].id)
  await models.listModels('custom-test')
  assert.equal(calls, 1)
  models.invalidateModels('custom-test')
  assert.equal((await models.listModels('custom-test'))[0].id, 'model-2')
})
test('file previews require approved roots and reject escaping directory junctions', async () => {
  const base = mkdtempSync(join(tmpdir(), 'brickyard-paths-'))
  try {
    const project = join(base, 'project')
    const outside = join(base, 'outside')
    mkdirSync(project); mkdirSync(outside)
    writeFileSync(join(project, '..notes.txt'), 'inside')
    writeFileSync(join(outside, 'secret.txt'), 'outside')
    symlinkSync(outside, join(project, 'escape'), process.platform === 'win32' ? 'junction' : 'dir')
    const files = load('src/main/files.ts')
    assert.ok('error' in await files.readText(project, '..notes.txt'))
    await files.approveProjectRoot(project)
    assert.equal((await files.readText(project, '..notes.txt')).text, 'inside')
    assert.ok('error' in await files.readText(project, '../outside/secret.txt'))
    assert.ok('error' in await files.readText(project, 'escape/secret.txt'))
    assert.deepEqual(await files.listDir(project, 'escape'), [])
  } finally { rmSync(base, { recursive: true, force: true }) }
})
test('NUL-delimited git status preserves unusual names and consumes rename sources', () => {
  const { parseGitStatus } = load('src/main/git-status.ts')
  assert.deepEqual(parseGitStatus('R  new name.ts\0old name.ts\0?? weird\n"file".ts\0'), [
    { status: 'R', path: 'new name.ts' }, { status: '??', path: 'weird\n"file".ts' }
  ])
})
test('Markdown export omits hidden reasoning, raw tools and resumable session identifiers', () => {
  const { threadMarkdown, transcriptFilename } = load('src/shared/thread-export.ts')
  const markdown = threadMarkdown({ title: 'A title', sessionId: 'sensitive-session', messages: [{
    role: 'assistant', parts: [{ type: 'text', text: 'Visible reply' }, { type: 'thinking', text: 'hidden-reasoning' },
      { type: 'tool', input: 'raw-secret', output: 'raw-output' }]
  }] })
  assert.ok(markdown.includes('Visible reply'))
  for (const hidden of ['hidden-reasoning', 'raw-secret', 'raw-output', 'sensitive-session']) assert.ok(!markdown.includes(hidden))
  assert.equal(transcriptFilename('../../Bad:name'), 'bad-name.md')
})
test('usage filters use per-message models and preserve archived project history', () => {
  const { usageRows } = load('src/shared/stats.ts')
  const threads = [
    { id: 'a', projectId: 'p', providerId: 'claude', archived: true, model: 'new-model', messages: [
      { role: 'assistant', at: 1, model: 'old-model' }, { role: 'assistant', at: 2 }
    ] },
    { id: 'b', projectId: null, providerId: 'codex', messages: [{ role: 'assistant', at: 3, model: 'old-model' }] }
  ]
  assert.equal(usageRows(threads, 'all', 0, { projectId: 'p', model: 'old-model' }).length, 1)
  assert.equal(usageRows(threads, 'all', 0, { model: 'new-model' }).length, 0)
  assert.equal(usageRows(threads, 'all', 0, { model: null }).length, 1)
  assert.equal(usageRows(threads, 'all', 0, { projectId: null })[0].threadId, 'b')
})
test('daily activity distinguishes unknown days from reported zero and excludes future data', () => {
  const { dailyUsage } = load('src/shared/daily-usage.ts')
  const now = new Date(2026, 11, 3, 12).getTime()
  const days = dailyUsage([
    { message: { at: now, usage: { inputTokens: 0, outputTokens: 0 }, costUsd: 0 } },
    { message: { at: now + 86400000, usage: { inputTokens: 999 } } }
  ], now, 2)
  assert.equal(days.length, 2)
  assert.equal(days[0].tokens, null)
  assert.equal(days[1].tokens, 0)
  assert.equal(days[1].cost, 0)
  assert.equal(days[1].turns, 1)
})
test('normal close waits for a matching renderer save acknowledgement and cleans listeners', () => {
  const ipcMain = new EventEmitter()
  const win = new EventEmitter()
  let token
  let closed = false
  win.webContents = { send: (_channel, value) => { token = value } }
  win.isDestroyed = () => closed
  win.close = () => {
    let prevented = false
    win.emit('close', { preventDefault: () => { prevented = true } })
    if (!prevented) { closed = true; win.emit('closed') }
  }
  const { installCloseGuard } = load('src/main/close-guard.ts', { electron: { ipcMain, dialog: {} } })
  installCloseGuard(win)
  win.close()
  assert.equal(closed, false)
  ipcMain.emit('app:close-result', { sender: {} }, token, true)
  assert.equal(closed, false)
  ipcMain.emit('app:close-result', { sender: win.webContents }, token, true)
  assert.equal(closed, true)
  assert.equal(ipcMain.listenerCount('app:close-result'), 0)
})
test('large previews are bounded and binary files are rejected', async () => {
  const root = mkdtempSync(join(tmpdir(), 'brickyard-preview-'))
  try {
    writeFileSync(join(root, 'large.txt'), 'x'.repeat(2_000_000))
    writeFileSync(join(root, 'binary'), Buffer.from([1, 0, 3]))
    const files = load('src/main/files.ts')
    await files.approveProjectRoot(root)
    const preview = await files.readText(root, 'large.txt')
    assert.equal(preview.text.length, 400_000)
    assert.equal(preview.truncated, true)
    assert.match((await files.readText(root, 'binary')).error, /Binary/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('store recovers a validated backup and preserves damaged bytes before saving', () => {
  const root = mkdtempSync(join(tmpdir(), 'brickyard-store-'))
  try {
    const store = load('src/main/store.ts', { electron: { app: { getPath: () => root } } })
    const path = join(root, 'brickyard-store.json')
    store.saveStore({ projects: [], threads: [] })
    store.saveStore({ projects: [{ id: 'p', name: 'Project', path: root }], threads: [] })
    writeFileSync(path, 'damaged bytes')
    const recovered = store.loadStore()
    assert.ok(recovered.recoveryWarning)
    assert.equal(recovered.projects.length, 0)
    store.saveStore(recovered)
    const preserved = readdirSync(root).find((f) => f.includes('.corrupt-'))
    assert.equal(readFileSync(join(root, preserved), 'utf8'), 'damaged bytes')
    assert.throws(() => store.saveStore({ projects: [], threads: [{ broken: true }] }), /Invalid/)
    writeFileSync(path, 'broken')
    writeFileSync(path + '.bak', 'also broken')
    assert.throws(() => store.loadStore(), /left untouched/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('run validation rejects unsafe identities and malformed IPC payloads', () => {
  assert.equal(validRunRequest(request), true)
  for (const providerId of ['__proto__', 'constructor', 'custom-../../secret', '', null])
    assert.equal(validProviderId(providerId), false)
  for (const patch of [{ threadId: '../escape' }, { prompt: '' }, { access: 'root' }, { sessionId: '--flag' }, { model: 'bad model' }, { delegate: 1 }])
    assert.equal(validRunRequest({ ...request, ...patch }), false)
})

test('pending runs are reserved before discovery and cancellable before spawn', async () => {
  let resolveDetection
  let spawns = 0
  const detection = new Promise((resolve) => { resolveDetection = resolve })
  const agents = load('src/main/agents.ts', {
    electron: { app: { getPath: () => process.cwd() } },
    child_process: { spawn: () => { spawns++; throw new Error('Must not spawn') } },
    './adapters': { ADAPTERS: { claude: { args: () => ({ args: [] }) } } },
    './custom': {}, './keys': {}, './models': {},
    './hosted': { isHosted: () => false },
    './providers': { cachedProvider: () => undefined, detectProviders: () => detection, resolveLaunch: async () => ({ file: 'claude', prefix: [], shell: false }) }
  })
  const events = []
  const first = agents.runTurn(request, (e) => events.push(e))
  await agents.runTurn(request, (e) => events.push(e))
  agents.cancelRun(request.threadId)
  resolveDetection([{ id: 'claude', path: 'claude', name: 'Claude' }])
  await first
  assert.equal(spawns, 0)
  assert.equal(events.filter((e) => e.kind === 'done').length, 1)
})

test('unexpected discovery failure terminates once instead of leaving a running thread', async () => {
  const { runTurn } = load('src/main/agents.ts', {
    electron: { app: { getPath: () => process.cwd() } },
    './adapters': { ADAPTERS: { claude: {} } }, './custom': {}, './keys': {}, './models': {}, './hosted': {},
    './providers': { cachedProvider: () => undefined, detectProviders: async () => { throw new Error('Detection failed') } }
  })
  const events = []
  await runTurn(request, (e) => events.push(e))
  assert.equal(events[0].message, 'Detection failed')
  assert.equal(events.filter((e) => e.kind === 'done').length, 1)
})
