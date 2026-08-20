# dsh-chat-outline

对话消息大纲 DSH 客户端插件（提问 + AI 回答首句的两级结构）。

## 功能

- 右侧边缘常驻「大纲」悬停条，鼠标移入自动滑出大纲面板，移出自动收起；
  图钉固定（移出不收起），Esc / 关闭按钮收起。
- **完整两级索引**：顶层 = 用户提问（`user/message`，含 steering），
  子层 = 该提问之后**第一条有文本回答**的首句（最近提问归属；回答以 Markdown
  标题开头时标题行即首句，否则取正文第一句，60 字截断）；
  每个提问只保留一条回答子项，其余步骤不进大纲；
  第一个提问之前的回答平铺为顶层条目。
- 数据经 `api.sessions.history` 直读会话日志逐页拉取——**完全绕开聊天窗口，
  不改变窗口内容与阅读位置**；首次拉全量，之后增量校正（压缩触发的失效
  自动全量重拉）。
- localStorage 按 sessionId 缓存（v2 格式）；缓存只是加速层（打开即渲染），
  每次打开静默重拉校正，以日志为真相（压缩移除的条目会被清理）。
- 实时合并：聊天快照的提问与已结算回答并入索引；流式中的回答作为临时
  覆盖层渲染在所属提问之下。
- 按天分组（今天/昨天/日期）+ 提问时间戳；头部显示「N 个提问 · M 个回答」。
- 点击提问/回答：窗口内直接平滑滚动 + 消息行闪光；窗口外自动逐页
  `loadOlder` 直到目标进入窗口再跳转（上限 20 页），跳转后面板保持展开。
- 无文本回答不产生条目；压缩检查点投影为「上下文已压缩」分隔标记。
- 面板跟随对话滚动高亮当前阅读位置对应的条目（提问或回答）。

## 安装（用户）

本插件是标准 **bundle 插件**（`package.json` 声明 `dsh.bundle.patch` →
`cordis.patch.yml` 插入 loader 入口），走**官方装配路径**，**不需要注入器**。

### 方式 A：GitHub Release tgz（推荐，免构建）

1. 在 [Releases](https://github.com/tsietsi123/dsh-chat-outline/releases)
   下载 `dsh-external-dsh-chat-outline-<version>.tgz`；
2. 解压（得到含 `lib/` 的独立目录）：

   ```bash
   mkdir outline-dist
   tar -xzf dsh-external-dsh-chat-outline-0.4.0.tgz -C outline-dist --strip-components=1
   ```

3. 装配到 web profile（用绝对路径）：

   ```bash
   dsh plugin --profile web add "E:\...\outline-dist"
   ```

4. 重启 web（Ctrl+C 停掉 `dsh web` 再启动），刷新浏览器 → 会话页右侧出现「大纲」悬停条。

### 方式 B：git 直接装配（仓库已提交 `lib/`，免构建）

```bash
dsh plugin --profile web add github:tsietsi123/dsh-chat-outline
# 重启 web，刷新浏览器
```

### 方式 C：npm registry（可选；发布前需去掉 `private: true`）

```bash
npm publish
dsh plugin --profile web add @dsh-external/dsh-chat-outline
# 重启 web，刷新浏览器
```

### 方式 D：注入器运行时注入（开发/试用，免重启）

```text
对 AI 说：dev_inject_plugin {"dir": "<插件目录>"}
```

> ⚠️ 注入器 v0.3.3 的槽位白名单 `KNOWN_SLOTS` **缺 `details`**：需先在
> `injector/src/index.ts` 与 `injector-dist/lib/index.js` 两处加入 `'details'`，
> 再 `dev_reload_package dsh-super-injector` 自重载，否则注入预检会拦截
> （报 `slots.register 缺合法 name`）。官方装配路径（方式 A/B/C）不受此影响。

### 验证

`dev_plugin_status` 清单出现 `@dsh-external/dsh-chat-outline [active]`；
进入会话页，右边缘出现「大纲」悬停条：悬停展开两级索引（提问 + 缩进回答首句），
点击条目平滑滚动跳转对应消息。

## 装配

- 槽位：`details`（ui-layout 声明的右侧细节列，session 作用域），`priority: -1`
  遮蔽当前无入口的 ui-conversation DetailsPanel（插件卸载后自动恢复）。
- 纯前端插件（无 host 逻辑），平台 `web`；`inject: ['slots', 'connection', 'sessions']`。
- 装配形态：`dsh.bundle.patch`（`cordis.patch.yml` insert 插件入口）+ `dsh.client`
  （`lib/client.js` ModuleLoader bundle）——官方 bundle 路径；注入器路径仅作开发/试用。

## 验证

- `scripts/e2e-verify.mjs`：悬停展开/收起、两级层级（提问行 + 缩进回答子行 +
  箭头）、双计数、点击跳转、图钉、Esc、缓存写入（v2 格式）。
- `scripts/e2e-first-answer.mjs`：每提问至多一条回答子行、示例提问子项文本
  精确匹配、计数 1:1、存量多回答缓存自动收敛。
- `scripts/e2e-position.mjs`：打开面板拉取全量历史时聊天窗口 scrollTop/scrollHeight
  完全不变（阅读位置不破坏）；点击窗口外最早提问自动翻窗落地。
- 截图：`e2e-v3-hierarchy.png`（两级结构）、`e2e-v2-jump-landed.png`（翻窗跳转落点）。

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
