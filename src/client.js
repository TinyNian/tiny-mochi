/**
 * tiny-mochi — 浏览器端主界面皮肤（Q 弹可爱温馨 + macOS 原生毛玻璃）
 * ----------------------------------------------------------------------------
 * 架构红线：
 *   - 零运行期第三方依赖，严守 0 innerHTML（兼容 Electron / Chromium Trusted Types）
 *   - 仅注入 Antigravity 主工作台，绝不误染内置浏览器或外部网页
 *   - 支持与 agy-harness-os 无损互切：启动前先调用 window.__agyHarnessOs?.stop?.() 清场
 *   - 支持 stop() 100% 无损卸载，还原宿主全部属性、样式与 DOM
 */
(function (root, factory) {
  'use strict'
  var mod = factory()
  if (typeof module === 'object' && module.exports) {
    module.exports = mod
  }
  if (root && root.document) {
    root.__tinyMochiFactory = mod
    if (root.__TINY_MOCHI_BOOT_CFG__ !== false) {
      /* 若检测到 agy-harness-os 仍在场，先无损清场再挂载 tiny-mochi */
      var peer = root.__agyHarnessOs
      if (peer && typeof peer.stop === 'function') {
        try { peer.stop() } catch (e) { /* noop */ }
        try { delete root.__agyHarnessOs } catch (e) { root.__agyHarnessOs = undefined }
      }
      var prev = root.__tinyMochi
      var initCfg = root.__TINY_MOCHI_CONFIG__ || {}
      if (prev && typeof prev.stop === 'function') {
        if (initCfg.codeHash && prev.codeHash === initCfg.codeHash && typeof prev.refreshConfig === 'function') {
          prev.refreshConfig(initCfg)
          return
        }
        try { prev.stop() } catch (e) { /* noop */ }
      }
      var inst = mod.createTinyMochi(root, initCfg)
      root.__tinyMochi = inst
      inst.boot()
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict'

  var NS = 'tiny-mochi'
  var VERSION = '0.1.0'
  var STORAGE_KEY = NS + ':settings.v1'
  var CSS_ID = NS + '/main.css'
  var PULSE_STYLE_ID = 'mochi-pulse-skin'
  var SETTINGS_SEC_ID = 'mochi-agy-settings-sec'
  var SVGNS = 'http://www.w3.org/2000/svg'

  var DEFAULT_VARIANT = 'peach'
  var DEFAULT_ACCENT = '#ff8a7a'
  var DEFAULT_FROST = 'medium'
  var DEFAULT_SEASONAL = 'color'

  var VALID_VARIANT = { peach: 1, cloud: 1, matcha: 1, candy: 1 }
  var VALID_FROST = { soft: 1, medium: 1, deep: 1 }
  var VALID_SEASONAL = { color: 1, mono: 1, off: 1 }

  var DEFAULTS = {
    enabled: true,
    variant: DEFAULT_VARIANT,
    accent: DEFAULT_ACCENT,
    frost: DEFAULT_FROST,
    seasonal: DEFAULT_SEASONAL,
    companion: true,
    reduceMotion: false
  }

  function normalizeAccentHex(val) {
    if (typeof val !== 'string') return null
    var s = val.trim().toLowerCase()
    var m6 = /^#?([0-9a-f]{6})$/.exec(s)
    if (m6) return '#' + m6[1]
    var m3 = /^#?([0-9a-f]{3})$/.exec(s)
    if (m3) {
      var c = m3[1]
      return '#' + c[0] + c[0] + c[1] + c[1] + c[2] + c[2]
    }
    return null
  }

  function hexToRgb(hex) {
    var h = (normalizeAccentHex(hex) || DEFAULT_ACCENT).slice(1)
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ]
  }

  function rgbToHex(r, g, b) {
    var clamp = function (v) { return Math.max(0, Math.min(255, Math.round(v))) }
    var hex2 = function (v) { var s = clamp(v).toString(16); return s.length < 2 ? '0' + s : s }
    return '#' + hex2(r) + hex2(g) + hex2(b)
  }

  function mixRgb(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ]
  }

  function relLuminance(rgb) {
    var lin = function (u) {
      var x = u / 255
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
  }

  function deriveAccentPalette(hex) {
    var clean = normalizeAccentHex(hex) || DEFAULT_ACCENT
    var rgb = hexToRgb(clean)
    var lum = relLuminance(rgb)

    var lightRgb = lum > 0.86 ? mixRgb(rgb, [60, 42, 38], 0.28) : rgb
    var lightLum = relLuminance(lightRgb)
    var lightAccent = rgbToHex(lightRgb[0], lightRgb[1], lightRgb[2])
    var lightSendInk = lightLum > 0.52 ? '#3a2926' : '#ffffff'
    var lightInkRgb = lightLum > 0.34 ? mixRgb(lightRgb, [58, 40, 36], 0.38) : lightRgb
    var lightAccentInk = rgbToHex(lightInkRgb[0], lightInkRgb[1], lightInkRgb[2])

    var darkRgb = lum < 0.06 ? [255, 214, 204] : mixRgb(rgb, [255, 244, 240], 0.12)
    var darkLum = relLuminance(darkRgb)
    var darkAccent = rgbToHex(darkRgb[0], darkRgb[1], darkRgb[2])
    var darkSendInk = darkLum > 0.54 ? '#231b19' : '#ffffff'
    var darkInkRgb = darkLum < 0.22 ? mixRgb(darkRgb, [255, 248, 244], 0.45) : darkRgb
    var darkAccentInk = rgbToHex(darkInkRgb[0], darkInkRgb[1], darkInkRgb[2])

    return {
      hex: clean,
      rgb: rgb.join(','),
      lightAccent: lightAccent,
      lightAccentInk: lightAccentInk,
      lightSendInk: lightSendInk,
      darkAccent: darkAccent,
      darkAccentInk: darkAccentInk,
      darkSendInk: darkSendInk
    }
  }

  function normalizeEnum(val, table) {
    if (typeof val !== 'string') return null
    var k = val.trim().toLowerCase()
    return table[k] ? k : null
  }

  function normalizeSeasonalMode(val) {
    if (val === false) return 'off'
    if (val === true) return 'color'
    return normalizeEnum(val, VALID_SEASONAL)
  }

  function sanitizeSettings(raw, fallback) {
    var base = fallback || DEFAULTS
    var out = {
      enabled: base.enabled !== false,
      variant: normalizeEnum(base.variant, VALID_VARIANT) || DEFAULT_VARIANT,
      accent: normalizeAccentHex(base.accent) || DEFAULT_ACCENT,
      frost: normalizeEnum(base.frost, VALID_FROST) || DEFAULT_FROST,
      seasonal: normalizeSeasonalMode(base.seasonal) || DEFAULT_SEASONAL,
      companion: base.companion !== false,
      reduceMotion: Boolean(base.reduceMotion)
    }
    if (!raw || typeof raw !== 'object') return out
    if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled
    var v = normalizeEnum(raw.variant, VALID_VARIANT)
    if (v) out.variant = v
    var a = normalizeAccentHex(raw.accent)
    if (a) out.accent = a
    var f = normalizeEnum(raw.frost, VALID_FROST)
    if (f) out.frost = f
    var se = normalizeSeasonalMode(raw.seasonal)
    if (se) out.seasonal = se
    if (typeof raw.companion === 'boolean') out.companion = raw.companion
    if (typeof raw.reduceMotion === 'boolean') out.reduceMotion = raw.reduceMotion
    return out
  }

  function getVariantTokens(variant) {
    if (variant === 'cloud') {
      return {
        lightBg: '#f4f8fc',
        lightSidebar: 'rgba(241, 246, 253, 0.72)',
        lightCard: 'rgba(255, 255, 255, 0.76)',
        lightInk: '#1d2736',
        lightMuted: '#637389',
        darkBg: '#121822',
        darkSidebar: 'rgba(22, 29, 41, 0.74)',
        darkCard: 'rgba(30, 39, 54, 0.74)',
        darkInk: '#eef4fc',
        darkMuted: '#92a3b8'
      }
    }
    if (variant === 'matcha') {
      return {
        lightBg: '#f6f5ee',
        lightSidebar: 'rgba(242, 241, 232, 0.76)',
        lightCard: 'rgba(253, 252, 246, 0.80)',
        lightInk: '#2c332a',
        lightMuted: '#6d7567',
        darkBg: '#171b16',
        darkSidebar: 'rgba(28, 33, 27, 0.76)',
        darkCard: 'rgba(36, 42, 34, 0.76)',
        darkInk: '#eff2ea',
        darkMuted: '#98a192'
      }
    }
    if (variant === 'candy') {
      return {
        lightBg: '#f8f6fb',
        lightSidebar: 'rgba(250, 246, 255, 0.64)',
        lightCard: 'rgba(255, 255, 255, 0.66)',
        lightInk: '#252136',
        lightMuted: '#6c6684',
        darkBg: '#161421',
        darkSidebar: 'rgba(28, 25, 42, 0.66)',
        darkCard: 'rgba(38, 34, 56, 0.68)',
        darkInk: '#f4f2fc',
        darkMuted: '#a29cbe'
      }
    }
    /* peach default */
    return {
      lightBg: '#fdf7f4',
      lightSidebar: 'rgba(255, 247, 242, 0.72)',
      lightCard: 'rgba(255, 255, 255, 0.78)',
      lightInk: '#3d2c28',
      lightMuted: '#8a726c',
      darkBg: '#1d1716',
      darkSidebar: 'rgba(36, 28, 26, 0.74)',
      darkCard: 'rgba(46, 36, 34, 0.76)',
      darkInk: '#fbf2ef',
      darkMuted: '#b59d97'
    }
  }

  function getBlurPx(frost) {
    if (frost === 'soft') return 16
    if (frost === 'deep') return 36
    return 26
  }

  function buildCssText(settings) {
    var S = sanitizeSettings(settings)
    var pal = deriveAccentPalette(S.accent)
    var vt = getVariantTokens(S.variant)
    var blurPx = getBlurPx(S.frost)

    var H = 'html[data-mochi-root]'
    var HD = 'html[data-mochi-root][data-mochi-theme=dark]'
    var B = 'body[data-mochi]'
    var D = 'body[data-mochi][data-mochi-theme=dark]'

    var SPRING_BOUNCE = 'cubic-bezier(0.34, 1.56, 0.64, 1)'
    var SPRING_SOFT = 'cubic-bezier(0.22, 1.32, 0.36, 1)'

    var CSS = [
      H + ',' + B + '{',
      'color-scheme:light;',
      '--mochi-bg:' + vt.lightBg + ';--mochi-sidebar:' + vt.lightSidebar + ';--mochi-card:' + vt.lightCard + ';',
      '--mochi-ink:' + vt.lightInk + ';--mochi-muted:' + vt.lightMuted + ';',
      '--mochi-accent:' + pal.lightAccent + ';--mochi-accent-ink:' + pal.lightAccentInk + ';--mochi-send-ink:' + pal.lightSendInk + ';',
      '--mochi-accent-rgb:' + pal.rgb + ';',
      '--mochi-blur:' + blurPx + 'px;--mochi-sat:180%;',
      '--mochi-border:rgba(255,255,255,0.62);--mochi-hair:rgba(61,44,40,0.09);',
      '--mochi-spec:inset 0 1px 0 rgba(255,255,255,0.85),0 10px 28px rgba(61,44,40,0.07);',
      '--mochi-spring:' + SPRING_BOUNCE + ';--mochi-spring-soft:' + SPRING_SOFT + ';',
      '--mochi-zh:"PingFang SC","Hiragino Sans GB","Noto Sans SC","SF Pro Rounded",system-ui,sans-serif;',
      '--mochi-mono:"SF Mono","JetBrains Mono",ui-monospace,monospace;',
      '--background:var(--mochi-bg)!important;--content:var(--mochi-bg)!important;--shell:var(--mochi-bg)!important;',
      '--foreground:var(--mochi-ink)!important;--sidebar:var(--mochi-sidebar)!important;--card:var(--mochi-card)!important;',
      '--border:var(--mochi-hair)!important;--card-border:var(--mochi-border)!important;--muted-foreground:var(--mochi-muted)!important;',
      '--primary:var(--mochi-accent)!important;--primary-foreground:var(--mochi-send-ink)!important;',
      '--onyx-frame:transparent!important;--card-gap:0px!important;',
      '}',

      HD + ',' + D + '{',
      'color-scheme:dark;',
      '--mochi-bg:' + vt.darkBg + ';--mochi-sidebar:' + vt.darkSidebar + ';--mochi-card:' + vt.darkCard + ';',
      '--mochi-ink:' + vt.darkInk + ';--mochi-muted:' + vt.darkMuted + ';',
      '--mochi-accent:' + pal.darkAccent + ';--mochi-accent-ink:' + pal.darkAccentInk + ';--mochi-send-ink:' + pal.darkSendInk + ';',
      '--mochi-border:rgba(255,255,255,0.14);--mochi-hair:rgba(255,255,255,0.08);',
      '--mochi-spec:inset 0 1px 0 rgba(255,255,255,0.16),0 14px 36px rgba(0,0,0,0.34);',
      '}',

      B + '{font-family:var(--mochi-zh)!important;background:var(--mochi-bg)!important;color:var(--mochi-ink)!important}',
      B + ' .agy-shell{background:var(--mochi-bg)!important}',
      B + ' .agy-sheet,' + B + ' .agy-sheet[data-sheet-inset]{background:transparent!important;border:0!important;box-shadow:none!important}',
      B + ' .agy-sheet::after{display:none!important}',

      /* 左侧栏 macOS Vibrancy 磨砂层次与柔和分隔 */
      B + ' :is([data-testid="sidebar-split"] > div:first-child,[data-mochi-slot="sidebar"],[data-testid="conversation-list-sidebar"]){',
      'background:var(--mochi-sidebar)!important;',
      'backdrop-filter:blur(var(--mochi-blur)) saturate(var(--mochi-sat))!important;',
      '-webkit-backdrop-filter:blur(var(--mochi-blur)) saturate(var(--mochi-sat))!important;',
      'border-right:1px solid var(--mochi-hair)!important;',
      '}',

      /* 品牌头 & 底部状态栏 */
      '.mochi-brand-flow{display:flex;align-items:center;justify-content:space-between;padding:12px 14px 6px;user-select:none}',
      '.mochi-brand-flow .m-title{font-weight:700;font-size:12.5px;letter-spacing:.02em;color:var(--mochi-ink)}',
      '.mochi-brand-flow .m-badge{font-size:10px;padding:2px 8px;border-radius:999px;background:rgba(var(--mochi-accent-rgb),.14);color:var(--mochi-accent-ink);font-weight:600}',

      '.mochi-sys{margin:8px 10px 10px;padding:9px 11px;border-radius:16px;background:var(--mochi-card);border:1px solid var(--mochi-border);box-shadow:var(--mochi-spec);backdrop-filter:blur(calc(var(--mochi-blur) * 0.8)) saturate(var(--mochi-sat));-webkit-backdrop-filter:blur(calc(var(--mochi-blur) * 0.8)) saturate(var(--mochi-sat));display:flex;flex-direction:column;gap:6px;font-size:11px}',
      '.mochi-sys .r{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:20px}',
      '.mochi-sys-act{border:0;background:transparent;color:var(--mochi-ink);padding:3px 7px;border-radius:10px;font-size:11px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;transition:transform 280ms var(--mochi-spring),background 180ms ease}',
      '.mochi-sys-act:hover{background:rgba(var(--mochi-accent-rgb),.12);transform:translateY(-1px) scale(1.03)}',
      '.mochi-sys-act:active{transform:scale(0.93,0.89)}',
      '.mochi-sys .clk{font-family:var(--mochi-mono);font-variant-numeric:tabular-nums;font-size:10.5px;color:var(--mochi-muted)}',
      '.mochi-pulse{display:inline-flex;align-items:center;gap:4px}',
      '.mochi-pulse-chip{border:1px solid var(--mochi-hair);background:var(--mochi-card);color:var(--mochi-ink);border-radius:999px;padding:2px 6px;display:inline-flex;align-items:center;gap:3px;font-size:10px;font-family:var(--mochi-mono);cursor:pointer;transition:transform 320ms var(--mochi-spring),background 180ms ease,border-color 180ms ease}',
      '.mochi-pulse-chip:hover{transform:translateY(-1.5px) scale(1.06)}',
      '.mochi-pulse-chip:active{transform:scale(0.9,0.86)}',
      '.mochi-pulse-chip[data-active="1"]{background:var(--mochi-accent);color:var(--mochi-send-ink);border-color:transparent}',
      '.mochi-pulse-chip[data-tone="warn"]{color:#d97706;border-color:rgba(217,119,6,.36)}',
      '.mochi-pulse-chip[data-tone="danger"]{color:#dc2626;border-color:rgba(220,38,38,.45)}',
      '.mochi-pulse-chip svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:1.6}',
      '.mochi-pulse-chip .p-fill{fill:currentColor;stroke:none}',
      '.mochi-pulse-peek{font-family:var(--mochi-mono);font-size:10px;color:var(--mochi-accent-ink);padding:1px 6px;border-radius:8px;background:rgba(var(--mochi-accent-rgb),.12)}',

      /* 侧栏按钮与会话行 Q 弹手感 */
      B + ' [data-testid="new-conversation-button"]{border-radius:14px!important;background:var(--mochi-card)!important;border:1px solid var(--mochi-border)!important;box-shadow:var(--mochi-spec)!important;transition:transform 320ms var(--mochi-spring),box-shadow 220ms ease!important}',
      B + ' [data-testid="new-conversation-button"]:hover{transform:translateY(-1px) scale(1.015)!important}',
      B + ' [data-testid="new-conversation-button"]:active{transform:scale(0.96,0.93)!important}',
      B + ' .agy-sidebar-row,[data-testid="conversation-row-sidebar"]{border-radius:12px!important;transition:transform 280ms var(--mochi-spring),background 180ms ease!important}',
      B + ' [data-testid="conversation-row-sidebar"]:hover{transform:translateX(2px) scale(1.01)!important}',
      B + ' [data-testid="conversation-row-sidebar"]:active{transform:scale(0.97,0.94)!important}',
      B + ' [data-testid="conversation-row-sidebar"][data-selected="true"]{background:var(--mochi-card)!important;box-shadow:var(--mochi-spec)!important;border:1px solid var(--mochi-border)!important}',

      /* 禁止给 pane-titlebar-toolbar 画通栏底边 */
      B + ' [data-testid="pane-titlebar-toolbar"]{border-bottom:0!important;background:transparent!important}',

      /* 圆润毛玻璃输入框 + 季节积雪兼容 */
      B + ' .surface-composer-card{border-radius:22px!important;background:var(--mochi-card)!important;border:1px solid var(--mochi-border)!important;box-shadow:var(--mochi-spec)!important;backdrop-filter:blur(var(--mochi-blur)) saturate(var(--mochi-sat))!important;-webkit-backdrop-filter:blur(var(--mochi-blur)) saturate(var(--mochi-sat))!important;transition:transform 360ms var(--mochi-spring),box-shadow 240ms ease!important}',
      B + ' .surface-composer-card:focus-within{transform:translateY(-2px) scale(1.006)!important}',
      B + ' [data-testid="send-button"],' + B + ' [data-testid="input-cancel-button"]{border-radius:999px!important;background:var(--mochi-accent)!important;color:var(--mochi-send-ink)!important;border:0!important;transition:transform 320ms var(--mochi-spring)!important}',
      B + ' [data-testid="send-button"]:hover,' + B + ' [data-testid="input-cancel-button"]:hover{transform:scale(1.06)!important}',
      B + ' [data-testid="send-button"]:active,' + B + ' [data-testid="input-cancel-button"]:active{transform:scale(0.90,0.86)!important}',

      /* 节日积雪适配 */
      B + ' [data-testid="holiday-frost-dismiss-button"]{display:none!important}',
      B + '[data-mochi-seasonal="off"] [data-testid="holiday-snow-overlay"],' + B + '[data-mochi-seasonal="off"] [data-testid*="seasonal-"][data-testid*="overlay"]{display:none!important}',
      B + '[data-mochi-seasonal="mono"] [data-testid="holiday-snow-overlay"] canvas{filter:grayscale(1)!important}',
      B + ' [data-mochi-seasonal-host="1"] [data-testid="holiday-snow-overlay"]{top:var(--mochi-seasonal-top,0px)!important;clip-path:inset(-160px 18px var(--mochi-seasonal-clip-b,0px) 18px)!important}',

      /* 对话气泡与 Artifact 交付卡（不破坏 button 包裹） */
      B + ' .agy-user-bubble,' + B + ' [data-testid="user-message-bubble"]{border-radius:18px 18px 6px 18px!important;background:var(--mochi-card)!important;border:1px solid var(--mochi-border)!important;box-shadow:var(--mochi-spec)!important;backdrop-filter:blur(calc(var(--mochi-blur) * 0.75)) saturate(var(--mochi-sat))!important}',
      B + ' [data-mochi-artifact-box="1"]{border-radius:20px!important;background:var(--mochi-card)!important;border:1px solid var(--mochi-border)!important;box-shadow:var(--mochi-spec)!important;backdrop-filter:blur(var(--mochi-blur)) saturate(var(--mochi-sat))!important;transition:transform 340ms var(--mochi-spring),box-shadow 240ms ease!important;overflow:hidden!important}',
      B + ' [data-mochi-artifact-box="1"]:hover{transform:translateY(-2px) scale(1.01)!important}',
      B + ' [data-mochi-artifact-box="1"]:active{transform:scale(0.98,0.96)!important}',
      B + ' [data-mochi-pill="1"]{border-radius:999px!important;padding:2px 9px!important;border:1px solid var(--mochi-hair)!important;background:var(--mochi-card)!important;transition:transform 280ms var(--mochi-spring)!important}',
      B + ' [data-mochi-pill="1"]:hover{transform:scale(1.05)!important}',

      /* 主页可爱伴侣氛围层 */
      '.mochi-companion{display:flex;flex-direction:column;align-items:center;gap:6px;margin-bottom:10px;user-select:none;animation:mochi-float 4.2s ease-in-out infinite}',
      '.mochi-companion svg{width:64px;height:64px;cursor:pointer;transition:transform 380ms var(--mochi-spring)}',
      '.mochi-companion svg:hover{transform:scale(1.1,0.92)}',
      '.mochi-companion svg:active{transform:scale(1.22,0.82)}',
      '.mochi-hero-sub{font-size:12px;color:var(--mochi-muted);letter-spacing:.04em}',
      '@keyframes mochi-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}',
      B + '[data-mochi-motion="low"] .mochi-companion,' + B + '[data-mochi-motion="low"] *{animation:none!important;transition-duration:1ms!important}',

      /* 右上角取景层（仅挂轻柔氛围光晕，不画硬框） */
      '#mochi-chrome{position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden}',
      '#mochi-chrome .mochi-glow{position:absolute;width:44vw;height:44vw;border-radius:999px;filter:blur(80px);opacity:.26;background:radial-gradient(circle,var(--mochi-accent) 0%,transparent 70%)}',
      '#mochi-chrome .mochi-glow.g1{top:-14vw;right:-10vw}',
      '#mochi-chrome .mochi-glow.g2{bottom:-18vw;left:10vw;opacity:.16}',

      /* Settings → Appearance 挂载分节 */
      '#' + SETTINGS_SEC_ID + '{margin-top:24px;padding:18px 20px;border-radius:20px;background:var(--mochi-card);border:1px solid var(--mochi-border);box-shadow:var(--mochi-spec);backdrop-filter:blur(var(--mochi-blur)) saturate(var(--mochi-sat))}',
      '#' + SETTINGS_SEC_ID + '[data-mochi-flash="1"]{outline:2px solid var(--mochi-accent);outline-offset:3px}',
      '#' + SETTINGS_SEC_ID + ' .mochi-sec-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}',
      '#' + SETTINGS_SEC_ID + ' .mochi-sec-title{font-weight:700;font-size:15px;color:var(--mochi-ink)}',
      '#' + SETTINGS_SEC_ID + ' .mochi-sec-ver{font-family:var(--mochi-mono);font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(var(--mochi-accent-rgb),.14);color:var(--mochi-accent-ink)}',
      '#' + SETTINGS_SEC_ID + ' .k{font-size:11px;font-weight:600;color:var(--mochi-muted);margin:14px 0 6px;letter-spacing:.04em}',
      '#' + SETTINGS_SEC_ID + ' .row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:8px 0;border-top:1px solid var(--mochi-hair)}',
      '#' + SETTINGS_SEC_ID + ' .row b{display:block;font-size:13px;font-weight:600;color:var(--mochi-ink)}',
      '#' + SETTINGS_SEC_ID + ' .row small{display:block;font-size:11.5px;color:var(--mochi-muted);margin-top:2px}',
      '#' + SETTINGS_SEC_ID + ' .sw{width:42px;height:24px;border-radius:999px;border:1px solid var(--mochi-hair);background:rgba(128,128,128,.22);position:relative;cursor:pointer;transition:background 220ms ease,transform 280ms var(--mochi-spring)}',
      '#' + SETTINGS_SEC_ID + ' .sw::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:999px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.18);transition:transform 320ms var(--mochi-spring)}',
      '#' + SETTINGS_SEC_ID + ' .sw[aria-checked="true"]{background:var(--mochi-accent);border-color:transparent}',
      '#' + SETTINGS_SEC_ID + ' .sw[aria-checked="true"]::after{transform:translateX(18px)}',
      '#' + SETTINGS_SEC_ID + ' .mochi-seg{display:inline-flex;gap:3px;padding:3px;border-radius:12px;background:rgba(128,128,128,.12)}',
      '#' + SETTINGS_SEC_ID + ' .mochi-seg button{border:0;background:transparent;color:var(--mochi-muted);padding:4px 10px;border-radius:9px;font-size:12px;cursor:pointer;transition:transform 280ms var(--mochi-spring),background 180ms ease,color 180ms ease}',
      '#' + SETTINGS_SEC_ID + ' .mochi-seg button[aria-checked="true"]{background:var(--mochi-card);color:var(--mochi-ink);box-shadow:0 2px 6px rgba(0,0,0,.08);font-weight:600}',
      '#' + SETTINGS_SEC_ID + ' .mochi-cp{display:inline-flex;align-items:center;gap:6px}',
      '#' + SETTINGS_SEC_ID + ' .mochi-cp-swatch{position:relative;width:28px;height:28px;border-radius:10px;border:1px solid var(--mochi-border);overflow:hidden;cursor:pointer;display:inline-block}',
      '#' + SETTINGS_SEC_ID + ' .mochi-cp-fill{position:absolute;inset:0;display:block}',
      '#' + SETTINGS_SEC_ID + ' .mochi-cp-color{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}',
      '#' + SETTINGS_SEC_ID + ' .mochi-cp-hex{width:82px;padding:4px 8px;border-radius:10px;border:1px solid var(--mochi-hair);background:transparent;color:var(--mochi-ink);font-family:var(--mochi-mono);font-size:12px}',
      '#' + SETTINGS_SEC_ID + ' .mochi-cp-reset{padding:4px 10px;border-radius:10px;border:1px solid var(--mochi-hair);background:transparent;color:var(--mochi-ink);font-size:11.5px;cursor:pointer}',
      '#' + SETTINGS_SEC_ID + ' .mochi-cp-reset[disabled]{opacity:.4;cursor:not-allowed}',
      '#' + SETTINGS_SEC_ID + ' .note{margin-top:10px;font-size:11.5px;color:var(--mochi-muted)}'
    ]

    return CSS.join('\n')
  }

  function buildPulseShadowCss(settings, isDark) {
    var S = sanitizeSettings(settings)
    var pal = deriveAccentPalette(S.accent)
    var vt = getVariantTokens(S.variant)
    var acc = isDark ? pal.darkAccent : pal.lightAccent
    var accInk = isDark ? pal.darkAccentInk : pal.lightAccentInk
    var sendInk = isDark ? pal.darkSendInk : pal.lightSendInk
    var blurPx = getBlurPx(S.frost)

    var vars = isDark
      ? [
          '--pulse-scheme:dark!important;',
          '--pulse-card:' + vt.darkCard + '!important;--pulse-background:' + vt.darkSidebar + '!important;',
          '--pulse-foreground:' + vt.darkInk + '!important;--pulse-muted:' + vt.darkMuted + '!important;',
          '--pulse-border:rgba(255,255,255,0.16)!important;--pulse-separator:rgba(255,255,255,0.09)!important;',
          '--pulse-accent:' + acc + '!important;--mochi-p-accent-ink:' + accInk + ';--mochi-p-send-ink:' + sendInk + ';',
          '--mochi-p-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 18px 48px rgba(0,0,0,0.45);'
        ].join('')
      : [
          '--pulse-scheme:light!important;',
          '--pulse-card:' + vt.lightCard + '!important;--pulse-background:' + vt.lightSidebar + '!important;',
          '--pulse-foreground:' + vt.lightInk + '!important;--pulse-muted:' + vt.lightMuted + '!important;',
          '--pulse-border:rgba(255,255,255,0.68)!important;--pulse-separator:rgba(61,44,40,0.09)!important;',
          '--pulse-accent:' + acc + '!important;--mochi-p-accent-ink:' + accInk + ';--mochi-p-send-ink:' + sendInk + ';',
          '--mochi-p-shadow:inset 0 1px 0 rgba(255,255,255,0.85),0 16px 40px rgba(61,44,40,0.12);'
        ].join('')

    return [
      ':host{' + vars + '--mochi-p-blur:' + blurPx + 'px;--mochi-p-zh:"PingFang SC","Noto Sans SC",system-ui,sans-serif;font-family:var(--mochi-p-zh)!important}',
      ':host([data-mochi-pulse-docked="1"]) .bar{width:1px!important;min-width:1px!important;max-width:1px!important;height:1px!important;min-height:1px!important;padding:0!important;margin:0!important;gap:0!important;border:0!important;opacity:0!important;overflow:hidden!important;pointer-events:none!important}',
      ':host([data-mochi-pulse-docked="1"]) .bar > *,:host([data-mochi-pulse-docked="1"]) .density-stage,:host([data-mochi-pulse-docked="1"]) #language-guide{display:none!important}',
      ':host([data-mochi-pulse-docked="1"]) :is(.card,.settings-dialog):not([hidden]){left:var(--mochi-pulse-x,10px)!important;right:auto!important;top:auto!important;bottom:var(--mochi-pulse-b,64px)!important;max-height:calc(100vh - var(--mochi-pulse-b,64px) - 16px)!important;max-width:calc(100vw - 20px)!important;pointer-events:auto!important}',
      '.card,.settings-dialog{border:1px solid var(--pulse-border)!important;border-radius:20px!important;background:var(--pulse-card)!important;backdrop-filter:blur(var(--mochi-p-blur)) saturate(180%)!important;-webkit-backdrop-filter:blur(var(--mochi-p-blur)) saturate(180%)!important;box-shadow:var(--mochi-p-shadow)!important}',
      '.segmented-button[aria-pressed="true"],.bar-switch[aria-checked="true"]{background:var(--pulse-accent)!important;color:var(--mochi-p-send-ink)!important}'
    ].join('\n')
  }

  function createTinyMochi(win, initialConfig) {
    var doc = win.document
    var initCfg = initialConfig || {}
    var codeHash = String(initCfg.codeHash || '')
    var bindingName = String(initCfg.binding || '__tinyMochiSetting')

    function readLocalSettings() {
      var merged = sanitizeSettings(initCfg, DEFAULTS)
      try {
        var raw = JSON.parse(win.localStorage.getItem(STORAGE_KEY) || '{}')
        if (initCfg.forceEnable) delete raw.enabled
        merged = sanitizeSettings(raw, merged)
      } catch (e) { /* noop */ }
      if (initCfg.forceEnable) writeLocalSettings(merged)
      return merged
    }

    function writeLocalSettings(next) {
      try {
        win.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch (e) { /* noop */ }
    }

    var S = readLocalSettings()
    var styleTag = null
    var chrome = null
    var bodyMO = null
    var themeMO = null
    var bootMO = null
    var mediaQuery = null
    var timer = 0
    var raf = 0
    var openSettingsTimer = 0
    var pulseSyncTimer = 0
    var flashTimer = 0
    var radarRunIdx = 0
    var radarUnreadIdx = 0
    var started = false
    var destroyed = false

    function el(tag, attrs, children) {
      var n = doc.createElement(tag)
      if (attrs) {
        for (var k in attrs) {
          if (k === 'className') n.className = attrs[k]
          else if (k === 'textContent') n.textContent = attrs[k]
          else if (k === 'value') {
            n.value = String(attrs[k])
            n.setAttribute('value', String(attrs[k]))
          } else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') {
            n.addEventListener(k.slice(2), attrs[k])
          } else if (attrs[k] !== undefined && attrs[k] !== null) {
            n.setAttribute(k, String(attrs[k]))
          }
        }
      }
      if (children) {
        for (var i = 0; i < children.length; i++) {
          var c = children[i]
          if (c === null || c === undefined) continue
          n.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c)
        }
      }
      return n
    }

    function svgEl(tag, attrs) {
      var n = doc.createElementNS(SVGNS, tag)
      if (attrs) {
        for (var k in attrs) n.setAttribute(k, String(attrs[k]))
      }
      return n
    }

    function q(sel, root) {
      return (root || doc).querySelector(sel)
    }

    function setHidden(node, hide) {
      if (!node) return
      if (hide) {
        node.hidden = true
        node.setAttribute('hidden', '')
      } else {
        node.hidden = false
        node.removeAttribute('hidden')
      }
    }

    function isAntigravityHost() {
      return Boolean(
        q('.agy-shell, .agy-home, [data-testid="sidebar-split"], [data-testid="conversation-view"], [data-testid="agent-input-box"], [data-mochi-demo]')
      )
    }

    function detectPlatform() {
      var htmlPlat = doc.documentElement.getAttribute('data-platform')
      if (htmlPlat) return htmlPlat
      var ua = (win.navigator && win.navigator.userAgent) || ''
      var plat = (win.navigator && win.navigator.platform) || ''
      if (/Electron/i.test(ua) && /Mac|Darwin/i.test(plat || ua)) return 'darwin'
      if (/Win/i.test(plat || ua)) return 'win32'
      return 'web'
    }

    function isHostDark() {
      var h = doc.documentElement
      var b = doc.body
      if (b && b.getAttribute('data-mochi-demo-theme')) {
        return b.getAttribute('data-mochi-demo-theme') === 'dark'
      }
      var bTheme = b && b.getAttribute('data-agy-theme')
      if (bTheme === 'light') return false
      if (bTheme === 'dark') return true
      var bCls = b && b.classList
      var hCls = h && h.classList
      if (bCls && (bCls.contains('theme-light') || bCls.contains('light-theme') || bCls.contains('light'))) return false
      if (bCls && (bCls.contains('theme-dark') || bCls.contains('dark-theme') || bCls.contains('dark'))) return true
      if (hCls && (hCls.contains('theme-light') || hCls.contains('light-theme') || hCls.contains('light'))) return false
      if (hCls && (hCls.contains('theme-dark') || hCls.contains('dark-theme') || hCls.contains('dark'))) return true
      if (win.matchMedia && win.matchMedia('(prefers-color-scheme: light)').matches) return false
      return true
    }

    function syncThemeAttr() {
      var mode = isHostDark() ? 'dark' : 'light'
      if (S.enabled && started) {
        doc.documentElement.setAttribute('data-mochi-theme', mode)
        doc.body.setAttribute('data-mochi-theme', mode)
      }
    }

    function injectCss() {
      var head = doc.head || doc.documentElement
      if (!head) return
      styleTag = q('style[data-plugin-css="' + CSS_ID + '"]')
      if (!styleTag) {
        styleTag = el('style')
        styleTag.setAttribute('data-plugin', NS)
        styleTag.setAttribute('data-plugin-css', CSS_ID)
        head.appendChild(styleTag)
      }
      var nextCss = buildCssText(S)
      if (styleTag.textContent !== nextCss) styleTag.textContent = nextCss
    }

    function buildChrome() {
      chrome = doc.getElementById('mochi-chrome')
      if (chrome) return
      chrome = el('div', { id: 'mochi-chrome', 'aria-hidden': 'true' }, [
        el('div', { className: 'mochi-glow g1' }),
        el('div', { className: 'mochi-glow g2' })
      ])
      if (doc.body.firstChild) doc.body.insertBefore(chrome, doc.body.firstChild)
      else doc.body.appendChild(chrome)
    }

    function findSidebarColumn() {
      var splitFirst = q('[data-testid="sidebar-split"] > div:first-child')
      if (splitFirst) return splitFirst
      var newBtn = q('[data-testid="new-conversation-button"]')
      if (newBtn && newBtn.closest) {
        var aside = newBtn.closest('aside')
        if (aside) return aside
      }
      return q('[data-mochi-slot="sidebar"]') || q('[data-testid="conversation-list-sidebar"]')
    }

    function findSidebarStack(sb) {
      var seed = q('[data-testid="conversation-list-sidebar"]', sb) || q('[data-testid="new-conversation-button"]', sb)
      if (!seed) return sb
      var best = null
      var cur = seed
      while (cur && sb.contains(cur)) {
        if (win.getComputedStyle) {
          var cs = win.getComputedStyle(cur)
          if (cs.display === 'flex' && cs.flexDirection === 'column') best = cur
        } else if (cur.tagName === 'ASIDE') {
          best = cur
        }
        if (cur === sb) break
        cur = cur.parentElement
      }
      return best || (seed.closest && seed.closest('aside')) || seed.parentElement || sb
    }

    function isElementVisible(node) {
      if (!node || node.hidden || node.hasAttribute('hidden')) return false
      if (win.getComputedStyle && win.getComputedStyle(node).display === 'none') return false
      if (node.offsetParent !== null) return true
      var r = node.getBoundingClientRect()
      return r.width > 0 && r.height > 0
    }

    function hasBareClass(cls, re) {
      var parts = String(cls || '').trim().split(/\s+/)
      for (var i = 0; i < parts.length; i++) {
        var t = parts[i]
        if (!t || t.indexOf(':') !== -1) continue
        if (re.test(t)) return true
      }
      return false
    }

    function findVisibleSettingsDialog() {
      var dlgs = doc.querySelectorAll('[role="dialog"], .agy-dialog, .settings-modal-container')
      var fallback = null
      for (var i = 0; i < dlgs.length; i++) {
        var d = dlgs[i]
        if (!isElementVisible(d)) continue
        if (d.closest && d.closest('[data-ag-pulse-bar], .mochi-sys')) continue
        if (q('input[type="search"], input[placeholder*="Search" i], input[placeholder*="搜索"], [data-testid*="settings-nav-item" i], [data-mochi-settings-body], [data-hos-settings-body]', d)) {
          return d
        }
        if (!fallback) fallback = d
      }
      return fallback
    }

    function findAppearancePanel() {
      var targets = { Appearance: 1, '外观': 1, '外觀': 1, '外観': 1 }
      var dlg = findVisibleSettingsDialog()
      var rootScope = dlg || doc
      var headings = rootScope.querySelectorAll('div.p-6 h1, div.p-6 h2, div.p-6 h3, [role="dialog"] h1, [role="dialog"] h2, [role="dialog"] h3, [data-mochi-settings-body] h2, [data-hos-settings-body] h2')
      for (var i = 0; i < headings.length; i++) {
        var h = headings[i]
        if (h.closest && (h.closest('aside') || h.closest('nav'))) continue
        if (hasBareClass(h.className, /^sr-only$/)) continue
        var t = (h.textContent || '').trim()
        if (targets[t]) return h.closest('div.p-6') || h.parentElement
      }
      return q('[data-mochi-settings-body], [data-hos-settings-body]')
    }

    function triggerHostActivate(node) {
      if (!node) return
      if (typeof node.click === 'function') node.click()
    }

    function findAppearanceNavButton(dlg) {
      if (!dlg) return null
      var btns = dlg.querySelectorAll('button, [role="tab"]')
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i]
        var tid = (b.getAttribute('data-testid') || '').toLowerCase()
        var txt = (b.textContent || '').trim()
        if (tid.indexOf('appearance') !== -1 || txt === 'Appearance' || txt === '外观' || txt === '外觀' || txt === '外観') {
          return b
        }
      }
      return null
    }

    function openMochiSettings() {
      function focusSec() {
        mountSettingsSection()
        var sec = doc.getElementById(SETTINGS_SEC_ID)
        if (!sec) return false
        if (typeof sec.scrollIntoView === 'function') sec.scrollIntoView({ behavior: 'smooth', block: 'center' })
        sec.setAttribute('data-mochi-flash', '1')
        if (flashTimer && win.clearTimeout) win.clearTimeout(flashTimer)
        if (win.setTimeout) {
          flashTimer = win.setTimeout(function () {
            flashTimer = 0
            var live = doc.getElementById(SETTINGS_SEC_ID)
            if (live) live.removeAttribute('data-mochi-flash')
          }, 1600)
        }
        return true
      }

      if (focusSec()) return
      var dlg = findVisibleSettingsDialog()
      if (dlg) {
        var navBtn = findAppearanceNavButton(dlg)
        if (navBtn) {
          triggerHostActivate(navBtn)
          if (focusSec()) return
        }
      }
      var openBtn = q('[data-testid="settings-button"], #btn-open-settings, #btn-settings-top')
      if (openBtn) triggerHostActivate(openBtn)
      if (openSettingsTimer && win.clearTimeout) win.clearTimeout(openSettingsTimer)
      if (win.setTimeout) {
        openSettingsTimer = win.setTimeout(function () {
          openSettingsTimer = 0
          var d = findVisibleSettingsDialog()
          if (d) {
            var nb = findAppearanceNavButton(d)
            if (nb) triggerHostActivate(nb)
          }
          focusSec()
        }, 60)
      }
    }

    function collectSidebarRadar() {
      var rows = doc.querySelectorAll('[data-testid="conversation-row-sidebar"]')
      var bgRunningRows = []
      var unreadRows = []
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i]
        if (q('[data-testid="status-loading-spinner"]', r)) bgRunningRows.push(r)
        else if (q('[data-agent-state-dot]', r)) unreadRows.push(r)
      }
      var waitingNode = q('[data-testid="waiting-confirmation-card"], .proceed-button')
      return { bgRunningRows: bgRunningRows, unreadRows: unreadRows, waitingNode: waitingNode }
    }

    function makeCompanionSvg() {
      var svg = svgEl('svg', { viewBox: '0 0 80 80', 'aria-hidden': 'true' })
      svg.appendChild(svgEl('ellipse', { cx: '40', cy: '66', rx: '22', ry: '5', fill: 'currentColor', opacity: '0.12' }))
      svg.appendChild(svgEl('path', {
        d: 'M16 49 C16 30 27 21 40 21 C53 21 64 30 64 49 C64 60 55 64 40 64 C25 64 16 60 16 49 Z',
        fill: '#ffffff',
        stroke: 'currentColor',
        'stroke-opacity': '0.18',
        'stroke-width': '1.6'
      }))
      svg.appendChild(svgEl('circle', { cx: '32', cy: '45', r: '2.4', fill: '#3d2c28' }))
      svg.appendChild(svgEl('circle', { cx: '48', cy: '45', r: '2.4', fill: '#3d2c28' }))
      svg.appendChild(svgEl('ellipse', { cx: '26.5', cy: '50', rx: '3.6', ry: '2.1', fill: '#ff8a7a', opacity: '0.45' }))
      svg.appendChild(svgEl('ellipse', { cx: '53.5', cy: '50', rx: '3.6', ry: '2.1', fill: '#ff8a7a', opacity: '0.45' }))
      svg.appendChild(svgEl('path', { d: 'M37 48 Q40 51 43 48', stroke: '#3d2c28', 'stroke-width': '1.8', 'stroke-linecap': 'round', fill: 'none' }))
      return svg
    }

    function ensureSidebarParts() {
      var sb = findSidebarColumn()
      if (!sb) return
      var sbStack = findSidebarStack(sb)
      if (sbStack) sbStack.setAttribute('data-mochi-sb-stack', '1')

      var newBtn = q('[data-testid="new-conversation-button"]')
      if (newBtn && newBtn.parentNode && !q('.mochi-brand-flow')) {
        var anchor = newBtn
        while (
          anchor.parentElement &&
          anchor.parentElement !== sb &&
          anchor.parentElement !== sbStack &&
          win.getComputedStyle &&
          win.getComputedStyle(anchor.parentElement).flexDirection === 'row'
        ) {
          anchor = anchor.parentElement
        }
        if (anchor.parentNode) {
          var brand = el('div', { className: 'mochi-brand-flow', 'aria-hidden': 'true' }, [
            el('span', { className: 'm-title', textContent: 'Antigravity' }),
            el('span', { className: 'm-badge', textContent: 'mochi' })
          ])
          anchor.parentNode.insertBefore(brand, anchor)
        }
      }

      if (!q(':scope > .mochi-sys', sbStack)) {
        var clkSpan = el('span', { className: 'clk', textContent: '--:--:--' })
        var cmdBtn = el('button', {
          type: 'button',
          className: 'mochi-sys-act mochi-cmd',
          title: '打开设置 → 外观 → Tiny Mochi',
          onclick: function (e) {
            if (e && e.stopPropagation) e.stopPropagation()
            openMochiSettings()
          }
        }, [el('span', { textContent: 'mochi · 设置' })])

        var pulsePeek = el('span', { className: 'mochi-pulse-peek', hidden: '' })
        var pulseRow = el('div', { className: 'mochi-pulse', role: 'toolbar', 'aria-label': 'Pulse telemetry', hidden: '' })

        var btnBgRun = el('button', {
          type: 'button',
          className: 'mochi-sys-act mochi-bgrun',
          hidden: '',
          onclick: function (e) {
            if (e && e.stopPropagation) e.stopPropagation()
            var rows = collectSidebarRadar().bgRunningRows
            if (!rows.length) return
            var target = rows[radarRunIdx % rows.length]
            radarRunIdx = (radarRunIdx + 1) % rows.length
            if (typeof target.click === 'function') target.click()
          }
        })
        var btnUnread = el('button', {
          type: 'button',
          className: 'mochi-sys-act mochi-unread',
          hidden: '',
          onclick: function (e) {
            if (e && e.stopPropagation) e.stopPropagation()
            var rows = collectSidebarRadar().unreadRows
            if (!rows.length) return
            var target = rows[radarUnreadIdx % rows.length]
            radarUnreadIdx = (radarUnreadIdx + 1) % rows.length
            if (typeof target.click === 'function') target.click()
          }
        })

        var sys = el('div', { className: 'mochi-sys', 'data-ag-no-i18n': '' }, [
          el('div', { className: 'r mochi-head' }, [cmdBtn, pulsePeek, pulseRow, clkSpan]),
          el('div', { className: 'r mochi-radar' }, [
            el('span', { className: 'st-txt', textContent: 'ready' }),
            el('span', { className: 'mochi-tele' }, [btnBgRun, btnUnread])
          ])
        ])
        sbStack.appendChild(sys)
      }
    }

    function ensureHero() {
      var home = q('.agy-home, [data-mochi-slot="home"]')
      if (isElementVisible(home)) doc.body.setAttribute('data-mochi-home', '1')
      else doc.body.removeAttribute('data-mochi-home')

      if (!home) return
      var greeting = q('[data-testid="home-greeting"]', home)
      if (!greeting) return
      var existingComp = q(':scope > .mochi-companion', greeting)
      if (!S.companion) {
        if (existingComp) existingComp.remove()
        return
      }
      if (!existingComp) {
        var comp = el('div', { className: 'mochi-companion', 'aria-hidden': 'true' }, [
          makeCompanionSvg(),
          el('span', { className: 'mochi-hero-sub', textContent: '软糯待命中 · 随时开始' })
        ])
        greeting.insertBefore(comp, greeting.firstChild)
      }
    }

    function syncSeasonalComposer() {
      var hosts = doc.querySelectorAll('[data-testid="agent-input-box"], #antigravity\\.agentSidePanelInputBox')
      for (var i = 0; i < hosts.length; i++) {
        var host = hosts[i]
        if (S.seasonal === 'off') {
          host.removeAttribute('data-mochi-seasonal-host')
          host.style.removeProperty('--mochi-seasonal-top')
          host.style.removeProperty('--mochi-seasonal-clip-b')
          continue
        }
        var ov = q('[data-testid="holiday-snow-overlay"], [data-testid*="seasonal-"][data-testid*="overlay"]', host)
        var card = q('.surface-composer-card', host)
        if (ov && card) {
          host.setAttribute('data-mochi-seasonal-host', '1')
          var hr = host.getBoundingClientRect()
          var cr = card.getBoundingClientRect()
          var topPx = (hr.height > 0 && cr.height > 0) ? Math.max(0, Math.round(cr.top - hr.top)) : 0
          host.style.setProperty('--mochi-seasonal-top', topPx + 'px')
          var cv = q('canvas', ov)
          if (cv && cr.height > 0) {
            var cvr = cv.getBoundingClientRect()
            var clipB = cvr.height > 0 ? Math.max(0, Math.ceil(cvr.bottom - cr.top)) : 0
            host.style.setProperty('--mochi-seasonal-clip-b', clipB + 'px')
          }
        } else {
          host.removeAttribute('data-mochi-seasonal-host')
          host.style.removeProperty('--mochi-seasonal-top')
          host.style.removeProperty('--mochi-seasonal-clip-b')
        }
      }
    }

    function makePulseGlyphSvg(cardId) {
      var svg = svgEl('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' })
      if (cardId === 'speed') {
        svg.appendChild(svgEl('path', { d: 'M2 8.5h2.5l1.8-4.5 2.6 8 1.9-3.5H14', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
      } else if (cardId === 'cache') {
        svg.appendChild(svgEl('rect', { x: '2.5', y: '3', width: '11', height: '4', rx: '2' }))
        svg.appendChild(svgEl('rect', { x: '2.5', y: '9', width: '11', height: '4', rx: '2' }))
      } else {
        svg.appendChild(svgEl('rect', { x: '2.5', y: '2.5', width: '11', height: '11', rx: '3.5' }))
        svg.appendChild(svgEl('rect', { 'class': 'p-fill', x: '4.5', y: '6.5', width: '7', height: '5', rx: '1.5' }))
      }
      return svg
    }

    function extractPulseChipMeta(pulseNode, chip) {
      var sr = pulseNode.shadowRoot
      var id = chip.getAttribute('data-card') || ''
      var expanded = chip.getAttribute('aria-expanded') === 'true'
      var key = id.slice(0, 3).toUpperCase()
      var val = '—'
      var tone = ''
      if (id === 'speed') {
        key = 'SPD'
        var tpsEl = q('#tps', chip)
        val = tpsEl ? (tpsEl.textContent || '').trim() : '—'
        if (chip.getAttribute('data-running') === 'true') tone = 'live'
      } else if (id === 'cache') {
        key = 'TOK'
        var numEl = q('#cache-total-num', chip)
        val = numEl ? (numEl.textContent || '').trim() : '—'
      } else if (id === 'quota') {
        key = 'QTA'
        var qEl = q('#quota-text', chip)
        var qMatch = /(\d+%)/.exec(qEl ? qEl.textContent || '' : '')
        if (qMatch) val = qMatch[1]
        var pct = parseInt(val, 10)
        if (!isNaN(pct) && pct <= 10) tone = 'danger'
        else if (!isNaN(pct) && pct <= 25) tone = 'warn'
      } else if (id === 'context') {
        key = 'CTX'
        var ctxEl = q('#context-percent', chip)
        val = ctxEl ? (ctxEl.textContent || '').trim() : '—'
        var cPct = parseInt(val, 10)
        var cAlert = chip.getAttribute('data-alert') || ''
        if (cAlert === 'danger' || (!isNaN(cPct) && cPct >= 90)) tone = 'danger'
        else if (cAlert === 'warning' || (!isNaN(cPct) && cPct >= 75)) tone = 'warn'
      }
      var tip = (chip.getAttribute('title') || key + ' ' + val).trim()
      if (sr && !tip) tip = key
      return { id: id, key: key, val: val, peek: key + ' ' + val, tone: tone, expanded: expanded, tip: tip }
    }

    function teardownPulseBridge() {
      var bars = doc.querySelectorAll('[data-ag-pulse-bar],[data-mochi-pulse-docked]')
      for (var i = 0; i < bars.length; i++) {
        var n = bars[i]
        n.removeAttribute('data-mochi-pulse-docked')
        if (n.style && typeof n.style.removeProperty === 'function') {
          n.style.removeProperty('--mochi-pulse-x')
          n.style.removeProperty('--mochi-pulse-b')
        }
        if (n.shadowRoot) {
          var st = q('#' + PULSE_STYLE_ID, n.shadowRoot)
          if (st) st.remove()
        }
      }
    }

    function schedulePulseSync() {
      if (pulseSyncTimer && win.clearTimeout) win.clearTimeout(pulseSyncTimer)
      if (win.setTimeout) {
        pulseSyncTimer = win.setTimeout(function () {
          pulseSyncTimer = 0
          if (started && S.enabled) syncPulseBridge()
        }, 16)
      }
    }

    function syncPulseBridge() {
      var sys = q('.mochi-sys')
      var pulseRow = sys ? q('.mochi-pulse', sys) : null
      var peekEl = sys ? q('.mochi-pulse-peek', sys) : null
      var headRow = sys ? q('.mochi-head', sys) : null
      var radarRow = sys ? q('.mochi-radar', sys) : null
      var clkEl = sys ? q('.clk', sys) : null
      var allBars = doc.querySelectorAll('[data-ag-pulse-bar="true"]')

      function placeClock(withPulse) {
        if (!clkEl || !headRow || !radarRow) return
        var target = withPulse ? radarRow : headRow
        if (clkEl.parentElement !== target) target.appendChild(clkEl)
      }

      if (!sys || !pulseRow || !allBars.length) {
        if (pulseRow) setHidden(pulseRow, true)
        if (peekEl) setHidden(peekEl, true)
        placeClock(false)
        return
      }

      var isDark = isHostDark()
      var sig = VERSION + '|' + S.variant + '|' + S.accent + '|' + S.frost + '|' + (isDark ? 'dark' : 'light')
      var sysRect = sys.getBoundingClientRect ? sys.getBoundingClientRect() : null
      var winH = win.innerHeight || 900
      var anchorX = (sysRect && sysRect.width > 0) ? Math.max(8, Math.round(sysRect.left)) : 10
      var anchorB = (sysRect && sysRect.height > 0 && sysRect.top > 0) ? Math.max(12, Math.round(winH - sysRect.top + 8)) : 68

      var primaryBar = doc.getElementById('ag-pulse-status-bar') || allBars[0]
      var shadowCss = null
      for (var i = 0; i < allBars.length; i++) {
        var barNode = allBars[i]
        if (!barNode.shadowRoot) continue
        barNode.setAttribute('data-mochi-pulse-docked', '1')
        barNode.style.setProperty('--mochi-pulse-x', anchorX + 'px')
        barNode.style.setProperty('--mochi-pulse-b', anchorB + 'px')
        var st = q('#' + PULSE_STYLE_ID, barNode.shadowRoot)
        if (!st) {
          st = el('style', { id: PULSE_STYLE_ID })
          barNode.shadowRoot.appendChild(st)
        }
        if (st.getAttribute('data-mochi-sig') !== sig) {
          if (shadowCss === null) shadowCss = buildPulseShadowCss(S, isDark)
          st.textContent = shadowCss
          st.setAttribute('data-mochi-sig', sig)
        }
      }

      if (!primaryBar || !primaryBar.shadowRoot) {
        setHidden(pulseRow, true)
        placeClock(false)
        return
      }

      var rawChips = primaryBar.shadowRoot.querySelectorAll('[data-card]')
      var metas = []
      for (var ci = 0; ci < rawChips.length; ci++) {
        if (!rawChips[ci].hidden) metas.push(extractPulseChipMeta(primaryBar, rawChips[ci]))
      }
      if (!metas.length) {
        setHidden(pulseRow, true)
        placeClock(false)
        return
      }

      setHidden(pulseRow, false)
      placeClock(true)

      var existingBtns = pulseRow.querySelectorAll('.mochi-pulse-chip')
      if (existingBtns.length !== metas.length) {
        while (pulseRow.firstChild) pulseRow.removeChild(pulseRow.firstChild)
        for (var nb = 0; nb < metas.length; nb++) {
          ;(function (cardId) {
            var btn = el('button', {
              type: 'button',
              className: 'mochi-pulse-chip',
              'data-pulse-id': cardId,
              onclick: function (e) {
                if (e && e.stopPropagation) e.stopPropagation()
                var hostNode = doc.getElementById('ag-pulse-status-bar') || q('[data-ag-pulse-bar="true"]')
                if (!hostNode || !hostNode.shadowRoot) return
                var liveChip = hostNode.shadowRoot.querySelector('[data-card="' + cardId + '"]')
                if (!liveChip) return
                if (liveChip.getAttribute('aria-expanded') === 'true') {
                  try { doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) } catch (err) { /* noop */ }
                } else {
                  liveChip.click()
                }
                schedulePulseSync()
              }
            }, [makePulseGlyphSvg(cardId), el('span', { className: 'pv' })])
            pulseRow.appendChild(btn)
          })(metas[nb].id)
        }
        existingBtns = pulseRow.querySelectorAll('.mochi-pulse-chip')
      }

      for (var ui = 0; ui < metas.length; ui++) {
        var meta = metas[ui]
        var bEl = existingBtns[ui]
        var pvEl = q('.pv', bEl)
        if (pvEl && pvEl.textContent !== meta.val) pvEl.textContent = meta.val
        if (meta.expanded) bEl.setAttribute('data-active', '1')
        else bEl.removeAttribute('data-active')
        if (meta.tone) bEl.setAttribute('data-tone', meta.tone)
        else bEl.removeAttribute('data-tone')
        bEl.setAttribute('title', meta.tip)
        bEl.setAttribute('aria-expanded', String(Boolean(meta.expanded)))
      }
    }

    function polishConversationArtifacts() {
      var cvs = doc.querySelectorAll('[data-testid="conversation-view"], [data-mochi-slot="conversation"]')
      for (var ci = 0; ci < cvs.length; ci++) {
        var cv = cvs[ci]
        var boxes = cv.querySelectorAll('[data-testid="bubble-artifact-card"], [data-testid="artifact-card"], .artifact-card')
        for (var bi = 0; bi < boxes.length; bi++) {
          boxes[bi].setAttribute('data-mochi-artifact-box', '1')
        }
        var pills = cv.querySelectorAll('[data-testid="entity-pill"], [data-testid="resource-link"], .inline-pill')
        for (var pi = 0; pi < pills.length; pi++) {
          var pill = pills[pi]
          if (pill.closest && pill.closest('[data-mochi-artifact-box="1"]')) continue
          pill.setAttribute('data-mochi-pill', '1')
        }
      }
    }

    function syncSettingsSectionUi(sec) {
      if (!sec) return
      sec.querySelectorAll('button[data-mochi-key]').forEach(function (btn) {
        var k = btn.getAttribute('data-mochi-key')
        btn.setAttribute('aria-checked', String(Boolean(S[k])))
      })
      sec.querySelectorAll('button[data-mochi-variant-opt]').forEach(function (btn) {
        btn.setAttribute('aria-checked', String(S.variant === btn.getAttribute('data-mochi-variant-opt')))
      })
      sec.querySelectorAll('button[data-mochi-frost-opt]').forEach(function (btn) {
        btn.setAttribute('aria-checked', String(S.frost === btn.getAttribute('data-mochi-frost-opt')))
      })
      sec.querySelectorAll('button[data-mochi-seasonal-opt]').forEach(function (btn) {
        btn.setAttribute('aria-checked', String(S.seasonal === btn.getAttribute('data-mochi-seasonal-opt')))
      })
      var fillEl = q('.mochi-cp-fill', sec)
      if (fillEl) fillEl.style.setProperty('background', S.accent)
      var colorInp = q('.mochi-cp-color', sec)
      if (colorInp && colorInp.value !== S.accent) {
        colorInp.value = S.accent
        colorInp.setAttribute('value', S.accent)
      }
      var hexInp = q('.mochi-cp-hex', sec)
      if (hexInp && doc.activeElement !== hexInp) {
        var up = S.accent.toUpperCase()
        hexInp.value = up
        hexInp.setAttribute('value', up)
      }
      var resetBtn = q('.mochi-cp-reset', sec)
      if (resetBtn) {
        if (S.accent === DEFAULT_ACCENT) resetBtn.setAttribute('disabled', '')
        else resetBtn.removeAttribute('disabled')
      }
    }

    function mountSettingsSection() {
      var panel = findAppearancePanel()
      if (!panel) return
      var existing = doc.getElementById(SETTINGS_SEC_ID)
      if (existing && panel.contains(existing)) {
        syncSettingsSectionUi(existing)
        return
      }
      if (existing) existing.remove()

      function makeSwitch(key, label) {
        return el('button', {
          type: 'button',
          className: 'sw',
          role: 'switch',
          'data-mochi-key': key,
          'aria-checked': String(Boolean(S[key])),
          'aria-label': label,
          onclick: function () {
            var patch = {}
            patch[key] = !S[key]
            updateSettings(patch)
          }
        })
      }

      function makeRow(title, desc, ctrl) {
        return el('div', { className: 'row' }, [
          el('div', null, [el('b', { textContent: title }), desc ? el('small', { textContent: desc }) : null]),
          ctrl
        ])
      }

      var variantCtrl = el('div', { className: 'mochi-seg', role: 'radiogroup', 'aria-label': '麻糬风格变体' }, [
        ['peach', '白桃奶冻'],
        ['cloud', '晴空云朵'],
        ['matcha', '抹茶奶盖'],
        ['candy', '液态玻璃糖']
      ].map(function (pair) {
        return el('button', {
          type: 'button',
          role: 'radio',
          'data-mochi-variant-opt': pair[0],
          'aria-checked': String(S.variant === pair[0]),
          textContent: pair[1],
          onclick: function () { updateSettings({ variant: pair[0] }) }
        })
      }))

      var frostCtrl = el('div', { className: 'mochi-seg', role: 'radiogroup', 'aria-label': '毛玻璃层次' }, [
        ['soft', '轻雾'],
        ['medium', '标准'],
        ['deep', '浓磨砂']
      ].map(function (pair) {
        return el('button', {
          type: 'button',
          role: 'radio',
          'data-mochi-frost-opt': pair[0],
          'aria-checked': String(S.frost === pair[0]),
          textContent: pair[1],
          onclick: function () { updateSettings({ frost: pair[0] }) }
        })
      }))

      var seasonalCtrl = el('div', { className: 'mochi-seg', role: 'radiogroup', 'aria-label': '季节特效' }, [
        ['color', '原色'],
        ['mono', '单色'],
        ['off', '屏蔽']
      ].map(function (pair) {
        return el('button', {
          type: 'button',
          role: 'radio',
          'data-mochi-seasonal-opt': pair[0],
          'aria-checked': String(S.seasonal === pair[0]),
          textContent: pair[1],
          onclick: function () { updateSettings({ seasonal: pair[0] }) }
        })
      }))

      var swatchFill = el('i', { className: 'mochi-cp-fill' })
      swatchFill.style.setProperty('background', S.accent)

      var colorInput = el('input', {
        type: 'color',
        className: 'mochi-cp-color',
        value: S.accent,
        'aria-label': '选择自定义强调色',
        oninput: function (e) {
          var norm = normalizeAccentHex(e && e.target ? e.target.value : colorInput.value)
          if (norm) updateSettings({ accent: norm }, true)
        },
        onchange: function (e) {
          var norm = normalizeAccentHex(e && e.target ? e.target.value : colorInput.value)
          if (norm) updateSettings({ accent: norm }, false)
        }
      })

      var hexInput = el('input', {
        type: 'text',
        className: 'mochi-cp-hex',
        maxlength: '7',
        spellcheck: 'false',
        value: S.accent.toUpperCase(),
        'aria-label': '强调色十六进制色值',
        oninput: function (e) {
          var raw = String((e && e.target ? e.target.value : hexInput.value) || '').trim()
          if (/^#?[0-9a-f]{6}$/i.test(raw)) {
            var norm = normalizeAccentHex(raw)
            if (norm) updateSettings({ accent: norm })
          }
        },
        onblur: function () {
          var norm = normalizeAccentHex(hexInput.value)
          if (norm) updateSettings({ accent: norm })
          hexInput.value = S.accent.toUpperCase()
        }
      })

      var resetBtn = el('button', {
        type: 'button',
        className: 'mochi-cp-reset',
        textContent: '重置',
        onclick: function () { updateSettings({ accent: DEFAULT_ACCENT }) }
      })
      if (S.accent === DEFAULT_ACCENT) resetBtn.setAttribute('disabled', '')

      var colorPickerCtrl = el('div', { className: 'mochi-cp' }, [
        el('label', { className: 'mochi-cp-swatch', title: '点击选色' }, [swatchFill, colorInput]),
        hexInput,
        resetBtn
      ])

      var sec = el('section', { id: SETTINGS_SEC_ID, 'data-ag-no-i18n': '' }, [
        el('div', { className: 'mochi-sec-head' }, [
          el('span', { className: 'mochi-sec-title', textContent: 'Tiny Mochi' }),
          el('span', { className: 'mochi-sec-ver', textContent: 'v' + VERSION })
        ]),
        el('div', { className: 'k', textContent: '皮肤与毛玻璃' }),
        makeRow('启用 Tiny Mochi', '关掉后立即恢复 Antigravity 原生界面，无需重启。', makeSwitch('enabled', '启用 Tiny Mochi')),
        makeRow('风味主题', '四套 Q 弹温馨配色与玻璃质感变体。', variantCtrl),
        makeRow('毛玻璃厚度', '控制 macOS Vibrancy 模糊深度。', frostCtrl),
        makeRow('强调色', '点击色块呼出取色器或输入 #RRGGBB。', colorPickerCtrl),
        makeRow('季节特效', '适配官方节日输入框积雪高度。', seasonalCtrl),
        el('div', { className: 'k', textContent: '陪伴与手感' }),
        makeRow('主页麻糬伴侣', '在空会话主页显示呼吸小麻糬。', makeSwitch('companion', '主页麻糬伴侣')),
        makeRow('减弱动效', '关闭悬浮动画与弹簧过冲，系统减动画时同步生效。', makeSwitch('reduceMotion', '减弱动效')),
        el('div', { className: 'note', textContent: '浅色与深色毛玻璃自动跟随 Antigravity「外观」切换。' })
      ])

      panel.appendChild(sec)
    }

    function applyAttrs() {
      var h = doc.documentElement
      var b = doc.body
      h.setAttribute('data-mochi-root', '')
      h.setAttribute('data-mochi-platform', detectPlatform())
      b.setAttribute('data-mochi', '')
      b.setAttribute('data-mochi-variant', S.variant || DEFAULT_VARIANT)
      b.setAttribute('data-mochi-frost', S.frost || DEFAULT_FROST)
      b.setAttribute('data-mochi-seasonal', S.seasonal || DEFAULT_SEASONAL)
      if (S.reduceMotion) b.setAttribute('data-mochi-motion', 'low')
      else b.removeAttribute('data-mochi-motion')
      syncThemeAttr()
    }

    function pad(n) { return (n < 10 ? '0' : '') + n }

    function tick() {
      var d = new Date()
      var clk = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
      var sys = q('.mochi-sys')
      if (sys) {
        var clkEl = q('.clk', sys)
        if (clkEl && clkEl.textContent !== clk) clkEl.textContent = clk
        var radar = collectSidebarRadar()
        var bgBtn = q('.mochi-bgrun', sys)
        if (bgBtn) {
          if (radar.bgRunningRows.length) {
            bgBtn.textContent = radar.bgRunningRows.length + ' running'
            setHidden(bgBtn, false)
          } else {
            setHidden(bgBtn, true)
          }
        }
        var unBtn = q('.mochi-unread', sys)
        if (unBtn) {
          if (radar.unreadRows.length) {
            unBtn.textContent = radar.unreadRows.length + ' unread'
            setHidden(unBtn, false)
          } else {
            setHidden(unBtn, true)
          }
        }
      }
    }

    function ensureAll() {
      raf = 0
      mountSettingsSection()
      if (!started || !S.enabled) return
      syncThemeAttr()
      ensureSidebarParts()
      ensureHero()
      syncSeasonalComposer()
      syncPulseBridge()
      polishConversationArtifacts()
    }

    function schedule() {
      if (!raf) raf = win.requestAnimationFrame(ensureAll)
    }

    function onDocClick() {
      schedule()
      schedulePulseSync()
      if (win.setTimeout) win.setTimeout(schedule, 50)
    }

    function onDocKeyDown(e) {
      if (e && e.key === 'Escape') schedulePulseSync()
    }

    function onWinResize() {
      syncSeasonalComposer()
      syncPulseBridge()
    }

    function removeSkinNodesAndAttrs() {
      if (chrome) { chrome.remove(); chrome = null }
      teardownPulseBridge()
      doc.querySelectorAll('.mochi-brand-flow,.mochi-sys,.mochi-companion').forEach(function (n) { n.remove() })
      var customAttrs = [
        'data-mochi-sb-stack',
        'data-mochi-seasonal-host',
        'data-mochi-pill',
        'data-mochi-artifact-box'
      ]
      doc.querySelectorAll('[' + customAttrs.join('],[') + ']').forEach(function (n) {
        if (n.style && typeof n.style.removeProperty === 'function') {
          n.style.removeProperty('--mochi-seasonal-top')
          n.style.removeProperty('--mochi-seasonal-clip-b')
        }
        for (var i = 0; i < customAttrs.length; i++) n.removeAttribute(customAttrs[i])
      })
      ;['data-mochi-root', 'data-mochi-theme', 'data-mochi-platform'].forEach(function (a) { doc.documentElement.removeAttribute(a) })
      ;['data-mochi', 'data-mochi-theme', 'data-mochi-variant', 'data-mochi-frost', 'data-mochi-seasonal', 'data-mochi-motion', 'data-mochi-home'].forEach(function (a) { doc.body.removeAttribute(a) })
    }

    function startSkin() {
      if (started || destroyed || !S.enabled) return
      if (!isAntigravityHost()) return
      started = true
      injectCss()
      applyAttrs()
      buildChrome()
      ensureAll()
      win.addEventListener('resize', onWinResize)
      win.addEventListener('pointerup', schedule)
      doc.addEventListener('click', onDocClick, true)
      doc.addEventListener('pointerdown', schedulePulseSync, true)
      doc.addEventListener('keydown', onDocKeyDown, true)
      if (!timer) timer = win.setInterval(tick, 1000)
      tick()
    }

    function pauseSkinKeepSettings() {
      if (!started) return
      started = false
      if (timer) { win.clearInterval(timer); timer = 0 }
      if (openSettingsTimer && win.clearTimeout) { win.clearTimeout(openSettingsTimer); openSettingsTimer = 0 }
      if (pulseSyncTimer && win.clearTimeout) { win.clearTimeout(pulseSyncTimer); pulseSyncTimer = 0 }
      if (flashTimer && win.clearTimeout) { win.clearTimeout(flashTimer); flashTimer = 0 }
      win.removeEventListener('resize', onWinResize)
      win.removeEventListener('pointerup', schedule)
      if (doc.removeEventListener) {
        doc.removeEventListener('click', onDocClick, true)
        doc.removeEventListener('pointerdown', schedulePulseSync, true)
        doc.removeEventListener('keydown', onDocKeyDown, true)
      }
      removeSkinNodesAndAttrs()
      injectCss()
    }

    function observeHost() {
      if (!bodyMO && doc.body) {
        bodyMO = new win.MutationObserver(function () {
          if (!started && S.enabled && isAntigravityHost()) startSkin()
          schedule()
        })
        bodyMO.observe(doc.body, { childList: true, subtree: true })
      }
      if (!themeMO && doc.documentElement && doc.body) {
        themeMO = new win.MutationObserver(function () {
          syncThemeAttr()
          if (started && S.enabled) syncPulseBridge()
        })
        themeMO.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-agy-theme'] })
        themeMO.observe(doc.body, { attributes: true, attributeFilter: ['class', 'data-agy-theme', 'data-mochi-demo-theme'] })
      }
      if (!mediaQuery && win.matchMedia) {
        mediaQuery = win.matchMedia('(prefers-color-scheme: dark)')
        if (typeof mediaQuery.addEventListener === 'function') mediaQuery.addEventListener('change', syncThemeAttr)
      }
    }

    function updateSettings(patch, skipBridge) {
      var merged = {}
      for (var k in S) merged[k] = S[k]
      for (var pk in patch) merged[pk] = patch[pk]
      S = sanitizeSettings(merged, S)
      writeLocalSettings(S)
      if (!skipBridge) {
        try {
          var send = win[bindingName]
          if (typeof send === 'function') send(JSON.stringify(S))
        } catch (e) { /* noop */ }
      }
      if (!S.enabled) pauseSkinKeepSettings()
      else if (!started) startSkin()
      else {
        injectCss()
        applyAttrs()
        ensureAll()
      }
      var sec = doc.getElementById(SETTINGS_SEC_ID)
      if (sec) syncSettingsSectionUi(sec)
    }

    function refreshConfig(nextCfg) {
      if (!nextCfg || typeof nextCfg !== 'object') return
      updateSettings(nextCfg, true)
    }

    function boot() {
      if (destroyed) return
      var run = function () {
        if (destroyed) return
        observeHost()
        if (isAntigravityHost()) {
          injectCss()
          if (S.enabled) startSkin()
          else mountSettingsSection()
        } else if (!bootMO && doc.documentElement) {
          bootMO = new win.MutationObserver(function () {
            if (isAntigravityHost()) {
              bootMO.disconnect()
              bootMO = null
              injectCss()
              if (S.enabled) startSkin()
            }
          })
          bootMO.observe(doc.documentElement, { childList: true, subtree: true })
        }
      }
      if (doc.body) run()
      else doc.addEventListener('DOMContentLoaded', run, { once: true })
    }

    function stop() {
      destroyed = true
      started = false
      if (timer) { win.clearInterval(timer); timer = 0 }
      if (openSettingsTimer && win.clearTimeout) { win.clearTimeout(openSettingsTimer); openSettingsTimer = 0 }
      if (pulseSyncTimer && win.clearTimeout) { win.clearTimeout(pulseSyncTimer); pulseSyncTimer = 0 }
      if (flashTimer && win.clearTimeout) { win.clearTimeout(flashTimer); flashTimer = 0 }
      if (raf) { win.cancelAnimationFrame(raf); raf = 0 }
      if (bodyMO) { bodyMO.disconnect(); bodyMO = null }
      if (themeMO) { themeMO.disconnect(); themeMO = null }
      if (bootMO) { bootMO.disconnect(); bootMO = null }
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', syncThemeAttr)
      }
      mediaQuery = null
      win.removeEventListener('resize', onWinResize)
      win.removeEventListener('pointerup', schedule)
      if (doc.removeEventListener) {
        doc.removeEventListener('click', onDocClick, true)
        doc.removeEventListener('pointerdown', schedulePulseSync, true)
        doc.removeEventListener('keydown', onDocKeyDown, true)
      }
      removeSkinNodesAndAttrs()
      var sec = doc.getElementById(SETTINGS_SEC_ID)
      if (sec) sec.remove()
      if (styleTag) { styleTag.remove(); styleTag = null }
      var orphanStyle = q('style[data-plugin-css="' + CSS_ID + '"]')
      if (orphanStyle) orphanStyle.remove()
    }

    return {
      version: VERSION,
      codeHash: codeHash,
      boot: boot,
      start: startSkin,
      stop: stop,
      refreshConfig: refreshConfig,
      getSettings: function () { return sanitizeSettings(S) },
      updateSettings: updateSettings,
      mountSettingsSection: mountSettingsSection
    }
  }

  return {
    NS: NS,
    VERSION: VERSION,
    DEFAULT_VARIANT: DEFAULT_VARIANT,
    DEFAULT_ACCENT: DEFAULT_ACCENT,
    DEFAULTS: DEFAULTS,
    normalizeAccentHex: normalizeAccentHex,
    deriveAccentPalette: deriveAccentPalette,
    sanitizeSettings: sanitizeSettings,
    buildCssText: buildCssText,
    buildPulseShadowCss: buildPulseShadowCss,
    createTinyMochi: createTinyMochi
  }
})
