// Local Electron smoke check. Uses a disposable profile; never logs in or sends model requests.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = join(tmpdir(), 'opencode')
mkdirSync(base, { recursive: true })
const profile = mkdtempSync(join(base, 'brickyard-smoke-'))
const port = randomInt(20000, 30000)
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(require('electron'), ['.', `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { env, stdio: 'pipe' })
let output = ''
child.stderr.on('data', (chunk) => { output += chunk })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let ws
try {
  let page
  for (let i = 0; i < 100; i++) {
    try {
      page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page')
      if (page) break
    } catch { /* booting */ }
    await sleep(200)
  }
  assert.ok(page, `Electron page did not start: ${output}`)
  ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
  let seq = 0
  const pending = new Map()
  const exceptions = []
  ws.onmessage = ({ data }) => {
    const o = JSON.parse(data)
    if (o.method === 'Runtime.exceptionThrown') exceptions.push(o.params.exceptionDetails.text)
    if (pending.has(o.id)) {
      const { resolve, reject } = pending.get(o.id)
      pending.delete(o.id)
      if (o.error) reject(new Error(JSON.stringify(o.error)))
      else resolve(o.result)
    }
  }
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    assert.equal(result.exceptionDetails, undefined, JSON.stringify(result.exceptionDetails))
    return result.result.value
  }
  const click = async (text) => {
    assert.equal(await evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)} || b.getAttribute('aria-label') === ${JSON.stringify(text)});
      if (!button) return false; button.click(); return true
    })()`), true, `Missing button ${text}`)
    await sleep(350)
  }
  await call('Runtime.enable')
  await sleep(1500)
  await evaluate(`window.api.saveStore({ projects: [], threads: [{
    id: 'smoke-thread', projectId: null, title: 'Synthetic usage fixture', providerId: 'claude',
    model: null, access: 'ask', sessionId: null, updatedAt: Date.now(), messages: [{
      id: 'smoke-reply', role: 'assistant', providerId: 'claude', at: Date.now(),
      parts: [{ type: 'text', text: 'Synthetic smoke fixture, not a provider response.' }],
      usage: { inputTokens: 42, outputTokens: 13 }, costUsd: 0.25
    }]
  }] })`)
  await evaluate('location.reload()')
  await sleep(1800)
  await click('Usage & cost')
  const populated = await evaluate('document.body.innerText')
  assert.ok(populated.includes('55') && populated.includes('$0.25'), 'Persisted stats fixture was not aggregated')
  await evaluate("document.querySelector('select[aria-label=\"Usage provider\"]').value = 'codex'; document.querySelector('select[aria-label=\"Usage provider\"]').dispatchEvent(new Event('change', { bubbles: true }))")
  await sleep(200)
  assert.ok((await evaluate('document.body.innerText')).includes('Not reported'))
  await evaluate("document.querySelector('select[aria-label=\"Usage provider\"]').value = 'all'; document.querySelector('select[aria-label=\"Usage provider\"]').dispatchEvent(new Event('change', { bubbles: true }))")
  await click('Agents')
  await click('Add your own provider')
  await click('OpenAI API')
  assert.equal(await evaluate("document.querySelector('input[placeholder=\"https://openrouter.ai/api/v1\"]').value"), 'https://api.openai.com/v1')
  await click('Cancel')
  await click('Behavior')
  assert.ok((await evaluate('document.body.innerText')).includes('Confirm conversation deletion'))
  await click('Appearance')
  await click('Higher contrast')
  assert.equal(await evaluate("document.documentElement.classList.contains('high-contrast')"), true)
  await click('Usage & cost')
  await call('Emulation.setDeviceMetricsOverride', { width: 960, height: 640, deviceScaleFactor: 1, mobile: false })
  await sleep(350)
  const screenshot = await call('Page.captureScreenshot', { format: 'png' })
  const screenshotPath = join(profile, 'usage.png')
  writeFileSync(screenshotPath, Buffer.from(screenshot.data, 'base64'))
  assert.deepEqual(exceptions, [])
  console.log(`Desktop smoke passed: persisted stats, provider filters, provider preset, behavior, contrast, 960x640 viewport. Screenshot: ${screenshotPath}`)
} finally {
  ws?.close()
  child.kill()
}
