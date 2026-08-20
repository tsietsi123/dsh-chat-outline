/**
 * 运行时桥接：apply 阶段把 ctx 上的服务（connection.api / sessions.binding）
 * 挂到模块级 holder，组件（无 ctx）经 getRuntime 取用。
 */
import type { HistoryApi } from './questions.js'

export interface OutlineRuntime {
  /** 会话历史 RPC（读日志，不碰窗口）。 */
  api: HistoryApi
  /** 向前翻一页聊天窗口（仅点击窗口外提问跳转时使用）。返回是否成功。 */
  loadOlder(sessionId: string): Promise<boolean>
}

let runtime: OutlineRuntime | null = null

export function setRuntime(value: OutlineRuntime): void {
  runtime = value
}

export function getRuntime(): OutlineRuntime | null {
  return runtime
}
