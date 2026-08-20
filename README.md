# dsh-chat-outline

对话消息大纲 DSH 客户端插件（纯问题导航）。

## 功能

- 右侧边缘常驻「大纲」悬停条，鼠标移入自动滑出大纲面板，移出自动收起；
  图钉固定（移出不收起），Esc / 关闭按钮收起。
- **完整提问索引**：大纲只显示用户提问（`user/message`，含 steering），
  经 `api.sessions.history` 直读会话日志逐页拉取——**完全绕开聊天窗口，
  不改变窗口内容与阅读位置**；首次拉全量，之后增量校正。
- localStorage 按 sessionId 缓存；缓存只是加速层（打开即渲染），
  每次打开静默重拉校正，以日志为真相（压缩移除的提问会被清理）。
- 实时提问经聊天快照（user/steering 节点）合并进索引。
- 按天分组（今天/昨天/日期）+ `HH:MM` 时间戳；打开面板定位到最新提问。
- 点击提问：窗口内直接平滑滚动 + 消息行闪光；窗口外自动逐页 `loadOlder`
  直到目标进入窗口再跳转（上限 20 页），跳转后面板保持展开。
- 压缩检查点投影为「上下文已压缩」分隔标记（可点击跳到检查点）。
- 面板跟随对话滚动高亮当前阅读位置对应的提问。

## 装配

- 槽位：`details`（ui-layout 声明的右侧细节列，session 作用域），`priority: -1`
  遮蔽当前无入口的 ui-conversation DetailsPanel（插件卸载后自动恢复）。
- 纯前端插件（无 host 逻辑），平台 `web`；`inject: ['slots', 'connection', 'sessions']`。
- 注入器 slot 白名单已加入 `details`（dsh-super-injector src/index.ts + lib/index.js）。

## 验证

- `scripts/e2e-verify.mjs`：悬停展开/收起、按天分组、点击跳转、图钉、Esc、缓存写入。
- `scripts/e2e-position.mjs`：打开面板拉取全量历史时聊天窗口 scrollTop/scrollHeight
  完全不变（阅读位置不破坏）；点击窗口外最早提问自动翻窗落地。
- 截图：`e2e-v2-questions.png`（提问列表）、`e2e-v2-jump-landed.png`（翻窗跳转落点）。

## 构建

```bash
bash scripts/build.sh   # junction link + tsc 编译 src → lib
npm run build:client    # tsdown 产出 lib/client.js（ModuleLoader bundle）
npm pack
```

## 开发

```bash
npm install --legacy-peer-deps --cache .npm-cache
npm run typecheck
npm run build:client
```
