<h1 align="center">Tiny Mochi · for Antigravity</h1>

<p align="center">Google Antigravity 桌面端「Q 弹、可爱、温馨 + macOS 原生风格毛玻璃」主界面皮肤：零第三方依赖、CDP 无损热注入、支持与 <code>agy-harness-os</code> 单命令双向无损互切。</p>

## 特性

- **原生毛玻璃层次**：基于 macOS Vibrancy 半透明材质层级与顶部高光棱线，支持四套风味主题（白桃奶冻 / 晴空云朵 / 抹茶奶盖 / 液态玻璃糖）与浅/暗双色自适应。
- **Q 弹弹簧手感**：按钮、会话行、气泡与 Artifact 交付卡采用弹簧过冲与微扁回弹曲线，空会话页挂载可互动小麻糬伴侣。
- **零依赖安全架构**：基于 Node.js >= 22 原生 WebSocket CDP 与 Sidecar 守护实现，运行期严格 `0 innerHTML`（兼容 Trusted Types），精准过滤只注入主工作台。
- **双向互斥无损互切**：执行 `npm run install:plugin` 或 `npm run inject` 时，自动停掉互斥皮肤 `agy-harness-os` 的 Sidecar 守护进程、将其配置置为停用，并在浏览器端先执行 `window.__agyHarnessOs?.stop?.()` 清场后挂载自身。

## 安装与预览

> 请在系统外部终端执行安装或注入命令，不要在 Antigravity 内部代理会话里操作真实 `~/.gemini`。

```bash
git clone https://github.com/TinyNian/tiny-mochi.git
cd tiny-mochi

# 1. 打开本地互动选型 Demo（4 套气质对比与实时手感试玩）
npm run demo

# 2. 部署插件并启用后台守护 Sidecar（自动清场 agy-harness-os）
npm run install:plugin

# 3. 检查安装与 CDP 状态
npm run status
```

单次调试与卸载：

```bash
npm run inject
npm run remove
npm run uninstall:plugin
```

## 测试

```bash
npm test
```

## 开源许可

[MIT](LICENSE) © 2026 TinyNian
