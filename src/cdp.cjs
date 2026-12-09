// Chrome DevTools Protocol (CDP) 连接、目标过滤与无损注入（Node >= 22，零外部依赖）
'use strict'

const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

const PLUGIN_NAME = 'tiny-mochi'
const BINDING_NAME = '__tinyMochiSetting'
const PEER_PLUGIN_NAME = 'agy-harness-os'
const CLIENT_SCRIPT_PATH = path.join(__dirname, 'client.js')
const { DEFAULTS, sanitizeSettings } = require('./client.js')

function resolveAppDataDir(platform = process.platform, homeDir = os.homedir(), env = process.env) {
  if (platform === 'darwin') return path.join(homeDir, 'Library', 'Application Support')
  if (platform === 'win32') return env.APPDATA || path.join(homeDir, 'AppData', 'Roaming')
  return env.XDG_CONFIG_HOME || path.join(homeDir, '.config')
}

function resolveGeminiDir(env = process.env, homeDir = os.homedir()) {
  const custom = String(env.TINY_MOCHI_GEMINI_DIR || env.ANTIGRAVITY_GEMINI_DIR || '').trim()
  if (custom) return path.resolve(custom)
  return path.join(homeDir, '.gemini')
}

function resolveStateDir(env = process.env, homeDir = os.homedir()) {
  const explicit = String(env.TINY_MOCHI_STATE_DIR || '').trim()
  if (explicit) return path.resolve(explicit)

  const sidecarData = String(env.ANTIGRAVITY_EXECUTABLE_DATA_DIR || '').trim()
  if (sidecarData) {
    let cur = path.resolve(sidecarData)
    for (let i = 0; i < 6 && path.dirname(cur) !== cur; i++) {
      if (path.basename(cur).toLowerCase() === 'sidecar_data') {
        return path.join(path.dirname(cur), 'plugin_data', PLUGIN_NAME)
      }
      cur = path.dirname(cur)
    }
    return path.resolve(sidecarData)
  }

  return path.join(resolveGeminiDir(env, homeDir), 'antigravity', 'plugin_data', PLUGIN_NAME)
}

function resolvePeerStateDir(env = process.env, homeDir = os.homedir()) {
  const explicit = String(env.TINY_MOCHI_PEER_STATE_DIR || '').trim()
  if (explicit) return path.resolve(explicit)
  return path.join(resolveGeminiDir(env, homeDir), 'antigravity', 'plugin_data', PEER_PLUGIN_NAME)
}

function resolvePortFile(env = process.env, platform = process.platform, homeDir = os.homedir()) {
  const explicit = String(env.TINY_MOCHI_PORT_FILE || '').trim()
  if (explicit) return path.resolve(explicit)
  return path.join(resolveAppDataDir(platform, homeDir, env), 'Antigravity', 'DevToolsActivePort')
}

function parsePortFileContent(text) {
  if (typeof text !== 'string') return null
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  if (!lines.length) return null
  const port = Number.parseInt(lines[0], 10)
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null
  return { port, browserWsPath: lines[1] || null }
}

function readActivePort(opts = {}) {
  const env = opts.env || process.env
  if (env.AGY_CDP_PORT) {
    const p = Number.parseInt(String(env.AGY_CDP_PORT).trim(), 10)
    if (Number.isInteger(p) && p > 0 && p <= 65535) return p
  }
  const portFile = opts.portFile || resolvePortFile(env, opts.platform, opts.homeDir)
  try {
    const parsed = parsePortFileContent(fs.readFileSync(portFile, 'utf8'))
    return parsed ? parsed.port : null
  } catch {
    return null
  }
}

function resolveConfigPath(opts = {}) {
  const stateDir = opts.stateDir || resolveStateDir(opts.env, opts.homeDir)
  return path.join(stateDir, 'config.json')
}

function readConfig(opts = {}) {
  const cfgPath = resolveConfigPath(opts)
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
    return sanitizeSettings(raw, DEFAULTS)
  } catch {
    return { ...DEFAULTS }
  }
}

function writeConfigAtomic(nextCfg, opts = {}) {
  const cfgPath = resolveConfigPath(opts)
  const clean = sanitizeSettings(nextCfg, DEFAULTS)
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true })
  const tmp = `${cfgPath}.tmp.${process.pid}.${Date.now()}`
  fs.writeFileSync(tmp, JSON.stringify(clean, null, 2) + '\n', { mode: 0o600 })
  fs.renameSync(tmp, cfgPath)
  return clean
}

/**
 * 严格限定只向 Antigravity 主工作台页面注入，排除 DevTools、Launchpad、插件 iframe 与内置浏览器的外部网页。
 */
function isWorkbenchTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false
  const url = String(target.url || '').trim()
  const title = String(target.title || '').trim()
  if (!url) return false
  const low = url.toLowerCase()
  if (
    low.startsWith('devtools://') ||
    low.startsWith('data:') ||
    low.startsWith('blob:') ||
    low.startsWith('about:') ||
    low.startsWith('chrome:') ||
    low.startsWith('chrome-extension:') ||
    low.startsWith('plugin:')
  ) {
    return false
  }
  if (/^(?:untitled|launchpad)$/i.test(title) || /\/launchpad(?:\.html)?(?:[?#]|$)/i.test(low)) {
    return false
  }
  if (low.startsWith('app://') || low.startsWith('vscode-file://')) return true
  if (low.startsWith('file://')) {
    return /antigravity|workbench/i.test(low) || /\bantigravity\b/i.test(title)
  }
  const m = /^(https?):\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(\/[^?#]*)?(?:[?#]|$)/i.exec(url)
  if (!m) return false
  if (/\bantigravity\b/i.test(title)) return true
  if (m[1].toLowerCase() === 'https' && (!title || /^127\.0\.0\.1(?::\d+)?/.test(title))) return true
  return false
}

function listWorkbenchTargets(port, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const req = http.get(
      {
        hostname: '127.0.0.1',
        port: Number(port),
        path: '/json/list',
        agent: false,
        timeout: timeoutMs
      },
      (res) => {
        const chunks = []
        res.on('data', c => chunks.push(c))
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`CDP HTTP ${res.statusCode}`))
            return
          }
          try {
            const list = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            resolve(Array.isArray(list) ? list.filter(isWorkbenchTarget) : [])
          } catch (err) {
            reject(err)
          }
        })
        res.on('error', reject)
      }
    )
    req.on('timeout', () => req.destroy(new Error('CDP /json/list timeout')))
    req.on('error', reject)
  })
}

class CdpSession {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()
    this.closed = false
    this.onClose = null

    ws.addEventListener('message', (evt) => {
      let msg
      try { msg = JSON.parse(String(evt.data)) } catch { return }
      if (msg.method) {
        const handlers = this.listeners.get(msg.method)
        if (handlers) for (const fn of handlers) fn(msg.params || {})
        return
      }
      const entry = msg.id && this.pending.get(msg.id)
      if (!entry) return
      this.pending.delete(msg.id)
      clearTimeout(entry.timer)
      if (msg.error) entry.reject(new Error(msg.error.message || 'CDP RPC error'))
      else entry.resolve(msg.result)
    })

    const markClosed = () => {
      if (this.closed) return
      this.closed = true
      for (const entry of this.pending.values()) {
        clearTimeout(entry.timer)
        entry.reject(new Error('CDP session closed'))
      }
      this.pending.clear()
      if (typeof this.onClose === 'function') this.onClose()
    }
    ws.addEventListener('close', markClosed)
    ws.addEventListener('error', markClosed)
  }

  static connect(wsUrl, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl)
      const timer = setTimeout(() => {
        try { ws.close() } catch {}
        reject(new Error('CDP WebSocket connect timeout'))
      }, timeoutMs)
      ws.addEventListener('open', () => {
        clearTimeout(timer)
        resolve(new CdpSession(ws))
      }, { once: true })
      ws.addEventListener('error', () => {
        clearTimeout(timer)
        reject(new Error('CDP WebSocket connect failed'))
      }, { once: true })
    })
  }

  send(method, params = {}, timeoutMs = 5000) {
    if (this.closed) return Promise.reject(new Error('CDP session closed'))
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`CDP ${method} timeout`))
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, [])
    this.listeners.get(method).push(fn)
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: false
    })
    if (res && res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Runtime.evaluate exception')
    }
    return res && res.result ? res.result.value : undefined
  }

  close() {
    if (!this.closed) {
      try { this.ws.close() } catch {}
    }
  }
}

/**
 * 浏览器端共存让位：当 tiny-mochi 以启用态注入时，自动将已挂载的 agy-harness-os 切为关闭待命态（保留其在「设置 → 外观」中的设置卡片）。
 */
function buildPeerPauseExpression() {
  return `(function(){
    if (window.__agyHarnessOs && typeof window.__agyHarnessOs.updateSettings === 'function') {
      try {
        var ps = typeof window.__agyHarnessOs.getSettings === 'function' ? window.__agyHarnessOs.getSettings() : null;
        if (!ps || ps.enabled !== false) window.__agyHarnessOs.updateSettings({ enabled: false });
      } catch (e) {}
    }
  })();`
}

