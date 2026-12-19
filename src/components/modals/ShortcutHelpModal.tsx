import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';

const SHORTCUT_GROUPS = [
  {
    title: '全局导航与录入',
    items: [
      { keys: 'Ctrl / ⌘ + K', desc: '打开极速录入、全库搜索与快捷指令面板' },
      { keys: '?', desc: '打开 / 关闭本快捷键速查表（Shift + /）' },
      { keys: 'Esc', desc: '按层级关闭弹窗、侧滑文档或详情抽屉并立即落盘' },
      { keys: 'Ctrl / ⌘ + V', desc: '在抽屉、随手办录入框或直编区直接粘贴截图附件' },
    ],
  },
  {
    title: '「今天」列表高频操作（输入法组合与输入框内自动静音）',
    items: [
      { keys: 'J / K', desc: '上下移动聚焦工作项（同步支持键盘焦点）' },
      { keys: 'E', desc: '聚焦当前行的「下一步行动」快速直编区' },
      { keys: 'Enter', desc: '打开当前聚焦项的右侧完整详情抽屉' },
      { keys: 'X', desc: '勾选完成 / 关闭（问题缺少验证证据时自动定位补填）' },
      { keys: 'S', desc: '加入 / 移出今日关注（★），开启非重点视觉降噪' },
      { keys: 'R', desc: '为当前聚焦项打开快捷定时提醒浮层' },
    ],
  },
];

export function ShortcutHelpModal() {
  const { shortcutHelpOpen, setShortcutHelpOpen } = useWorkspace();

  if (!shortcutHelpOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={() => setShortcutHelpOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="快捷键速查表"
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-modal)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              键盘快捷键速查
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShortcutHelpOpen(false)}
            aria-label="关闭快捷键速查表"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="font-semibold text-[var(--text-primary)]">
                {group.title}
              </h3>
              <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                {group.items.map((row) => (
                  <div
                    key={row.keys}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <span className="text-[var(--text-secondary)]">{row.desc}</span>
                    <kbd className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono-num text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
