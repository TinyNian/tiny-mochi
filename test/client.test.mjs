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

    const home = createNode('section')
    home.className = 'agy-home'
    const greeting = createNode('div')
    greeting.setAttribute('data-testid', 'home-greeting')
    const h1 = createNode('h1')
    h1.textContent = 'What is next?'
    greeting.appendChild(h1)
    home.appendChild(greeting)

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

  const doc = {
    documentElement: html,
    head,
    body,
    createElement: createNode,
    createElementNS: (_, t) => createNode(t),
    createTextNode: txt => ({ tagName: '#TEXT', textContent: String(txt), children: [], attrs: {}, classList: { contains: () => false } }),
    getElementById(id) { return queryAll(body, `#${id}`)[0] || queryAll(head, `#${id}`)[0] || null },
    querySelector(sel) { return queryAll(head, sel)[0] || queryAll(body, sel)[0] || null },
    querySelectorAll(sel) { return [...queryAll(head, sel), ...queryAll(body, sel)] },
    addEventListener() {},
    removeEventListener() {}
  }

  const storage = new Map()
  const sentPayloads = []
  const win = {
    document: doc,
    innerHeight: 900,
    innerWidth: 1440,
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

test('源码纪律：0 innerHTML 与 CSS 括号严格配平', () => {
  const codeOnly = clientSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.equal(/\b(innerHTML|outerHTML|insertAdjacentHTML)\b/.test(codeOnly), false, '运行期代码严禁使用 innerHTML')

  for (const variant of ['peach', 'cloud', 'matcha', 'candy']) {
    for (const frost of ['soft', 'medium', 'deep']) {
      const css = clientMod.buildCssText({ enabled: true, variant, frost, accent: '#ff8a7a' })
      let braces = 0
      for (const ch of css) {
        if (ch === '{') braces++
        else if (ch === '}') {
          braces--
          assert.ok(braces >= 0, `CSS 花括号提前闭合 (${variant}/${frost})`)
        }
      }
      assert.equal(braces, 0, `CSS 花括号必须配平 (${variant}/${frost})`)
    }

    for (const isDark of [false, true]) {
      const pCss = clientMod.buildPulseShadowCss({ enabled: true, variant, accent: '#ff8a7a' }, isDark)
      let pBraces = 0
      for (const ch of pCss) {
        if (ch === '{') pBraces++
        else if (ch === '}') {
          pBraces--
          assert.ok(pBraces >= 0, `Pulse Shadow CSS 花括号提前闭合 (${variant}/${isDark})`)
        }
      }
      assert.equal(pBraces, 0)
    }
  }
})

test('Antigravity 工作台挂载、设置交互、无损卸载还原与互斥 __agyHarnessOs.stop() 清场', () => {
  const { win, doc, head, body, html, sentPayloads } = makeMockWindow({ isHost: true, dark: false })
  let peerStopped = 0
  win.__agyHarnessOs = {
    stop: () => { peerStopped++ }
  }

  /* 通过 vm 执行完整 client.js 自举 IIFE，验证自动清场 window.__agyHarnessOs 并挂载 window.__tinyMochi */
  const ctx = vm.createContext(win)
  vm.runInContext(clientSrc, ctx)

  assert.equal(peerStopped, 1, '启动 tiny-mochi 时必须先调用 window.__agyHarnessOs.stop() 清场')
  assert.equal(win.__agyHarnessOs, undefined, '清场后应删除 window.__agyHarnessOs 引用')
  assert.ok(win.__tinyMochi, '应挂载 window.__tinyMochi 实例')

  assert.equal(body.hasAttribute('data-mochi'), true)
  assert.equal(body.getAttribute('data-mochi-variant'), 'peach')
  assert.equal(body.getAttribute('data-mochi-theme'), 'light')
  assert.equal(html.getAttribute('data-mochi-platform'), 'darwin')

  const chrome = doc.getElementById('mochi-chrome')
  assert.ok(chrome && body.firstChild === chrome, '#mochi-chrome 必须置于 body.firstChild')
  assert.ok(doc.querySelector('.mochi-brand-flow'))
  assert.ok(doc.querySelector('.mochi-sys'))
  assert.ok(doc.querySelector('.mochi-companion'))
  assert.ok(doc.getElementById('mochi-agy-settings-sec'))

  const candyBtn = doc.querySelector('button[data-mochi-variant-opt="candy"]')
  candyBtn.click()
  assert.equal(win.__tinyMochi.getSettings().variant, 'candy')
  assert.equal(body.getAttribute('data-mochi-variant'), 'candy')
  assert.equal(sentPayloads.at(-1).variant, 'candy')

  win.__tinyMochi.stop()
  assert.equal(body.hasAttribute('data-mochi'), false)
  assert.equal(html.hasAttribute('data-mochi-root'), false)
  assert.equal(doc.getElementById('mochi-chrome'), null)
  assert.equal(doc.getElementById('mochi-agy-settings-sec'), null)
  assert.equal(head.children.length, 0)
})

test('非 Antigravity 页面绝不误注入', () => {
  const { win, doc, body } = makeMockWindow({ isHost: false })
  const inst = clientMod.createTinyMochi(win, {})
  inst.boot()
  assert.equal(body.hasAttribute('data-mochi'), false)
  assert.equal(doc.getElementById('mochi-chrome'), null)
  inst.stop()
})
