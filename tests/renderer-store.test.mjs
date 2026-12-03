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
