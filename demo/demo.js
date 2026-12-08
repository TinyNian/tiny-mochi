/* tiny-mochi 选型试玩台脚本：真物理阻尼弹簧引擎 + 四套主题切换 + 四格同框对比 */
(function () {
  'use strict'

  const SVGNS = 'http://www.w3.org/2000/svg'

  const VARIANTS = {
    peach: {
      id: 'peach',
      name: '01 · 白桃奶冻',
      subtitle: '暖调手账 × 果冻软弹',
      accent: '#ff7e6b',
      stiffness: 300,
      damping: 14,
      mass: 1.05,
      blur: '28px',
      sat: '168%',
      heroTitle: '今天想一起做点什么呢？',
      heroSub: '白桃奶冻氛围 · 软弹柔和的暖调陪伴感',
      quips: ['噗叽~ 好软！', '今天也很棒哦', '暖呼呼的~', '再捏一下试试！'],
      artBadge: 'HANDMADE FOLIO',
      artTitle: 'Tiny Mochi · 交互原型对比清单',
      artDesc: '外包一层奶油奶冻软垫，右上附暖意标签，整体保持柔和饱满的圆角呼吸。',
      artFoot: '刚刚交付 · 点击预览详情'
    },
    cloud: {
      id: 'cloud',
      name: '02 · 晴空云朵',
      subtitle: 'Apple 原生空气感 × 轻快气垫',
      accent: '#318eff',
      stiffness: 460,
      damping: 24,
      mass: 0.9,
      blur: '36px',
      sat: '192%',
      heroTitle: '清晰轻盈，随时开始',
      heroSub: '晴空云朵氛围 · macOS 原生 Sequoia 通透磨砂',
      quips: ['咻~ 轻飘飘', '准备就绪！', '空气感满满', '干脆利落！'],
      artBadge: 'QUICK LOOK',
      artTitle: 'Tiny Mochi · 原生毛玻璃规范卡',
      artDesc: '高透亮苹果风格毛玻璃与清晰发丝高光描边，信息密度清爽、耐看护眼。',
      artFoot: 'Quick Look · 按空格或点击预览'
    },
    matcha: {
      id: 'matcha',
      name: '03 · 抹茶奶盖',
      subtitle: '日杂咖啡馆 × 厚实大福',
      accent: '#5f9663',
      stiffness: 240,
      damping: 18,
      mass: 1.35,
      blur: '22px',
      sat: '128%',
      heroTitle: '慢慢来，像泡一杯手冲抹茶',
      heroSub: '抹茶奶盖氛围 · 低饱和护眼纸感磨砂',
      quips: ['糯叽叽~', '微苦回甘', '稳稳接住你', '茶温刚好~'],
      artBadge: 'STUDIO CARD',
      artTitle: 'Tiny Mochi · 抹茶奶盖档案卡片',
      artDesc: '顶部为厚实乳白奶盖眉栏，下方承接低饱和燕麦磨砂正文，久看不刺眼。',
      artFoot: '手冲工坊 · 点击展开'
    },
    candy: {
      id: 'candy',
      name: '04 · 液态玻璃糖',
      subtitle: 'Liquid Glass × 水晶果糖',
      accent: '#7364ff',
      stiffness: 390,
      damping: 13,
      mass: 0.95,
      blur: '20px',
      sat: '215%',
      heroTitle: '光影流转，灵动上线',
      heroSub: '液态玻璃糖氛围 · 高折射棱镜边框与指针反光',
      quips: ['bling~ ✨', '高光流转！', 'Q 弹水晶！', '划过输入框看看反光'],
      artBadge: 'LIQUID PRISM',
      artTitle: 'Tiny Mochi · 液态折射展示盒',
      artDesc: '双层镜面折射边缘配合鼠标轨迹高光，轻盈通透，按下去像捏一块水晶糖。',
      artFoot: '高光折射 · 点击弹出试看'
    }
  }

  const PULSE_CARDS = {
    speed: { title: '生成速率 (Speed)', val: '84.2 tok/s', pct: 78, desc: '当前模型吞吐稳定流畅，首字延迟 0.34s。' },
    cache: { title: '缓存命中 (Cache)', val: '156K · 92%', pct: 92, desc: 'Prompt 前缀命中率极高，响应成本已显著降低。' },
    quota: { title: '5h 配额余量 (Quota)', val: '76%', pct: 76, desc: '距离下次重置还有 3h 18m，消耗速度平稳。' },
    context: { title: '上下文窗口 (Context)', val: '38%', pct: 38, desc: '当前会话占 38% 窗口容量，长文记忆依然宽裕。' }
  }

  let state = {
    variant: 'peach',
    theme: 'light',
    view: 'home',
    compare: false,
    aux: false,
    snow: true,
    labOpen: false,
    reduceMotion: false,
    simRunning: false,
    activePulse: null,
    stiffnessScale: 1
  }

  function el(tag, attrs, children) {
    const n = document.createElement(tag)
    if (attrs) {
      for (const k in attrs) {
        if (k === 'className') n.className = attrs[k]
        else if (k === 'textContent') n.textContent = attrs[k]
        else if (k.startsWith('on') && typeof attrs[k] === 'function') {
          n.addEventListener(k.slice(2).toLowerCase(), attrs[k])
        } else if (attrs[k] !== undefined && attrs[k] !== null) {
          n.setAttribute(k, String(attrs[k]))
        }
      }
    }
    if (children) {
      for (const c of children) {
        if (c === null || c === undefined) continue
        n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c)
      }
    }
    return n
  }

  function svgEl(tag, attrs, children) {
    const n = document.createElementNS(SVGNS, tag)
    if (attrs) {
      for (const k in attrs) n.setAttribute(k, String(attrs[k]))
    }
    if (children) {
      for (const c of children) n.appendChild(c)
    }
    return n
  }

  /* ── 1. 专属四套麻糬伴侣 SVG 构造（0 innerHTML） ─────────────────── */
  function createCompanionSvg(variantId, size = 94) {
    const uid = variantId + '-' + Math.random().toString(36).slice(2, 6)
    const svg = svgEl('svg', { width: size, height: size, viewBox: '0 0 110 100', 'aria-hidden': 'true' })
    const defs = svgEl('defs')

    if (variantId === 'peach') {
      const grad = svgEl('radialGradient', { id: 'g-' + uid, cx: '0.42', cy: '0.32', r: '0.68' }, [
        svgEl('stop', { offset: '0', 'stop-color': '#ffffff' }),
        svgEl('stop', { offset: '0.72', 'stop-color': '#fff3ec' }),
        svgEl('stop', { offset: '1', 'stop-color': '#ffd2c3' })
      ])
      defs.appendChild(grad)
      svg.appendChild(defs)
      svg.appendChild(svgEl('ellipse', { cx: '55', cy: '86', rx: '34', ry: '6', fill: '#ff8a7a', opacity: '0.22' }))
      svg.appendChild(svgEl('path', {
        d: 'M19 63 C19 36 35 23 55 23 C75 23 91 36 91 63 C91 79 77 85 55 85 C33 85 19 79 19 63 Z',
        fill: 'url(#g-' + uid + ')',
        stroke: '#ffffff',
        'stroke-width': '2'
      }))
      svg.appendChild(svgEl('path', { d: 'M34 36 C42 29 52 27 63 29', stroke: '#ffffff', 'stroke-width': '3.5', 'stroke-linecap': 'round', opacity: '0.9', fill: 'none' }))
      svg.appendChild(svgEl('path', { d: 'M65 24 C67 14 77 12 80 18 C75 23 70 25 65 24 Z', fill: '#79c994' }))
      svg.appendChild(svgEl('circle', { cx: '43', cy: '56', r: '3.2', fill: '#47302b' }))
      svg.appendChild(svgEl('circle', { cx: '67', cy: '56', r: '3.2', fill: '#47302b' }))
      svg.appendChild(svgEl('circle', { cx: '41.8', cy: '54.7', r: '1.1', fill: '#ffffff' }))
      svg.appendChild(svgEl('circle', { cx: '65.8', cy: '54.7', r: '1.1', fill: '#ffffff' }))
      svg.appendChild(svgEl('ellipse', { cx: '35', cy: '63', rx: '5.5', ry: '3', fill: '#ff8775', opacity: '0.45' }))
      svg.appendChild(svgEl('ellipse', { cx: '75', cy: '63', rx: '5.5', ry: '3', fill: '#ff8775', opacity: '0.45' }))
      svg.appendChild(svgEl('path', { d: 'M51 60 Q55 64 59 60', stroke: '#47302b', 'stroke-width': '2.2', 'stroke-linecap': 'round', fill: 'none' }))
    } else if (variantId === 'cloud') {
      const grad = svgEl('linearGradient', { id: 'g-' + uid, x1: '0', y1: '0', x2: '0', y2: '1' }, [
        svgEl('stop', { offset: '0', 'stop-color': '#ffffff' }),
        svgEl('stop', { offset: '1', 'stop-color': '#dceeff' })
      ])
      defs.appendChild(grad)
      svg.appendChild(defs)
      svg.appendChild(svgEl('circle', { cx: '55', cy: '54', r: '39', fill: 'none', stroke: '#318eff', 'stroke-opacity': '0.18', 'stroke-width': '2', 'stroke-dasharray': '5 6' }))
      svg.appendChild(svgEl('path', {
        d: 'M24 64 C16 64 14 52 22 47 C22 33 36 25 50 29 C58 21 75 24 79 38 C89 40 93 54 85 63 C81 69 72 72 55 72 C38 72 28 70 24 64 Z',
        fill: 'url(#g-' + uid + ')',
        stroke: '#ffffff',
        'stroke-width': '2'
      }))
      svg.appendChild(svgEl('circle', { cx: '45', cy: '52', r: '2.9', fill: '#1e304a' }))
      svg.appendChild(svgEl('circle', { cx: '65', cy: '52', r: '2.9', fill: '#1e304a' }))
      svg.appendChild(svgEl('ellipse', { cx: '38', cy: '58', rx: '4.5', ry: '2.4', fill: '#7cc2ff', opacity: '0.45' }))
      svg.appendChild(svgEl('ellipse', { cx: '72', cy: '58', rx: '4.5', ry: '2.4', fill: '#7cc2ff', opacity: '0.45' }))
      svg.appendChild(svgEl('path', { d: 'M51 55 Q55 59 59 55', stroke: '#1e304a', 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' }))
    } else if (variantId === 'matcha') {
      const grad = svgEl('radialGradient', { id: 'g-' + uid, cx: '0.45', cy: '0.35', r: '0.68' }, [
        svgEl('stop', { offset: '0', 'stop-color': '#cfe6cc' }),
        svgEl('stop', { offset: '1', 'stop-color': '#7ab07d' })
      ])
      defs.appendChild(grad)
      svg.appendChild(defs)
      svg.appendChild(svgEl('ellipse', { cx: '55', cy: '86', rx: '32', ry: '5.5', fill: '#4e634c', opacity: '0.2' }))
      svg.appendChild(svgEl('path', {
        d: 'M21 63 C21 38 35 27 55 27 C75 27 89 38 89 63 C89 77 77 84 55 84 C33 84 21 77 21 63 Z',
        fill: 'url(#g-' + uid + ')',
        stroke: '#f8f6ee',
        'stroke-width': '2'
      }))
      /* 奶盖帽 */
      svg.appendChild(svgEl('path', {
        d: 'M27 42 C32 28 45 24 55 24 C65 24 78 28 83 42 C77 46 71 42 65 45 C59 48 53 43 46 46 C39 49 32 45 27 42 Z',
        fill: '#fffdf7'
      }))
      svg.appendChild(svgEl('circle', { cx: '45', cy: '59', r: '2.9', fill: '#2a3326' }))
      svg.appendChild(svgEl('circle', { cx: '65', cy: '59', r: '2.9', fill: '#2a3326' }))
      svg.appendChild(svgEl('ellipse', { cx: '38', cy: '65', rx: '4.5', ry: '2.5', fill: '#d48d68', opacity: '0.38' }))
      svg.appendChild(svgEl('ellipse', { cx: '72', cy: '65', rx: '4.5', ry: '2.5', fill: '#d48d68', opacity: '0.38' }))
      svg.appendChild(svgEl('path', { d: 'M51 62 Q55 65 59 62', stroke: '#2a3326', 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' }))
    } else {
      const grad = svgEl('radialGradient', { id: 'g-' + uid, cx: '0.36', cy: '0.28', r: '0.72' }, [
        svgEl('stop', { offset: '0', 'stop-color': '#ffffff', 'stop-opacity': '0.96' }),
        svgEl('stop', { offset: '0.52', 'stop-color': '#dcd6ff', 'stop-opacity': '0.62' }),
        svgEl('stop', { offset: '1', 'stop-color': '#86d6ff', 'stop-opacity': '0.78' })
      ])
      defs.appendChild(grad)
      svg.appendChild(defs)
      svg.appendChild(svgEl('ellipse', { cx: '55', cy: '86', rx: '31', ry: '6', fill: '#7364ff', opacity: '0.24' }))
      svg.appendChild(svgEl('path', {
        d: 'M20 62 C20 35 35 22 55 22 C75 22 90 35 90 62 C90 79 76 85 55 85 C34 85 20 79 20 62 Z',
        fill: 'url(#g-' + uid + ')',
        stroke: '#ffffff',
        'stroke-width': '2.4'
      }))
      svg.appendChild(svgEl('path', { d: 'M32 38 C39 29 51 26 65 28', stroke: '#ffffff', 'stroke-width': '4', 'stroke-linecap': 'round', fill: 'none', opacity: '0.95' }))
      svg.appendChild(svgEl('circle', { cx: '73', cy: '36', r: '2.6', fill: '#ffffff', opacity: '0.9' }))
      svg.appendChild(svgEl('circle', { cx: '44', cy: '56', r: '3.2', fill: '#221c42' }))
      svg.appendChild(svgEl('circle', { cx: '66', cy: '56', r: '3.2', fill: '#221c42' }))
      svg.appendChild(svgEl('circle', { cx: '42.6', cy: '54.5', r: '1.2', fill: '#ffffff' }))
      svg.appendChild(svgEl('circle', { cx: '64.6', cy: '54.5', r: '1.2', fill: '#ffffff' }))
      svg.appendChild(svgEl('path', { d: 'M51 59 Q55 63 59 59', stroke: '#221c42', 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' }))
    }

    return svg
  }

  /* ── 2. 真物理阻尼弹簧管理器（支持压扁蓄力与过冲回弹） ─────────────── */
  const activeSprings = new Set()
  let rafId = 0

  function getSpringParams() {
    const v = VARIANTS[state.variant] || VARIANTS.peach
    return {
      stiffness: Math.round(v.stiffness * state.stiffnessScale),
      damping: v.damping,
      mass: v.mass
    }
  }

  function stepSprings() {
    rafId = 0
    const dt = 1 / 60
    const { stiffness, damping, mass } = getSpringParams()

    for (const sp of Array.from(activeSprings)) {
      if (!sp.el.isConnected) {
        activeSprings.delete(sp)
        continue
      }
      if (state.reduceMotion) {
        sp.sx = sp.tx; sp.sy = sp.ty; sp.y = sp.tyPos
        sp.vx = 0; sp.vy = 0; sp.vPos = 0
      } else {
        const ax = (stiffness * (sp.tx - sp.sx) - damping * sp.vx) / mass
        const ay = (stiffness * (sp.ty - sp.sy) - damping * sp.vy) / mass
        const ap = (stiffness * (sp.tyPos - sp.y) - damping * sp.vPos) / mass
        sp.vx += ax * dt
        sp.vy += ay * dt
        sp.vPos += ap * dt
        sp.sx += sp.vx * dt
        sp.sy += sp.vy * dt
        sp.y += sp.vPos * dt
      }

      sp.el.style.transform = `translate3d(0, ${sp.y.toFixed(2)}px, 0) scale(${sp.sx.toFixed(4)}, ${sp.sy.toFixed(4)})`

      const settled =
        Math.abs(sp.tx - sp.sx) < 0.0008 &&
        Math.abs(sp.ty - sp.sy) < 0.0008 &&
        Math.abs(sp.tyPos - sp.y) < 0.04 &&
        Math.abs(sp.vx) < 0.005 &&
        Math.abs(sp.vy) < 0.005 &&
        Math.abs(sp.vPos) < 0.05

      if (settled) {
        if (sp.tx === 1 && sp.ty === 1 && sp.tyPos === 0) {
          sp.el.style.transform = ''
        }
        activeSprings.delete(sp)
      }
    }

    if (activeSprings.size > 0) {
      rafId = requestAnimationFrame(stepSprings)
    }
  }

  function ensureSpringLoop() {
    if (!rafId) rafId = requestAnimationFrame(stepSprings)
  }

  function bindSpring(node, opts = {}) {
    if (!node || node._mochiSpringBound) return
    node._mochiSpringBound = true
    const squashX = opts.squashX || 1.042
    const squashY = opts.squashY || 0.925
    const hoverScale = opts.hoverScale || 1.022
    const hoverY = opts.hoverY ?? -1.5

    const sp = {
      el: node,
      sx: 1, sy: 1, y: 0,
      vx: 0, vy: 0, vPos: 0,
      tx: 1, ty: 1, tyPos: 0
    }
    node._sp = sp

    node.addEventListener('pointerenter', () => {
      sp.tx = hoverScale
      sp.ty = hoverScale
      sp.tyPos = hoverY
      activeSprings.add(sp)
      ensureSpringLoop()
    })

    node.addEventListener('pointerleave', () => {
      sp.tx = 1
      sp.ty = 1
      sp.tyPos = 0
      activeSprings.add(sp)
      ensureSpringLoop()
    })

    node.addEventListener('pointerdown', () => {
      sp.tx = squashX
      sp.ty = squashY
      sp.tyPos = 2.5
      activeSprings.add(sp)
      ensureSpringLoop()
    })

    const release = () => {
      /* 松手瞬间给一个微小的拉伸反弹初速度，营造真 Q 弹感 */
      sp.tx = 1
      sp.ty = 1
      sp.tyPos = 0
      sp.vy += opts.popImpulse || 1.35
      sp.vx -= (opts.popImpulse || 1.35) * 0.45
      activeSprings.add(sp)
      ensureSpringLoop()
    }
    node.addEventListener('pointerup', release)
    node.addEventListener('pointercancel', release)
  }

  function bindAllSprings(root = document) {
    root.querySelectorAll('[data-spring]').forEach(node => {
      const mode = node.getAttribute('data-spring')
      if (mode === 'mochi') {
        bindSpring(node, { squashX: 1.24, squashY: 0.78, hoverScale: 1.07, hoverY: -4, popImpulse: 2.8 })
      } else if (mode === 'card') {
        bindSpring(node, { squashX: 1.024, squashY: 0.968, hoverScale: 1.012, hoverY: -2, popImpulse: 0.9 })
      } else {
        bindSpring(node, { squashX: 1.055, squashY: 0.915, hoverScale: 1.03, hoverY: -1.5, popImpulse: 1.45 })
      }
    })
  }

  /* ── 3. 物理玩具拖拽区（弹簧实验室） ────────────────────────────── */
  function initSquishToy() {
    const toy = document.getElementById('squish-toy')
    const statPos = document.getElementById('lab-pos')
    if (!toy) return
    let dragging = false
    let startX = 0
    let startY = 0
    let x = 0, y = 0, vx = 0, vy = 0, tx = 0, ty = 0
    let toyRaf = 0

    function tickToy() {
      toyRaf = 0
      const { stiffness, damping, mass } = getSpringParams()
      const dt = 1 / 60
      if (!dragging) {
        const ax = (stiffness * (tx - x) - damping * vx) / mass
        const ay = (stiffness * (ty - y) - damping * vy) / mass
        vx += ax * dt
        vy += ay * dt
        x += vx * dt
        y += vy * dt
      }
      const stretch = Math.min(0.24, Math.hypot(x, y) / 140)
      const sx = dragging ? 1 + stretch : 1 - Math.abs(vy) * 0.0005 + Math.abs(vx) * 0.0005
      const sy = dragging ? 1 - stretch * 0.7 : 1 + Math.abs(vy) * 0.0005 - Math.abs(vx) * 0.0004
      toy.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`
      if (statPos) statPos.textContent = `${Math.round(x)}, ${Math.round(y)}`

      if (dragging || Math.abs(x) > 0.2 || Math.abs(y) > 0.2 || Math.abs(vx) > 0.4 || Math.abs(vy) > 0.4) {
        toyRaf = requestAnimationFrame(tickToy)
      } else {
        x = 0; y = 0; vx = 0; vy = 0
        toy.style.transform = ''
        if (statPos) statPos.textContent = '0, 0'
      }
    }

    toy.addEventListener('pointerdown', (e) => {
      dragging = true
      startX = e.clientX - x
      startY = e.clientY - y
      toy.setPointerCapture(e.pointerId)
      if (!toyRaf) toyRaf = requestAnimationFrame(tickToy)
    })
    toy.addEventListener('pointermove', (e) => {
      if (!dragging) return
      x = Math.max(-85, Math.min(85, e.clientX - startX))
      y = Math.max(-28, Math.min(28, e.clientY - startY))
    })
    const stopDrag = () => {
      if (!dragging) return
      dragging = false
      if (!toyRaf) toyRaf = requestAnimationFrame(tickToy)
    }
    toy.addEventListener('pointerup', stopDrag)
    toy.addEventListener('pointercancel', stopDrag)
  }

  /* ── 4. 界面同步与交互逻辑 ──────────────────────────────────────── */
  function refreshCompanionVisual() {
    const stage = document.getElementById('companion-stage')
    const v = VARIANTS[state.variant]
    if (stage) {
      const oldSvg = stage.querySelector('svg')
      if (oldSvg) oldSvg.remove()
      stage.insertBefore(createCompanionSvg(state.variant, 96), stage.firstChild)
    }
    const titleEl = document.getElementById('hero-title')
    const subEl = document.getElementById('hero-sub')
    const artBadge = document.getElementById('art-badge')
    const artTitle = document.getElementById('art-title')
    const artDesc = document.getElementById('art-desc')
    const artFoot = document.getElementById('art-foot-txt')
    if (titleEl) titleEl.textContent = v.heroTitle
    if (subEl) subEl.textContent = v.heroSub
    if (artBadge) artBadge.textContent = v.artBadge
    if (artTitle) artTitle.textContent = v.artTitle
    if (artDesc) artDesc.textContent = v.artDesc
    if (artFoot) artFoot.textContent = v.artFoot
  }

  function showCompanionQuip() {
    const bubble = document.getElementById('companion-bubble')
    if (!bubble) return
    const list = VARIANTS[state.variant].quips
    bubble.textContent = list[Math.floor(Math.random() * list.length)]
    bubble.classList.add('show')
    clearTimeout(bubble._timer)
    bubble._timer = setTimeout(() => bubble.classList.remove('show'), 1400)
  }

  function renderCompareGrid() {
    const grid = document.getElementById('compare-stage')
    if (!grid) return
    while (grid.firstChild) grid.removeChild(grid.firstChild)

    Object.values(VARIANTS).forEach(v => {
      const miniArt = el('button', {
        type: 'button',
        className: 'artifact-card',
        'data-spring': 'card',
        onclick: () => openQuickLook(v)
      }, [
        el('span', { className: 'candy-sheen' }),
        el('div', { className: 'art-inner' }, [
          el('div', { className: 'art-eyebrow' }, [
            el('span', { className: 'art-badge', textContent: v.artBadge }),
            el('span', { className: 'art-ql-dots' }, [el('i'), el('i'), el('i')])
          ]),
          el('div', { className: 'art-title', textContent: v.artTitle }),
          el('div', { className: 'art-desc', textContent: v.artDesc })
        ])
      ])

      const miniComp = el('div', {
        'data-spring': 'mochi',
        style: 'cursor:pointer;display:grid;place-items:center;',
        title: '点我捏一捏！',
        onclick: () => {
          const sp = miniComp._sp
          if (sp) { sp.vy += 2.6; activeSprings.add(sp); ensureSpringLoop() }
        }
      }, [createCompanionSvg(v.id, 66)])

      const card = el('section', {
        className: 'cmp-card',
        'data-variant': v.id
      }, [
        el('div', { className: 'cmp-bg' }),
        el('div', { className: 'cmp-head' }, [
          el('div', { className: 'cmp-title-wrap' }, [
            el('strong', { textContent: v.name }),
            el('small', { textContent: `${v.subtitle} · 刚度 ${v.stiffness} / 阻尼 ${v.damping}` })
          ]),
          el('button', {
            type: 'button',
            className: 'cmp-try-btn',
            'data-spring': 'btn',
            textContent: '全屏试玩这套 →',
            onclick: () => {
              state.variant = v.id
              state.compare = false
              syncAllUi()
            }
          })
        ]),
        el('div', { className: 'cmp-body' }, [
          el('div', { className: 'cmp-mini-sb' }, [
            miniComp,
            el('div', { className: 'cmp-mini-rows' }, [
              el('div', { className: 'cmp-mini-row', 'data-sel': '1', textContent: '毛玻璃交付卡' }),
              el('div', { className: 'cmp-mini-row', textContent: '弹簧手感标定' })
            ]),
            el('div', { className: 'pulse-row', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' }, [
              el('span', { className: 'pulse-chip', 'data-spring': 'btn', textContent: '84t/s' }),
              el('span', { className: 'pulse-chip', 'data-spring': 'btn', textContent: '76%' })
            ])
          ]),
          el('div', { className: 'cmp-mini-col' }, [
            el('div', { className: 'user-row' }, [
              el('div', { className: 'user-bubble', style: 'font-size:12px;padding:8px 12px', textContent: '试着点一下卡片和下方输入框，感受这组弹簧回弹！' })
            ]),
            miniArt,
            el('div', { className: 'cmp-mini-composer' }, [
              el('span', { textContent: '输入指令，感受毛玻璃层次…' }),
              el('button', {
                type: 'button',
                className: 'send-btn',
                'data-spring': 'btn',
                textContent: '发送 ↑',
                onclick: () => {}
              })
            ])
          ])
        ])
      ])
      grid.appendChild(card)
    })

    bindAllSprings(grid)
  }

  function openQuickLook(variantObj) {
    const v = variantObj || VARIANTS[state.variant]
    const scrim = document.getElementById('quicklook-scrim')
    const title = document.getElementById('ql-title')
    const badge = document.getElementById('ql-badge')
    const body = document.getElementById('ql-body')
    if (!scrim) return
    title.textContent = v.artTitle
    badge.textContent = v.name
    body.textContent = `${v.artDesc} 当前材质参数：blur ${v.blur} / saturate ${v.sat}；物理弹簧：stiffness ${v.stiffness} · damping ${v.damping} · mass ${v.mass}。`
    scrim.hidden = false
  }

  function appendUserAndBotMessage(text) {
    const clean = String(text || '').trim()
    if (!clean) return
    state.view = 'conv'
    syncAllUi()

    const list = document.getElementById('conv-inner')
    const userRow = el('div', { className: 'user-row' }, [
      el('div', { className: 'user-bubble', textContent: clean })
    ])
    userRow.style.transform = 'scale(0.86) translateY(10px)'
    userRow.style.opacity = '0'
    list.appendChild(userRow)
    requestAnimationFrame(() => {
      userRow.style.transition = 'transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 220ms ease'
      userRow.style.transform = 'scale(1) translateY(0)'
      userRow.style.opacity = '1'
    })

    const v = VARIANTS[state.variant]
    setTimeout(() => {
      const reply = el('div', { className: 'prose' }, [
        el('p', { textContent: `已按「${v.name}」响应（stiffness ${v.stiffness} / blur ${v.blur}）：` }),
        el('div', { className: 'pill-row' }, [
          el('span', { className: 'media-pill', 'data-spring': 'btn' }, [
            el('span', { className: 'kind', textContent: 'SKIN' }),
            el('span', { textContent: `${v.id}.tokens.json` })
          ]),
          el('span', { className: 'media-pill', 'data-spring': 'btn' }, [
            el('span', { className: 'kind', textContent: 'SPRING' }),
            el('span', { textContent: `k=${v.stiffness} c=${v.damping}` })
          ])
        ])
      ])
      reply.style.opacity = '0'
      reply.style.transform = 'translateY(8px)'
      list.appendChild(reply)
      bindAllSprings(reply)
      requestAnimationFrame(() => {
        reply.style.transition = 'transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 220ms ease'
        reply.style.opacity = '1'
        reply.style.transform = 'translateY(0)'
      })
      const scroller = document.getElementById('conv-scroll')
      if (scroller) scroller.scrollTop = scroller.scrollHeight
    }, 240)
  }

  function syncAllUi() {
    document.body.setAttribute('data-theme', state.theme)
    const stageRoot = document.getElementById('stage-root')
    if (stageRoot) stageRoot.setAttribute('data-variant', state.variant)

    document.querySelectorAll('[data-pick-variant]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-pick-variant') === state.variant))
    })

    const btnTheme = document.getElementById('btn-theme')
    if (btnTheme) {
      btnTheme.textContent = state.theme === 'dark' ? '深色 Vibrancy' : '浅色 Vibrancy'
      btnTheme.setAttribute('aria-pressed', String(state.theme === 'dark'))
    }

    const btnCompare = document.getElementById('btn-compare')
    if (btnCompare) btnCompare.setAttribute('aria-pressed', String(state.compare))

    const singleStage = document.getElementById('single-stage')
    const compareStage = document.getElementById('compare-stage')
    if (singleStage) singleStage.hidden = state.compare
    if (compareStage) compareStage.hidden = !state.compare
    if (state.compare) renderCompareGrid()

    const winEl = document.getElementById('agy-window')
    if (winEl) winEl.setAttribute('data-aux-open', state.aux ? '1' : '0')

    const homeEl = document.getElementById('view-home')
    const convEl = document.getElementById('view-conv')
    if (homeEl) homeEl.hidden = state.view !== 'home'
    if (convEl) convEl.hidden = state.view !== 'conv'

    const btnHome = document.getElementById('btn-view-home')
    const btnConv = document.getElementById('btn-view-conv')
    if (btnHome) btnHome.setAttribute('data-active', state.view === 'home' ? '1' : '0')
    if (btnConv) btnConv.setAttribute('data-active', state.view === 'conv' ? '1' : '0')

    document.querySelectorAll('.sb-row').forEach((r, idx) => {
      const sel = (state.view === 'home' && idx === 0) || (state.view === 'conv' && idx === 1)
      if (sel) r.setAttribute('data-selected', 'true')
      else r.removeAttribute('data-selected')
    })

    const snowCap = document.getElementById('snow-cap-home')
    const snowCapConv = document.getElementById('snow-cap-conv')
    if (snowCap) snowCap.hidden = !state.snow
    if (snowCapConv) snowCapConv.hidden = !state.snow
    const swSnow = document.getElementById('sw-snow')
    if (swSnow) swSnow.setAttribute('aria-checked', String(state.snow))
    const swMotion = document.getElementById('sw-motion')
    if (swMotion) swMotion.setAttribute('aria-checked', String(state.reduceMotion))

    const labPanel = document.getElementById('lab-panel')
    const btnLab = document.getElementById('btn-lab')
    if (labPanel) labPanel.hidden = !state.labOpen
    if (btnLab) btnLab.setAttribute('aria-pressed', String(state.labOpen))

    const v = VARIANTS[state.variant]
    const sp = getSpringParams()
    const labK = document.getElementById('lab-k')
    const labC = document.getElementById('lab-c')
    const labB = document.getElementById('lab-blur')
    if (labK) labK.textContent = String(sp.stiffness)
    if (labC) labC.textContent = `${sp.damping} (m=${sp.mass})`
    if (labB) labB.textContent = `${v.blur} / ${v.sat}`

    refreshCompanionVisual()
  }

  function initEvents() {
    document.querySelectorAll('[data-pick-variant]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.variant = btn.getAttribute('data-pick-variant')
        state.compare = false
        syncAllUi()
      })
    })

    document.getElementById('btn-compare').addEventListener('click', () => {
      state.compare = !state.compare
      syncAllUi()
    })

    document.getElementById('btn-theme').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark'
      syncAllUi()
    })

    document.getElementById('btn-lab').addEventListener('click', () => {
      state.labOpen = !state.labOpen
      syncAllUi()
    })
    document.getElementById('btn-lab-close').addEventListener('click', () => {
      state.labOpen = false
      syncAllUi()
    })

    document.getElementById('btn-toggle-sb').addEventListener('click', () => {
      const winEl = document.getElementById('agy-window')
      winEl.setAttribute('data-sb-collapsed', winEl.getAttribute('data-sb-collapsed') === '1' ? '0' : '1')
    })

    document.getElementById('btn-view-home').addEventListener('click', () => { state.view = 'home'; syncAllUi() })
    document.getElementById('btn-view-conv').addEventListener('click', () => { state.view = 'conv'; syncAllUi() })
    document.getElementById('btn-new').addEventListener('click', () => { state.view = 'home'; syncAllUi() })

    document.querySelectorAll('.sb-row').forEach(r => {
      r.addEventListener('click', () => {
        state.view = r.getAttribute('data-view') || 'conv'
        syncAllUi()
      })
    })

    document.getElementById('btn-aux').addEventListener('click', () => {
      state.aux = !state.aux
      syncAllUi()
    })

    const btnRun = document.getElementById('btn-run')
    const badgeRun = document.getElementById('run-badge')
    const convSend = document.getElementById('btn-conv-send')
    btnRun.addEventListener('click', () => {
      state.simRunning = !state.simRunning
      btnRun.setAttribute('data-active', state.simRunning ? '1' : '0')
      badgeRun.textContent = state.simRunning ? '84 t/s' : 'READY'
      convSend.textContent = state.simRunning ? '停止 ■' : '发送 ↑'
    })

    /* 陪伴麻糬点击弹出俏皮话 */
    document.getElementById('companion-stage').addEventListener('click', () => {
      showCompanionQuip()
    })

    /* 快捷提示词直接填充或发送 */
    document.querySelectorAll('.prompt-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        appendUserAndBotMessage(chip.textContent)
      })
    })

    /* 权限与模型胶囊点击循环切换 */
    const perms = ['workspace-write', 'read-only', 'full-access']
    const models = ['Gemini 4 Carbon · HIGH', 'Claude Opus · THINK', 'GPT-6 Astra · FAST']
    document.querySelectorAll('[data-cycle="perm"]').forEach(btn => {
      let i = 0
      btn.addEventListener('click', () => {
        i = (i + 1) % perms.length
        document.querySelectorAll('[data-cycle="perm"]').forEach(b => { b.textContent = perms[i] })
      })
    })
    document.querySelectorAll('[data-cycle="model"]').forEach(btn => {
      let i = 0
      btn.addEventListener('click', () => {
        i = (i + 1) % models.length
        document.querySelectorAll('[data-cycle="model"]').forEach(b => { b.textContent = models[i] })
      })
    })

    /* 发送按钮 & 回车发送 */
    const homeEd = document.getElementById('editor-home')
    const convEd = document.getElementById('editor-conv')
    document.getElementById('btn-home-send').addEventListener('click', () => {
      const txt = homeEd.textContent.trim() || '帮我把这段组件加上 macOS 毛玻璃和 Q 弹回弹手感！'
      homeEd.textContent = ''
      appendUserAndBotMessage(txt)
    })
    convSend.addEventListener('click', () => {
      if (state.simRunning) {
        btnRun.click()
        return
      }
      const txt = convEd.textContent.trim() || '这套圆润卡片的回弹手感很舒服，再加一点顶部高光。'
      convEd.textContent = ''
      appendUserAndBotMessage(txt)
    })
    ;[homeEd, convEd].forEach((ed, idx) => {
      ed.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          document.getElementById(idx === 0 ? 'btn-home-send' : 'btn-conv-send').click()
        }
      })
    })

    /* 思考折叠区弹性展开收起 */
    const thinkBtn = document.getElementById('btn-fold-think')
    const thinkBody = document.getElementById('thought-body')
    thinkBtn.addEventListener('click', () => {
      const collapsed = thinkBody.getAttribute('data-collapsed') === '1'
      thinkBody.setAttribute('data-collapsed', collapsed ? '0' : '1')
      document.getElementById('think-arrow').textContent = collapsed ? '▾' : '▸'
    })

    /* Pulse 4 枚微图标点击弹毛玻璃 Popover */
    const popover = document.getElementById('pulse-popover')
    document.querySelectorAll('.pulse-chip').forEach(chip => {
      chip.addEventListener('click', (e) => {
        e.stopPropagation()
        const key = chip.getAttribute('data-card')
        if (state.activePulse === key) {
          state.activePulse = null
          popover.hidden = true
          chip.setAttribute('aria-expanded', 'false')
          return
        }
        state.activePulse = key
        document.querySelectorAll('.pulse-chip').forEach(c => c.setAttribute('aria-expanded', String(c === chip)))
        const info = PULSE_CARDS[key]
        document.getElementById('pop-title').textContent = info.title
        document.getElementById('pop-val').textContent = info.val
        document.getElementById('pop-fill').style.width = info.pct + '%'
        document.getElementById('pop-desc').textContent = info.desc
        popover.hidden = false
      })
    })
    document.addEventListener('click', (e) => {
      if (state.activePulse && !popover.contains(e.target)) {
        state.activePulse = null
        popover.hidden = true
        document.querySelectorAll('.pulse-chip').forEach(c => c.setAttribute('aria-expanded', 'false'))
      }
    })

    /* Artifact 交付卡点击预览 & Settings 弹窗 */
    document.getElementById('conv-art-card').addEventListener('click', () => openQuickLook())
    const qlScrim = document.getElementById('quicklook-scrim')
    document.getElementById('btn-ql-close').addEventListener('click', () => { qlScrim.hidden = true })
    qlScrim.addEventListener('click', (e) => { if (e.target === qlScrim) qlScrim.hidden = true })

    const setScrim = document.getElementById('settings-scrim')
    const openSettings = () => { setScrim.hidden = false }
    document.getElementById('btn-open-settings').addEventListener('click', openSettings)
    document.getElementById('btn-cmd-settings').addEventListener('click', openSettings)
    document.getElementById('btn-close-settings').addEventListener('click', () => { setScrim.hidden = true })
    setScrim.addEventListener('click', (e) => { if (e.target === setScrim) setScrim.hidden = true })

    document.getElementById('sw-snow').addEventListener('click', () => { state.snow = !state.snow; syncAllUi() })
    document.getElementById('sw-motion').addEventListener('click', () => { state.reduceMotion = !state.reduceMotion; syncAllUi() })

    document.getElementById('lab-range').addEventListener('input', (e) => {
      state.stiffnessScale = parseFloat(e.target.value)
      syncAllUi()
    })

    /* 液态玻璃糖指针跟踪高光 */
    document.addEventListener('pointermove', (e) => {
      if (state.variant !== 'candy') return
      const target = e.target.closest && e.target.closest('.artifact-card, .surface-composer-card')
      if (!target) return
      const rect = target.getBoundingClientRect()
      target.style.setProperty('--mx', (e.clientX - rect.left) + 'px')
      target.style.setProperty('--my', (e.clientY - rect.top) + 'px')
    })

    /* Aux 栏标签切换 */
    document.querySelectorAll('.aux-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.aux-tab').forEach(t => t.setAttribute('aria-selected', String(t === tab)))
        const which = tab.getAttribute('data-tab')
        document.getElementById('aux-diff').hidden = which !== 'diff'
        document.getElementById('aux-term').hidden = which !== 'term'
      })
    })

    /* 实时时钟 */
    const pad = n => (n < 10 ? '0' : '') + n
    const tickClk = () => {
      const d = new Date()
      const elClk = document.getElementById('mochi-clk')
      if (elClk) elClk.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    }
    tickClk()
    setInterval(tickClk, 1000)

    /* URL 参数兼容 */
    const params = new URLSearchParams(location.search)
    if (params.get('variant') && VARIANTS[params.get('variant')]) state.variant = params.get('variant')
    if (params.get('theme') === 'dark') state.theme = 'dark'
    if (params.get('view') === 'conv') state.view = 'conv'
    if (params.get('compare') === '1') state.compare = true
  }

  document.addEventListener('DOMContentLoaded', () => {
    initEvents()
    bindAllSprings(document)
    initSquishToy()
    syncAllUi()
  })
})()
