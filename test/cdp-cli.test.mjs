import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(here, '..')
const cliPath = path.join(rootDir, 'tools', 'cli.mjs')
const cdp = require(path.join(rootDir, 'src', 'cdp.cjs'))

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function waitForExit(pid, timeoutMs = 2000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (!isProcessAlive(pid)) return true
    await new Promise(r => setTimeout(r, 30))
  }
  return !isProcessAlive(pid)
}

test('CDP 目标过滤：仅放行 Antigravity 主工作台，拦截外部站点与内部辅助页', () => {
  const ws = 'ws://127.0.0.1:51234/devtools/page/1'
  assert.equal(cdp.isWorkbenchTarget({ type: 'page', url: 'app://antigravity/index.html', title: 'Antigravity', webSocketDebuggerUrl: ws }), true)
  assert.equal(cdp.isWorkbenchTarget({ type: 'page', url: 'vscode-file://vscode-app/workbench.html', title: 'Antigravity', webSocketDebuggerUrl: ws }), true)
  assert.equal(cdp.isWorkbenchTarget({ type: 'page', url: 'https://127.0.0.1:58888/', title: 'Antigravity — FocusZone', webSocketDebuggerUrl: ws }), true)

  assert.equal(cdp.isWorkbenchTarget({ type: 'page', url: 'devtools://devtools/bundled/inspector.html', title: 'DevTools', webSocketDebuggerUrl: ws }), false)
  assert.equal(cdp.isWorkbenchTarget({ type: 'page', url: 'app://antigravity/launchpad.html', title: 'Launchpad', webSocketDebuggerUrl: ws }), false)
  assert.equal(cdp.isWorkbenchTarget({ type: 'page', url: 'plugin://swarm--swarm_board-1/', title: 'Swarm', webSocketDebuggerUrl: ws }), false)
  assert.equal(cdp.isWorkbenchTarget({ type: 'page', url: 'https://github.com/TinyNian', title: 'GitHub', webSocketDebuggerUrl: ws }), false)
  assert.equal(cdp.isWorkbenchTarget({ type: 'page', url: 'http://localhost:3000/', title: 'Vite React App', webSocketDebuggerUrl: ws }), false)
})