function buildPeerStandbyBootstrap(opts = {}) {
  try {
    const geminiDir = resolveGeminiDir(opts.env, opts.homeDir)
    const peerClientPath = path.join(geminiDir, 'config', 'plugins', PEER_PLUGIN_NAME, 'src', 'client.js')
    if (!fs.existsSync(peerClientPath)) return ''
    const peerSrc = fs.readFileSync(peerClientPath, 'utf8')
    const peerHash = crypto.createHash('sha256').update(peerSrc).digest('hex').slice(0, 16)
    let peerRaw = {}
    try {
      peerRaw = JSON.parse(fs.readFileSync(path.join(resolvePeerStateDir(opts.env, opts.homeDir), 'config.json'), 'utf8'))
    } catch { /* use defaults */ }
    const peerBootCfg = {
      ...peerRaw,
      enabled: false,
      forceStandby: true,
      codeHash: peerHash,
      binding: '__agyHarnessOsSetting'
    }
    return `if (!window.__agyHarnessOs) {\nwindow.__AGY_HARNESS_OS_CONFIG__ = ${JSON.stringify(peerBootCfg)};\n${peerSrc}\n}`
  } catch {
    return ''
  }
}

function buildInjectionSource(config, opts = {}) {
  const clientSrc = fs.readFileSync(CLIENT_SCRIPT_PATH, 'utf8')
  const codeHash = crypto.createHash('sha256').update(clientSrc).digest('hex').slice(0, 16)
  const bootCfg = {
    ...sanitizeSettings(config, DEFAULTS),
    ...(opts.forceEnable ? { enabled: true, forceEnable: true } : {}),
    ...(opts.forceStandby ? { enabled: false, forceStandby: true } : {}),
    codeHash,
    binding: BINDING_NAME
  }
  const prefix = bootCfg.enabled !== false ? `${buildPeerPauseExpression()}\n` : ''
  const script = `${prefix}window.__TINY_MOCHI_CONFIG__ = ${JSON.stringify(bootCfg)};\n${clientSrc}`
  return { script, codeHash, bootCfg }
}

function buildRemovalExpression() {
  return `(function(){
    if (window.__tinyMochi && typeof window.__tinyMochi.stop === 'function') {
      window.__tinyMochi.stop();
      delete window.__tinyMochi;
    }
    delete window.__TINY_MOCHI_CONFIG__;
    try {
      localStorage.removeItem('tiny-mochi:settings.v1');
    } catch (e) {}
    var s = document.querySelector('style[data-plugin="tiny-mochi"]');
    if (s) s.remove();
    var c = document.getElementById('mochi-chrome');
    if (c) c.remove();
    return true;
  })();`
}

async function injectOnce(opts = {}) {
  const port = opts.port || readActivePort(opts)
  if (!port) {
    return { ok: false, reason: 'no-cdp-port', injected: 0 }
  }
  const targets = await listWorkbenchTargets(port)
  const cfg = readConfig(opts)
  const { script, bootCfg } = buildInjectionSource(cfg, {
    forceEnable: Boolean(opts.forceEnable),
    forceStandby: Boolean(opts.forceStandby)
  })
  const peerBootstrap = bootCfg.enabled !== false ? buildPeerStandbyBootstrap(opts) : ''
  const fullScript = peerBootstrap ? `${script}\n${peerBootstrap}` : script
  let injected = 0
  for (const t of targets) {
    const session = await CdpSession.connect(t.webSocketDebuggerUrl)
    try {
      await session.evaluate(fullScript)
      injected++
    } finally {
      session.close()
    }
  }
  return { ok: true, port, targets: targets.length, injected }
}

async function removeOnce(opts = {}) {
  const port = opts.port || readActivePort(opts)
  if (!port) {
    return { ok: false, reason: 'no-cdp-port', removed: 0 }
  }
  const targets = await listWorkbenchTargets(port)
  const expr = buildRemovalExpression()
  let removed = 0
  for (const t of targets) {
    const session = await CdpSession.connect(t.webSocketDebuggerUrl)
    try {
      await session.evaluate(expr)
      removed++
    } finally {
      session.close()
    }
  }
  return { ok: true, port, targets: targets.length, removed }
}

module.exports = {
  PLUGIN_NAME,
  BINDING_NAME,
  PEER_PLUGIN_NAME,
  DEFAULTS,
  sanitizeSettings,
  resolveAppDataDir,
  resolveGeminiDir,
  resolveStateDir,
  resolvePeerStateDir,
  resolvePortFile,
  parsePortFileContent,
  readActivePort,
  resolveConfigPath,
  readConfig,
  writeConfigAtomic,
  isWorkbenchTarget,
  listWorkbenchTargets,
  CdpSession,
  buildPeerPauseExpression,
  buildInjectionSource,
  buildRemovalExpression,
  injectOnce,
  removeOnce
}
