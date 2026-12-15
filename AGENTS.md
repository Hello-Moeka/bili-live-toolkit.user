# 工作区行为守则（B站直播全功能脚本）

## 版本更新与发布确认（强制执行）

每当在本工作区完成脚本更新开发、更新 `bili-live-toolkit.user.js` 头部 `@version` 与 `README.md` 更新历史，并通过 `node --test tests/live-page-info.test.cjs` 测试后，**必须先停止并主动向用户询问以下两项**（在获得用户明确答复前，严禁擅自执行 `git push` 或远端部署）：

1. **是否提交并推送到 GitHub**：
   - 目标仓库：`Hello-Moeka/bili-live-toolkit.user`。
2. **是否发布到自建上海阿里云在线更新服务器**：
   - 更新服务地址：`https://update.srelm.cn`（`.meta.js` / `.user.js` 供 Tampermonkey 自动更新）。
   - 发布方式：运行 `.\scripts\publish-release.ps1` 或双击 `scripts\一键发版.bat`。
