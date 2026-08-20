/**
 * 大纲索引引擎 v0.3（提问 + AI 回答首句的两级结构）：
 * - 经 `api.sessions.history` 直接读取会话日志（绕开聊天窗口，不碰阅读位置），
 *   逐页提取用户提问（user/message）与回答（assistant/message）。
 * - 归属规则：最近提问归属——每条回答挂到它前面最近的那条提问；
 *   第一个提问之前的回答（无归属）平铺为顶层条目。
 * - 首句提取：回答以 Markdown 标题开头时标题行即首句；否则取正文第一句
 *   （按 。！？!? 或换行切分），剥行内 Markdown，截断 40 字。
 * - 压缩检查点投影为「上下文已压缩」分隔标记；无文本回答不产生条目。
 * - localStorage 按 sessionId 缓存（v2 格式）；缓存只是加速层，打开时
 *   静默增量校正，以日志为真相（压缩移除的条目会被清理）。
 *
 * 全部结构化类型，不依赖 dsh 客户端包的运行时导入。
 */

/** 一条提问。 */
export interface QuestionRecord {
  kind: 'question'
  seq: number
  time: number
  text: string
  id?: string
}

/** 一条回答（首句子项）。 */
export interface AnswerRecord {
  kind: 'answer'
  /** assistant/message 事件 seq（跳转锚点，去重键）。 */
  seq: number
  time: number
  /** 首句（40 字内）。 */
  text: string
  /** 归属提问 seq；null = 无归属（平铺顶层）。 */
  questionSeq: number | null
}

/** 压缩检查点标记。 */
export interface CompactionMark {
  kind: 'compaction'
  seq: number
  time: number
}

export type OutlineItem = QuestionRecord | AnswerRecord | CompactionMark

/** 索引快照（缓存与内存共用形状）。 */
export interface QuestionIndex {
  items: OutlineItem[]
  minSeq: number
  maxSeq: number
  /** 是否已翻到日志开头（分页上限内）。 */
  complete: boolean
}

const CACHE_PREFIX = 'dsh-chat-outline.q.v2.'
const CACHE_VERSION = 2

/** 全量拉取的分页上限（50 条/页 → 5000 条事件）。 */
export const MAX_FETCH_PAGES = 100
/** 点击窗口外条目时的翻窗上限。 */
export const MAX_JUMP_PAGES = 20
/** 首句截断长度（用户示例完整句 44 字，放宽到 60 字留余量）。 */
export const FIRST_SENTENCE_MAX = 60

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
  const item = value as { kind?: unknown; seq?: unknown; questionSeq?: unknown }
  if ((item.kind !== 'question' && item.kind !== 'answer' && item.kind !== 'compaction') || typeof item.seq !== 'number') return false
  if (item.kind === 'answer' && item.questionSeq !== null && typeof item.questionSeq !== 'number') return false
  return true
}

/* ---------------- 文本提取 ---------------- */

/** 剥行内 Markdown（链接/行内代码/粗体/斜体/前导符号），折叠空白。 */
export function cleanInline(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/^[>#\-\s]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, max) + '…'
}

const HEADING_LINE_RE = /^\s*(#{1,6})\s+(.+?)\s*$/

/**
 * 回答首句：标题行即首句（去井号）；否则按 。！？!? 或换行取第一句；
 * 剥行内 Markdown 后截断。
 */
export function firstSentence(raw: string): string {
  const lines = raw.split('\n')
  const firstNonEmpty = lines.find((line) => line.trim() !== '')
  if (firstNonEmpty !== undefined) {
    const heading = firstNonEmpty.match(HEADING_LINE_RE)
    if (heading !== null) return truncate(cleanInline(heading[2]), FIRST_SENTENCE_MAX)
  }
  const body = raw.replace(/^#{1,6}\s+/gm, '')
  const sentence = body.match(/[^。！？!?\n]+[。！？!?]?/)
  return truncate(cleanInline(sentence ? sentence[0] : body), FIRST_SENTENCE_MAX)
}

/** 从消息内容提取提问文本；无文本但有内容 → '[图片]'；空内容 → null。 */
export function questionText(content: readonly { type?: string; text?: string }[] | undefined): string | null {
  if (!Array.isArray(content) || content.length === 0) return null
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
      return block.text.trim().replace(/\s+/g, ' ')
    }
  }
  return '[图片]'
}

/** 拼接内容的所有文本块（回答首句的原始材料）。 */
function joinTextBlocks(content: readonly { type?: string; text?: string }[] | undefined): string {
  if (!Array.isArray(content)) return ''
  let out = ''
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string') out += (out ? '\n' : '') + block.text
  }
  return out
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
  message?: { content?: readonly { type?: string; text?: string }[] }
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
  records: FoldRecord[]
}

