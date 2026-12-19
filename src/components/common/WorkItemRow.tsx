import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Handshake,
  ListChecks,
  MoreHorizontal,
  PanelRightOpen,
  Repeat,
  Star,
} from 'lucide-react';
import { formatDateISO } from '../../data/demoSeed';
import { formatReminderClock } from '../../engines/reminderEngine';
import type { ProjectColorKey, WorkItem } from '../../types/schema';
import { QuickReminderPopover } from '../reminders/QuickReminderPopover';
import { ProjectMark } from './ProjectMark';

interface WorkItemRowProps {
  item: WorkItem;
  selected: boolean;
  keyboardFocused?: boolean;
  isFocus: boolean;
  downstreamCount?: number;
  projectColorKey?: ProjectColorKey;
  rovingTabIndex?: number;
  forceReminderOpen?: boolean;
  onCloseReminder?: () => void;
  rowButtonRef?: (el: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onOpenDetail?: () => void;
  onToggleComplete: () => void;
  onToggleFocus: () => void;
  onDelete?: () => void;
}

export function WorkItemRow({
  item,
  selected,
  keyboardFocused = false,
  isFocus,
  downstreamCount = 0,
  projectColorKey,
  rovingTabIndex,
  forceReminderOpen = false,
  onCloseReminder,
  rowButtonRef,
  onSelect,
  onOpenDetail,
  onToggleComplete,
  onToggleFocus,
}: WorkItemRowProps) {
  const [remPopoverOpen, setRemPopoverOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [mobileMenuOpen]);

  const isReminderOpen = remPopoverOpen || forceReminderOpen;

  const closeReminder = () => {
    setRemPopoverOpen(false);
    onCloseReminder?.();
  };

  const isDone = item.status === '已完成' || item.status === '已关闭';
  const visuallyDone = isDone || completing;
  const todayStr = formatDateISO(new Date());

  const handleCompleteClick = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (isDone) {
      onToggleComplete();
      return;
    }
    if (completing) return;
    setCompleting(true);
    completeTimerRef.current = setTimeout(() => {
      completeTimerRef.current = null;
      setCompleting(false);
      onToggleComplete();
    }, 180);
  };

  const firedUrgent = item.reminders.find(
    (r) => r.status === 'fired' && r.level === 'urgent'
  );
  const firedAny = item.reminders.find((r) => r.status === 'fired');
  const nextScheduled = item.reminders
    .filter((r) => r.status === 'scheduled')
    .sort((a, b) => a.triggerAt.localeCompare(b.triggerAt))[0];

  let overdueText = '';
  if (item.dueDate && !isDone && item.dueDate < todayStr) {
    const diff = Math.round(
      (new Date(`${todayStr}T00:00:00`).getTime() -
        new Date(`${item.dueDate}T00:00:00`).getTime()) /
        (24 * 60 * 60 * 1000)
    );
    overdueText = `逾期 ${diff} 天`;
  }

  let rightMetaText = '';
  let rightMetaTone: 'neutral' | 'amber' | 'red' | 'purple' = 'neutral';
  let rightMetaIcon: 'none' | 'commitment' | 'waiting' = 'none';

  if (firedUrgent) {
    rightMetaText = `${formatReminderClock(firedUrgent.triggerAt)} 强提醒`;
    rightMetaTone = 'red';
  } else if (firedAny) {
    rightMetaText = `${formatReminderClock(firedAny.triggerAt)} 提醒到期`;
    rightMetaTone = 'amber';
  } else if (nextScheduled) {
    rightMetaText = `${formatReminderClock(nextScheduled.triggerAt)} 提醒`;
    rightMetaTone = nextScheduled.level === 'urgent' ? 'red' : 'amber';
  } else if (item.waitingOn && !isDone) {
    rightMetaIcon = 'waiting';
    if (item.followUpDate && item.followUpDate <= todayStr) {
      rightMetaText = `今天跟进 · 等 ${item.waitingOn}`;
      rightMetaTone = 'amber';
    } else {
      rightMetaText = `等 ${item.waitingOn}`;
      rightMetaTone = 'purple';
    }
  } else if (item.commitment && !item.commitment.fulfilled && !isDone) {
    rightMetaIcon = 'commitment';
    rightMetaText =
      item.commitment.owner === 'mine'
        ? `我承诺 · ${item.commitment.promisedDate.slice(5)}`
        : `${item.commitment.counterparty}承诺 · ${item.commitment.promisedDate.slice(5)}`;
    rightMetaTone = 'neutral';
  } else if (item.dueDate && !overdueText) {
    rightMetaText = item.dueDate === todayStr ? '今天截止' : item.dueDate.slice(5);
    rightMetaTone = item.dueDate === todayStr && !isDone ? 'amber' : 'neutral';
  }

