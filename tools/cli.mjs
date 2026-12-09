#!/usr/bin/env node
// tiny-mochi 安装、卸载、状态检查与单次注入 CLI（零外部依赖，含与 agy-harness-os 双向互斥清场）
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const cdp = require('../src/cdp.cjs')

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PLUGIN_NAME = 'tiny-mochi'
const SIDECAR_ID = 'tiny-mochi/daemon'
const PEER_PLUGIN_NAME = 'agy-harness-os'
const PEER_SIDECAR_ID = 'agy-harness-os/daemon'

const SHIP_ITEMS = [
  'plugin.json',
  'package.json',
  'LICENSE',
  'README.md',
  'assets',
  'src',
  'sidecars',
  'tools'
]

function parseArgs(argv) {
  const args = { cmd: 'status', geminiDir: '', stateDir: '', portFile: '', json: false, noConfigEdit: false }
  const rest = argv.slice(2)
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]
    if (a === 'install' || a === '--install') args.cmd = 'install'
    else if (a === 'uninstall' || a === '--uninstall') args.cmd = 'uninstall'
    else if (a === 'status' || a === '--status') args.cmd = 'status'
    else if (a === 'inject' || a === '--inject') args.cmd = 'inject'
    else if (a === 'remove' || a === '--remove') args.cmd = 'remove'
    else if (a === '--gemini-dir' && rest[i + 1]) args.geminiDir = path.resolve(rest[++i])
    else if (a === '--state-dir' && rest[i + 1]) args.stateDir = path.resolve(rest[++i])
    else if (a === '--port-file' && rest[i + 1]) args.portFile = path.resolve(rest[++i])
    else if (a === '--json') args.json = true
    else if (a === '--no-config-edit') args.noConfigEdit = true
  }
  return args
}

function copyRecursive(src, dst) {
  const st = fs.statSync(src)
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true })
    for (const entry of fs.readdirSync(src)) {
      if (entry === '.DS_Store') continue
      copyRecursive(path.join(src, entry), path.join(dst, entry))
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true })
    fs.copyFileSync(src, dst)
  }
}

function updateGlobalSidecarFlag(geminiDir, enable, peerAction = 'keep') {
  const cfgPath = path.join(geminiDir, 'config', 'config.json')
  let data = {}
  let mode = 0o600
  if (fs.existsSync(cfgPath)) {
    const st = fs.statSync(cfgPath)
    mode = st.mode & 0o777
    data = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error(`Unexpected JSON root in ${cfgPath}`)
    }
  } else if (!enable && peerAction === 'keep') {
    return { updated: false, peerCoexisting: false }
  }

  if (!data.sidecars || typeof data.sidecars !== 'object' || Array.isArray(data.sidecars)) {
    data.sidecars = {}
  }

  if (enable === true) {
    data.sidecars[SIDECAR_ID] = {
      ...(typeof data.sidecars[SIDECAR_ID] === 'object' ? data.sidecars[SIDECAR_ID] : {}),
      enabled: true
    }
  } else if (enable === false) {
    delete data.sidecars[SIDECAR_ID]
  }

  let peerCoexisting = false
  const peerPluginInstalled = fs.existsSync(path.join(geminiDir, 'config', 'plugins', PEER_PLUGIN_NAME, 'plugin.json'))
  if (peerAction === 'coexist' && (peerPluginInstalled || data.sidecars[PEER_SIDECAR_ID])) {
    data.sidecars[PEER_SIDECAR_ID] = {
      ...(typeof data.sidecars[PEER_SIDECAR_ID] === 'object' ? data.sidecars[PEER_SIDECAR_ID] : {}),
      enabled: true
    }
    peerCoexisting = true
  }

  if (enable === null && !peerCoexisting) {
    return { updated: false, peerCoexisting: false }
  }

  fs.mkdirSync(path.dirname(cfgPath), { recursive: true })
  const tmp = `${cfgPath}.tmp.${process.pid}.${Date.now()}`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode })
  fs.renameSync(tmp, cfgPath)
  return { updated: true, peerCoexisting }
}

function readSidecarEnabled(geminiDir, sidecarId = SIDECAR_ID) {
  const cfgPath = path.join(geminiDir, 'config', 'config.json')
  try {
    const data = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
    return Boolean(data && data.sidecars && data.sidecars[sidecarId] && data.sidecars[sidecarId].enabled)
  } catch {
    return false
  }
}

function launchHint() {
  if (process.platform === 'darwin') {
    return 'open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0'
  }
  if (process.platform === 'win32') {
    return 'Antigravity.exe --remote-debugging-port=0'
  }
  return 'antigravity --remote-debugging-port=0'
}

