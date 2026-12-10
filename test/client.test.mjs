import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = path.dirname(fileURLToPath(import.meta.url))
const clientPath = path.join(here, '..', 'src', 'client.js')
const clientSrc = fs.readFileSync(clientPath, 'utf8')
const clientMod = require(clientPath)

function makeMockWindow({ isHost = true, dark = false, platform = 'MacIntel' } = {}) {
  function matchesSimple(node, sel) {
    sel = sel.trim()
    if (!sel) return false
    const notIdx = sel.indexOf(':not(')
    if (notIdx !== -1 && sel.endsWith(')')) {
      const base = sel.slice(0, notIdx)
      const neg = sel.slice(notIdx + 5, -1)
      return (!base || matchesSimple(node, base)) && !matchesSimple(node, neg)
    }
    if (sel.startsWith(':scope > ')) return matchesSimple(node, sel.slice(9))
    const spaceIdx = sel.lastIndexOf(' ')
    if (spaceIdx !== -1) {
      const ancSel = sel.slice(0, spaceIdx).trim()
      const leafSel = sel.slice(spaceIdx + 1).trim()
      if (!matchesSimple(node, leafSel)) return false
      let p = node.parentNode
      while (p) {
        if (matchesSimple(p, ancSel)) return true
        p = p.parentNode
      }
      return false
    }
    if (sel.startsWith('#')) return node.attrs.id === sel.slice(1)
    if (sel.startsWith('.')) return node.classList.contains(sel.slice(1))
    const attrMatch = /^([a-z0-9_-]*)\[([a-z0-9_-]+)(?:="([^"]*)")?\]$/i.exec(sel)
    if (attrMatch) {
      const [, tag, attr, val] = attrMatch
      if (tag && node.tagName.toLowerCase() !== tag.toLowerCase()) return false
      if (!(attr in node.attrs)) return false
      return val === undefined ? true : node.attrs[attr] === val
    }
    return node.tagName.toLowerCase() === sel.toLowerCase()
  }

  function splitSelectors(selectorList) {
    const out = []
    let depth = 0
    let start = 0
    for (let i = 0; i < selectorList.length; i++) {
      const ch = selectorList[i]
      if (ch === '(' || ch === '[') depth++
      else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1)
      else if (ch === ',' && depth === 0) {
        const s = selectorList.slice(start, i).trim()
        if (s) out.push(s)
        start = i + 1
      }
    }
    const tail = selectorList.slice(start).trim()
    if (tail) out.push(tail)
    return out
  }

  function queryAll(root, selectorList) {
    const parts = selectorList.split(',').map(s => s.trim()).filter(Boolean)
    const out = []
    function walk(n) {
      for (const c of n.children) {
        if (parts.some(p => {
          if (p.startsWith(':scope > ')) return c.parentNode === root && matchesSimple(c, p)
          return matchesSimple(c, p)
        })) {
          out.push(c)
        }
        walk(c)
      }
    }
    walk(root)
    return out
  }

  function createNode(tag) {
    const clsSet = new Set()
    const styleMap = new Map()
    const listeners = new Map()
    const node = {
      tagName: String(tag).toUpperCase(),
      attrs: {},
      children: [],
      parentNode: null,
      textContent: '',
      offsetWidth: 220,
      get offsetParent() { return this.parentNode },
      get isConnected() {
        let cur = this
        while (cur) {
          if (cur === doc.documentElement || cur === doc.body || cur === doc.head) return true
          cur = cur.parentNode
        }
        return false
      },
      get firstChild() { return this.children[0] || null },
      get nextSibling() {
        if (!this.parentNode) return null
        const idx = this.parentNode.children.indexOf(this)
        return idx >= 0 ? (this.parentNode.children[idx + 1] || null) : null
      },
      get parentElement() { return this.parentNode },
      set className(v) {
        clsSet.clear()
        String(v || '').split(/\s+/).filter(Boolean).forEach(k => clsSet.add(k))
        this.attrs.class = Array.from(clsSet).join(' ')
      },
      get className() { return Array.from(clsSet).join(' ') },
      classList: {
        add: (...ks) => ks.forEach(k => clsSet.add(k)),
        remove: (...ks) => ks.forEach(k => clsSet.delete(k)),
        toggle: (k, force) => {
          const on = force === undefined ? !clsSet.has(k) : Boolean(force)
          if (on) clsSet.add(k); else clsSet.delete(k)
          return on
        },
        contains: k => clsSet.has(k)
      },
      style: {
        setProperty: (k, v) => styleMap.set(k, String(v)),
        removeProperty: k => styleMap.delete(k),
        getPropertyValue: k => styleMap.get(k) || ''
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v)
        if (k === 'class') this.className = v
      },
      getAttribute(k) { return k in this.attrs ? this.attrs[k] : null },
      hasAttribute(k) { return k in this.attrs },
      removeAttribute(k) { delete this.attrs[k] },
      appendChild(child) {
        if (child.parentNode) child.remove()
        this.children.push(child)
        child.parentNode = this
        return child
      },
      insertBefore(child, ref) {
        if (child.parentNode) child.remove()
        const idx = this.children.indexOf(ref)
        if (idx === -1) this.children.push(child)
        else this.children.splice(idx, 0, child)
        child.parentNode = this
        return child
      },
      remove() {
        if (!this.parentNode) return
        this.parentNode.children = this.parentNode.children.filter(x => x !== this)
        this.parentNode = null
      },
      contains(other) {
        let cur = other
        while (cur) {
          if (cur === this) return true
          cur = cur.parentNode
        }
        return false
      },
      closest(sel) {
        const parts = splitSelectors(sel)
        let cur = this
        while (cur) {
          if (parts.some(p => matchesSimple(cur, p))) return cur
          cur = cur.parentNode
        }
        return null
      },
      querySelector(sel) { return queryAll(this, sel)[0] || null },
      querySelectorAll(sel) { return queryAll(this, sel) },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, [])
        listeners.get(ev).push(fn)
      },
      click() {
        for (const fn of listeners.get('click') || []) fn({ target: this })
      },
      dispatch(ev) {
        for (const fn of listeners.get(ev) || []) fn({ target: this })
      },
      dispatchEvent(evObj) {
        const type = evObj && evObj.type ? evObj.type : String(evObj)
        for (const fn of listeners.get(type) || []) fn(evObj)
        return true
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 260, bottom: 800, width: 260, height: 800 })
    }
    return node
  }

  const html = createNode('html')
  const head = createNode('head')
  const body = createNode('body')
  body.classList.add(dark ? 'theme-dark' : 'theme-light')

  if (isHost) {
    const shell = createNode('div')
    shell.className = 'agy-shell'
    const sb = createNode('aside')
    sb.setAttribute('data-testid', 'conversation-list-sidebar')
    const newBtn = createNode('button')
    newBtn.setAttribute('data-testid', 'new-conversation-button')
    sb.appendChild(newBtn)

    const bgRunRow = createNode('div')
    bgRunRow.setAttribute('data-testid', 'conversation-row-sidebar')
    const spinner = createNode('span')
    spinner.setAttribute('data-testid', 'status-loading-spinner')
    bgRunRow.appendChild(spinner)
    sb.appendChild(bgRunRow)

    const home = createNode('section')
    home.className = 'agy-home'
    const greeting = createNode('div')
    greeting.setAttribute('data-testid', 'home-greeting')
    const h1 = createNode('h1')
    h1.textContent = 'What is next?'
    greeting.appendChild(h1)

    /* 模拟 antigravity-pulse 开放 ShadowRoot */
    const pulseHost = createNode('div')
    pulseHost.setAttribute('id', 'ag-pulse-status-bar')
    pulseHost.setAttribute('data-ag-pulse-bar', 'true')
    const pulseRoot = createNode('shadow-root')
    pulseRoot.getElementById = id => queryAll(pulseRoot, `#${id}`)[0] || null
    pulseHost.shadowRoot = pulseRoot
    const pulseBar = createNode('div')
    pulseBar.className = 'bar'
    const mkChip = (cardId, initFn) => {
      const chip = createNode('button')
      chip.className = 'chip'
      chip.setAttribute('data-card', cardId)
      chip.setAttribute('aria-expanded', 'false')
      initFn(chip)
      chip.addEventListener('click', () => {
        for (const c of pulseBar.children) c.setAttribute('aria-expanded', String(c === chip))
      })
      pulseBar.appendChild(chip)
    }
    mkChip('speed', c => {
      c.setAttribute('data-running', 'true')
      const t = createNode('strong'); t.setAttribute('id', 'tps'); t.textContent = '82.6'; c.appendChild(t)
    })
    mkChip('cache', c => {
      const t = createNode('span'); t.setAttribute('id', 'cache-total-num'); t.textContent = '156K'; c.appendChild(t)
    })
    mkChip('quota', c => {
      const q = createNode('span'); q.setAttribute('id', 'quota-text')
      const s = createNode('strong'); s.textContent = '5h 22%'; q.appendChild(s); c.appendChild(q)
    })
    mkChip('context', c => {
      c.setAttribute('data-alert', 'danger')
      const t = createNode('strong'); t.setAttribute('id', 'context-percent'); t.textContent = '92%'; c.appendChild(t)
    })
    pulseRoot.appendChild(pulseBar)

    home.appendChild(greeting)
    home.appendChild(pulseHost)

    const panel = createNode('div')
    panel.className = 'p-6'
    panel.setAttribute('data-mochi-settings-body', '1')
    const h2 = createNode('h2')
    h2.textContent = 'Appearance'
    panel.appendChild(h2)

    shell.appendChild(sb)
    shell.appendChild(home)
    body.appendChild(shell)
    body.appendChild(panel)
  } else {
    const plain = createNode('div')
    plain.textContent = 'External site'
    body.appendChild(plain)
  }

  const docListeners = new Map()
  const doc = {
    documentElement: html,
    head,
    body,
    createNode,
    createElement: createNode,
    createElementNS: (_, t) => createNode(t),
    createTextNode: txt => ({ tagName: '#TEXT', textContent: String(txt), children: [], attrs: {}, classList: { contains: () => false } }),
    getElementById(id) { return queryAll(body, `#${id}`)[0] || queryAll(head, `#${id}`)[0] || null },
    querySelector(sel) { return queryAll(head, sel)[0] || queryAll(body, sel)[0] || null },
    querySelectorAll(sel) { return [...queryAll(head, sel), ...queryAll(body, sel)] },
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, [])
      docListeners.get(ev).push(fn)
    },
    removeEventListener(ev, fn) {
      if (!docListeners.has(ev)) return
      docListeners.set(ev, docListeners.get(ev).filter(x => x !== fn))
    },
    dispatchEvent(evObj) {
      const type = evObj && evObj.type ? evObj.type : ''
      for (const fn of docListeners.get(type) || []) fn(evObj)
      return true
    }
  }

  doc.addEventListener('keydown', e => {
    if (e && e.key === 'Escape') {
      const pHost = doc.getElementById('ag-pulse-status-bar')
      if (pHost && pHost.shadowRoot) {
        for (const c of pHost.shadowRoot.querySelectorAll('[data-card]')) c.setAttribute('aria-expanded', 'false')
      }
    }
  })

  const storage = new Map()
  const sentPayloads = []
  const winListeners = new Map()
  const rafQueue = []
  let manualRaf = false
  const win = {
    document: doc,
    innerHeight: 900,
    innerWidth: 1440,
    setManualRaf(on) { manualRaf = Boolean(on) },
    flushRaf(maxSteps = 1) {
      let ran = 0
      while (rafQueue.length > 0 && ran < maxSteps) {
        const fn = rafQueue.shift()
        ran++
        fn()
      }
      return ran
    },
    KeyboardEvent: class { constructor(type, init = {}) { this.type = type; this.key = init.key || ''; this.bubbles = Boolean(init.bubbles) } },
    PointerEvent: class { constructor(type, init = {}) { this.type = type; this.bubbles = Boolean(init.bubbles) } },
    navigator: { platform, userAgent: 'Mozilla/5.0 (Macintosh) Electron/35.0.0 Antigravity/2.36.0' },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    MutationObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ matches: dark, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: fn => {
      if (manualRaf) {
        rafQueue.push(fn)
        return rafQueue.length
      }
      fn()
      return 1
    },
    cancelAnimationFrame() { rafQueue.length = 0 },
    setInterval: () => 42,
    clearInterval() {},
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, [])
      winListeners.get(ev).push(fn)
    },
    removeEventListener(ev, fn) {
      if (!winListeners.has(ev)) return
      winListeners.set(ev, winListeners.get(ev).filter(x => x !== fn))
    },
    dispatchEvent(evObj) {
      const type = evObj && evObj.type ? evObj.type : ''
      for (const fn of winListeners.get(type) || []) fn(evObj)
      return true
    },
    __tinyMochiSetting: payload => sentPayloads.push(JSON.parse(payload))
  }
  win.window = win
  return { win, doc, head, body, html, sentPayloads }
}

