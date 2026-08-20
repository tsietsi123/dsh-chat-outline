# dsh-chat-outline

English | [中文](./README.md)

A DSH client plugin that shows a conversation outline: hover the right edge to see an index of every question and its first answer, click to jump to the exact message.

## Features

- Persistent "Outline" hover strip on the right edge: hover to slide the panel out, move away to auto-collapse; pin to keep it open; press Esc to close
- **Two-level index**: top level = your questions, child level = the first answer sentence of each question
- Grouped by day (Today / Yesterday / date) with question timestamps; header shows "N questions · M answers"
- Click an entry to smooth-scroll to the corresponding message (older pages load automatically in long conversations)
- Reads conversation logs directly — **never touches the chat window content or your reading position**

<img src="assets/outline.png" alt="Outline panel" width="720">

## Installation

Requires a DSH Web environment (with pnpm). This plugin is a standard bundle plugin — **no injector needed**.

### Option A: Release package (recommended)

1. Download `dsh-external-dsh-chat-outline-0.4.0.tgz` from [Releases](https://github.com/tsietsi123/dsh-chat-outline/releases)
2. Extract it into its own directory:

   ```bash
   mkdir outline-dist
   tar -xzf dsh-external-dsh-chat-outline-0.4.0.tgz -C outline-dist --strip-components=1
   ```

3. Install:

   ```bash
   dsh plugin --profile web add <absolute path to outline-dist>
   ```

4. Restart dsh web (stop it, then run `dsh web` again) and refresh the browser

### Option B: Install directly from git

```bash
dsh plugin --profile web add github:tsietsi123/dsh-chat-outline
```

Restart dsh web and refresh the browser.

### Verify

Open any conversation — the "Outline" hover strip appears on the right edge when installation succeeds.

## Development

### Directory layout

- `src/` — source code: `src/index.ts` (host entry, empty implementation) + `src/client/` (browser-side UI: entry, panel component, indexing logic, styles)
- `lib/` — build output (committed; the git install path uses `lib/` from the repo — do not delete)

### Local iteration

```bash
npm install --legacy-peer-deps --cache .npm-cache   # first time: install dev dependencies
npm run typecheck                                    # run type checks after changing code
bash scripts/build.sh                                # build host side (src → lib)
npm run build:client                                 # build browser bundle (src/client → lib/client.js)
```

Workflow: edit `src/` → `typecheck` → rebuild → refresh the browser to verify (under the injector environment the client hot-reloads automatically ~1.5s after a build, no manual refresh needed).

### Packaging & release

```bash
npm pack   # produces dsh-external-dsh-chat-outline-<version>.tgz
```

## License

BSD-3-Clause
