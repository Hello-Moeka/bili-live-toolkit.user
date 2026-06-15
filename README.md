# B站直播工具箱

Tampermonkey 用户脚本，运行在 `live.bilibili.com`，提供主播信息查询与星光下单工具。

## 安装

1. 浏览器安装 Tampermonkey 扩展
2. 将 `bili-live-toolkit.user.js` 拖入 Tampermonkey 或复制内容新建脚本
3. 确保 @match 匹配 `https://live.bilibili.com/*`

## 功能

| 功能 | 说明 |
|---|---|
| **主播标签** | 在直播间卡片上显示签约/繁星状态标签 |
| **右侧信息栏** | 直播间右侧显示标题、舰长数、分区、签约/繁星状态 |
| **星光下单** | 右下角浮动面板，可创建星光推广订单 |

## 开关

点击 Tampermonkey 图标 → 菜单中可独立开关 6 个功能：

- 标题 / 分区 / 舰长数 / 签约状态 / 下单面板 / 卡片查询

状态持久化到 `localStorage`。

## 更新历史

| 版本 | 说明 |
|---|---|
| 1.0.2 | 修复卡片数据刷新失败问题；失败自动重试最多 2 次 |
| 1.0.1 | 增加 Tampermonkey 菜单开关；MD3 界面重设计 |
| 1.0.0 | 初始版本：主播标签、右侧信息栏、星光下单面板 |

## 技术说明

- 纯原生 JS，无外部依赖
- 使用 `GM_xmlhttpRequest` 调用 Bilibili API
- 需要登录 B 站（依赖 `bili_jct` cookie 进行 CSRF 验证）
