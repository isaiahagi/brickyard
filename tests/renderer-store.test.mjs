import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './load-ts.mjs'

function storeWith(api) {
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  globalThis.window = { api }
  return load('src/renderer/src/lib/store.ts', {
    './settings': { useSettings: { getState: () => ({ updateCheck: false, defaultAccess: 'ask', delegate: false }) } }
  }).useStore
}

test('composer drafts remain separate and survive localStorage write failures in memory', () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => { throw new Error('quota') }, removeItem: () => {} }
  const drafts = load('src/renderer/src/lib/composer-drafts.ts')
  drafts.saveComposerDraft('a', 'Unsent A')
  drafts.saveComposerDraft('b', 'Unsent B')
  assert.equal(drafts.readComposerDraft('a'), 'Unsent A')
  assert.equal(drafts.readComposerDraft('b'), 'Unsent B')
  drafts.saveComposerDraft('a', '')
  assert.equal(drafts.readComposerDraft('a'), '')
  const version = drafts.composerDraftVersion('b')
  drafts.discardComposerDraft('b')
  drafts.saveComposerDraft('b', 'stale unmount cleanup', version)
  assert.equal(drafts.readComposerDraft('b'), '')
})

test('startup failure is visible and retries do not duplicate stream subscriptions', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  let attempts = 0
  let subscriptions = 0
  const store = storeWith({
    onAgentEvent: () => { subscriptions++ },
    loadStore: async () => { if (++attempts === 1) throw new Error('disk'); return { projects: [], threads: [], recoveryWarning: 'Recovered backup' } },
    studioStatus: async () => { throw new Error('studio unavailable') },
    listProviders: async () => []
  })
  await store.getState().init()
  assert.equal(store.getState().ready, false)
  assert.ok(store.getState().startupError)
  await store.getState().init()
  assert.equal(store.getState().ready, true)
  assert.equal(store.getState().notice, 'Recovered backup')
  assert.equal(subscriptions, 1)
})

test('save errors retain in-memory data and retry clears the failure state', async () => {
  let fails = true
  const store = storeWith({ saveStore: async () => { if (fails) throw new Error('full disk') } })
  store.setState({ ready: true, projects: [{ id: 'p', name: 'Important project', path: 'C:/project' }] })
  await store.getState().saveNow()
  assert.equal(store.getState().saveStatus, 'error')
  assert.equal(store.getState().projects.length, 1)
  fails = false
  await store.getState().saveNow()
  assert.equal(store.getState().saveStatus, 'saved')
  assert.equal(store.getState().saveError, null)
})

test('rejected run IPC clears running state while preserving the submitted prompt', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const store = storeWith({ run: async () => { throw new Error('IPC offline') } })
  store.setState({ ready: true })
  assert.equal(store.getState().send('Keep my prompt'), true)
  await Promise.resolve()
  const state = store.getState()
  assert.equal(state.running[state.activeId], false)
  assert.equal(state.threads[0].messages[0].parts[0].text, 'Keep my prompt')
  assert.match(state.threads[0].messages[1].error, /could not be started/)
})

test('rescan does not rewrite an open conversation and active runs lock configuration', async () => {
  const store = storeWith({ listProviders: async () => [{ id: 'codex', installed: true, supported: true }] })
  const thread = { id: 't', providerId: 'claude', model: null, access: 'ask', sessionId: 'session', messages: [] }
  store.setState({ activeId: 't', threads: [thread], running: { t: true } })
  store.getState().configure({ providerId: 'codex' })
  assert.equal(store.getState().threads[0].providerId, 'claude')
  await store.getState().rescan()
  assert.equal(store.getState().draft.providerId, 'codex')
  assert.equal(store.getState().threads[0].sessionId, 'session')
})
test('conversation metadata edits keep messages and block deletion during runs', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const store = storeWith({})
  store.setState({ threads: [{ id: 't', title: 'Old', messages: [{ id: 'm' }] }], running: { t: true } })
  store.getState().renameThread('t', '  New   name  ')
  store.getState().togglePin('t')
  store.getState().deleteThread('t')
  const thread = store.getState().threads[0]
  assert.equal(thread.title, 'New name')
  assert.equal(thread.pinned, true)
  assert.equal(thread.messages[0].id, 'm')
})
test('archiving is reversible and keeps conversation usage data', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const store = storeWith({})
  store.setState({ activeId: 't', threads: [{ id: 't', messages: [{ costUsd: 1.5 }] }] })
  store.getState().setArchived('t', true)
  assert.equal(store.getState().activeId, null)
  assert.equal(store.getState().threads[0].archived, true)
  store.getState().setArchived('t', false)
  assert.equal(store.getState().threads[0].messages[0].costUsd, 1.5)
})
