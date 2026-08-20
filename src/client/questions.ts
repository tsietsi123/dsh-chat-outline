/**
 * 提问索引引擎（纯问题导航）：
 * - 经 `api.sessions.history` 直接读取会话日志（绕开聊天窗口，不碰阅读位置），
 *   逐页提取用户提问（user/message，source.kind === 'user'，append 表面事件）。
 * - localStorage 按 sessionId 缓存；缓存只是加速层，每次打开面板静默增量校正，
 *   以日志为真相（压缩移除的提问会被清理）。
 * - 压缩检查点（source.plugin === 'compact'）投影为分隔标记条目。
 *
 * 全部结构化类型，不依赖 dsh 客户端包的运行时导入。
 */

/** 一条提问记录。 */
export interface QuestionRecord {
  kind: 'question'
  /** 事件 seq（去重键，日志内唯一）。 */
  seq: number
  /** Unix epoch ms。 */
  time: number
  /** 首个文本块（截断后由 UI 处理），无文本时为空串。 */
  text: string
  /** 消息 id（部分事件可能缺失，仅作参考）。 */
  id?: string
}

/** 压缩检查点标记。 */
export interface CompactionMark {
  kind: 'compaction'
  seq: number
  time: number
}

export type OutlineItem = QuestionRecord | CompactionMark

/** 索引快照（缓存与内存共用形状）。 */
export interface QuestionIndex {
  items: OutlineItem[]
  minSeq: number
  maxSeq: number
  /** 是否已翻到日志开头（分页上限内）。 */
  complete: boolean
}

const CACHE_PREFIX = 'dsh-chat-outline.q.v1.'
const CACHE_VERSION = 1

/** 全量拉取的分页上限（50 条/页 → 5000 条消息）。 */
export const MAX_FETCH_PAGES = 100
/** 点击窗口外提问时的翻窗上限。 */
export const MAX_JUMP_PAGES = 20

export function cacheKey(sessionId: string): string {
  return CACHE_PREFIX + sessionId
}

export function loadCache(sessionId: string): QuestionIndex | null {
  try {
    const raw = localStorage.getItem(cacheKey(sessionId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { v?: number; items?: unknown; minSeq?: unknown; maxSeq?: unknown; complete?: unknown }
    if (parsed.v !== CACHE_VERSION || !Array.isArray(parsed.items)) return null
    const items = parsed.items.filter(isOutlineItem)
    if (items.length === 0) return null
    return {
      items,
      minSeq: typeof parsed.minSeq === 'number' ? parsed.minSeq : Math.min(...items.map((i) => i.seq)),
      maxSeq: typeof parsed.maxSeq === 'number' ? parsed.maxSeq : Math.max(...items.map((i) => i.seq)),
      complete: parsed.complete === true,
    }
  } catch {
    return null
  }
}

export function saveCache(sessionId: string, index: QuestionIndex): void {
  try {
    localStorage.setItem(
      cacheKey(sessionId),
      JSON.stringify({ v: CACHE_VERSION, items: index.items, minSeq: index.minSeq, maxSeq: index.maxSeq, complete: index.complete }),
    )
  } catch {
    /* 存储满/被禁时静默降级为内存索引 */
  }
}

function isOutlineItem(value: unknown): value is OutlineItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as { kind?: unknown; seq?: unknown }
  return (item.kind === 'question' || item.kind === 'compaction') && typeof item.seq === 'number'
}

/* ---------------- 事件模型（结构化） ---------------- */

interface EventSourceLike {
  kind?: string
  plugin?: string
}

interface EventDataLike {
  id?: string
  source?: EventSourceLike
  content?: readonly { type?: string; text?: string }[]
}

export interface SessionEventLike {
  type?: string
  seq: number
  time: number
  surfaceOp?: unknown
  data?: EventDataLike
}

export interface HistoryPageLike {
  minSeq: number
  maxSeq: number
  items: OutlineItem[]
}

/** 是否用户提问（append 表面事件 + 人类来源；排除 context 注入与压缩检查点）。 */
export function isQuestionEvent(event: SessionEventLike): boolean {
  if (event.type !== 'user/message') return false
  if (event.surfaceOp !== 'append') return false
  const source = event.data?.source
  return source?.kind === 'user'
}

/** 是否压缩检查点（占位消息，surfaceOp 为 replace）。 */
export function isCompactionCheckpoint(event: SessionEventLike): boolean {
  if (event.type !== 'user/message') return false
  const source = event.data?.source
  return source?.kind === 'plugin' && source.plugin === 'compact'
}

/** 从 content 提取首个文本块；无文本但有内容 → '[图片]'；空内容 → null。 */
export function questionText(content: readonly { type?: string; text?: string }[] | undefined): string | null {
  if (!Array.isArray(content) || content.length === 0) return null
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
      return block.text.trim().replace(/\s+/g, ' ')
    }
  }
  return '[图片]'
}

