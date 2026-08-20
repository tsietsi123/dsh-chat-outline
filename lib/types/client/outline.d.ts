/**
 * 对话大纲推导：把会话聊天流（ChatSnapshot）折叠为大纲条目。
 *
 * 规则（对齐 Kimi 对话大纲的呈现习惯）：
 * - 用户消息（user / steering / context）→ 一级条目，标题取首段文本。
 * - 助手回答 → 提取 Markdown 标题（## / ### / #### …）作为子条目；
 *   没有标题时用回答首行生成一条一级条目。
 * - 工具调用、命令、压缩标记等过程节点不进入大纲。
 *
 * 全部使用结构化类型：不依赖 dsh 客户端包的运行时导入，
 * 插件构建保持自包含（与 shell 的 SlotMap 声明合并解耦）。
 */
/** 一条大纲条目。 */
export interface OutlineEntry {
    /** 聊天流节点 key（对应 DOM 锚点 data-chat-anchor-key）。 */
    readonly key: string;
    readonly kind: 'user' | 'assistant';
    readonly title: string;
    /** 1 = 一级（用户消息 / 无标题回答）；2、3 = Markdown ## / ### 标题。 */
    readonly level: 1 | 2 | 3;
    readonly seq: number;
}
/**
 * 从 ChatSnapshot 推导大纲条目（按消息流顺序）。
 * @param chat - ConversationSnapshot.chat（结构化视图）。
 */
export declare function buildOutline(chat: unknown): OutlineEntry[];