function stopDaemonByStateDir(stateDir, pluginName, isDefaultHost = false) {
  const pidPath = path.join(stateDir, '.daemon.pid')
  let stoppedPid = null
  try {
    const pid = Number.parseInt(fs.readFileSync(pidPath, 'utf8').trim(), 10)
    if (Number.isInteger(pid) && pid > 0) {
      try {
        process.kill(pid, 'SIGTERM')
        stoppedPid = pid
      } catch { /* process already exited */ }
      fs.rmSync(pidPath, { force: true })
    }
  } catch { /* not running */ }
  if (isDefaultHost && process.platform !== 'win32') {
    try {
      execFileSync('pkill', ['-f', `plugins/${pluginName}/sidecars/daemon/main.mjs`], { stdio: 'ignore' })
    } catch { /* no legacy daemon */ }
  }
  return stoppedPid
}

function syncPeerStandby(geminiDir, env, noConfigEdit) {
  const peerStateDir = cdp.resolvePeerStateDir(env, os.homedir())
  const peerCfgPath = path.join(peerStateDir, 'config.json')
  const peerPluginInstalled = fs.existsSync(path.join(geminiDir, 'config', 'plugins', PEER_PLUGIN_NAME, 'plugin.json'))
  let peerStandby = false
  if (fs.existsSync(peerCfgPath) || peerPluginInstalled) {
    try {
      let raw = {}
      if (fs.existsSync(peerCfgPath)) {
        raw = JSON.parse(fs.readFileSync(peerCfgPath, 'utf8'))
      }
      fs.mkdirSync(peerStateDir, { recursive: true })
      const next = { ...(raw && typeof raw === 'object' ? raw : {}), enabled: false }
      const tmp = `${peerCfgPath}.tmp.${process.pid}.${Date.now()}`
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 })
      fs.renameSync(tmp, peerCfgPath)
      peerStandby = true
    } catch { /* ignore */ }
  }
  let peerCoexisting = false
  if (!noConfigEdit) {
    try {
      const res = updateGlobalSidecarFlag(geminiDir, null, 'coexist')
      peerCoexisting = res.peerCoexisting
    } catch { /* ignore if malformed or absent */ }
  }
  return { peerStandby, peerCoexisting }
}

