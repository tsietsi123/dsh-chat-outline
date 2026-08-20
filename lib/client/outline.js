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
const HEADING_RE = /^(#{1,6})[ \t]+(.+?)[ \t]*$/gm;
/** 拼接 content blocks 中所有 text 块（不换行分隔，后续统一折叠空白）。 */
function collectText(blocks) {
    if (!Array.isArray(blocks))
        return '';
    let out = '';
    for (const block of blocks) {
        if (block && block.type === 'text' && typeof block.text === 'string')
            out += block.text;
    }
    return out;
}
/** 去掉行内 Markdown 标记（链接、行内代码、粗体、斜体、前导符号），并折叠空白。 */
function cleanInline(text) {
    return text
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
        .replace(/^[>#\-\s]+/, '')
        .replace(/\s+/g, ' ')
        .trim();
}
function truncate(text, max) {
    if (text.length <= max)
        return text;
    return text.slice(0, max) + '…';
}
/** 提取 Markdown 标题行（## / ### 为主，超过三级按三级处理）。 */
function extractHeadings(text) {
    const result = [];
    HEADING_RE.lastIndex = 0;
    let match;
    while ((match = HEADING_RE.exec(text)) !== null) {
        const hashCount = Math.min(match[1].length, 3);
        const title = cleanInline(match[2]);
        if (title)
            result.push({ level: hashCount, title });
    }
    return result;
}
/** 第一个非空行（无标题回答的兜底标题）。 */
function firstLine(text) {
    for (const raw of text.split(/\n+/)) {
        const line = cleanInline(raw);
        if (line)
            return line;
    }
    return '';
}
/**
 * 从 ChatSnapshot 推导大纲条目（按消息流顺序）。
 * @param chat - ConversationSnapshot.chat（结构化视图）。
 */
export function buildOutline(chat) {
    const entries = [];
    const snapshot = chat;
    if (!snapshot || !Array.isArray(snapshot.order) || !snapshot.nodes)
        return entries;
    for (const key of snapshot.order) {
        const node = snapshot.nodes.get(key);
        if (!node || node.visibility === 'hidden')
            continue;
        const data = node.data;
        if (!data)
            continue;
        const seq = typeof data.seq === 'number' ? data.seq : 0;
        if (data.kind === 'user' || data.kind === 'steering' || data.kind === 'context') {
            const title = truncate(cleanInline(collectText(data.content)), 48);
            if (title)
                entries.push({ key, kind: 'user', title, level: 1, seq });
            continue;
        }
        // 助手回答：聊天流的节点 kind 为 assistant-step，data.blocks 为 AssistantBlock[]
        if (node.kind === 'assistant-step' || data.kind === 'assistant') {
            const blocks = data.blocks;
            const text = Array.isArray(blocks)
                ? blocks.map((b) => (b && b.kind === 'text' && typeof b.text === 'string' ? b.text : '')).join('\n')
                : '';
            const headings = extractHeadings(text);
            if (headings.length > 0) {
                for (const heading of headings) {
                    entries.push({ key, kind: 'assistant', title: truncate(heading.title, 60), level: heading.level, seq });
                }
            }
            else {
                const first = firstLine(text);
                if (first)
                    entries.push({ key, kind: 'assistant', title: truncate(first, 48), level: 1, seq });
            }
        }
    }
    return entries;
}
//# sourceMappingURL=outline.js.map