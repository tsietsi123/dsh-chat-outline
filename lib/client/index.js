import { OutlinePanel } from './OutlinePanel.js';
import { setRuntime } from './runtime.js';
import { PANEL_CSS } from './styles.js';
export const inject = ['slots', 'connection', 'sessions'];
export function apply(ctx) {
    // 运行时桥接：面板组件无 ctx，从这里取 api 与 loadOlder。
    if (ctx.connection && ctx.sessions) {
        setRuntime({
            api: ctx.connection.api,
            loadOlder: async (sessionId) => {
                const binding = ctx.sessions?.binding(sessionId);
                if (!binding?.session)
                    return false;
                await binding.session.loadOlder();
                return true;
            },
        });
    }
    // 插件生命周期内常驻的样式（组件卸载/挂载不重复注入）。
    ctx.effect(() => {
        const style = document.createElement('style');
        style.dataset.plugin = '@dsh-external/dsh-chat-outline';
        style.dataset.pluginCss = '@dsh-external/dsh-chat-outline/panel.css';
        style.textContent = PANEL_CSS;
        document.head.appendChild(style);
        return () => style.remove();
    }, 'dsh-chat-outline: styles');
    // 等 ui-layout 声明 details 槽位后注册大纲面板（priority -1 遮蔽详情面板）。
    ctx.effect(() => ctx.slots.inject('details', () => ctx.slots.register({ name: 'details', priority: -1, registrant: 'dsh-chat-outline' }, OutlinePanel)), 'dsh-chat-outline: details registration');
}
//# sourceMappingURL=index.js.map