test('源码纪律：0 innerHTML、四配色 CSS（含液态玻璃糖棱镜流光与无黑边柔影）及 Pulse Shadow CSS 花括号严格配平', () => {
  const codeOnly = clientSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.equal(/\b(innerHTML|outerHTML|insertAdjacentHTML)\b/.test(codeOnly), false, '运行期代码严禁使用 innerHTML')

  const accentMap = { peach: '#ff7e6b', cloud: '#318eff', sesame: '#222226', candy: '#7364ff' }
  for (const variant of ['peach', 'cloud', 'sesame', 'candy']) {
    for (const frost of ['soft', 'medium', 'deep']) {
      const css = clientMod.buildCssText({ enabled: true, variant, frost, accent: accentMap[variant] })
      let braces = 0
      for (const ch of css) {
        if (ch === '{') braces++
        else if (ch === '}') {
          braces--
          assert.ok(braces >= 0, `CSS 花括号提前闭合 (${variant}/${frost})`)
        }
      }
      assert.equal(braces, 0, `CSS 花括号必须配平 (${variant}/${frost})`)
      assert.equal(/\s\[data-sash-handle\]\{[^}]*(?:width:0|max-width:0|flex:0 0 0)/.test(css), false, '严禁压零 [data-sash-handle] 宽度')
      assert.ok(css.includes('[data-testid="pane-titlebar-toolbar"]:not(.demo-topbar){border:0!important'), '绝不可给 pane-titlebar-toolbar 画通栏底边')
      assert.ok(css.includes('.surface-composer-card,[data-mochi-composer="1"]){position:relative!important;border-radius:var(--mochi-r-card)!important;padding:12px 15px 10px!important;border:0!important;background:transparent!important;box-shadow:none!important;backdrop-filter:none!important'), '输入框本体必须禁止 backdrop-filter 以免困死 Pulse fixed 弹窗')
      assert.ok(css.includes('.surface-composer-card,[data-mochi-composer="1"])::before{'), '输入框毛玻璃必须由 ::before 伪元素承载')
      assert.ok(css.includes('--background:transparent!important'), '必须将 --background 设为透明以露出底层壁纸光晕')
      assert.equal(/--mochi-spec:[^;]*0 0 0 1px/.test(css), false, '--mochi-spec 严禁带 0 0 0 1px 生硬暗色描边环')
      assert.equal(/--mochi-rim:rgba\(255,\s*255,\s*255,\s*0\.[89]/.test(css), false, '浅色 --mochi-rim 严禁使用高不透明纯白突兀描边')
      assert.ok(css.includes('background-clip:padding-box!important'), '毛玻璃卡片必须启用 padding-box 防止背景垫白边框')
      assert.ok(css.includes('pinned-section-header'), '必须剥除侧边栏已置顶与项目列表吸顶分组头的宿主灰色背景')
      assert.ok(css.includes('mask-composite:exclude!important'), '必须包含液态玻璃糖柔化棱镜折射边规则')
      assert.ok(css.includes('[data-testid="overview-panel-host"]'), '必须透出 overview-panel-host 背景且不设 backdrop-filter')
    }

    for (const isDark of [false, true]) {
      const pCss = clientMod.buildPulseShadowCss({ enabled: true, variant, accent: accentMap[variant] }, isDark)
      let pBraces = 0
      for (const ch of pCss) {
        if (ch === '{') pBraces++
        else if (ch === '}') {
          pBraces--
          assert.ok(pBraces >= 0)
        }
      }
      assert.equal(pBraces, 0)
      assert.ok(pCss.includes(':host([data-mochi-pulse-docked="1"][data-layout="blocked"]){visibility:visible!important}'), '停靠态必须覆盖 Pulse 原生 data-layout=blocked 隐身规则')
    }
  }

  /* 中性黑白灰派生色板校验：浅色炭黑配白字、深色自动反转为银白配深字，绝不混入暖红偏色 */
  const monoPal = clientMod.deriveAccentPalette('#222226')
  assert.equal(monoPal.lightSendInk, '#ffffff')
  assert.equal(monoPal.darkSendInk, '#141416')
  const drgb = monoPal.darkRgb.split(',').map(Number)
  assert.ok(drgb[0] >= 220 && Math.max(...drgb) - Math.min(...drgb) <= 10, '深色黑白灰强调色必须为高亮度纯中性银白')
})

test('四配色切换（白桃奶冻 ↔ 晴空云朵 ↔ 黑白芝麻 ↔ 液态玻璃糖）、Pulse 停靠预警与外观页双主题实时互切保留设置块', () => {
  const { win, doc, head, body, html, sentPayloads } = makeMockWindow({ isHost: true, dark: false })
  let peerStopped = 0
  let peerEnabled = true
  win.__agyHarnessOs = {
    getSettings: () => ({ enabled: peerEnabled }),
    updateSettings: (patch) => {
      if (typeof patch.enabled === 'boolean') peerEnabled = patch.enabled
    },
    stop: () => { peerStopped++ }
  }

  const ctx = vm.createContext(win)
  vm.runInContext(clientSrc, ctx)

  assert.equal(peerStopped, 0, '不应调用 stop() 销毁对端设置块')
  assert.ok(win.__agyHarnessOs, '对端实例引用应完整保留')
  assert.equal(peerEnabled, false, '启用 tiny-mochi 时应自动将 __agyHarnessOs 切为 enabled=false')
  assert.ok(win.__tinyMochi)

  assert.equal(body.getAttribute('data-mochi-variant'), 'peach')
  assert.equal(win.__tinyMochi.getSettings().accent, '#ff7e6b')
  assert.equal(html.getAttribute('data-mochi-platform'), 'darwin')
  assert.ok(doc.getElementById('mochi-chrome') && body.firstChild === doc.getElementById('mochi-chrome'))
  assert.ok(doc.querySelector('.mochi-companion'))

  /* Pulse 桥接与告警分层验证 + data-layout="blocked" 解锁点击弹窗验证 */
  const pulseHost = doc.getElementById('ag-pulse-status-bar')
  pulseHost.setAttribute('data-layout', 'blocked')
  assert.equal(pulseHost.getAttribute('data-mochi-pulse-docked'), '1')
  assert.ok(pulseHost.shadowRoot.getElementById('mochi-pulse-skin'))
  const chips = doc.querySelectorAll('.mochi-pulse-chip')
  assert.equal(chips.length, 4, '应渲染 4 枚等宽 Pulse 胶囊')
  assert.equal(chips[0].getAttribute('data-tone'), 'live')
  assert.equal(chips[2].getAttribute('data-tone'), 'warn', '22% 配额应触发 warn 预警')
  assert.equal(chips[3].getAttribute('data-tone'), 'danger', '92% 上下文应触发 danger 高危预警')

  chips[2].click()
  assert.equal(pulseHost.getAttribute('data-layout'), 'ready', '点击左下角 Pulse 胶囊应自动解除 blocked 布局锁')
  assert.equal(pulseHost.shadowRoot.querySelector('[data-card="quota"]').getAttribute('aria-expanded'), 'true', '点击应真正展开对应 Pulse 详情卡')

  /* 切换至晴空云朵与黑白芝麻配色：应同步切换强调色与伴侣标记 */
  const cloudBtn = doc.querySelector('button[data-mochi-variant-opt="cloud"]')
  const sesameBtn = doc.querySelector('button[data-mochi-variant-opt="sesame"]')
  const candyBtn = doc.querySelector('button[data-mochi-variant-opt="candy"]')
  assert.ok(cloudBtn, '设置分节应渲染晴空云朵选项')
  assert.ok(sesameBtn, '设置分节应渲染黑白芝麻选项')
  assert.ok(candyBtn, '设置分节应渲染液态玻璃糖选项')
  assert.equal(doc.querySelectorAll('button[data-mochi-variant-opt]').length, 4, '应渲染白桃奶冻、晴空云朵、黑白芝麻与液态玻璃糖四组配色')
  assert.equal(doc.querySelectorAll('#mochi-chrome .mochi-glow').length, 0, '背景应合并为单节点静态多径向渐变以消除 60fps 全屏 blur 重绘')
  cloudBtn.click()
  assert.equal(win.__tinyMochi.getSettings().variant, 'cloud')
  assert.equal(win.__tinyMochi.getSettings().accent, '#318eff')
  assert.equal(body.getAttribute('data-mochi-variant'), 'cloud')
  assert.equal(doc.querySelector('.mochi-companion').getAttribute('data-mochi-comp-var'), 'cloud')
  assert.equal(sentPayloads.at(-1).variant, 'cloud')

  sesameBtn.click()
  assert.equal(win.__tinyMochi.getSettings().variant, 'sesame')
  assert.equal(win.__tinyMochi.getSettings().accent, '#222226')
  assert.equal(body.getAttribute('data-mochi-variant'), 'sesame')
  assert.equal(doc.querySelector('.mochi-companion').getAttribute('data-mochi-comp-var'), 'sesame')
  assert.equal(sentPayloads.at(-1).variant, 'sesame')

  candyBtn.click()
  assert.equal(win.__tinyMochi.getSettings().variant, 'candy')
  assert.equal(win.__tinyMochi.getSettings().accent, '#7364ff')
  assert.equal(body.getAttribute('data-mochi-variant'), 'candy')
  assert.equal(doc.querySelector('.mochi-companion').getAttribute('data-mochi-comp-var'), 'candy')
  assert.equal(sentPayloads.at(-1).variant, 'candy')

  /* 彻底卸载无残留 */
  win.__tinyMochi.stop()
  assert.equal(body.hasAttribute('data-mochi'), false)
  assert.equal(pulseHost.hasAttribute('data-mochi-pulse-docked'), false)
  assert.equal(pulseHost.shadowRoot.getElementById('mochi-pulse-skin'), null)
  assert.equal(doc.getElementById('mochi-chrome'), null)
  assert.equal(doc.getElementById('mochi-agy-settings-sec'), null)
  assert.equal(head.children.length, 0)
})

test('对话流多介质胶囊分类与 <button class="bg-card"> 包裹的 Artifact 交付卡结构整形及无损卸载', () => {
  const { win, doc } = makeMockWindow({ isHost: true, dark: false })
  const cv = doc.createNode('section')
  cv.setAttribute('data-testid', 'conversation-view')
  const prose = doc.createNode('div')
  prose.setAttribute('data-testid', 'planner-response-text')

  const p = doc.createNode('p')
  const pVideo = doc.createNode('a')
  pVideo.className = 'inline-pill'
  pVideo.setAttribute('href', 'file:///out/preview.mp4')
  pVideo.textContent = 'preview.mp4'
  p.appendChild(pVideo)
  prose.appendChild(p)

  const artCard = doc.createNode('div')
  artCard.setAttribute('data-testid', 'bubble-artifact-card')
  const btnWrap = doc.createNode('button')
  btnWrap.className = 'w-full bg-card text-center'
  const titlePill = doc.createNode('span')
  titlePill.className = 'inline-pill'
  titlePill.textContent = 'Tiny Mochi 双配色规范'
  const sumDiv = doc.createNode('div')
  sumDiv.textContent = '白桃奶冻与晴空云朵双配色毛玻璃层级验收单。'
  btnWrap.appendChild(titlePill)
  btnWrap.appendChild(sumDiv)
  artCard.appendChild(btnWrap)
  prose.appendChild(artCard)
  cv.appendChild(prose)
  doc.querySelector('.agy-shell').appendChild(cv)

  const inst = clientMod.createTinyMochi(win, {})
  inst.boot()

  assert.equal(pVideo.getAttribute('data-mochi-kind'), 'media')
  assert.equal(artCard.getAttribute('data-mochi-artifact-box'), '1')
  assert.equal(btnWrap.getAttribute('data-mochi-artifact-sheet'), '1', 'button.bg-card 应识别为纵向画芯栈而非横排 head')
  assert.equal(titlePill.getAttribute('data-mochi-artifact-title'), '1')
  assert.equal(sumDiv.getAttribute('data-mochi-artifact-body'), '1')
  assert.ok(artCard.querySelector('.mochi-art-eyebrow'))
  assert.ok(artCard.querySelector('.mochi-art-frame'))

  inst.stop()
  assert.equal(pVideo.hasAttribute('data-mochi-kind'), false)
  assert.equal(artCard.hasAttribute('data-mochi-artifact-box'), false)
  assert.equal(btnWrap.hasAttribute('data-mochi-artifact-sheet'), false)
  assert.equal(artCard.querySelector('.mochi-art-eyebrow'), null)
  assert.equal(artCard.querySelector('.mochi-art-frame'), null)
})

test('二阶物理弹簧（悬停 Q 弹浮起 + 按压微扁蓄力 + 松手过冲回弹至悬停态）与鼠标跟随流光无损清理', () => {
  const { win, doc } = makeMockWindow({ isHost: true, dark: false })
  const composer = doc.createNode('div')
  composer.className = 'surface-composer-card'
  composer.getBoundingClientRect = () => ({ left: 100, top: 200, right: 700, bottom: 320, width: 600, height: 120 })
  const sendBtn = doc.createNode('button')
  sendBtn.setAttribute('data-testid', 'send-button')
  composer.appendChild(sendBtn)
  doc.querySelector('.agy-home').appendChild(composer)

  const inst = clientMod.createTinyMochi(win, { variant: 'candy', accent: '#7364ff', forceEnable: true })
  inst.boot()
  win.setManualRaf(true)

  /* 1. 悬停触发二阶弹簧放大浮起，且绝不污染父级 .surface-composer-card 的 transform */
  doc.dispatchEvent({ type: 'pointerover', target: sendBtn })
  win.flushRaf(6)
  const hoverTf = sendBtn.style.getPropertyValue('transform')
  assert.ok(hoverTf.includes('scale(') && hoverTf.includes('translate3d('), '悬停按钮应产生二阶弹簧位移与缩放')
  assert.equal(composer.style.getPropertyValue('transform'), '', '严禁在 .surface-composer-card 本体上写入 transform')

  /* 2. 常规按钮按压保持 y === 0 零垂直位移 + 中心对称微缩（彻底避免按钮下沉逃出指针热区导致边缘点击失效） */
  doc.dispatchEvent({ type: 'pointerdown', target: sendBtn })
  win.flushRaf(5)
  const pressTf = sendBtn.style.getPropertyValue('transform')
  const pressMatch = /translate3d\(0,([-\d.]+)px,0\) scale\(([-\d.]+),([-\d.]+)\)/.exec(pressTf)
  assert.ok(pressMatch, `应输出规范弹簧矩阵: ${pressTf}`)
  assert.equal(Number(pressMatch[1]), 0, '常规按钮按压时 y 偏移必须为 0 以保护边缘点击命中')
  assert.ok(Number(pressMatch[2]) < 1 && Number(pressMatch[3]) < 1, `常规按钮按压应中心对称微缩: ${pressTf}`)

  /* 3. 松手后产生过冲回弹（峰值 sy 超过悬停目标 1.025），稳定后保持在悬停态而非死板归 1 */
  win.dispatchEvent({ type: 'pointerup' })
  let maxSy = 0
  for (let f = 0; f < 90; f++) {
    win.flushRaf(1)
    const m = /scale\(([-\d.]+),([-\d.]+)\)/.exec(sendBtn.style.getPropertyValue('transform'))
    if (m) maxSy = Math.max(maxSy, Number(m[2]))
  }
  assert.ok(maxSy > 1.033, `松手应产生明显的 Q 弹过冲峰值，实测峰值 sy=${maxSy}`)
  const settledHoverMatch = /scale\(([-\d.]+),([-\d.]+)\)/.exec(sendBtn.style.getPropertyValue('transform'))
  assert.ok(settledHoverMatch && Math.abs(Number(settledHoverMatch[1]) - 1.025) < 0.003, '指针仍在元素上时应稳定落回悬停浮起态')

  /* 4. 移出元素后回弹归位并自动移除行内 transform */
  doc.dispatchEvent({ type: 'pointerout', target: sendBtn, relatedTarget: composer })
  win.flushRaf(120)
  assert.equal(sendBtn.style.getPropertyValue('transform'), '', '移出并稳定后应清除内联 transform')

  /* 5. 鼠标移动在 candy 配色下写入流光坐标 --mochi-mx / --mochi-my；切到非 candy 配色时立即解绑 pointermove 并清理流光变量 */
  doc.dispatchEvent({ type: 'pointermove', target: sendBtn, clientX: 280, clientY: 245 })
  win.flushRaf(2)
  assert.equal(composer.style.getPropertyValue('--mochi-mx'), '180px')
  assert.equal(composer.style.getPropertyValue('--mochi-my'), '45px')

  inst.updateSettings({ variant: 'cloud' })
  assert.equal(composer.style.getPropertyValue('--mochi-mx'), '', '切离 candy 后应立即清除流光变量')
  doc.dispatchEvent({ type: 'pointermove', target: sendBtn, clientX: 310, clientY: 260 })
  win.flushRaf(2)
  assert.equal(composer.style.getPropertyValue('--mochi-mx'), '', '非 candy 配色不应响应全局 pointermove 流光计算')

  inst.updateSettings({ variant: 'candy' })
  doc.dispatchEvent({ type: 'pointermove', target: sendBtn, clientX: 260, clientY: 240 })
  win.flushRaf(2)
  assert.equal(composer.style.getPropertyValue('--mochi-mx'), '160px')

  inst.stop()
  assert.equal(composer.style.getPropertyValue('--mochi-mx'), '', '卸载后必须清除流光坐标变量')
  assert.equal(composer.style.getPropertyValue('--mochi-my'), '', '卸载后必须清除流光坐标变量')
})

test('非 Antigravity 页面绝不误注入', () => {
  const { win, doc, body } = makeMockWindow({ isHost: false })
  const inst = clientMod.createTinyMochi(win, {})
  inst.boot()
  assert.equal(body.hasAttribute('data-mochi'), false)
  assert.equal(doc.getElementById('mochi-chrome'), null)
  inst.stop()
})
