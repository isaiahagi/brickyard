import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

// Execute the actual TS modules without introducing a second application bundler.
function load(file, mocks = {}) {
  const path = resolve(file)
  const source = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const module = { exports: {} }
  const require = (id) => id in mocks ? mocks[id]
    : id.startsWith('.') ? load(resolve(dirname(path), id + '.ts'), mocks) : createRequire(import.meta.url)(id)
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: path })(require, module, module.exports)
  return module.exports
}

const { normalizeUsage, addUsage, reportedNumber } = load('src/shared/usage.ts')
const { usageRows, summarizeUsage } = load('src/shared/stats.ts')
const { usageCsv } = load('src/shared/usage-export.ts')
const { cleanProviderURL } = load('src/shared/provider-url.ts')
const { validatedSettings } = load('src/shared/settings-validation.ts')

test('settings discard invalid values and unknown persisted keys', () => {
  const defaults = { mode: 'edit', enabled: true }
  const s = validatedSettings(defaults, { mode: 'unsafe', enabled: 'false', secret: 'x' }, { mode: ['edit', 'ask'] })
  assert.equal(s.mode, 'edit')
  assert.equal(s.enabled, true)
  assert.equal('secret' in s, false)
  assert.equal(validatedSettings(defaults, { enabled: false }, {}).enabled, false)
})

test('provider URLs protect credentials while allowing local inference', () => {
  for (const url of ['http://remote.example/v1', 'https://user:key@api.example/v1', 'https://api.example/v1?key=x', 'file:///secret'])
    assert.equal(cleanProviderURL(url), null)
  assert.equal(cleanProviderURL(' http://localhost:1234/v1/chat/completions/ '), 'http://localhost:1234/v1')
  assert.equal(cleanProviderURL('https://api.example/v1/'), 'https://api.example/v1')
})

test('CSV escapes quotes, neutralizes formulas and leaves unknown costs blank', () => {
  const csv = usageCsv([{ providerId: '=evil,"x"', message: { at: 0 } }])
  assert.ok(csv.includes(`"'=evil,""x"""`))
  assert.ok(csv.endsWith(',""'))
})

test('missing and invalid usage is not presented as zero usage', () => {
  assert.equal(normalizeUsage({}), undefined)
  for (const v of [-1, NaN, Infinity, '123', null]) assert.equal(reportedNumber(v), undefined)
  assert.equal(normalizeUsage({ input_tokens: 0 }).inputTokens, 0)
})
test('Anthropic cache counts are included once in total input', () => {
  const u = normalizeUsage({ input_tokens: 10, output_tokens: 4, cache_read_input_tokens: 20, cache_creation_input_tokens: 3 })
  assert.equal(u.inputTokens, 33)
  assert.equal(u.cacheReadTokens, 20)
})
test('OpenAI cached input is already included', () => {
  assert.equal(normalizeUsage({ input_tokens: 30, input_tokens_details: { cached_tokens: 20 } }).inputTokens, 30)
  assert.equal(addUsage({ inputTokens: 5 }, { inputTokens: 7 }).inputTokens, 12)
})
const threads = [{ id: 't', providerId: 'codex', messages: [
  { role: 'user', at: 100 },
  { role: 'assistant', at: 100, providerId: 'claude', costUsd: 0, usage: { inputTokens: 10, outputTokens: 5 } },
  { role: 'assistant', at: 200 },
  { role: 'assistant', at: 300, costUsd: -10 }
] }]
test('filters retain original provider after switching a thread', () => {
  assert.equal(usageRows(threads, 'claude').length, 1)
  assert.equal(usageRows(threads, 'all', 201).length, 1)
})
test('coverage distinguishes unknown costs from reported zero', () => {
  const s = summarizeUsage(usageRows(threads))
  assert.equal(s.turns, 3)
  assert.equal(s.costReports, 1)
  assert.equal(s.tokenReports, 1)
  assert.equal(s.input + s.output, 15)
})
test('adapter usage events use totals and deduplicate OpenCode steps', () => {
  const { ADAPTERS } = load('src/main/adapters.ts', {
    './hosted': {}, './providers': {}
  })
  const events = []
  ADAPTERS.codex.parse({ type: 'turn.completed', usage: { input_tokens: 42, output_tokens: 9 } }, (e) => events.push(e), {})
  assert.equal(events[0].usage.inputTokens, 42)
  const st = {}
  const step = { type: 'step_finish', part: { id: 'step1', cost: 0.01, tokens: { input: 10, output: 4, cache: { read: 2, write: 1 } } } }
  ADAPTERS.opencode.parse(step, (e) => events.push(e), st)
  ADAPTERS.opencode.parse(step, (e) => events.push(e), st)
  assert.equal(events.length, 2)
  assert.equal(events[1].usage.inputTokens, 13)
  assert.equal(events[1].costUsd, 0.01)
})
