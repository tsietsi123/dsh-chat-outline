# dsh-chat-outline

[English](./README.en.md) | 中文

对话消息大纲 DSH 客户端插件：右侧悬停即可看到整个对话的提问与回答索引，点击一键跳转到对应消息。

## 功能

- 右侧常驻「大纲」悬停条：移入滑出面板，移出自动收起，可图钉固定，Esc 收起
- **两级索引**：顶层 = 用户提问，子层 = 每个提问后的第一条回答首句
- 按天分组（今天 / 昨天 / 日期）+ 提问时间戳，头部显示「N 个提问 · M 个回答」
- 点击条目平滑滚动跳转到对应消息（长会话自动翻页加载）
- 数据直读会话日志，**不改变聊天窗口内容与阅读位置**

<img src="assets/outline.png" alt="对话大纲面板" width="720">

## 安装

需要 DSH Web 环境（含 pnpm）。本插件是标准 bundle 插件，**不需要注入器**。

### 方式 A：Release 包（推荐）

1. 在 [Releases](https://github.com/tsietsi123/dsh-chat-outline/releases)
   下载 `dsh-external-dsh-chat-outline-0.4.0.tgz`
2. 解压到独立目录：

   ```bash
   mkdir outline-dist
   tar -xzf dsh-external-dsh-chat-outline-0.4.0.tgz -C outline-dist --strip-components=1
   ```

3. 安装：

   ```bash
   dsh plugin --profile web add <outline-dist 目录的绝对路径>
   ```

4. 重启 dsh web（停掉后重新 `dsh web`），刷新浏览器

### 方式 B：直接从 git 安装

```bash
dsh plugin --profile web add github:tsietsi123/dsh-chat-outline
```

重启 dsh web 并刷新浏览器。

### 验证

进入任意会话，右侧边缘出现「大纲」悬停条即安装成功。

## 开发

### 目录结构

- `src/` — 源码：`src/index.ts`（host 入口，空实现）+ `src/client/`（浏览器端 UI：入口、面板组件、索引逻辑、样式）
- `lib/` — 构建产物（已提交；git 安装方式直接取仓库里的 `lib/`，勿删除）

### 本地迭代

```bash
npm install --legacy-peer-deps --cache .npm-cache   # 首次：装开发依赖
npm run typecheck                                    # 改完代码先做类型检查
bash scripts/build.sh                                # 构建 host 侧（src → lib）
npm run build:client                                 # 构建浏览器端 bundle（src/client → lib/client.js）
```

流程：改 `src/` → `typecheck` → 重新构建 → 刷新浏览器验证
（注入器环境下构建后约 1.5 秒自动热重载，无需手动刷新）。

### 打包发布

```bash
npm pack   # 产出 dsh-external-dsh-chat-outline-<version>.tgz
```

## License

BSD-3-Clause