/** 从一页历史事件中提取条目。 */
export function pageFromEvents(events: readonly SessionEventLike[]): HistoryPageLike {
  let minSeq = Number.POSITIVE_INFINITY
  let maxSeq = Number.NEGATIVE_INFINITY
  const items: OutlineItem[] = []
  for (const event of events) {
    if (typeof event.seq !== 'number') continue
    minSeq = Math.min(minSeq, event.seq)
    maxSeq = Math.max(maxSeq, event.seq)
    if (isCompactionCheckpoint(event)) {
      items.push({ kind: 'compaction', seq: event.seq, time: event.time })
      continue
    }
    if (isQuestionEvent(event)) {
      const text = questionText(event.data?.content)
      if (text === null) continue
      items.push({ kind: 'question', seq: event.seq, time: event.time, text, id: event.data?.id })
    }
  }
  if (minSeq === Number.POSITIVE_INFINITY) return { minSeq: 0, maxSeq: 0, items: [] }
  return { minSeq, maxSeq, items }
}

/** 把若干页并入现有索引：页范围内的旧条目按日志现状校正（含压缩移除），页外保留。 */
export function mergePages(existing: OutlineItem[], pages: readonly HistoryPageLike[]): OutlineItem[] {
  if (pages.length === 0) return existing
  const bySeq = new Map<number, OutlineItem>()
  for (const item of existing) bySeq.set(item.seq, item)
  for (const page of pages) {
    // 移除该页范围内日志已不存在的条目（压缩/改写造成）
    for (const key of [...bySeq.keys()]) {
      if (key >= page.minSeq && key <= page.maxSeq) bySeq.delete(key)
    }
    for (const item of page.items) bySeq.set(item.seq, item)
  }
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq)
}

/** 索引范围信息。 */
export function indexBounds(items: OutlineItem[]): { minSeq: number; maxSeq: number } {
  if (items.length === 0) return { minSeq: 0, maxSeq: 0 }
  let minSeq = Number.POSITIVE_INFINITY
  let maxSeq = Number.NEGATIVE_INFINITY
  for (const item of items) {
    minSeq = Math.min(minSeq, item.seq)
    maxSeq = Math.max(maxSeq, item.seq)
  }
  return { minSeq, maxSeq }
}

/* ---------------- 历史拉取 ---------------- */

/** 客户端 api.sessions.history 的结构化视图。 */
export interface HistoryApi {
  sessions: {
    history(
      request: {
        sessionId: string
        beforeSeq?: number
        maxMessages?: number
      },
      signal?: AbortSignal,
    ): Promise<{
      result:
        | { ok: true; value: { events: readonly { event: SessionEventLike }[]; hasMore: boolean } }
        | { ok: false; error: unknown }
    }>
  }
}

export interface FetchOutcome {
  items: OutlineItem[]
  complete: boolean
}

/**
 * 从尾部逐页拉取全部提问。
 * @returns 合并结果与是否翻到日志开头。
 */
export async function fetchAllQuestions(api: HistoryApi, sessionId: string, signal?: AbortSignal): Promise<FetchOutcome> {
  const pages: HistoryPageLike[] = []
  let beforeSeq: number | undefined
  let complete = false
  for (let pageIndex = 0; pageIndex < MAX_FETCH_PAGES; pageIndex++) {
    if (signal?.aborted) break
    const response = await api.sessions.history(
      { sessionId, beforeSeq, maxMessages: 50 },
      signal,
    )
    if (!response.result.ok) throw new Error('history failed')
    const events = response.result.value.events
    if (events.length === 0) {
      complete = true
      break
    }
    pages.push(pageFromEvents(events.map((entry) => entry.event)))
    beforeSeq = events[0].event.seq
    if (!response.result.value.hasMore) {
      complete = true
      break
    }
  }
  return { items: mergePages([], pages), complete }
}

/**
 * 增量校正：从尾部拉取，直到覆盖缓存已知范围（或翻到日志开头）。
 * 任一新页出现压缩检查点时，继续拉完剩余页（压缩会让下方缓存失效）。
 */
export async function refreshFromCache(
  api: HistoryApi,
  sessionId: string,
  cached: QuestionIndex,
  signal?: AbortSignal,
): Promise<FetchOutcome> {
  const pages: HistoryPageLike[] = []
  let beforeSeq: number | undefined
  let complete = cached.complete
  let sawCompaction = false
  for (let pageIndex = 0; pageIndex < MAX_FETCH_PAGES; pageIndex++) {
    if (signal?.aborted) break
    const response = await api.sessions.history({ sessionId, beforeSeq, maxMessages: 50 }, signal)
    if (!response.result.ok) throw new Error('history failed')
    const events = response.result.value.events
    if (events.length === 0) {
      complete = true
      break
    }
    const page = pageFromEvents(events.map((entry) => entry.event))
    pages.push(page)
    if (page.items.some((item) => item.kind === 'compaction')) sawCompaction = true
    beforeSeq = events[0].event.seq
    if (!response.result.value.hasMore) {
      complete = true
      break
    }
    // 增量停点：本页已覆盖缓存最早范围（或需要因压缩而全量重拉）
    if (!sawCompaction && page.minSeq <= cached.minSeq) break
  }
  return { items: mergePages(cached.items, pages), complete }
}
