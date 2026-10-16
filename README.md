# B站直播工具箱

Tampermonkey 用户脚本，运行在 `live.bilibili.com`，提供主播信息查询、缓存加速与星光下单工具。

## 安装

1. 浏览器安装 Tampermonkey 扩展
2. 将 `bili-live-toolkit.user.js` 拖入 Tampermonkey 或复制内容新建脚本
3. 确保 @match 匹配 `https://live.bilibili.com/*`

## 功能

| 功能 | 说明 |
|---|---|
| **主播标签** | 在直播间卡片上显示签约/繁星状态标签 |
| **右侧信息栏** | 直播间右侧显示标题、舰长数、进房量、分区、签约/繁星状态 |
| **星光下单** | 右下角浮动面板，可创建星光推广订单 |
| **缓存加速** | 服务端缓存签约状态 30 天，显示命中提示与"几天前写入" |
| **缓存管理后台** | Web 后台查看全部缓存、搜索、统计 |

## 开关

点击 Tampermonkey 图标 → 菜单中可独立开关 9 项配置：

**功能开关（7 项）**
- ✅/❌ 标题 / 分区 / 舰长数 / 进房量 / 签约状态 / 下单面板 / 卡片查询

**缓存配置（2 项，已预置默认值）**
- 📡/📴 缓存服务器（默认 `https://bilimcncache.srelm.cn/`）
- 🔑/🔒 缓存密钥（已预置）

状态持久化到 `localStorage`，清空值即可禁用对应功能。

## 缓存服务部署

缓存服务可大幅减少 B站 API 请求量，签约/繁星状态缓存 30 天。

### 1. 生成密钥

```bash
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
# 输出如: a1b2c3d4e5f67890abcdef1234567890
```

将密钥写入 `server/token.txt`。

### 2. 上传至 VPS

```bash
scp -r server/ user@your-vps:/opt/bili-cache/
```

### 3. 服务器启动

```bash
ssh user@your-vps
cd /opt/bili-cache/server
npm install --production
# 推荐用进程管理器后台常驻（任选其一）：
# pm2:   pm2 start index.js --name bili-cache && pm2 save && pm2 startup
# 直接：  PORT=3456 node index.js
```

崩溃后会自动重启；进程管理器（pm2 等）可自行配置，项目不再内置配置文件。

### 4. 开放端口 / 反向代理

```bash
# 直接端口
sudo ufw allow 3456

# 或 nginx 反代到域名（推荐 HTTPS）
# location / { proxy_pass http://127.0.0.1:3456; }
```

### 5. 配置用户脚本

Tampermonkey 菜单中：
- 📡 缓存服务器 → 填入 `https://你的域名/` 或 `http://你的IP:3456`
- 🔑 缓存密钥 → 填入 `token.txt` 中的密钥

**默认值已预置**，开箱即用，无需手动配置（仅当部署自己的实例时需修改）。

### 缓存管理后台

启动服务后访问 `http://你的IP:3456/admin`，输入 Bearer Token 登录即可：
- 查看全部缓存记录（房间ID / 主播名 / 签约 / 繁星 / 更新时间）
- 按 RoomID 或主播名搜索
- 统计已签约 / 繁星数量

页面本身不鉴权，但调用的数据接口 `/api/cache/all` 需要 Bearer Token，token 仅存于浏览器 `sessionStorage`。

### API 接口

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| `GET` | `/api/anchor?rid=123` | Bearer | 查缓存，命中返回 `{code:0, data, cached:true, updated}`，未命中 404 |
| `POST` | `/api/anchor` | Bearer | 写入缓存，body: `{room_id, signed, star, nickname}`（room_id 须为正整数，nickname ≤50 字符） |
| `GET` | `/api/cache/all` | Bearer | 返回全部缓存记录，用于管理后台 |
| `GET` | `/admin` | 无 | 返回管理后台 HTML 页面 |

---

## 更新历史

| 版本 | 说明 |
|---|---|
| 1.2.4 | 修复直播间信息分散在多个页面脚本时，舰长数和进房量丢失；增加解析回归测试 |
| 1.2.3 | 修复标题/分区含 `/` 等字符时 JSON `\/`、`\uXXXX` 未反转义导致显示乱码 |
| 1.2.2 | 修复进房量读取：改为解析页面 `watched_show.num`（此前字段名错误导致恒为 0） |
| 1.2.1 | 右侧信息栏新增进房量显示（位于舰长数后），并增加独立开关 |
| 1.1.0 | 卡片标签可靠性大修：指数退避重试（B站API失败 1s→2s→4s…封顶30s 持续重试，DOM未就绪 500ms→1s→2s…封顶15s），消除"个别直播间不显示"；并发扫描运行锁防重复标签；首扫延迟 1.2s→500ms、卡片抖动 2-10ms→1-3ms、B站超时 5s→3s 提速；新增缓存管理后台 `/admin` 与 `/api/cache/all`；admin nickname HTML 转义防存储型 XSS；服务端写入校验 room_id/nickname；`fetchAnchor` 缓存数据类型校验；`getLivePageInfo` 正则收紧 |
| 1.0.7 | 修复直播间URL末尾带斜杠时无法加载信息的问题 |
| 1.0.6 | 完整代码审计修复：`??` 修复禁用、retryMap 同步清理、舰长正则跨行、SPA 导航、并发洪泛、并行 Promise.all、内联事件移除、监听清理、空指针保护、布尔强转、防抖写盘、错误日志 |
| 1.0.5 | 双斜线路径 404 修复；预置默认服务器地址与密钥 |
| 1.0.4 | 缓存服务鉴权 + 命中状态显示 |
| 1.0.3 | 新增 SQLite 缓存服务（GET/POST /api/anchor） |
| 1.0.2 | 修复卡片数据刷新失败问题；失败自动重试最多 2 次 |
| 1.0.1 | 增加 Tampermonkey 菜单开关；MD3 界面重设计 |
| 1.0.0 | 初始版本：主播标签、右侧信息栏、星光下单面板 |

## 技术说明

- 纯原生 JS，无外部依赖
- 使用 `GM_xmlhttpRequest` 调用 Bilibili API
- 需要登录 B 站（依赖 `bili_jct` cookie 进行 CSRF 验证）
- 缓存服务：Node.js + Express + sql.js（WASM SQLite），3 秒防抖写盘 + `SIGINT/SIGTERM` 强制落盘
- 鉴权：Bearer Token（服务端自动生成 32 位 hex 写入 `token.txt`）

## 许可证

本项目为私有项目，未经授权禁止任何形式的使用、复制、修改、分发或商用。
