import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './load-ts.mjs'

const { validProviderId, validRunRequest } = load('src/shared/validation.ts')
const request = { threadId: 'thread-1', providerId: 'claude', prompt: 'hi', cwd: null, sessionId: null, model: null, access: 'ask', studioMcp: false, delegate: false }
test('run validation rejects unsafe identities and malformed IPC payloads', () => {
  assert.equal(validRunRequest(request), true)
  for (const providerId of ['__proto__', 'constructor', 'custom-../../secret', '', null])
    assert.equal(validProviderId(providerId), false)
  for (const patch of [{ threadId: '../escape' }, { prompt: '' }, { access: 'root' }, { sessionId: '--flag' }, { model: 'bad model' }, { delegate: 1 }])
    assert.equal(validRunRequest({ ...request, ...patch }), false)
})
