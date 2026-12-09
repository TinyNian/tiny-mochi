<h1 align="center">Tiny Mochi · for Antigravity</h1>

<p align="center">Google Antigravity 桌面端的「Q 弹温馨 + macOS 原生风格毛玻璃」主界面皮肤，内置 <strong>白桃奶冻</strong>、<strong>晴空云朵</strong>、<strong>黑白芝麻</strong> 与 <strong>液态玻璃糖</strong> 四组双态（浅色 / 深色）配色，零外部依赖、支持与 <code>agy-harness-os</code> 在「设置 → 外观」中同屏共存与实时互切。</p>

<p align="center">
  <img src="screenshots/peach-home.webp" width="32%" alt="Tiny Mochi 白桃奶冻浅色空会话页">
  <img src="screenshots/cloud-home.webp" width="32%" alt="Tiny Mochi 晴空云朵浅色空会话页">
  <img src="screenshots/sesame-home.webp" width="32%" alt="Tiny Mochi 黑白芝麻浅色空会话页">
</p>

## 界面与手感

以下界面由仓库内预览页 [`demo/preview.html`](demo/preview.html) 直接加载真实源码 [`src/client.js`](src/client.js) 渲染生成：

<p align="center">
  <img src="screenshots/peach-conv.webp" width="32%" alt="白桃奶冻：对话流、多介质胶囊、奶冻盒装 Artifact 交付卡与右侧栏">
  <img src="screenshots/sesame-conv-dark.webp" width="32%" alt="黑白芝麻深色：极简黑白灰毛玻璃对话流与 MONO FOLIO 交付卡">
  <img src="screenshots/cloud-dark-settings.webp" width="32%" alt="晴空云朵深色：设置 → 外观中的 Tiny Mochi 控制面板">
</p>

- **四配色精修（白桃奶冻 / 晴空云朵 / 黑白芝麻 / 液态玻璃糖）**：
  - **白桃奶冻 (`peach`)**：三团暖霞柔焦背光透射毛玻璃（`blur 28px / saturate 176%`）、奶油顶部内高光与空气柔影、白桃珊瑚点缀，搭配软弹果冻物理弹簧（刚度 `300` / 阻尼 `14`）、白桃小麻糬伴侣与奶油软垫盒装 Artifact 交付卡。
  - **晴空云朵 (`cloud`)**：贴近 macOS Sequoia 原生空气感的高通透磨砂（`blur 34px / saturate 196%`）、清晰发丝高光描边与晴空天青点缀，搭配轻快气垫弹簧（刚度 `460` / 阻尼 `24`）、呼吸晴空云朵伴侣与 Quick Look 玻璃窗 Artifact 交付卡。
  - **黑白芝麻 (`sesame`)**：极简中性黑白灰毛玻璃（`blur 30px / saturate 136%`），浅色采用白乳毛玻璃配炭黑点缀、深色自动反转为曜石黑磨砂配亮银白点缀，搭配利落软弹弹簧（刚度 `380` / 阻尼 `19`）、黑白芝麻小团子伴侣与 `MONO FOLIO` 盒装交付卡。
  - **液态玻璃糖 (`candy`)**：高透折射水晶玻璃（`blur 22px / saturate 215% / contrast 1.05`），配备 `1.5px` 斜向镂空棱镜折射亮边与鼠标跟随径向透镜流光，搭配高弹水晶糖弹簧（刚度 `390` / 阻尼 `13`）、水晶果冻伴侣与 `LIQUID PRISM` 交付卡。
  - 四组配色均内置浅色与深色毛玻璃层级，自动跟随 Antigravity「外观（Appearance）」设置切换。
- **悬停与按压二阶阻尼弹簧**：剥离宿主 `transition-all` 拖拽干扰，按钮、会话行、多介质文件胶囊、Artifact 交付卡与主页小麻糬均具悬停轻弹浮起、按住微扁蓄力、松手过冲回弹手感（开启「减弱动效」或系统减动画时自动静默）。
- **侧栏、Pulse 停靠与季节特效兼容**：严守单分割线并完整保留拖拽热区；自动探测并折叠 `antigravity-pulse`，以 4 枚等宽圆润胶囊停靠至左侧栏底部，支持配额/上下文分级预警与正上方毛玻璃详情浮卡；原生兼容官方冬日积雪高度校准并隐藏挡手 `Hide snow` 按钮。
- **外观页双主题实时互切**：与 `agy-harness-os` 同时常驻于「设置 → 外观」面板中，未启用的主题自动收起下方细项并保留独立开关；点开其中一套时另一套自动关闭而不消失，无需回终端执行命令即可毫秒级实时互切。

## 安装

需要 **Node.js >= 22.0.0**（零运行期第三方依赖，严守 `0 innerHTML`，兼容 Trusted Types）。

> **请在系统外部终端执行安装或注入命令**，不要在 Antigravity 内部代理会话里操作真实 `~/.gemini`。

```bash
git clone https://github.com/TinyNian/tiny-mochi.git
cd tiny-mochi

# 1. 部署插件到 ~/.gemini/config/plugins/tiny-mochi 并启用后台守护 Sidecar（与 agy-harness-os 同屏共存）
npm run install:plugin

# 2. 检查安装、Sidecar、互斥皮肤与本地 CDP 状态
npm run status
```

若 `npm run status` 提示未检测到本地 CDP 端口，请退出后带本地调试桥启动一次 Antigravity：

- **macOS**：
  ```bash
  open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0
  ```
- **Windows / Linux**：在启动命令末尾加上 `--remote-debugging-port=0`。

单次调试与卸载：

```bash
npm run inject
npm run remove
npm run uninstall:plugin
```

## 设置与本地预览

打开 Antigravity **设置（Settings）→ 外观（Appearance）**，底部会自动挂载 **Tiny Mochi** 设置分节（也可直接点左侧栏左下角 `mochi 设置` 按钮一键跳转高亮）：

- **启用 Tiny Mochi**：随时开关整套皮肤，无需重启。
- **配色方案**：一键切换 `白桃奶冻` / `晴空云朵` / `黑白芝麻` / `液态玻璃糖`。
- **毛玻璃厚度**：提供 `轻雾` / `标准` / `浓磨砂` 三档。
- **强调色**：支持取色器与任意 `#RRGGBB` 自定义（可一键重置回当前配色默认色）。
- **季节特效**：`原色` / `单色` / `屏蔽` 三档。
- **主页小麻糬伴侣 / 减弱弹簧动效**：按需开关陪伴动画与物理回弹。

本地预览与单测：

```bash
# 跑全量单测（源码 0 innerHTML、CSS 配平、Pulse 预警、Artifact 整形、沙盒双向互斥、回环 WebSocket CDP）
npm test

# 启动本地零依赖预览服务器
npm run demo
# 真实源码预览：http://127.0.0.1:8787/demo/preview.html
# 四套选型实验台：http://127.0.0.1:8787/demo/
```

## 开源许可

[MIT](LICENSE) © 2026 TinyNian