/** 折叠前的原始记录（跨页收集后统一按 seq 排序、归属）。 */
export interface FoldRecord {
  seq: number
  time: number
  kind: 'question' | 'answer' | 'compaction'
  text?: string
  id?: string
}

/** 是否用户提问（append 表面事件 + 人类来源；排除 context 注入与压缩检查点）。 */
export function isQuestionEvent(event: SessionEventLike): boolean {
  if (event.type !== 'user/message') return false
  if (event.surfaceOp !== 'append') return false
  const source = event.data?.source
  return source?.kind === 'user'
}

/** 是否回答消息（append 表面事件，含文本才产生条目）。 */
export function isAnswerEvent(event: SessionEventLike): boolean {
  if (event.type !== 'assistant/message') return false
  if (event.surfaceOp !== 'append') return false
  return true
}

/** 是否压缩检查点（占位消息，surfaceOp 为 replace）。 */
export function isCompactionCheckpoint(event: SessionEventLike): boolean {
  if (event.type !== 'user/message') return false
  const source = event.data?.source
  return source?.kind === 'plugin' && source.plugin === 'compact'
}

/** 从一页历史事件中提取原始记录（归属在折叠阶段统一处理）。 */
export function pageFromEvents(events: readonly SessionEventLike[]): HistoryPageLike {
  let minSeq = Number.POSITIVE_INFINITY
  let maxSeq = Number.NEGATIVE_INFINITY
  const records: FoldRecord[] = []
  for (const event of events) {
    if (typeof event.seq !== 'number') continue
    minSeq = Math.min(minSeq, event.seq)
    maxSeq = Math.max(maxSeq, event.seq)
    if (isCompactionCheckpoint(event)) {
      records.push({ kind: 'compaction', seq: event.seq, time: event.time })
      continue
    }
    if (isQuestionEvent(event)) {
      const text = questionText(event.data?.content)
      if (text === null) continue
      records.push({ kind: 'question', seq: event.seq, time: event.time, text, id: event.data?.id })
      continue
    }
    if (isAnswerEvent(event)) {
      const text = joinTextBlocks(event.data?.message?.content)
      if (!text.trim()) continue
      records.push({ kind: 'answer', seq: event.seq, time: event.time, text: firstSentence(text) })
    }
  }
  if (minSeq === Number.POSITIVE_INFINITY) return { minSeq: 0, maxSeq: 0, records: [] }
  return { minSeq, maxSeq, records }
}

/**
 * 折叠：按 seq 顺序遍历记录，回答挂到最近提问（最近提问归属）。
 * @param seedQuestion - 折叠起点之前的最后一个提问 seq（增量校正时来自缓存）。
 */
export function foldRecords(records: readonly FoldRecord[], seedQuestion: number | null): OutlineItem[] {
  const sorted = [...records].sort((a, b) => a.seq - b.seq)
  const items: OutlineItem[] = []
  let currentQuestion = seedQuestion
  for (const record of sorted) {
    if (record.kind === 'question') {
      currentQuestion = record.seq
      items.push({ kind: 'question', seq: record.seq, time: record.time, text: record.text ?? '', id: record.id })
    } else if (record.kind === 'answer') {
      items.push({ kind: 'answer', seq: record.seq, time: record.time, text: record.text ?? '', questionSeq: currentQuestion })
    } else {
      items.push({ kind: 'compaction', seq: record.seq, time: record.time })
    }
  }
  return items
}

