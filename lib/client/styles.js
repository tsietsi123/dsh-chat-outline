/**
 * 插件样式：全部使用 dsh 设计系统 token（--dsw-*），跟随深浅主题。
 * 类名前缀 dso-（dsh-chat-outline），避免与 shell 样式冲突。
 */
export const PANEL_CSS = `
.dso-strip {
  position: fixed;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 35;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  width: 32px;
  height: 96px;
  padding: 12px 0;
  border: 1px solid var(--dsw-alias-border-l2-darkmode-thin);
  border-radius: 14px;
  background: var(--dsw-alias-button-floating-fill);
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  box-shadow: var(--dsw-shadow-lv2);
  transition: opacity 160ms ease, background 160ms ease, color 160ms ease,
    border-color 160ms ease, transform 160ms ease;
}
.dso-strip:hover {
  background: var(--dsw-alias-button-floating-hover);
  border-color: var(--dsw-alias-border-l3);
  color: var(--dsw-alias-label-primary);
  transform: translateY(-50%) translateX(-3px);
}
.dso-stripHidden {
  opacity: 0;
  pointer-events: none;
}
.dso-stripLabel {
  writing-mode: vertical-rl;
  font: var(--dsw-font-xs-13);
  letter-spacing: 3px;
  user-select: none;
}

.dso-panel {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: 304px;
  z-index: 35;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-base);
  border-left: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--dsw-shadow-lv3);
  transform: translateX(102%);
  transition: transform 220ms cubic-bezier(0.2, 0, 0, 1);
  pointer-events: none;
  visibility: hidden;
}
.dso-panelOpen {
  transform: translateX(0);
  pointer-events: auto;
  visibility: visible;
}
@media (prefers-reduced-motion: reduce) {
  .dso-panel { transition: none; }
  .dso-strip { transition: none; }
}

.dso-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 12px 10px 16px;
  border-bottom: 1px solid var(--dsw-alias-separator-primary);
  flex: none;
}
.dso-headerTitle {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.dso-title {
  font: var(--dsw-font-s-strong-14);
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
}
.dso-count {
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
  white-space: nowrap;
}
.dso-headerActions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}
.dso-iconBtn {
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  padding: 0;
}
.dso-iconBtn:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dso-iconBtnActive {
  color: var(--dsw-alias-brand-primary);
}

.dso-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 6px;
  margin: 0;
  list-style: none;
  overscroll-behavior: contain;
}
.dso-list::-webkit-scrollbar { width: 8px; }
.dso-list::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-scrollbar-bg-l2);
  border-radius: 4px;
}
.dso-list::-webkit-scrollbar-thumb:hover {
  background: var(--dsw-alias-scrollbar-hover-l2);
}
.dso-entry {
  margin: 1px 0;
}
.dso-row {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 5px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xs-13);
  line-height: 1.5;
}
.dso-row:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dso-rowActive {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dso-rowActive::before {
  content: '';
  position: absolute;
  left: 0;
  top: 7px;
  bottom: 7px;
  width: 2px;
  border-radius: 2px;
  background: var(--dsw-alias-brand-primary);
}
.dso-dot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-label-tertiary);
}
.dso-dotUser {
  background: var(--dsw-alias-brand-primary);
}
.dso-dotAssistant {
  background: transparent;
  border: 1px solid var(--dsw-alias-label-tertiary);
  width: 5px;
  height: 5px;
  margin-top: 7px;
}
/* 回答子层：缩进 + 次级色 */
.dso-rowSub {
  padding-left: 26px;
  color: var(--dsw-alias-label-secondary);
}
.dso-rowSub.dso-rowActive {
  color: var(--dsw-alias-label-primary);
}
/* 提问行装饰性箭头（指示有子项，点击仍跳转） */
.dso-chevron {
  flex: none;
  color: var(--dsw-alias-label-caption);
  margin-left: 6px;
}
.dso-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dso-time {
  flex: none;
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
  margin-left: 8px;
}

/* 按天分组标题 */
.dso-dayHead {
  padding: 10px 10px 4px;
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
  user-select: none;
  list-style: none;
}
.dso-dayHead:first-child {
  padding-top: 2px;
}

/* 压缩分隔标记 */
.dso-divider {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
}
.dso-divider:hover {
  color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-interactive-bg-hover);
}
.dso-dividerLine {
  flex: 1;
  height: 1px;
  background: var(--dsw-alias-separator-primary);
}

/* 状态行（加载中 / 失败） */
.dso-status {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-secondary);
  text-align: center;
}
.dso-retry {
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-button-floating-fill);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xs-13);
  padding: 4px 14px;
  cursor: pointer;
}
.dso-retry:hover {
  background: var(--dsw-alias-button-floating-hover);
  border-color: var(--dsw-alias-border-l3);
}
.dso-row:disabled {
  opacity: 0.6;
  cursor: wait;
}

.dso-footer {
  flex: none;
  padding: 8px 16px 10px;
  border-top: 1px solid var(--dsw-alias-separator-primary);
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 点击跳转后的消息行闪光提示 */
[data-chat-anchor-key].dso-flash {
  animation: dso-flash 900ms ease;
}
@keyframes dso-flash {
  0% { box-shadow: inset 0 0 0 2px var(--dsw-alias-brand-primary); border-radius: 8px; }
  100% { box-shadow: inset 0 0 0 2px transparent; border-radius: 8px; }
}
/* 跳转时给锚点行留出顶部间距（不影响 shell 自身的 scrollTop 读写） */
[data-chat-anchor-key] {
  scroll-margin-top: 28px;
}
`;
//# sourceMappingURL=styles.js.map