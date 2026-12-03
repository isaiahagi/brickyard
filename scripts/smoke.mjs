// Local Electron smoke check. Uses a disposable profile; never logs in or sends model requests.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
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
const packagedExecutable = process.env.BRICKYARD_SMOKE_EXECUTABLE
const child = spawn(packagedExecutable ?? require('electron'), [...(packagedExecutable ? [] : ['.']), `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { env, stdio: 'pipe' })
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
  const setValue = async (selector, value) => {
    assert.equal(await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true })); return true
    })()`), true, `Missing input ${selector}`)
    await sleep(100)
  }
  const click = async (text) => {
    assert.equal(await evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)} || b.getAttribute('aria-label') === ${JSON.stringify(text)});
      if (!button) return false; button.click(); return true
    })()`), true, `Missing button ${text}\n${await evaluate('document.body.innerText')}`)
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
  await click('Conversation actions for Synthetic usage fixture')
  await click('Pin conversation')
  await sleep(200)
  assert.equal(await evaluate('(async () => (await window.api.loadStore()).threads[0].pinned)()'), true)
  await click('Conversation actions for Synthetic usage fixture')
  await click('Rename')
  await setValue('input[maxlength="120"]', 'Smoke renamed')
  await click('Save title')
  await click('Quick switch')
  await setValue('input[role="combobox"]', 'Smoke renamed')
  assert.equal(await evaluate("document.querySelectorAll('#command-results [role=\"option\"]').length"), 1)
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await sleep(400)
  await setValue('textarea[aria-label="Message"]', 'Unsent fixture draft')
  await sleep(300)
  await click('New conversation')
  await click('Open conversation Smoke renamed')
  assert.equal(await evaluate('document.querySelector("textarea").value'), 'Unsent fixture draft')
  await click('Conversation actions for Smoke renamed')
  await click('Archive conversation')
  await sleep(200)
  assert.equal(await evaluate('(async () => (await window.api.loadStore()).threads[0].archived)()'), true)
  await click('Archived conversations (1)')
  await click('Conversation actions for Smoke renamed')
  await click('Restore conversation')
  await click('← Back to conversations')
  await click('Usage & cost')
  const populated = await evaluate('document.body.innerText')
  assert.ok(populated.includes('55') && populated.includes('$0.25'), 'Persisted stats fixture was not aggregated')
  assert.ok(populated.includes('Daily activity'))
  assert.equal(await evaluate("document.querySelectorAll('[aria-label=\"Daily reported tokens\"] [role=\"listitem\"]').length"), 14)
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
  await click('Close')
  await click('Conversation actions for Smoke renamed')
  await click('Rename')
  await setValue('input[maxlength="120"]', 'Saved during close')
  await click('Save title')
  assert.equal(await evaluate("!!document.querySelector('button[aria-label=\"Open conversation Saved during close\"]')"), true, 'Final rename did not reach renderer state')
  const dataDir = await evaluate('(async () => (await window.api.appInfo()).dataDir)()')
  const exited = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Close-save handshake timed out')), 10000)
    child.once('close', () => { clearTimeout(timeout); resolve() })
  })
  await evaluate('setTimeout(() => window.api.closeWindow(), 20)')
  await exited
  assert.equal(JSON.parse(readFileSync(join(dataDir, 'brickyard-store.json'), 'utf8')).threads[0].title, 'Saved during close', output)
  console.log(`Desktop smoke passed: pin/rename/archive/restore, command palette keyboard selection, per-thread drafts, saved stats/filters/daily chart, provider preset, contrast, 960x640 viewport and close-save handshake. Screenshot: ${screenshotPath}`)
} finally {
  ws?.close()
  child.kill()
}
