// tiny-mochi Sidecar 守护进程：自动挂载工作台窗口、清场互斥皮肤与配置热同步
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const cdp = require('../../src/cdp.cjs')

const FAST_POLL_MS = 2500
const IDLE_POLL_MS = 8000
const PID_FILE = path.join(cdp.resolveStateDir(), '.daemon.pid')
try {
  fs.mkdirSync(path.dirname(PID_FILE), { recursive: true })
  fs.writeFileSync(PID_FILE, String(process.pid) + '\n', { mode: 0o600 })
} catch { /* noop */ }
const sessions = new Map()
let currentCfg = cdp.readConfig()
let lastCfgMtime = readCfgMtime()
let shuttingDown = false

function readCfgMtime() {
  try {
    return fs.statSync(cdp.resolveConfigPath()).mtimeMs
  } catch {
    return 0
  }
}

async function broadcastConfig(cfg, excludeSession = null) {
  const expr = `if (window.__tinyMochi && typeof window.__tinyMochi.refreshConfig === 'function') window.__tinyMochi.refreshConfig(${JSON.stringify(cfg)});`
  for (const entry of sessions.values()) {
    if (excludeSession && entry.session === excludeSession) continue
    try {
      await entry.session.evaluate(expr)
    } catch { /* window closing */ }
  }
}

async function attachWindow(target) {
  const id = target.id || target.webSocketDebuggerUrl
  if (sessions.has(id)) return
  const session = await cdp.CdpSession.connect(target.webSocketDebuggerUrl)
  const mainContexts = new Set()
  const entry = { session, scriptId: null, mainContexts }
  sessions.set(id, entry)

  session.onClose = () => {
    sessions.delete(id)
  }

  session.on('Runtime.executionContextCreated', (params) => {
    const ctx = params && params.context
    if (ctx && ctx.auxData && ctx.auxData.isDefault === true) {
      mainContexts.add(ctx.id)
    }
  })
  session.on('Runtime.executionContextDestroyed', (params) => {
    if (params && params.executionContextId) mainContexts.delete(params.executionContextId)
  })
  session.on('Runtime.executionContextsCleared', () => {
    mainContexts.clear()
  })

  session.on('Runtime.bindingCalled', (params) => {
    if (!params || params.name !== cdp.BINDING_NAME) return
    if (mainContexts.size > 0 && !mainContexts.has(params.executionContextId)) return
    try {
      const next = JSON.parse(String(params.payload || '{}'))
      currentCfg = cdp.writeConfigAtomic({ ...currentCfg, ...next })
      lastCfgMtime = readCfgMtime()
      refreshNewDocumentScript(entry).catch(() => {})
      broadcastConfig(currentCfg, entry.session).catch(() => {})
    } catch { /* ignore malformed payload */ }
  })

  try {
    await session.send('Page.enable')
    await session.send('Runtime.enable')
    await session.send('Runtime.addBinding', { name: cdp.BINDING_NAME })
    const { script } = cdp.buildInjectionSource(currentCfg)
    const added = await session.send('Page.addScriptToEvaluateOnNewDocument', { source: script })
    entry.scriptId = added && added.identifier ? added.identifier : null
    await session.evaluate(script)
  } catch {
    sessions.delete(id)
    session.close()
  }
}

async function refreshNewDocumentScript(entry) {
  const { script } = cdp.buildInjectionSource(currentCfg)
  if (entry.scriptId) {
    try {
      await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId })
    } catch { /* noop */ }
  }
  const added = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', { source: script })
  entry.scriptId = added && added.identifier ? added.identifier : null
}

async function pollOnce() {
  if (shuttingDown) return

  const mtime = readCfgMtime()
  if (mtime && mtime !== lastCfgMtime) {
    lastCfgMtime = mtime
    currentCfg = cdp.readConfig()
    for (const entry of sessions.values()) {
      refreshNewDocumentScript(entry).catch(() => {})
    }
    await broadcastConfig(currentCfg)
  }

  const port = cdp.readActivePort()
  if (!port) return
  let targets = []
  try {
    targets = await cdp.listWorkbenchTargets(port)
  } catch {
    return
  }

  for (const t of targets) {
    const id = t.id || t.webSocketDebuggerUrl
    if (!sessions.has(id)) {
      await attachWindow(t)
    }
  }
}

function startHostWatchdog() {
  const raw = String(process.env.ANTIGRAVITY_LS_ADDRESS || '').trim()
  if (!raw || raw.includes('test.invalid')) return
  const urlStr = /^https?:\/\//i.test(raw) ? `${raw.replace(/\/+$/, '')}/healthz` : `http://${raw.replace(/\/+$/, '')}/healthz`
  let u
  try { u = new URL(urlStr) } catch { return }
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1') return

  let failures = 0
  const mod = u.protocol === 'https:' ? https : http
  const check = () => {
    const req = mod.request(
      {
        hostname: host,
        port: Number(u.port) || (u.protocol === 'https:' ? 443 : 80),
        path: u.pathname,
        method: 'GET',
        agent: false,
        timeout: 1500,
        ...(u.protocol === 'https:' ? { rejectUnauthorized: false } : {})
      },
      (res) => {
        res.resume()
        failures = 0
      }
    )
    req.on('timeout', () => { req.destroy() })
    req.on('error', () => {
      failures++
      if (failures >= 3) shutdown(0)
    })
    req.end()
  }
  const t = setInterval(check, 4000)
  t.unref()
}

function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  if (loopTimer) clearTimeout(loopTimer)
  try {
    const curPid = Number.parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10)
    if (curPid === process.pid) fs.rmSync(PID_FILE, { force: true })
  } catch { /* noop */ }
  for (const entry of sessions.values()) {
    entry.session.close()
  }
  sessions.clear()
  process.exit(code)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

startHostWatchdog()
let loopTimer = null
function scheduleNextPoll() {
  if (shuttingDown) return
  const delay = sessions.size > 0 ? IDLE_POLL_MS : FAST_POLL_MS
  loopTimer = setTimeout(() => {
    pollOnce().catch(() => {}).finally(scheduleNextPoll)
  }, delay)
}
pollOnce().catch(() => {}).finally(scheduleNextPoll)
