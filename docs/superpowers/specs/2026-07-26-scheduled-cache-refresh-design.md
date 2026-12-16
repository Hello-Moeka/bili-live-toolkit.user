# 定时刷新最早 500 条缓存数据 — 设计文档

> [!NOTE]
> **当前状态：设计草案（尚未合入运行代码）**  
> 当前仓库中的 [`server/index.js`](../../../server/index.js) 与 [`server/db.js`](../../../server/db.js) 尚未实现本文档所述的 `getOldestRoomIds`、`refreshOldestCache` 及每日 `23:40 (UTC+8)` 定时刷新逻辑，请勿将本设计当作已上线行为。

## 目的

缓存服务每天 UTC+8 23:40 自动重新查询 B站 API，刷新 `updated` 最早的 500 条缓存记录，保证缓存数据不会无限老化。无需人工干预、无需前端改动。

## 背景

当前架构：前端用户脚本查询主播签约/繁星状态，命中缓存服务（30 天 TTL）则直接返回，未命中则调 B站 `SearchAnchor` 接口并回写缓存。问题在于——只被访问一次的房间会停留在缓存里，updated 永远不刷新，30 天后 TTL 失效但前端可能不再访问，导致缓存里有"死数据"。

本功能让服务端主动轮询刷新最旧数据，让缓存始终鲜活。

## 触发机制

- **服务端内置定时器**，启动时调度，不暴露任何 HTTP 接口
- 首次触发：启动时计算距离下一个 UTC+8 23:40 的毫秒数，`setTimeout` 一次
- 之后每 24 小时一次：`setInterval(refreshOldestCache, 24 * 3600 * 1000)`
- 时区处理：用 `Date` 计算 `Asia/Shanghai`（UTC+8）的 23:40 时刻，不引入时区库

## 执行流程

```
启动 initDB() 完成
  ↓
调度定时器（首次延迟到下一个 23:40 UTC+8）
  ↓
[23:40 触发] refreshOldestCache()
  ↓
1. 读 server/bili_cookie.txt
   ├─ 缺失 → console.warn 跳过本次，等明天
   └─ 存在 → 继续
2. SELECT room_id FROM anchor_cache ORDER BY updated ASC LIMIT 500
   ├─ 不足 500 条 → 有多少刷多少
   └─ 0 条 → log "无缓存数据" 跳过
3. 串行遍历 room_id：
   ├─ 调 B站 SearchAnchor（带 Cookie header，超时 3s）
   ├─ 成功 → setCache 回写（updated 自动刷新为当前时间）
   ├─ 失败/超时 → 跳过不重试（updated 保持不变，明天仍是旧的会被再次选中）
   └─ 每条间隔 500ms
4. console.log 进度：开始 / 第 N/500 / 完成统计（成功 X 失败 Y）
```

## 配置

- `server/bili_cookie.txt`：纯文本，一行，存放 B站 cookie 字符串（至少含 `SESSDATA=xxx`）
- `server/.gitignore` 加 `bili_cookie.txt`（同 `token.txt` 做法）
- cookie 缺失时服务正常启动，仅刷新任务跳过

## B站 API 调用

- URL：`https://api.live.bilibili.com/xlive/mcn-interface/v1/mcn_mng/SearchAnchor?search_type=3&search={room_id}`
- 方法：GET
- Headers：`Cookie: {bili_cookie.txt 内容}`
- 超时：3 秒（和前端一致）
- 用 Node 原生 `https` 模块，零新依赖
- 响应解析：`JSON.parse` → `data.items[0]` → `{signed: !!is_signed, star: is_star_anchor===1}`（同前端逻辑）

## 失败处理

- **单条失败**：跳过不重试。该条 `updated` 不变，下次刷新（明天）仍是最旧的会被再次选中——天然自愈
- **cookie 缺失**：跳过本次刷新，不影响服务其他功能
- **B站 API 全量失败**（如风控/网络）：500 条全部跳过，log 报警，明天再试
- **刷新过程中服务重启**：下次启动重新调度，不续传

## db.js 改动

新增 `getOldestRoomIds(limit)`：
```js
function getOldestRoomIds(limit) {
    const stmt = db.prepare('SELECT room_id FROM anchor_cache ORDER BY updated ASC LIMIT ?');
    stmt.bind([limit]);
    const ids = [];
    while (stmt.step()) ids.push(stmt.getAsObject().room_id);
    stmt.free();
    return ids;
}
```

导出：`module.exports = { initDB, getCache, setCache, getAllCache, getOldestRoomIds }`

## index.js 改动

1. 顶部 `require` 加 `https` 模块
2. 新增 `refreshOldestCache()` 函数：
   - 读 cookie 文件
   - 调 `getOldestRoomIds(500)`
   - 串行调 B站 API（500ms 间隔）
   - 成功回写 `setCache`
3. 启动时调度：
   ```js
   function scheduleRefresh() {
       const now = new Date();
       // 计算 UTC+8 的当前时间
       const utc8 = new Date(now.getTime() + 8 * 3600 * 1000);
       // 设目标为 UTC+8 的 23:40
       const target = new Date(utc8);
       target.setHours(23, 40, 0, 0);
       if (utc8 >= target) target.setDate(target.getDate() + 1);  // 已过则明天
       // 转回 UTC 毫秒差
       const delay = target.getTime() - utc8.getTime();
       setTimeout(() => {
           refreshOldestCache();
           setInterval(refreshOldestCache, 24 * 3600 * 1000);
       }, delay);
   }
   ```
4. `initDB().then(...)` 启动后调用 `scheduleRefresh()`

## 不改动

- 前端 `bili-live-toolkit.user.js` 完全不动
- 现有 `/api/anchor` GET/POST、`/api/cache/all`、`/admin` 接口不变
- `getAllCache` 不变
- TTL 30 天逻辑不变

## 验证方式

- 启动服务，观察 log 是否显示"刷新已调度，下次触发时间 XXXX"
- 临时把首次延迟改短（如 10 秒）测试一次完整流程
- 故意删 `bili_cookie.txt`，确认 log 警告并跳过
- 刷新后用 admin 后台观察最旧 500 条 updated 是否更新