test('DevToolsActivePort 解析、Sidecar 目录映射与配置原子落盘', () => {
  assert.deepEqual(cdp.parsePortFileContent('54321\n/devtools/browser/abc-123\n'), {
    port: 54321,
    browserWsPath: '/devtools/browser/abc-123'
  })
  assert.equal(cdp.parsePortFileContent('invalid\n'), null)

  const mapped = cdp.resolveStateDir({
    ANTIGRAVITY_EXECUTABLE_DATA_DIR: '/tmp/mock/.gemini/antigravity/sidecar_data/tiny-mochi/daemon/data'
  })
  assert.equal(mapped, path.resolve('/tmp/mock/.gemini/antigravity/plugin_data/tiny-mochi'))

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mochi-cfg-'))
  try {
    const saved = cdp.writeConfigAtomic({ enabled: true, variant: 'cloud', accent: '#318eff', frost: 'deep', unknownKey: 123 }, { stateDir: tmpDir })
    assert.deepEqual(saved, {
      enabled: true,
      variant: 'cloud',
      accent: '#318eff',
      frost: 'deep',
      seasonal: 'color',
      companion: true,
      reduceMotion: false
    })
    assert.deepEqual(cdp.readConfig({ stateDir: tmpDir }), saved)

    const fallbackInvalid = cdp.writeConfigAtomic({ variant: 'unknown-flavor' }, { stateDir: tmpDir })
    assert.equal(fallbackInvalid.variant, 'peach', '非双配色名称应安全回落为默认 peach')
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('CLI 沙盒安装、卸载与对 agy-harness-os 双向互斥停用（停 daemon + sidecar enabled=false）', async () => {
  const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'mochi-cli-'))
  const geminiDir = path.join(sb, '.gemini')
  const agCfgPath = path.join(geminiDir, 'config', 'config.json')
  const peerStateDir = path.join(geminiDir, 'antigravity', 'plugin_data', 'agy-harness-os')
  fs.mkdirSync(path.dirname(agCfgPath), { recursive: true })
  fs.mkdirSync(peerStateDir, { recursive: true })

  fs.writeFileSync(agCfgPath, JSON.stringify({
    userSettings: { theme: 'light' },
    sidecars: {
      'antigravity-pulse/panel': { enabled: true },
      'agy-harness-os/daemon': { enabled: true, customProp: 'keep-me' }
    }
  }, null, 2) + '\n', { mode: 0o600 })

  const dummyPeerDaemon = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
  const peerPidFile = path.join(peerStateDir, '.daemon.pid')
  fs.writeFileSync(peerPidFile, String(dummyPeerDaemon.pid) + '\n')
  const missingPortFile = path.join(sb, 'DevToolsActivePort.missing')

  try {
    assert.equal(isProcessAlive(dummyPeerDaemon.pid), true, '前置模拟 agy-harness-os daemon 应处于运行态')

    const instRaw = execFileSync(process.execPath, [
      cliPath, 'install', '--gemini-dir', geminiDir, '--port-file', missingPortFile, '--json'
    ], { encoding: 'utf8' })
    const instRes = JSON.parse(instRaw)
    assert.equal(instRes.installed, true)
    assert.equal(instRes.peerDeactivated.stoppedPeerPid, dummyPeerDaemon.pid, '应向互斥皮肤 daemon 发送 SIGTERM')
    assert.equal(instRes.peerDeactivated.peerDisabled, true, '应停用互斥皮肤 sidecar')
    assert.equal(await waitForExit(dummyPeerDaemon.pid), true, '互斥皮肤 daemon 进程应已退出')
    assert.equal(fs.existsSync(peerPidFile), false, '应清理对方 .daemon.pid')

    const afterInstallCfg = JSON.parse(fs.readFileSync(agCfgPath, 'utf8'))
    assert.equal(afterInstallCfg.userSettings.theme, 'light', '必须保留 userSettings')
    assert.equal(afterInstallCfg.sidecars['antigravity-pulse/panel'].enabled, true, '必须保留无关插件 sidecar')
    assert.equal(afterInstallCfg.sidecars['tiny-mochi/daemon'].enabled, true, '应开启 tiny-mochi daemon')
    assert.equal(afterInstallCfg.sidecars['agy-harness-os/daemon'].enabled, false, '应将 agy-harness-os sidecar 置为 false')
    assert.equal(afterInstallCfg.sidecars['agy-harness-os/daemon'].customProp, 'keep-me', '应保留对方其它配置字段')

    const statusRaw = execFileSync(process.execPath, [
      cliPath, 'status', '--gemini-dir', geminiDir, '--port-file', missingPortFile, '--json'
    ], { encoding: 'utf8' })
    const statusRes = JSON.parse(statusRaw)
    assert.equal(statusRes.installed, true)
    assert.equal(statusRes.sidecarEnabled, true)
    assert.equal(statusRes.peerSidecarEnabled, false)

    const uninstRaw = execFileSync(process.execPath, [
      cliPath, 'uninstall', '--gemini-dir', geminiDir, '--port-file', missingPortFile, '--json'
    ], { encoding: 'utf8' })
    const uninstRes = JSON.parse(uninstRaw)
    assert.equal(uninstRes.installed, false)
    assert.equal(fs.existsSync(instRes.pluginDir), false)

    const afterUninstCfg = JSON.parse(fs.readFileSync(agCfgPath, 'utf8'))
    assert.equal('tiny-mochi/daemon' in afterUninstCfg.sidecars, false)
    assert.equal(afterUninstCfg.sidecars['agy-harness-os/daemon'].enabled, false)
  } finally {
    try { process.kill(dummyPeerDaemon.pid, 'SIGKILL') } catch { /* noop */ }
    fs.rmSync(sb, { recursive: true, force: true })
  }
})

test('CLI inject 在无损切场时同样自动停掉对方 daemon 并把对方 sidecar 置为 false', async () => {
  const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'mochi-inj-'))
  const geminiDir = path.join(sb, '.gemini')
  const agCfgPath = path.join(geminiDir, 'config', 'config.json')
  const peerStateDir = path.join(geminiDir, 'antigravity', 'plugin_data', 'agy-harness-os')
  fs.mkdirSync(path.dirname(agCfgPath), { recursive: true })
  fs.mkdirSync(peerStateDir, { recursive: true })
  fs.writeFileSync(agCfgPath, JSON.stringify({
    sidecars: { 'agy-harness-os/daemon': { enabled: true } }
  }, null, 2) + '\n', { mode: 0o600 })

  const dummyPeerDaemon = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
  fs.writeFileSync(path.join(peerStateDir, '.daemon.pid'), String(dummyPeerDaemon.pid) + '\n')
  const missingPortFile = path.join(sb, 'DevToolsActivePort.missing')

  try {
    let rawOut = ''
    try {
      rawOut = execFileSync(process.execPath, [
        cliPath, 'inject', '--gemini-dir', geminiDir, '--port-file', missingPortFile, '--json'
      ], { encoding: 'utf8' })
    } catch (err) {
      rawOut = err.stdout || ''
    }
    const res = JSON.parse(rawOut)
    assert.equal(res.peerDeactivated.stoppedPeerPid, dummyPeerDaemon.pid)
    assert.equal(res.peerDeactivated.peerDisabled, true)
    assert.equal(await waitForExit(dummyPeerDaemon.pid), true)
    const afterCfg = JSON.parse(fs.readFileSync(agCfgPath, 'utf8'))
    assert.equal(afterCfg.sidecars['agy-harness-os/daemon'].enabled, false)
  } finally {
    try { process.kill(dummyPeerDaemon.pid, 'SIGKILL') } catch { /* noop */ }
    fs.rmSync(sb, { recursive: true, force: true })
  }
})