async function run() {
  const args = parseArgs(process.argv)
  const env = { ...process.env }
  if (args.geminiDir) env.TINY_MOCHI_GEMINI_DIR = args.geminiDir
  if (args.stateDir) env.TINY_MOCHI_STATE_DIR = args.stateDir
  if (args.portFile) env.TINY_MOCHI_PORT_FILE = args.portFile

  const geminiDir = cdp.resolveGeminiDir(env, os.homedir())
  const pluginDir = path.join(geminiDir, 'config', 'plugins', PLUGIN_NAME)
  const cdpOpts = { env }
  const isDefaultHost = !args.geminiDir && !args.stateDir

  if (args.cmd === 'install') {
    stopDaemonByStateDir(cdp.resolveStateDir(env), PLUGIN_NAME, isDefaultHost)
    const peerResult = syncPeerStandby(geminiDir, env, args.noConfigEdit)

    const stageDir = `${pluginDir}.stage.${process.pid}`
    fs.rmSync(stageDir, { recursive: true, force: true })
    fs.mkdirSync(stageDir, { recursive: true })
    for (const item of SHIP_ITEMS) {
      const srcPath = path.join(ROOT_DIR, item)
      if (fs.existsSync(srcPath)) {
        copyRecursive(srcPath, path.join(stageDir, item))
      }
    }
    fs.rmSync(pluginDir, { recursive: true, force: true })
    fs.renameSync(stageDir, pluginDir)

    let sidecarConfigured = false
    if (!args.noConfigEdit) {
      const res = updateGlobalSidecarFlag(geminiDir, true, 'coexist')
      sidecarConfigured = res.updated
      peerResult.peerCoexisting = peerResult.peerCoexisting || res.peerCoexisting
    }

    const prevCfg = cdp.readConfig(cdpOpts)
    const currentCfg = { ...prevCfg, enabled: true }
    cdp.writeConfigAtomic(currentCfg, cdpOpts)

    let live = { ok: false, injected: 0 }
    try { live = await cdp.injectOnce({ ...cdpOpts, forceEnable: true }) } catch { /* host offline */ }

    const out = {
      action: 'install',
      installed: true,
      pluginDir,
      sidecarConfigured,
      peerStandby: peerResult,
      liveInjected: live.injected || 0,
      cdpPort: live.port || null
    }
    if (args.json) {
      console.log(JSON.stringify(out, null, 2))
    } else {
      console.log(`✓ 已安装到 ${pluginDir}`)
      if (sidecarConfigured) console.log(`✓ 已启用后台守护 Sidecar (${SIDECAR_ID})`)
      if (peerResult.peerStandby || peerResult.peerCoexisting) {
        console.log(`✓ 已将 ${PEER_PLUGIN_NAME} 设为外观页共存待命态（可在设置 → 外观中实时互切）`)
      }
      if (live.ok && live.injected > 0) {
        console.log(`✓ 已实时注入 ${live.injected} 个运行中的 Antigravity 窗口`)
      } else {
        console.log(`! 当前未检测到开启本地调试桥的窗口。请用以下命令启动一次 Antigravity：`)
        console.log(`  ${launchHint()}`)
      }
    }
    return
  }

  if (args.cmd === 'uninstall') {
    stopDaemonByStateDir(cdp.resolveStateDir(env), PLUGIN_NAME, isDefaultHost)
    let live = { ok: false, removed: 0 }
    try { live = await cdp.removeOnce(cdpOpts) } catch { /* host offline */ }
    if (!args.noConfigEdit) {
      try { updateGlobalSidecarFlag(geminiDir, false, 'keep') } catch { /* ignore */ }
    }
    fs.rmSync(pluginDir, { recursive: true, force: true })

    const out = {
      action: 'uninstall',
      installed: false,
      pluginDir,
      liveRemoved: live.removed || 0
    }
    if (args.json) {
      console.log(JSON.stringify(out, null, 2))
    } else {
      console.log(`✓ 已移除插件目录 ${pluginDir}`)
      if (live.removed > 0) console.log(`✓ 已从 ${live.removed} 个窗口无损卸载 Tiny Mochi 样式`)
    }
    return
  }

  if (args.cmd === 'inject') {
    const peerResult = syncPeerStandby(geminiDir, env, args.noConfigEdit)
    const res = await cdp.injectOnce({ ...cdpOpts, forceEnable: true })
    const out = { ...res, peerStandby: peerResult }
    if (args.json) console.log(JSON.stringify(out, null, 2))
    else if (!res.ok) {
      console.error(`未检测到 CDP 端口，请使用 ${launchHint()} 启动 Antigravity`)
      process.exitCode = 1
    } else {
      console.log(`✓ 已向 ${res.injected}/${res.targets} 个工作台窗口注入 Tiny Mochi`)
    }
    return
  }

  if (args.cmd === 'remove') {
    const res = await cdp.removeOnce(cdpOpts)
    if (args.json) console.log(JSON.stringify(res, null, 2))
    else if (!res.ok) {
      console.error('未检测到运行中的 CDP 端口')
      process.exitCode = 1
    } else {
      console.log(`✓ 已从 ${res.removed}/${res.targets} 个窗口移除 Tiny Mochi`)
    }
    return
  }

  /* status */
  const installed = fs.existsSync(path.join(pluginDir, 'plugin.json'))
  const sidecarEnabled = readSidecarEnabled(geminiDir, SIDECAR_ID)
  const peerSidecarEnabled = readSidecarEnabled(geminiDir, PEER_SIDECAR_ID)
  const port = cdp.readActivePort(cdpOpts)
  let eligibleWindows = 0
  if (port) {
    try {
      const list = await cdp.listWorkbenchTargets(port, 1200)
      eligibleWindows = list.length
    } catch { /* offline */ }
  }
  const statusObj = {
    installed,
    pluginDir,
    sidecarEnabled,
    peerSidecarEnabled,
    cdpPort: port,
    eligibleWindows,
    settings: cdp.readConfig(cdpOpts)
  }
  if (args.json) {
    console.log(JSON.stringify(statusObj, null, 2))
  } else {
    console.log(`tiny-mochi 状态：`)
    console.log(`  已安装插件: ${installed ? '是' : '否'} (${pluginDir})`)
    console.log(`  Sidecar 启用: ${sidecarEnabled ? '是' : '否'}`)
    console.log(`  互斥皮肤 (${PEER_PLUGIN_NAME}) 启用: ${peerSidecarEnabled ? '是' : '否'}`)
    console.log(`  本地 CDP 端口: ${port || '未开启 (' + launchHint() + ')'}`)
    console.log(`  可注入工作台窗口: ${eligibleWindows}`)
    console.log(`  当前配置: ${JSON.stringify(statusObj.settings)}`)
  }
}

run().catch((err) => {
  console.error(err && err.message ? err.message : err)
  process.exit(1)
})
