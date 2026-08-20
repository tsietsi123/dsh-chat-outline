/**
 * 对话大纲面板 v0.3：提问 + AI 回答首句的两级结构。
 *
 * 数据面：
 * - 完整索引来自会话日志（api.sessions.history 逐页拉取），完全不碰聊天窗口，
 *   阅读位置天然不受影响；localStorage 按会话缓存（v2 格式），打开时先渲染
 *   缓存再静默增量校正。
 * - 实时合并：聊天快照的 user/steering 提问与已结算 assistant 回答并入索引；
 *   流式中的回答（无 finalNode）作为临时覆盖层渲染在所属提问之下。
 * - 压缩检查点投影为「上下文已压缩」分隔标记。
 *
 * 交互：
 * - 悬停条 → 展开面板；移出收起；图钉固定；Esc/关闭按钮收起。
 * - 点击提问/回答：窗口内直接滚动+闪光；窗口外自动逐页 loadOlder 直到目标
 *   进入窗口（上限 MAX_JUMP_PAGES 页），跳转后面板保持展开。
 * - 面板跟随对话滚动高亮当前阅读位置对应的条目（提问或回答）。
 * - 层级：回答缩进为提问的子层（空心点 + 次级色 + 提问行装饰箭头）；
 *   按天分组 + 提问时间戳。
 *
 * 组件只消费框架标准套件（useSession / sessionId），运行时服务经 runtime.ts 桥接。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchAllQuestions,
  refreshFromCache,
  loadCache,
  saveCache,
  indexBounds,
  keepFirstAnswerPerQuestion,
  questionText,
  firstSentence,
  MAX_JUMP_PAGES,
  type OutlineItem,
  type QuestionRecord,
  type AnswerRecord,
} from './questions.js'
import { getRuntime } from './runtime.js'

const EXPAND_DELAY = 90
const COLLAPSE_DELAY = 280

/** 框架注入的 props（session 作用域槽位的标准套件子集）。 */
export interface OutlinePanelProps {
  sessionId: string
  useSession: <T>(selector: (snapshot: unknown) => T) => T
}

function scrollContainer(): HTMLElement | null {
  return document.querySelector('[data-conversation-scroll]')
}

function anchorRow(key: string): HTMLElement | null {
  const root = scrollContainer() ?? document
  const el = root.querySelector(`[data-chat-anchor-key="${CSS.escape(key)}"]`)
  return el instanceof HTMLElement ? el : null
}

/* ---------------- 时间标签 ---------------- */

function startOfDay(value: Date): number {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
}

function dayLabel(time: number): string {
  const date = new Date(time)
  const now = new Date()
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (diffDays <= 0) return '今天'
  if (diffDays === 1) return '昨天'
  if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}月${date.getDate()}日`
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`
}

