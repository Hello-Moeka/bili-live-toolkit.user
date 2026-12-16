<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/header/graph.svg?title=bili-live-toolkit&subtitle=Bilibili+Live+Anchor+Status+%26+Star+Order+Toolkit&logo=bilibili&theme=blue&align=left&mode=dark" />
    <img alt="bili-live-toolkit" src="https://shieldcn.dev/header/graph.svg?title=bili-live-toolkit&subtitle=Bilibili+Live+Anchor+Status+%26+Star+Order+Toolkit&logo=bilibili&theme=blue&align=left&mode=light" />
  </picture>
</p>

<p align="center">
  <a href="https://github.com/Hello-Moeka/bili-live-toolkit.user/releases">
    <img src="https://shieldcn.dev/github/release/Hello-Moeka/bili-live-toolkit.user.svg?variant=branded&theme=blue" alt="GitHub release" />
  </a>
  <a href="./LICENSE">
    <img src="https://shieldcn.dev/github/license/Hello-Moeka/bili-live-toolkit.user.svg?variant=secondary" alt="AGPL-3.0-only license" />
  </a>
  <a href="#安装">
    <img src="https://shieldcn.dev/badge/Tampermonkey-Userscript-52525b.svg?variant=secondary&logo=tampermonkey" alt="Tampermonkey Userscript" />
  </a>
  <a href="#缓存服务部署">
    <img src="https://shieldcn.dev/badge/Cache_Server-Node.js-52525b.svg?variant=secondary&logo=nodedotjs" alt="Node.js Cache Server" />
  </a>
</p>

<p align="center">
  <strong>运行于 <code>live.bilibili.com</code> 的 B 站直播辅助脚本与缓存服务</strong> —— 在直播列表与直播间直接展示签约 / 繁星 / 公会状态、双栏实时数据与星光下单入口。
</p>

<p align="center">
  <a href="#核心功能">核心功能</a> ·
  <a href="#安装">安装</a> ·
  <a href="#开关配置">开关配置</a> ·
  <a href="#系统架构">系统架构</a> ·
  <a href="#缓存服务部署">缓存服务部署</a> ·
  <a href="#一键发版">一键发版</a> ·
  <a href="#更新历史">更新历史</a>
</p>

---

> [!NOTE]
> 用户脚本名称为 `主播信息查询合集`，当前版本 `v1.3.5`，匹配 `https://live.bilibili.com/*`，运行时机 `document-end`，支持通过 `update.srelm.cn` 自动检查并拉取更新。

## 适用场景

- 需要在直播广场或分区列表中一眼区分**已签约 / 繁星主播**的公会运营与场控
- 需要在直播间**顶部标题栏与右侧栏**同时查看标题、舰长数、进房量、分区、所属公会与签约状态的执行同学
- 希望减少重复调用 B 站 MCN 接口、通过 **30 天服务端缓存**加速批量查询的团队

## 核心功能

| 模块 | 能力说明 | 挂载 / 实现位置 |
| --- | --- | --- |
| 列表卡片标签 | 自动扫描直播卡片并显示 `已签约 / 未签约`、`繁星 / 普通` 与缓存天数标签；内置防抖监听、并发扫描锁与指数退避重试 | `MutationObserver` + 卡片文字区 |
| 顶部信息栏 | 无外框两行紧凑布局：第一行显示标题、舰长数、进房量；第二行显示分区，并在右侧对齐公会、签约、繁星与缓存时间 | `#head-info-vm .header-center` |
| 右侧信息栏 | 在聊天历史面板上方汇总展示标题、舰长数、进房量、分区、签约 / 繁星状态与缓存时间 | `#aside-area-vm` 等右侧栏容器 |
| 公会归属查询 | 优先请求官方 `room_init` 接口解析主播 UID（失败时兜底 `workers.vrp.moe`），再抓取 `laplace.live/stats` 页面提取所属公会 | `fetchAnchorUid` + `fetchGuild` |
| 星光下单面板 | 仅在主直播间右下角加载可拖拽、可折叠浮窗，基于 `bili_jct` CSRF 校验创建星光推广订单（最少 10 星光，默认延后 5 分钟） | `#starToolWrap` → `createUnionOrder` |
| 缓存服务与后台 | Node.js + Express + `sql.js` 持久化缓存（30 天 TTL），内置 `/admin` Web 管理后台支持分页、统计与检索 | [`server/index.js`](./server/index.js) · [`server/db.js`](./server/db.js) |

