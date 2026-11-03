# B站直播工具箱

Tampermonkey 用户脚本，运行在 `live.bilibili.com`，提供主播信息查询、缓存加速与星光下单工具。装上后在直播列表与直播间内直接看到签约 / 繁星状态。

用户脚本名 `主播信息查询合集`，当前版本 `1.2.4`，匹配 `https://live.bilibili.com/*`，运行时机 `document-end`。

<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="直播页面示意：主播卡片显示签约与繁星标签，侧栏汇总房间信息和星光下单入口。">
</p>

## 适合谁

- 需要一眼区分已签约 / 繁星主播的公会运营与场控
- 在直播间右侧想同时看到标题、舰长数、进房量、分区的执行同学
- 想少调 B 站接口、用 30 天缓存加速签约状态查询的人

## 能做什么

| 功能 | 说明 |
| --- | --- |
| 主播标签 | 在直播间卡片上显示签约 / 繁星状态标签 |
| 右侧信息栏 | 直播间右侧显示标题、舰长数、进房量、分区、签约 / 繁星状态 |
| 星光下单 | 右下角浮动面板，可创建星光推广订单 |
| 缓存加速 | 服务端缓存签约状态 30 天，显示缓存命中提示与“几天前写入” |
| 缓存管理后台 | Web 后台查看全部缓存、搜索、统计 |

## 开关

点击 Tampermonkey 图标，菜单中可独立开关 9 项配置，状态持久化到 `localStorage`，清空值即禁用对应功能。

**功能开关（7 项）**

标题 / 分区 / 舰长数 / 进房量 / 签约状态 / 下单面板 / 卡片查询

**缓存配置（2 项，已预置默认值）**

- 缓存服务器（默认指向项目自带的缓存服务地址，开箱即用）
- 缓存密钥（已预置默认值；部署自有实例时请替换为自己的密钥）

> 为保护凭证，本说明不复述代码中的默认密钥明文。如需自部署，请按下面流程生成自己的 `token.txt` 并填入菜单。

## 安装

1. 浏览器安装 Tampermonkey 扩展
2. 将 `bili-live-toolkit.user.js` 拖入 Tampermonkey，或复制内容新建脚本保存
3. 确保 `@match` 匹配 `https://live.bilibili.com/*`
4. 打开任意 B 站直播间，检查卡片标签与右侧信息栏是否出现

## 缓存服务部署

缓存服务可大幅减少 B 站 API 请求量，签约 / 繁星状态缓存 30 天。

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

- 缓存服务器：填入 `https://你的域名/` 或 `http://你的IP:3456`
- 缓存密钥：填入 `token.txt` 中的密钥

默认值已预置，开箱即用，仅当部署自己的实例时需修改。

### 缓存管理后台

启动服务后访问 `http://你的IP:3456/admin`，输入 Bearer Token 登录即可：

- 查看全部缓存记录（房间 ID / 主播名 / 签约 / 繁星 / 更新时间）
- 按 RoomID 或主播名搜索
- 统计已签约 / 繁星数量

页面本身不鉴权，但调用的数据接口 `/api/cache/all` 需要 Bearer Token，token 仅存于浏览器 `sessionStorage`。

### API 接口

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/anchor?rid=123` | Bearer | 查缓存，命中返回 `{code:0, data, cached:true, updated}`，未命中 404 |
| `POST` | `/api/anchor` | Bearer | 写入缓存，body: `{room_id, signed, star, nickname}`（room_id 须为正整数，nickname 不超过 50 字符） |
| `GET` | `/api/cache/all` | Bearer | 返回全部缓存记录，用于管理后台 |
| `GET` | `/admin` | 无 | 返回管理后台 HTML 页面 |

## 更新历史（原文）

| 版本 | 说明 |
| --- | --- |
| 1.2.4 | 修复直播间信息分散在多个页面脚本时，舰长数和进房量丢失；增加解析回归测试 |
| 1.2.3 | 修复标题 / 分区含 `/` 等字符时 JSON 转义未反转义导致显示乱码 |
| 1.2.2 | 修复进房量读取：改为解析页面 `watched_show.num` |
| 1.2.1 | 右侧信息栏新增进房量显示（位于舰长数后），并增加独立开关 |
| 1.1.0 | 卡片标签可靠性大修：指数退避重试、并发扫描运行锁、防重复标签、提速；新增 `/admin` 与 `/api/cache/all`；admin nickname HTML 转义；服务端写入校验 |
| 1.0.7 | 修复直播间 URL 末尾带斜杠时无法加载信息 |
| 1.0.6 | 代码审计修复：禁用修复、retry 清理、正则跨行、SPA 导航、并发控制、监听清理、空指针保护等 |
| 1.0.5 | 双斜线路径 404 修复；预置默认服务器地址与密钥 |

## 限制

- 依赖 B 站直播页 DOM 与 `xlive/mcn-interface` 接口；B 站改版后选择器或字段可能失效。
- 默认缓存服务为项目方提供，自有实例请替换服务器地址与密钥。
- 星光下单调用真实推广接口，请核对房间号与金额后再提交。

## 许可证

用户脚本头标明 `Proprietary`。原仓库未附 LICENSE 文件，使用与分发以原仓库声明为准。