  let subRight = '';
  if (item.isMilestoneBlocker && !isDone) {
    subRight =
      downstreamCount > 0
        ? `影响关键节点（阻塞 ${downstreamCount} 项）`
        : '影响关键节点';
  } else if (downstreamCount > 0 && !isDone) {
    subRight = `影响 ${downstreamCount} 个后续任务`;
  } else if (item.resume.firstStepBack) {
    subRight = `下一步：${item.resume.firstStepBack}`;
  } else if (item.waitingOn) {
    subRight = item.followUpDate
      ? `计划 ${item.followUpDate.slice(5)} 跟进`
      : `等待 ${item.waitingOn} 反馈`;
  } else if (item.kind === 'issue' && item.symptom) {
    subRight = item.symptom;
  }

  const checklistTotal = item.checklist?.length ?? 0;
  const checklistDone = item.checklist?.filter((c) => c.done).length ?? 0;

  const showPriorityAccent =
    !isDone &&
    (Boolean(firedUrgent) || item.priority === 'P0' || item.risk === 'Critical');

  // Three distinct row surfaces (never sharing the same blue ring)
  const rowSurface = selected
    ? 'bg-[var(--bg-active)]'
    : keyboardFocused
    ? firedUrgent
      ? 'bg-[var(--bg-hover)] ring-1 ring-inset ring-[var(--accent)]/50'
      : 'bg-[var(--bg-hover)] before:absolute before:left-0 before:inset-y-1 before:w-[2px] before:rounded before:bg-[var(--accent)]'
    : 'hover:bg-[var(--bg-hover)]';

  // Urgent reminder: crisp 3px left red indicator bar only (no full-row red flood)
  const urgentBar = firedUrgent
    ? 'before:absolute before:left-0 before:inset-y-0 before:w-[3px] before:bg-[var(--sem-red)]'
    : '';

  const actionsAlwaysVisible = selected || isReminderOpen || isFocus;