> [!WARNING]
> 星光下单面板调用 B 站真实推广接口（`xlive/mcn-interface/v1/union/createUnionOrder`），提交前请务必核对当前房间号、星光数量与开始时间。

## 安装

1. 浏览器安装 **Tampermonkey** 扩展。
2. 选择以下任一方式安装 [`bili-live-toolkit.user.js`](./bili-live-toolkit.user.js)：
   - **在线安装（推荐，支持自动热更新）**：打开 [`https://update.srelm.cn/v1/scripts/bili-live-toolkit/bili-live-toolkit.user.js`](https://update.srelm.cn/v1/scripts/bili-live-toolkit/bili-live-toolkit.user.js) 安装（Tampermonkey 将自动通过 `https://update.srelm.cn/v1/scripts/bili-live-toolkit/bili-live-toolkit.meta.js` 检查版本更新）。
   - **本地安装**：将仓库根目录的 [`bili-live-toolkit.user.js`](./bili-live-toolkit.user.js) 拖入 Tampermonkey 管理面板，或手动新建脚本粘贴保存。
3. 确认脚本 `@match` 匹配 `https://live.bilibili.com/*`。
4. 打开任意 B 站直播页面或直播间，检查卡片标签与顶部 / 右侧信息栏是否正常渲染。

## 开关配置

点击浏览器右上角 Tampermonkey 图标，在脚本菜单中可独立调整 **9 项配置**，所有状态持久化保存至 `localStorage`（`bs_` 前缀）：

- **功能开关（7 项，默认全部开启）**：`标题` / `分区` / `舰长数` / `进房量` / `签约状态` / `下单面板` / `卡片查询`
- **缓存配置（2 项，已预置默认值）**：
  - `缓存服务器`：默认指向项目自带缓存服务地址，开箱即用；留空则关闭缓存直接走 B 站接口
  - `缓存密钥`：已预置默认 Bearer Token；自部署实例时请替换为自己的密钥，留空则不发送鉴权头

> [!IMPORTANT]
> 为保护凭证，本文档不复述脚本中的默认密钥明文。如需自建服务端实例，请按下方流程生成自己的 `server/token.txt` 并在 Tampermonkey 菜单中更新地址与密钥。

## 系统架构

![B站直播工具箱模块架构与数据流](assets/readme/architecture.svg)

- **去重与缓存优先**：卡片与直播间共用内存级 `inflightFetches` Promise 去重；`fetchAnchor` 先请求 `GET /api/anchor`，未命中或异常时回退 B 站 `SearchAnchor` 并将结果异步 `POST` 回写缓存（仅提交 `room_id`、`signed`、`star`）。
- **SPA 切房保活**：每 3 秒检测 `location.pathname` 变化与页面 `<script>` 数据块，按当前 `room_id` 优先匹配，避免切换直播间后残留旧房间指标。
- **规划文档**：定时刷新最旧缓存记录的未合入设计方案见 [定时缓存刷新设计文档](./docs/superpowers/specs/2026-07-26-scheduled-cache-refresh-design.md)。

## 缓存服务部署

[`server/`](./server/) 为可选配套缓存服务端，启用后可将签约 / 繁星查询结果缓存 **30 天**，显著降低 B 站接口请求频次。

### 1. 生成密钥

```bash
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
# 输出示例: a1b2c3d4e5f67890abcdef1234567890
```

将生成的密钥写入 `server/token.txt`（若未提前创建，首次启动服务时也会自动生成随机 16 字节 hex 密钥并打印到控制台）。

### 2. 上传至 VPS 并安装依赖

```bash
scp -r server/ user@your-vps:/opt/bili-cache/
ssh user@your-vps
cd /opt/bili-cache/server
npm install --production
```

### 3. 启动服务

```bash
# 推荐：使用 pm2 后台常驻并在异常退出时自动重启
pm2 start index.js --name bili-cache && pm2 save && pm2 startup

# 前台调试启动（默认监听 3456 端口）
PORT=3456 node index.js
```

> 进程守护与自动重启策略由宿主机进程管理器（如 `pm2` / `systemd`）负责，仓库不再内置进程管理器配置文件。

### 4. 开放端口或配置反向代理

```bash
# 方式一：直接放行端口
sudo ufw allow 3456

# 方式二：Nginx 反向代理到域名（推荐 HTTPS）
# location / { proxy_pass http://127.0.0.1:3456; }
```

### 5. 更新脚本配置

在 Tampermonkey 菜单中分别填入：

- **缓存服务器**：`https://你的域名/` 或 `http://你的IP:3456`
- **缓存密钥**：`server/token.txt` 中的密钥内容

### 缓存管理后台与接口说明

启动服务后访问 `http://你的IP:3456/admin`，输入 Bearer Token 登录（Token 仅保存在浏览器 `sessionStorage`）：

- 分页浏览全部缓存记录（支持每页 `50 / 100 / 200 / 500` 条）与当前页签约 / 繁星统计
- 按 `RoomID` 精确匹配或按 `主播名` 模糊检索（服务端查询）
- `/admin` 页面本身不鉴权，但其拉取数据的 `/api/cache/all` 接口强制校验 Bearer Token

<details>
<summary>查看缓存服务端 HTTP API 接口列表</summary>

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/anchor?rid=123` | Bearer | 查询缓存；命中返回 `{code:0, data:{signed, star, nickname}, cached:true, updated}`（30 天内有效），过期或未命中返回 `404` |
| `POST` | `/api/anchor` | Bearer | 写入或更新缓存；请求体 `{room_id, signed, star, nickname?}`（`room_id` 须为正整数，可选 `nickname` 不超过 50 字符） |
| `GET` | `/api/cache/all?page=1&pageSize=100&q=` | Bearer | 分页检索全部缓存（`pageSize` 上限 `1000`），返回 `{code:0, data, total, page, pageSize}` |
| `GET` | `/admin` | 无 | 返回缓存管理后台 HTML 页面 |

</details>

## 一键发版与测试

### 单元测试

修改脚本解析逻辑或挂载选择器后，可运行 Node 内置测试套件验证核心行为：

```bash
node --test tests/live-page-info.test.cjs
```

### 一键发版（维护者）

双击 [`scripts/一键发版.bat`](./scripts/一键发版.bat) 或在 PowerShell 执行 [`scripts/publish-release.ps1`](./scripts/publish-release.ps1)，脚本将依次执行「单元测试 → `srelm-release publish-userscript` 生成 `.meta.js` 与签名清单 → `srelm-release verify` 校验 → `srelm-release deploy` 上传至上海阿里云」：

```powershell
# 预览将执行的命令与自动解析的版本 / 更新日志（不改动任何文件）
.\scripts\publish-release.ps1 -DryRun

# 仅本地生成 .meta.js、清单与签名校验，不上传服务器
.\scripts\publish-release.ps1 -SkipDeploy

# 完整发版（默认从 README.md 更新历史自动读取当前版本说明，也可手动覆盖）
.\scripts\publish-release.ps1 -Changelog "优化顶部信息栏与缓存同步"
```

- 常用参数：`-KeyPath`（Ed25519 私钥路径）、`-DataDir`（共享发布目录，默认同级 `..\上海Aliyun在线更新服务\local-data`）、`-SkipTests`、`-SkipDeploy`、`-DryRun`。
- 首次发版前需先在同级 `上海Aliyun在线更新服务` 仓库编译 `bin\srelm-release.exe` 并生成 Ed25519 密钥对（如 `.\bin\srelm-release.exe keygen --key-id srelm-ed25519-2026-01 --out-dir keys`）。

## 更新历史

<details>
<summary>展开查看完整版本更新记录（v1.0.5 – v1.3.5）</summary>

| 版本 | 说明 |
| --- | --- |
| 1.3.5 | 接入上海阿里云统一在线更新服务（`update.srelm.cn`），补充 `@updateURL` / `@downloadURL` 支持 Tampermonkey 自动热更新及一键发版脚本 |
| 1.3.4 | 顶部公会信息并入右侧状态组，与签约、繁星和缓存时间对齐，减少第二行中的悬空感 |
| 1.3.3 | 公会查询优先使用 B 站官方房间接口获取主播 UID，Laplace 房间信息仅作兜底，避免登录用户 UID 污染所有房间 |
| 1.3.2 | 公会查询改用房间信息接口获取主播 UID，修复所有房间误用当前登录用户公会的问题 |
| 1.3.1 | 公会数据改用 Laplace 统计页服务端数据，修复旧快照接口长期返回空值 |
| 1.3.0 | 直播间第二行接入公会查询，并放在签约状态之前显示 |
| 1.2.9 | 顶部第二行补充缓存时间，与签约、繁星状态并列显示 |
| 1.2.8 | 顶部信息改为无外框两行布局：标题 / 舰长数 / 进房量，以及分区 / 签约信息 |
| 1.2.7 | 优化顶部信息条视觉层级：统一轻量容器、弱化分隔与标签、减少彩色块，并改善窄屏溢出 |
| 1.2.6 | 在直播间顶部标题栏增加紧凑信息条，显示签约 / 繁星、舰长、进房量、分区和标题 |
| 1.2.5 | 适配 B 站直播网页改版：更新直播卡片、右侧信息栏锚点，恢复主播标签与直播间信息显示 |
| 1.2.4 | 修复直播间信息分散在多个页面脚本时，舰长数和进房量丢失；增加解析回归测试 |
| 1.2.3 | 修复标题 / 分区含 `/` 等字符时 JSON 转义未反转义导致显示乱码 |
| 1.2.2 | 修复进房量读取：改为解析页面 `watched_show.num` |
| 1.2.1 | 右侧信息栏新增进房量显示（位于舰长数后），并增加独立开关 |
| 1.1.0 | 卡片标签可靠性大修：指数退避重试、并发扫描运行锁、防重复标签、提速；新增 `/admin` 与 `/api/cache/all`；admin nickname HTML 转义；服务端写入校验 |
| 1.0.7 | 修复直播间 URL 末尾带斜杠时无法加载信息 |
| 1.0.6 | 代码审计修复：禁用修复、retry 清理、正则跨行、SPA 导航、并发控制、监听清理、空指针保护等 |
| 1.0.5 | 双斜线路径 404 修复；预置默认服务器地址与密钥 |

</details>

## 注意事项与限制

- 依赖 B 站直播页 DOM 结构、内嵌 `<script>` 字段、`xlive/mcn-interface` 接口，以及 `laplace.live/stats`、`workers.vrp.moe` 数据源；页面或接口改版后部分选择器或字段可能失效。
- 默认缓存服务由项目方提供，自建实例请务必在 Tampermonkey 菜单中替换服务器地址与密钥。
- 星光下单调用真实推广接口，提交前请仔细核对房间号、星光数量与时间。

## 许可证

本项目采用 [`AGPL-3.0-only`](./LICENSE) 开源协议。
