import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BookOpen,
  Compass,
  GitBranch,
  MoreHorizontal,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { HW_GROUP_LABELS } from '../../data/principlesSeed';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { WorkItem, WorkItemKind } from '../../types/schema';
import { QuickReminderPopover } from '../reminders/QuickReminderPopover';

interface DrawerHeaderProps {
  item: WorkItem;
  innerTab: 'detail' | 'files' | 'ecr';
  isFocus: boolean;
  onToggleFocus: () => void;
}

export function DrawerHeader({
  item,
  innerTab,
  isFocus,
  onToggleFocus,
}: DrawerHeaderProps) {
  const {
    data,
    selectItem,
    updateWorkItem,
    deleteWorkItem,
    convertWorkItemKind,
    createLinkedWorkItem,
    setGuideQuickDrawerOpen,
    showNotice,
  } = useWorkspace();

  const [remPopoverOpen, setRemPopoverOpen] = useState(false);
  const [hwRuleOpen, setHwRuleOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const isDone = item.status === '已完成' || item.status === '已关闭';
  const hwRuleGroup: 'hw_debug' | 'hw_change' | 'hw_close' | 'hw_design' =
    innerTab === 'ecr'
      ? 'hw_change'
      : item.kind === 'issue'
      ? isDone
        ? 'hw_close'
        : 'hw_debug'
      : 'hw_design';
  const contextualHwRules = data.principles.filter((p) => p.group === hwRuleGroup);

  const parentItem = item.parentId
    ? data.workItems.find((w) => w.id === item.parentId) ?? null
    : null;
  const linkedChildren = data.workItems.filter((w) => w.parentId === item.id);

  const handleConvert = (targetKind: 'task' | 'issue') => {
    setMoreMenuOpen(false);
    convertWorkItemKind(item.id, targetKind);
  };

  const handleCreateLinked = (kind: 'task' | 'issue') => {
    setMoreMenuOpen(false);
    const created = createLinkedWorkItem(item.id, kind);
    if (created) {
      selectItem(created.id);
      showNotice(`已创建关联${kind === 'issue' ? '问题' : '任务'}：${created.id}`);
    }
  };

  return (
    <div className="border-b border-[var(--border-hairline)] shrink-0">
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <select
            aria-label="工作项类型"
            value={item.kind}
            onChange={(e) => {
              const nextKind = e.target.value as WorkItemKind;
              if (nextKind === 'task' || nextKind === 'issue') {
                convertWorkItemKind(item.id, nextKind);
              } else {
                updateWorkItem(item.id, { kind: nextKind });
              }
            }}
            className="rounded-md bg-[var(--bg-subtle)] px-2 py-1 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
          >
            <option value="task">任务</option>
            <option value="issue">问题</option>
            <option value="quickMemo">随手办</option>
          </select>

          <select
            aria-label="所属项目"
            value={item.project}
            onChange={(e) => updateWorkItem(item.id, { project: e.target.value })}
            className="rounded-md bg-[var(--bg-subtle)] px-2 py-1 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
          >
            {data.projects.map((p) => (
              <option key={p.id} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>

          <span className="text-xs font-mono-num text-[var(--text-muted)] truncate">
            {item.id}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleFocus}
            aria-label={isFocus ? '取消今日重点' : '设为今日重点'}
            title="今日重点"
            className={`rounded-md p-1.5 transition-colors ${
              isFocus
                ? 'text-[var(--sem-amber)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Star className={`h-4 w-4 ${isFocus ? 'fill-current' : ''}`} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setRemPopoverOpen((v) => !v);
                setHwRuleOpen(false);
                setMoreMenuOpen(false);
              }}
              aria-label="设置定时提醒"
              title="设置提醒"
              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Bell className="h-4 w-4" />
            </button>
            {remPopoverOpen && (
              <QuickReminderPopover
                itemId={item.id}
                dueDate={item.dueDate}
                onClose={() => setRemPopoverOpen(false)}
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setRemPopoverOpen(false);
              setHwRuleOpen(false);
              setMoreMenuOpen(false);
              setGuideQuickDrawerOpen(true);
            }}
            aria-label="侧滑查阅参考流程与离线文档"
            title="查阅参考流程与文档（不丢失当前编辑）"
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)] transition-colors"
          >
            <BookOpen className="h-4 w-4" />
          </button>

          {/* Contextual Hardware Rules Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setHwRuleOpen((v) => !v);
                setRemPopoverOpen(false);
                setMoreMenuOpen(false);
              }}
              aria-label="查看当前场景硬件准则"
              title="硬件准则提示"
              className={`rounded-md p-1.5 transition-colors ${
                hwRuleOpen
                  ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Compass className="h-4 w-4" />
            </button>
            {hwRuleOpen && (
              <div className="absolute right-0 top-9 z-30 w-80 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-modal)]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    车载硬件准则 · {HW_GROUP_LABELS[hwRuleGroup]}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHwRuleOpen(false)}
                    aria-label="关闭准则浮层"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {contextualHwRules.map((r) => (
                    <li key={r.id}>{r.content}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Overflow More Actions Menu (Convert / Link / Quick Guide / Delete) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen((v) => !v);
                setRemPopoverOpen(false);
                setHwRuleOpen(false);
              }}
              aria-label="更多操作"
              aria-expanded={moreMenuOpen}
              title="更多操作"
              className={`rounded-md p-1.5 transition-colors ${
                moreMenuOpen
                  ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {moreMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-9 z-30 w-52 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-modal)] text-xs space-y-0.5"
              >
                {item.kind !== 'issue' ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleConvert('issue')}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <span>移至问题（无损转换）</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleConvert('task')}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <span>移至任务（无损转换）</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCreateLinked('task')}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>新建关联任务</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCreateLinked('issue')}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>新建关联问题</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setGuideQuickDrawerOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>侧滑查阅指南与文档</span>
                </button>

                <div className="my-1 border-t border-[var(--border-hairline)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    deleteWorkItem(item.id);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--sem-red-text)] hover:bg-[var(--sem-red-soft)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>删除事项（可撤销）</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => selectItem(null)}
            aria-label="关闭抽屉"
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bidirectional Parent / Child Relation Strip */}
      {(parentItem || linkedChildren.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-4 py-2 text-xs">
          <GitBranch className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          {parentItem && (
            <button
              type="button"
              onClick={() => selectItem(parentItem.id)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <span className="text-[var(--text-muted)]">上游：</span>
              <span className="font-mono-num">{parentItem.id}</span>
              <span className="max-w-[160px] truncate">{parentItem.title}</span>
            </button>
          )}
          {linkedChildren.map((child) => (
            <button
              key={child.id}
              type="button"
              onClick={() => selectItem(child.id)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <span className="text-[var(--text-muted)]">关联：</span>
              <span className="font-mono-num">{child.id}</span>
              <span className="max-w-[140px] truncate">{child.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