function timeLabel(time: number): string {
  const date = new Date(time)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/* ---------------- 快照事实 ---------------- */

interface ChatNodeLike {
  readonly key: string
  readonly kind?: string
  readonly visibility?: string
  readonly data?: {
    readonly kind?: string
    readonly seq?: number
    readonly time?: number
    readonly content?: readonly { type?: string; text?: string }[]
    readonly blocks?: readonly { kind?: string; text?: string }[]
    readonly finalNode?: {
      readonly seq?: number
      readonly time?: number
      readonly interrupted?: boolean
      readonly blocks?: readonly { kind?: string; text?: string }[]
    }
  }
}

interface ChatLike {
  readonly order?: readonly string[]
  readonly nodes?: {
    get(key: string): ChatNodeLike | undefined
  }
}

/** 流式中的回答（临时覆盖层，无稳定 seq，用节点 key 跳转）。 */
export interface PartialAnswer {
  key: string
  time: number
  text: string
  questionSeq: number | null
}

interface SnapshotFacts {
  questions: QuestionRecord[]
  answers: AnswerRecord[]
  partials: PartialAnswer[]
  seqToKey: Map<number, string>
}

function snapshotFacts(chat: unknown): SnapshotFacts {
  const questions: QuestionRecord[] = []
  const answers: AnswerRecord[] = []
  const partials: PartialAnswer[] = []
  const seqToKey = new Map<number, string>()
  const snapshot = chat as ChatLike | undefined
  if (!snapshot || !Array.isArray(snapshot.order) || !snapshot.nodes) {
    return { questions, answers, partials, seqToKey }
  }
  let lastQuestionSeq: number | null = null
  for (const key of snapshot.order) {
    const node = snapshot.nodes.get(key)
    if (!node || node.visibility === 'hidden') continue
    const data = node.data
    if (!data) continue

    if (data.kind === 'user' || data.kind === 'steering') {
      if (typeof data.seq !== 'number') continue
      seqToKey.set(data.seq, key)
      lastQuestionSeq = data.seq
      const text = questionText(data.content)
      if (text !== null) questions.push({ kind: 'question', seq: data.seq, time: data.time ?? 0, text })
      continue
    }

    if (node.kind === 'assistant-step') {
      const finalNode = data.finalNode
      if (finalNode && finalNode.interrupted !== true && typeof finalNode.seq === 'number') {
        // 已结算回答：seq = assistant/message 事件 seq，与历史侧一致
        seqToKey.set(finalNode.seq, key)
        const text = blocksText(finalNode.blocks ?? data.blocks)
        if (text) answers.push({ kind: 'answer', seq: finalNode.seq, time: finalNode.time ?? data.time ?? 0, text, questionSeq: lastQuestionSeq })
      } else if (!finalNode) {
        // 流式中：临时覆盖层
        const text = blocksText(data.blocks)
        if (text) partials.push({ key, time: data.time ?? 0, text, questionSeq: lastQuestionSeq })
      }
      continue
    }

    if (node.kind === 'compaction' && typeof data.seq === 'number') {
      seqToKey.set(data.seq, key)
    }
  }
  return { questions, answers, partials, seqToKey }
}

function blocksText(blocks: readonly { kind?: string; text?: string }[] | undefined): string {
  if (!Array.isArray(blocks)) return ''
  let out = ''
  for (const block of blocks) {
    if (block && block.kind === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
      out += (out ? '\n' : '') + block.text
    }
  }
  return out.trim() ? firstSentence(out) : ''
}

/* ---------------- 渲染行构建 ---------------- */

type DisplayRow =
  | { type: 'day'; label: string }
  | { type: 'question'; item: QuestionRecord; hasChildren: boolean }
  | { type: 'answer'; item: AnswerRecord | PartialAnswer }
  | { type: 'compaction'; item: Extract<OutlineItem, { kind: 'compaction' }> }

function buildRows(items: OutlineItem[], partials: PartialAnswer[]): DisplayRow[] {
  const rows: DisplayRow[] = []
  // 有子项的提问（含临时覆盖层）
  const childrenSeqs = new Set<number>()
  for (const item of items) {
    if (item.kind === 'answer' && item.questionSeq !== null) childrenSeqs.add(item.questionSeq)
  }
  for (const partial of partials) {
    if (partial.questionSeq !== null) childrenSeqs.add(partial.questionSeq)
  }
  const overlayByQuestion = new Map<number | null, PartialAnswer[]>()
  for (const partial of partials) {
    const list = overlayByQuestion.get(partial.questionSeq)
    if (list) list.push(partial)
    else overlayByQuestion.set(partial.questionSeq, [partial])
  }

  let lastDay = ''
  let lastQuestionSeq: number | null = null
  let pending: (AnswerRecord | PartialAnswer)[] = []

  const flush = () => {
    for (const answer of pending) rows.push({ type: 'answer', item: answer })
    pending = []
  }
  const dayFor = (time: number) => {
    const label = dayLabel(time)
    if (label !== lastDay) {
      rows.push({ type: 'day', label })
      lastDay = label
    }
  }

  for (const item of items) {
    if (item.kind === 'question') {
      flush()
      dayFor(item.time)
      rows.push({ type: 'question', item, hasChildren: childrenSeqs.has(item.seq) })
      lastQuestionSeq = item.seq
      pending = [...(overlayByQuestion.get(item.seq) ?? [])]
    } else if (item.kind === 'answer') {
      if (item.questionSeq !== null && item.questionSeq === lastQuestionSeq) {
        pending.push(item)
      } else {
        // 无归属/归属提问已被压缩移除 → 平铺顶层
        flush()
        dayFor(item.time)
        rows.push({ type: 'answer', item })
      }
    } else {
      flush()
      dayFor(item.time)
      rows.push({ type: 'compaction', item })
    }
  }
  flush()
  for (const partial of overlayByQuestion.get(null) ?? []) {
    dayFor(partial.time)
    rows.push({ type: 'answer', item: partial })
  }
  return rows
}

/* ---------------- 面板 ---------------- */

export function OutlinePanel({ sessionId, useSession }: OutlinePanelProps): React.ReactNode {
  const chat = useSession((s) => (s as { chat?: unknown } | undefined)?.chat)
  const hasMore = useSession((s) => (s as { hasMore?: boolean } | undefined)?.hasMore === true)

  const [cacheInit] = useState(() => loadCache(sessionId))
  const [items, setItems] = useState<OutlineItem[]>(() => cacheInit?.items ?? [])
  const [complete, setComplete] = useState(() => cacheInit?.complete ?? false)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(() => (cacheInit ? 'ready' : 'loading'))
  const [refreshing, setRefreshing] = useState(false)
  const [retryNonce, setRetryNonce] = useState(0)

  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [chatVisible, setChatVisible] = useState(true)
  const [activeSeq, setActiveSeq] = useState<number | null>(null)
  const [jumpingSeq, setJumpingSeq] = useState<number | null>(null)
  const [jumpFailed, setJumpFailed] = useState(false)

  const { questions: liveQuestions, answers: liveAnswers, partials, seqToKey } = useMemo(() => snapshotFacts(chat), [chat])

  const itemsRef = useRef(items)
  itemsRef.current = items
  const completeRef = useRef(complete)
  completeRef.current = complete
  const hasMoreRef = useRef(hasMore)
  hasMoreRef.current = hasMore
  const seqToKeyRef = useRef(seqToKey)
  seqToKeyRef.current = seqToKey
  const chatVisibleRef = useRef(chatVisible)
  chatVisibleRef.current = chatVisible
  const pinnedRef = useRef(pinned)
  pinnedRef.current = pinned

  const timersRef = useRef<{ expand?: number; collapse?: number }>({})
  const frameRef = useRef<number | null>(null)
  const jumpingRef = useRef(false)
  const listRef = useRef<HTMLUListElement | null>(null)

  const expanded = open || pinned

  /* ---------------- 索引加载：缓存 → 增量校正 ---------------- */

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const cached = loadCache(sessionId)
    setItems(cached?.items ?? [])
    setComplete(cached?.complete ?? false)
    setPhase(cached ? 'ready' : 'loading')
    setRefreshing(true)
    void (async () => {
      try {
        const runtime = getRuntime()
        if (!runtime) throw new Error('runtime unavailable')
        const outcome = cached
          ? await refreshFromCache(runtime.api, sessionId, cached, controller.signal)
          : await fetchAllQuestions(runtime.api, sessionId, controller.signal)
        if (cancelled) return
        setItems(outcome.items)
        setComplete(outcome.complete)
        setPhase('ready')
      } catch {
        if (cancelled) return
        // 有缓存时静默降级为缓存内容；无缓存时显示错误态
        setPhase(cached ? 'ready' : 'error')
      } finally {
        if (!cancelled) setRefreshing(false)
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [sessionId, retryNonce])

  /* ---------------- 实时合并（聊天快照：提问 + 已结算回答） ---------------- */

  useEffect(() => {
    if (liveQuestions.length === 0 && liveAnswers.length === 0) return
    setItems((previous) => {
      const bySeq = new Map<number, OutlineItem>(previous.map((item) => [item.seq, item]))
      let changed = false
      for (const question of liveQuestions) {
        const existing = bySeq.get(question.seq)
        if (!existing || (existing.kind === 'question' && existing.text !== question.text)) {
          bySeq.set(question.seq, question)
          changed = true
        }
      }
      for (const answer of liveAnswers) {
        const existing = bySeq.get(answer.seq)
        if (!existing || (existing.kind === 'answer' && (existing.text !== answer.text || existing.questionSeq !== answer.questionSeq))) {
          bySeq.set(answer.seq, answer)
          changed = true
        }
      }
      if (!changed) return previous
      // 每提问只保留第一条回答（与 history 侧同一规则）
      return keepFirstAnswerPerQuestion([...bySeq.values()].sort((a, b) => a.seq - b.seq))
    })
  }, [liveQuestions, liveAnswers])

  /* ---------------- 缓存持久化（防抖） ---------------- */

  useEffect(() => {
    if (phase !== 'ready' || items.length === 0) return
    const timer = window.setTimeout(() => {
      saveCache(sessionId, { items, ...indexBounds(items), complete: completeRef.current })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [items, phase, sessionId])

  /* ---------------- hover 展开 / 收起 ---------------- */

  const cancelTimers = useCallback(() => {
    window.clearTimeout(timersRef.current.expand)
    window.clearTimeout(timersRef.current.collapse)
    timersRef.current = {}
  }, [])

  const openPanel = useCallback(() => {
    cancelTimers()
    if (!chatVisibleRef.current) return
    timersRef.current.expand = window.setTimeout(() => setOpen(true), EXPAND_DELAY)
  }, [cancelTimers])

  const closePanel = useCallback(() => {
    cancelTimers()
    if (pinnedRef.current) return
    timersRef.current.collapse = window.setTimeout(() => setOpen(false), COLLAPSE_DELAY)
  }, [cancelTimers])

  const togglePanel = useCallback(() => {
    cancelTimers()
    setOpen((value) => !value)
  }, [cancelTimers])

  /* ---------------- 会话视图切换：非聊天视图时隐藏 ---------------- */

  useEffect(() => {
    const scrollport = scrollContainer()
    if (!scrollport) return
    const check = () => {
      const visible = scrollport.querySelector('[data-chat-flow]') !== null
      setChatVisible(visible)
      if (!visible) {
        setOpen(false)
        setPinned(false)
      }
    }
    check()
    const observer = new MutationObserver(check)
    observer.observe(scrollport, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [sessionId])

  /* ---------------- 活跃条目：跟随对话滚动 ---------------- */

  const updateActive = useCallback(() => {
    const scrollport = scrollContainer()
    if (!scrollport) return
    const viewportTop = scrollport.getBoundingClientRect().top
    const threshold = viewportTop + 88
    let next: number | null = null
    for (const item of itemsRef.current) {
      const key = seqToKeyRef.current.get(item.seq)
      if (!key) continue
      const row = anchorRow(key)
      if (!row || !row.isConnected) continue
      if (row.getBoundingClientRect().top <= threshold) next = item.seq
      else break
    }
    setActiveSeq((previous) => (previous === next ? previous : next))
  }, [])

  const scheduleActiveUpdate = useCallback(() => {
    if (frameRef.current !== null) return
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null
      updateActive()
    })
  }, [updateActive])

  useEffect(() => {
    if (!expanded) return
    updateActive()
    const scrollport = scrollContainer()
    if (!scrollport) return
    scrollport.addEventListener('scroll', scheduleActiveUpdate, { passive: true })
    const observer = new ResizeObserver(scheduleActiveUpdate)
    observer.observe(scrollport)
    return () => {
      scrollport.removeEventListener('scroll', scheduleActiveUpdate)
      observer.disconnect()
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    }
  }, [expanded, updateActive, scheduleActiveUpdate])

  // 索引/窗口变化时刷新活跃位置
  useEffect(() => {
    if (!expanded) return
    updateActive()
  }, [items, seqToKey, expanded, updateActive])

  /* ---------------- Esc 关闭 ---------------- */

  useEffect(() => {
    if (!expanded) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false)
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [expanded])

  /* ---------------- 跳转 ---------------- */

  const jumpTo = useCallback(
    async (seq: number) => {
      if (jumpingRef.current) return
      const runtime = getRuntime()
      let key = seqToKeyRef.current.get(seq)
      let pages = 0
      if (!key && runtime) {
        jumpingRef.current = true
        setJumpingSeq(seq)
        try {
          while (!key && pages < MAX_JUMP_PAGES && hasMoreRef.current) {
            const ok = await runtime.loadOlder(sessionId)
            if (!ok) break
            pages++
            // 等窗口安装 + React 渲染（轮询少量 tick）
            for (let tick = 0; tick < 10; tick++) {
              await new Promise((resolve) => window.setTimeout(resolve, 40))
              key = seqToKeyRef.current.get(seq)
              if (key || !hasMoreRef.current) break
            }
          }
        } finally {
          jumpingRef.current = false
          setJumpingSeq(null)
        }
      }
      if (key) {
        const row = anchorRow(key)
        if (row) {
          row.scrollIntoView({ behavior: 'smooth', block: 'start' })
          row.classList.remove('dso-flash')
          void row.offsetWidth
          row.classList.add('dso-flash')
          window.setTimeout(() => row.classList.remove('dso-flash'), 900)
          return
        }
      }
      setJumpFailed(true)
      window.setTimeout(() => setJumpFailed(false), 2600)
    },
    [sessionId],
  )

  /* ---------------- 渲染 ---------------- */

  const questionCount = items.filter((item) => item.kind === 'question').length
  const answerCount = items.filter((item) => item.kind === 'answer').length
  const emptyDone = phase === 'ready' && !refreshing && complete && items.length === 0
  if (!chatVisible || emptyDone) return null

  const rows = buildRows(items, partials)

  const pinLabel = pinned ? '取消固定' : '固定大纲'
  const footerText =
    jumpingSeq !== null
      ? '正在跳转到更早的消息…'
      : jumpFailed
        ? '该条目暂不可达（更早的消息未加载）'
        : refreshing
          ? '正在同步提问…'
          : pinned
            ? '已固定 · 移出不会收起'
            : '悬停展开 · 移出收起 · Esc 关闭'

  return (
    <>
      <button
        type="button"
        className={expanded ? 'dso-strip dso-stripHidden' : 'dso-strip'}
        onMouseEnter={openPanel}
        onMouseLeave={closePanel}
        onClick={togglePanel}
        aria-label="对话大纲"
        title="对话大纲（悬停展开）"
      >
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="3" cy="4" r="1.4" fill="currentColor" />
          <circle cx="3" cy="8" r="1.4" fill="currentColor" />
          <circle cx="3" cy="12" r="1.4" fill="currentColor" />
          <path d="M6.5 4H14M6.5 8H14M6.5 12H11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <span className="dso-stripLabel">大纲</span>
      </button>

      <aside
        className={expanded ? 'dso-panel dso-panelOpen' : 'dso-panel'}
        onMouseEnter={cancelTimers}
        onMouseLeave={closePanel}
        aria-hidden={!expanded}
      >
        <header className="dso-header">
          <div className="dso-headerTitle">
            <span className="dso-title">对话大纲</span>
            <span className="dso-count">{questionCount} 个提问 · {answerCount} 个回答</span>
          </div>
          <div className="dso-headerActions">
            <button
              type="button"
              className={pinned ? 'dso-iconBtn dso-iconBtnActive' : 'dso-iconBtn'}
              onClick={() => setPinned((value) => !value)}
              aria-label={pinLabel}
              title={pinLabel}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M9.2 1.8 14.2 6.8 12.6 8.4 11.4 7.2 8.6 10 9.8 12.6 8.2 14.2 3.4 9.4 1.8 12.6 1.8 1.8 9.2 1.8Z"
                  fill={pinned ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              className="dso-iconBtn"
              onClick={() => {
                setPinned(false)
                setOpen(false)
              }}
              aria-label="收起大纲"
              title="收起大纲"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M9.5 3.5 5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </header>

        {phase === 'loading' && <div className="dso-status">正在加载提问…</div>}

        {phase === 'error' && (
          <div className="dso-status">
            <span>提问加载失败</span>
            <button type="button" className="dso-retry" onClick={() => setRetryNonce((value) => value + 1)}>
              重试
            </button>
          </div>
        )}

        {phase === 'ready' && items.length === 0 && <div className="dso-status">正在同步提问…</div>}

        {phase === 'ready' && items.length > 0 && (
          <ul className="dso-list" ref={listRef}>
            {rows.map((row, index) => {
              if (row.type === 'day') {
                return (
                  <li key={`d${index}`} className="dso-dayHead">
                    {row.label}
                  </li>
                )
              }
              if (row.type === 'question') {
                return (
                  <li key={`q${row.item.seq}`} className="dso-entry">
                    <button
                      type="button"
                      className={row.item.seq === activeSeq ? 'dso-row dso-rowActive' : 'dso-row'}
                      disabled={jumpingSeq !== null}
                      onClick={() => jumpTo(row.item.seq)}
                      title={row.item.text}
                    >
                      <span className="dso-dot dso-dotUser" />
                      <span className="dso-text">{row.item.text}</span>
                      {row.hasChildren && (
                        <svg className="dso-chevron" width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                      <span className="dso-time">{timeLabel(row.item.time)}</span>
                    </button>
                  </li>
                )
              }
              if (row.type === 'compaction') {
                return (
                  <li key={`c${row.item.seq}`} className="dso-entry">
                    <button
                      type="button"
                      className="dso-divider"
                      onClick={() => jumpTo(row.item.seq)}
                      title="跳转到压缩检查点"
                    >
                      <span className="dso-dividerLine" />
                      <span>上下文已压缩</span>
                      <span className="dso-dividerLine" />
                    </button>
                  </li>
                )
              }
              // answer / orphan
              const item = row.item
              const seq = 'seq' in item ? item.seq : null
              const active = seq !== null && seq === activeSeq
              const rowKey = 'seq' in item ? `a${item.seq}` : `p${item.key}`
              return (
                <li key={rowKey} className="dso-entry">
                  <button
                    type="button"
                    className={active ? 'dso-row dso-rowSub dso-rowActive' : 'dso-row dso-rowSub'}
                    disabled={jumpingSeq !== null}
                    onClick={() => {
                      if (seq !== null) jumpTo(seq)
                    }}
                    title={item.text}
                  >
                    <span className="dso-dot dso-dotAssistant" />
                    <span className="dso-text">{item.text}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <footer className="dso-footer">{footerText}</footer>
      </aside>
    </>
  )
}