test('本地回环 Mock CDP 服务：端到端验证先清场 __agyHarnessOs.stop 再注入 tiny-mochi', async () => {
  const evaluated = []
  const server = http.createServer((req, res) => {
    if (req.url === '/json/list') {
      const addr = server.address()
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify([
        {
          id: 'win-1',
          type: 'page',
          title: 'Antigravity',
          url: 'app://antigravity/workbench.html',
          webSocketDebuggerUrl: `ws://127.0.0.1:${addr.port}/devtools/page/win-1`
        },
        {
          id: 'ext-browser',
          type: 'page',
          title: 'Example Domain',
          url: 'https://example.com/',
          webSocketDebuggerUrl: `ws://127.0.0.1:${addr.port}/devtools/page/ext-browser`
        }
      ]))
      return
    }
    res.writeHead(404)
    res.end()
  })

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key']
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    )
    let buf = Buffer.alloc(0)
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f
        if (opcode === 0x08) { socket.end(); return }
        const masked = (buf[1] & 0x80) !== 0
        let len = buf[1] & 0x7f
        let offset = 2
        if (len === 126) {
          if (buf.length < 4) return
          len = buf.readUInt16BE(2)
          offset = 4
        } else if (len === 127) {
          if (buf.length < 10) return
          len = Number(buf.readBigUInt64BE(2))
          offset = 10
        }
        const maskLen = masked ? 4 : 0
        if (buf.length < offset + maskLen + len) return
        const payload = Buffer.from(buf.subarray(offset + maskLen, offset + maskLen + len))
        if (masked) {
          const mask = buf.subarray(offset, offset + 4)
          for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]
        }
        buf = buf.subarray(offset + maskLen + len)

        const msg = JSON.parse(payload.toString('utf8'))
        if (msg.method === 'Runtime.evaluate') {
          evaluated.push({ url: req.url, expression: msg.params.expression })
        }
        const reply = Buffer.from(JSON.stringify({ id: msg.id, result: { result: { type: 'boolean', value: true } } }), 'utf8')
        const hdr = reply.length < 126
          ? Buffer.from([0x81, reply.length])
          : Buffer.from([0x81, 126, (reply.length >> 8) & 0xff, reply.length & 0xff])
        socket.write(Buffer.concat([hdr, reply]))
      }
    })
  })

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'mochi-ws-'))
  try {
    const inj = await cdp.injectOnce({ port, stateDir: sb })
    assert.equal(inj.ok, true)
    assert.equal(inj.targets, 1)
    assert.equal(inj.injected, 1)
    assert.equal(evaluated.length, 1)
    const expr = evaluated[0].expression
    const clearIdx = expr.indexOf('window.__agyHarnessOs.stop()')
    const cfgIdx = expr.indexOf('__TINY_MOCHI_CONFIG__')
    assert.ok(clearIdx !== -1, '注入脚本必须包含 __agyHarnessOs.stop() 清场逻辑')
    assert.ok(cfgIdx > clearIdx, '必须先清场 __agyHarnessOs 再注入 __TINY_MOCHI_CONFIG__')

    const rem = await cdp.removeOnce({ port, stateDir: sb })
    assert.equal(rem.ok, true)
    assert.equal(rem.removed, 1)
    assert.ok(evaluated[1].expression.includes('__tinyMochi.stop'))
  } finally {
    server.close()
    fs.rmSync(sb, { recursive: true, force: true })
  }
})