  return (
    <div
      className={`group relative flex items-start gap-3 px-3.5 py-3 transition-all duration-150 ${rowSurface} ${urgentBar} ${
        completing ? 'opacity-45' : 'opacity-100'
      }`}
    >
      {/* Completion circle */}
      <button
        type="button"
        onClick={handleCompleteClick}
        aria-label={isDone ? `取消完成「${item.title}」` : `完成「${item.title}」`}
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-all duration-150 ${
          visuallyDone
            ? 'border-[var(--done-solid)] bg-[var(--done-solid)] text-[var(--on-accent)] scale-105'
            : showPriorityAccent
            ? 'border-[var(--sem-red)] hover:border-[var(--done-solid)] hover:bg-[var(--sem-green-soft)] text-transparent hover:text-[var(--done-text)]'
            : 'border-[var(--border-control)] hover:border-[var(--done-solid)] text-transparent hover:text-[var(--done-text)]'
        }`}
      >
        <Check className="h-3 w-3 stroke-[2.5]" />
      </button>

      {/* Main clickable body */}
      <div className={`min-w-0 flex-1 pr-7 ${actionsAlwaysVisible ? 'sm:pr-[124px]' : 'sm:pr-0'}`}>
        <button
          ref={rowButtonRef}
          type="button"
          tabIndex={rovingTabIndex}
          onClick={onSelect}
          className="w-full text-left focus-visible:outline-none"
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="flex items-baseline gap-1.5 min-w-0">
              {showPriorityAccent && (
                <span className="shrink-0 font-mono-num text-xs font-semibold text-[var(--sem-red-text)]">
                  {item.priority === 'P0' ? 'P0' : '高危'}
                </span>
              )}
              <span
                className={`truncate text-[14px] leading-snug font-medium transition-colors ${
                  visuallyDone
                    ? 'line-through text-[var(--text-muted)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {item.title}
              </span>
            </span>

            {(overdueText || rightMetaText || checklistTotal > 0 || item.recurrence) && (
              <span
                className={`flex shrink-0 items-center gap-2 whitespace-nowrap text-xs font-mono-num transition-opacity duration-150 ${
                  actionsAlwaysVisible
                    ? ''
                    : 'sm:group-hover:opacity-0 sm:group-focus-within:opacity-0'
                }`}
              >
                {item.recurrence && (
                  <span
                    title="周期重复任务"
                    className="inline-flex items-center text-[var(--text-muted)]"
                  >
                    <Repeat className="h-3 w-3" aria-hidden="true" />
                  </span>
                )}
                {checklistTotal > 0 && (
                  <span
                    title={`子任务进度 ${checklistDone}/${checklistTotal}`}
                    className="inline-flex items-center gap-0.5 text-[var(--text-muted)]"
                  >
                    <ListChecks className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {checklistDone}/{checklistTotal}
                    </span>
                  </span>
                )}
                {overdueText && (
                  <span className="font-semibold text-[var(--sem-red-text)]">
                    {overdueText}
                  </span>
                )}
                {rightMetaText && (
                  <span
                    className={`inline-flex items-center gap-1 ${
                      rightMetaTone === 'red'
                        ? 'font-semibold text-[var(--sem-red-text)]'
                        : rightMetaTone === 'amber'
                        ? 'font-medium text-[var(--sem-amber-text)]'
                        : rightMetaTone === 'purple'
                        ? 'font-medium text-[var(--sem-purple-text)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {rightMetaIcon === 'commitment' && (
                      <Handshake className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    {rightMetaIcon === 'waiting' && (
                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    <span>{rightMetaText}</span>
                  </span>
                )}
              </span>
            )}
          </div>
        </button>

        {/* Subline: pure display project mark + secondary hint */}
        <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-muted)] min-w-0">
          <span className="inline-flex items-center gap-1.5 shrink-0">
            {projectColorKey && <ProjectMark colorKey={projectColorKey} />}
            <span>{item.project}</span>
          </span>
          {subRight && (
            <>
              <span aria-hidden="true">·</span>
              <span onClick={onSelect} className="truncate cursor-pointer">
                {subRight}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Desktop Overlay Actions (absolute right-3 top-2 so right metadata is never squeezed) */}
      <div
        className={`hidden sm:flex items-center gap-0.5 absolute right-3 top-2 rounded-md bg-[var(--bg-hover)]/95 px-1 py-0.5 transition-opacity duration-150 ${
          actionsAlwaysVisible
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto'
        }`}
      >
        {onOpenDetail && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail();
            }}
            aria-label={`打开「${item.title}」完整详情`}
            title="打开右侧完整详情抽屉"
            className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
          >
            <PanelRightOpen className="h-3.5 w-3.5" />
            <span className="hidden md:inline">详情</span>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFocus();
          }}
          aria-label={isFocus ? `从今日重点移除「${item.title}」` : `设为今日重点「${item.title}」`}
          title={isFocus ? '取消今日重点 (S)' : '设为今日重点 (S)'}
          className={`p-1 rounded transition-colors ${
            isFocus
              ? 'text-[var(--focus)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${isFocus ? 'fill-current' : ''}`} />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isReminderOpen) {
                closeReminder();
              } else {
                setRemPopoverOpen(true);
              }
            }}
            aria-label={`为「${item.title}」设置提醒`}
            title="设置提醒 (R)"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors"
          >
            <Bell className="h-3.5 w-3.5" />
          </button>
          {isReminderOpen && (
            <QuickReminderPopover
              itemId={item.id}
              dueDate={item.dueDate}
              onClose={closeReminder}
            />
          )}
        </div>
      </div>

      {/* Mobile Touch Trigger: persistent "⋯" opening focus/reminder/detail/complete menu */}
      <div
        ref={mobileMenuRef}
        className="sm:hidden absolute right-2 top-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label={`「${item.title}」更多操作`}
          aria-expanded={mobileMenuOpen}
          className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        {mobileMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-8 z-30 w-40 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-modal)] text-xs space-y-0.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMobileMenuOpen(false);
                onToggleFocus();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  isFocus ? 'fill-current text-[var(--focus)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <span>{isFocus ? '取消重点' : '设为重点'}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMobileMenuOpen(false);
                setRemPopoverOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Bell className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>设置提醒</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMobileMenuOpen(false);
                (onOpenDetail ?? onSelect)();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <PanelRightOpen className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>查看详情</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMobileMenuOpen(false);
                handleCompleteClick();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--done-text)] hover:bg-[var(--sem-green-soft)]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isDone ? '取消完成' : '标记完成'}</span>
            </button>
          </div>
        )}

        {isReminderOpen && (
          <div className="absolute right-0 top-8 z-30">
            <QuickReminderPopover
              itemId={item.id}
              dueDate={item.dueDate}
              onClose={closeReminder}
            />
          </div>
        )}
      </div>
    </div>
  );
}
