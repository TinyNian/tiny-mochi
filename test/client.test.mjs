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
    if (sel.startsWith(':scope > ')) return matchesSimple(node, sel.slice(9))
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
        let cur = this
        while (cur) {
          if (matchesSimple(cur, sel)) return cur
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
  const win = {
    document: doc,
    innerHeight: 900,
    innerWidth: 1440,
    KeyboardEvent: class { constructor(type, init = {}) { this.type = type; this.key = init.key || ''; this.bubbles = Boolean(init.bubbles) } },
    PointerEvent: class { constructor(type, init = {}) { this.type = type; this.bubbles = Boolean(init.bubbles) } },
    navigator: { platform, userAgent: 'Mozilla/5.0 (Macintosh) Electron/35.0.0 Antigravity/2.36.0' },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    MutationObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ matches: dark, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: fn => { fn(); return 1 },
    cancelAnimationFrame() {},
    setInterval: () => 42,
    clearInterval() {},
    addEventListener() {},
    removeEventListener() {},
    __tinyMochiSetting: payload => sentPayloads.push(JSON.parse(payload))
  }
  win.window = win
  return { win, doc, head, body, html, sentPayloads }
}

test('源码纪律：0 innerHTML、三配色 CSS 与 Pulse Shadow CSS 花括号严格配平', () => {
  const codeOnly = clientSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.equal(/\b(innerHTML|outerHTML|insertAdjacentHTML)\b/.test(codeOnly), false, '运行期代码严禁使用 innerHTML')

  const accentMap = { peach: '#ff7e6b', cloud: '#318eff', sesame: '#222226' }
  for (const variant of ['peach', 'cloud', 'sesame']) {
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

test('三配色切换（白桃奶冻 ↔ 晴空云朵 ↔ 黑白芝麻）、Pulse 停靠预警与外观页双主题实时互切保留设置块', () => {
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
  assert.ok(cloudBtn, '设置分节应渲染晴空云朵选项')
  assert.ok(sesameBtn, '设置分节应渲染黑白芝麻选项')
  assert.equal(doc.querySelectorAll('button[data-mochi-variant-opt]').length, 3, '应渲染白桃奶冻、晴空云朵与黑白芝麻三组配色')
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

test('非 Antigravity 页面绝不误注入', () => {
  const { win, doc, body } = makeMockWindow({ isHost: false })
  const inst = clientMod.createTinyMochi(win, {})
  inst.boot()
  assert.equal(body.hasAttribute('data-mochi'), false)
  assert.equal(doc.getElementById('mochi-chrome'), null)
  inst.stop()
})