/** 把新折叠条目并入现有索引：覆盖范围内的旧条目按日志现状校正（含压缩移除），范围外保留。 */
export function mergeItems(existing: OutlineItem[], incoming: OutlineItem[], coveredMin: number, coveredMax: number): OutlineItem[] {
  if (incoming.length === 0 && coveredMin > coveredMax) return existing
  const bySeq = new Map<number, OutlineItem>()
  for (const item of existing) bySeq.set(item.seq, item)
  for (const key of [...bySeq.keys()]) {
    if (key >= coveredMin && key <= coveredMax) bySeq.delete(key)
  }
  for (const item of incoming) bySeq.set(item.seq, item)
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq)
}

/**
 * 归一化：每个提问只保留第一条（seq 最小）回答；无归属回答全部保留。
 * 统一作用于 history 拉取、增量校正与实时合并三条路径，
 * 使存量缓存（曾存多条回答）在下次校正时自动收敛。
 */
export function keepFirstAnswerPerQuestion(items: OutlineItem[]): OutlineItem[] {
  const firstByQuestion = new Map<number, AnswerRecord>()
  const others: OutlineItem[] = []
  for (const item of items) {
    if (item.kind === 'answer' && item.questionSeq !== null) {
      const existing = firstByQuestion.get(item.questionSeq)
      if (existing === undefined || item.seq < existing.seq) firstByQuestion.set(item.questionSeq, item)
    } else {
      others.push(item)
    }
  }
  return [...others, ...firstByQuestion.values()].sort((a, b) => a.seq - b.seq)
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
  /** 本次实际覆盖的事件 seq 范围。 */
  coveredMin: number
  coveredMax: number
}

/** 从缓存索引里取折叠起点（seq 小于给定值的最晚提问）。 */
function seedQuestionFrom(items: readonly OutlineItem[], beforeSeq: number): number | null {
  let seed: number | null = null
  for (const item of items) {
    if (item.kind === 'question' && item.seq < beforeSeq) {
      if (seed === null || item.seq > seed) seed = item.seq
    }
  }
  return seed
}

/**
 * 从尾部逐页拉取全部历史并折叠成两级条目。
 */
export async function fetchAllQuestions(api: HistoryApi, sessionId: string, signal?: AbortSignal): Promise<FetchOutcome> {
  const pages: HistoryPageLike[] = []
  let beforeSeq: number | undefined
  let complete = false
  for (let pageIndex = 0; pageIndex < MAX_FETCH_PAGES; pageIndex++) {
    if (signal?.aborted) break
    const response = await api.sessions.history({ sessionId, beforeSeq, maxMessages: 50 }, signal)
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
  const records = pages.flatMap((page) => page.records)
  const coveredMin = pages.length > 0 ? Math.min(...pages.map((page) => page.minSeq)) : 1
  const coveredMax = pages.length > 0 ? Math.max(...pages.map((page) => page.maxSeq)) : 0
  return { items: keepFirstAnswerPerQuestion(foldRecords(records, null)), complete, coveredMin, coveredMax }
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
    if (page.records.some((record) => record.kind === 'compaction')) sawCompaction = true
    beforeSeq = events[0].event.seq
    if (!response.result.value.hasMore) {
      complete = true
      break
    }
    // 增量停点：本页已覆盖缓存最早范围（或需要因压缩而全量重拉）
    if (!sawCompaction && page.minSeq <= cached.minSeq) break
  }
  if (pages.length === 0) return { items: cached.items, complete, coveredMin: 1, coveredMax: 0 }
  const records = pages.flatMap((page) => page.records)
  const coveredMin = Math.min(...pages.map((page) => page.minSeq))
  const coveredMax = Math.max(...pages.map((page) => page.maxSeq))
  const seed = seedQuestionFrom(cached.items, coveredMin)
  const items = keepFirstAnswerPerQuestion(mergeItems(cached.items, foldRecords(records, seed), coveredMin, coveredMax))
  return { items, complete, coveredMin, coveredMax }
}
