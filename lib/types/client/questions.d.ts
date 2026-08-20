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
    kind: 'question';
    seq: number;
    time: number;
    text: string;
    id?: string;
}
/** 一条回答（首句子项）。 */
export interface AnswerRecord {
    kind: 'answer';
    /** assistant/message 事件 seq（跳转锚点，去重键）。 */
    seq: number;
    time: number;
    /** 首句（40 字内）。 */
    text: string;
    /** 归属提问 seq；null = 无归属（平铺顶层）。 */
    questionSeq: number | null;
}
/** 压缩检查点标记。 */
export interface CompactionMark {
    kind: 'compaction';
    seq: number;
    time: number;
}
export type OutlineItem = QuestionRecord | AnswerRecord | CompactionMark;
/** 索引快照（缓存与内存共用形状）。 */
export interface QuestionIndex {
    items: OutlineItem[];
    minSeq: number;
    maxSeq: number;
    /** 是否已翻到日志开头（分页上限内）。 */
    complete: boolean;
}
/** 全量拉取的分页上限（50 条/页 → 5000 条事件）。 */
export declare const MAX_FETCH_PAGES = 100;
/** 点击窗口外条目时的翻窗上限。 */
export declare const MAX_JUMP_PAGES = 20;
/** 首句截断长度（用户示例完整句 44 字，放宽到 60 字留余量）。 */
export declare const FIRST_SENTENCE_MAX = 60;
export declare function cacheKey(sessionId: string): string;
export declare function loadCache(sessionId: string): QuestionIndex | null;
export declare function saveCache(sessionId: string, index: QuestionIndex): void;
/** 剥行内 Markdown（链接/行内代码/粗体/斜体/前导符号），折叠空白。 */
export declare function cleanInline(text: string): string;
/**
 * 回答首句：标题行即首句（去井号）；否则按 。！？!? 或换行取第一句；
 * 剥行内 Markdown 后截断。
 */
export declare function firstSentence(raw: string): string;
/** 从消息内容提取提问文本；无文本但有内容 → '[图片]'；空内容 → null。 */
export declare function questionText(content: readonly {
    type?: string;
    text?: string;
}[] | undefined): string | null;
interface EventSourceLike {
    kind?: string;
    plugin?: string;
}
interface EventDataLike {
    id?: string;
    source?: EventSourceLike;
    content?: readonly {
        type?: string;
        text?: string;
    }[];
    message?: {
        content?: readonly {
            type?: string;
            text?: string;
        }[];
    };
}
export interface SessionEventLike {
    type?: string;
    seq: number;
    time: number;
    surfaceOp?: unknown;
    data?: EventDataLike;
}
export interface HistoryPageLike {
    minSeq: number;
    maxSeq: number;
    records: FoldRecord[];
}
/** 折叠前的原始记录（跨页收集后统一按 seq 排序、归属）。 */
export interface FoldRecord {
    seq: number;
    time: number;
    kind: 'question' | 'answer' | 'compaction';
    text?: string;
    id?: string;
}
/** 是否用户提问（append 表面事件 + 人类来源；排除 context 注入与压缩检查点）。 */
export declare function isQuestionEvent(event: SessionEventLike): boolean;
/** 是否回答消息（append 表面事件，含文本才产生条目）。 */
export declare function isAnswerEvent(event: SessionEventLike): boolean;
/** 是否压缩检查点（占位消息，surfaceOp 为 replace）。 */
export declare function isCompactionCheckpoint(event: SessionEventLike): boolean;
/** 从一页历史事件中提取原始记录（归属在折叠阶段统一处理）。 */
export declare function pageFromEvents(events: readonly SessionEventLike[]): HistoryPageLike;
/**
 * 折叠：按 seq 顺序遍历记录，回答挂到最近提问（最近提问归属）。
 * @param seedQuestion - 折叠起点之前的最后一个提问 seq（增量校正时来自缓存）。
 */
export declare function foldRecords(records: readonly FoldRecord[], seedQuestion: number | null): OutlineItem[];
/** 把新折叠条目并入现有索引：覆盖范围内的旧条目按日志现状校正（含压缩移除），范围外保留。 */
export declare function mergeItems(existing: OutlineItem[], incoming: OutlineItem[], coveredMin: number, coveredMax: number): OutlineItem[];
/**
 * 归一化：每个提问只保留第一条（seq 最小）回答；无归属回答全部保留。
 * 统一作用于 history 拉取、增量校正与实时合并三条路径，
 * 使存量缓存（曾存多条回答）在下次校正时自动收敛。
 */
export declare function keepFirstAnswerPerQuestion(items: OutlineItem[]): OutlineItem[];
/** 索引范围信息。 */
export declare function indexBounds(items: OutlineItem[]): {
    minSeq: number;
    maxSeq: number;
};
/** 客户端 api.sessions.history 的结构化视图。 */
export interface HistoryApi {
    sessions: {
        history(request: {
            sessionId: string;
            beforeSeq?: number;
            maxMessages?: number;
        }, signal?: AbortSignal): Promise<{
            result: {
                ok: true;
                value: {
                    events: readonly {
                        event: SessionEventLike;
                    }[];
                    hasMore: boolean;
                };
            } | {
                ok: false;
                error: unknown;
            };
        }>;
    };
}
export interface FetchOutcome {
    items: OutlineItem[];
    complete: boolean;
    /** 本次实际覆盖的事件 seq 范围。 */
    coveredMin: number;
    coveredMax: number;
}
/**
 * 从尾部逐页拉取全部历史并折叠成两级条目。
 */
export declare function fetchAllQuestions(api: HistoryApi, sessionId: string, signal?: AbortSignal): Promise<FetchOutcome>;
/**
 * 增量校正：从尾部拉取，直到覆盖缓存已知范围（或翻到日志开头）。
 * 任一新页出现压缩检查点时，继续拉完剩余页（压缩会让下方缓存失效）。
 */
export declare function refreshFromCache(api: HistoryApi, sessionId: string, cached: QuestionIndex, signal?: AbortSignal): Promise<FetchOutcome>;
export {};
