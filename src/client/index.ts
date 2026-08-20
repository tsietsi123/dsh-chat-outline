/**
 * client 入口：把对话大纲面板注册进 shell 的 `details` 槽位。
 *
 * 说明：
 * - `details` 槽位由 ui-layout 声明（single / session 作用域），当前占用者
 *   （ui-conversation 的 DetailsPanel）在装配应用中无入口（未接线 openDetails），
 *   因此本插件以 priority: -1 遮蔽之；插件卸载后原面板自动恢复。
 * - 组件是纯 fixed 浮层：不改变布局网格，收起时细节列仍为 0 宽。
 * - 槽位注册经 slots.inject 等待声明（插件加载顺序无关）。
 * - 数据面：history RPC 读日志 + 实时快照合并，绕开聊天窗口。
 */
import React from 'react'
import { OutlinePanel } from './OutlinePanel.js'
import { setRuntime } from './runtime.js'
import { PANEL_CSS } from './styles.js'

type RegisterOptions = {
  name: string
  priority?: number
  registrant?: string
}

type ClientSlots = {
  inject(key: string, callback: () => (() => void) | Iterable<() => void>): () => void
  register(options: RegisterOptions, component: (props: never) => React.ReactNode): () => void
}

type SessionsService = {
  binding(sessionId: string): { session?: { loadOlder(): Promise<void> } } | undefined
}

type ConnectionService = {
  api: unknown
}

type ClientContext = {
  effect: (fn: () => void, label?: string) => void
  slots: ClientSlots
  connection?: ConnectionService
  sessions?: SessionsService
}

export const inject = ['slots', 'connection', 'sessions']

export function apply(ctx: ClientContext): void {
  // 运行时桥接：面板组件无 ctx，从这里取 api 与 loadOlder。
  if (ctx.connection && ctx.sessions) {
    setRuntime({
      api: ctx.connection.api as never,
      loadOlder: async (sessionId: string) => {
        const binding = ctx.sessions?.binding(sessionId)
        if (!binding?.session) return false
        await binding.session.loadOlder()
        return true
      },
    })
  }

  // 插件生命周期内常驻的样式（组件卸载/挂载不重复注入）。
  ctx.effect(() => {
    const style = document.createElement('style')
    style.dataset.plugin = '@dsh-external/dsh-chat-outline'
    style.dataset.pluginCss = '@dsh-external/dsh-chat-outline/panel.css'
    style.textContent = PANEL_CSS
    document.head.appendChild(style)
    return () => style.remove()
  }, 'dsh-chat-outline: styles')

  // 等 ui-layout 声明 details 槽位后注册大纲面板（priority -1 遮蔽详情面板）。
  ctx.effect(() =>
    ctx.slots.inject('details', () =>
      ctx.slots.register({ name: 'details', priority: -1, registrant: 'dsh-chat-outline' }, OutlinePanel as (props: never) => React.ReactNode),
    ),
  'dsh-chat-outline: details registration')
}
