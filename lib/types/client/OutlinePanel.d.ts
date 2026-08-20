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
import React from 'react';
/** 框架注入的 props（session 作用域槽位的标准套件子集）。 */
export interface OutlinePanelProps {
    sessionId: string;
    useSession: <T>(selector: (snapshot: unknown) => T) => T;
}
/** 流式中的回答（临时覆盖层，无稳定 seq，用节点 key 跳转）。 */
export interface PartialAnswer {
    key: string;
    time: number;
    text: string;
    questionSeq: number | null;
}
export declare function OutlinePanel({ sessionId, useSession }: OutlinePanelProps): React.ReactNode;
