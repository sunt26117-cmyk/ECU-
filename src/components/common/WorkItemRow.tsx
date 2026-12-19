import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Handshake,
  ListChecks,
  PanelRightOpen,
  Repeat,
  Star,
} from 'lucide-react';
import { formatDateISO } from '../../data/demoSeed';
import { formatReminderClock } from '../../engines/reminderEngine';
import type { WorkItem } from '../../types/schema';
import { QuickReminderPopover } from '../reminders/QuickReminderPopover';

interface WorkItemRowProps {
  item: WorkItem;
  selected: boolean;
  keyboardFocused?: boolean;
  isFocus: boolean;
  dimmed?: boolean;
  downstreamCount?: number;
  projectColorVar?: string;
  rovingTabIndex?: number;
  forceReminderOpen?: boolean;
  onCloseReminder?: () => void;
  rowButtonRef?: (el: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onOpenDetail?: () => void;
  onClickProject?: (projectName: string) => void;
  onDoubleClick?: () => void;
  onToggleComplete: () => void;
  onToggleFocus: () => void;
  onDelete?: () => void;
}

export function WorkItemRow({
  item,
  selected,
  keyboardFocused = false,
  isFocus,
  dimmed = false,
  downstreamCount = 0,
  projectColorVar,
  rovingTabIndex,
  forceReminderOpen = false,
  onCloseReminder,
  rowButtonRef,
  onSelect,
  onOpenDetail,
  onClickProject,
  onDoubleClick,
  onToggleComplete,
  onToggleFocus,
}: WorkItemRowProps) {
  const [remPopoverOpen, setRemPopoverOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    };
  }, []);

  const isReminderOpen = remPopoverOpen || forceReminderOpen;

  const closeReminder = () => {
    setRemPopoverOpen(false);
    onCloseReminder?.();
  };

  const isDone = item.status === '已完成' || item.status === '已关闭';
  const visuallyDone = isDone || completing;
  const todayStr = formatDateISO(new Date());

  const handleCompleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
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

  const rowSurface = firedUrgent
    ? 'bg-[var(--sem-red-soft)] ring-1 ring-inset ring-[var(--sem-red)]/35'
    : selected
    ? 'bg-[var(--bg-active)]/75 ring-1 ring-inset ring-[var(--accent)]/40'
    : keyboardFocused
    ? 'bg-[var(--bg-hover)] ring-1 ring-inset ring-[var(--accent)]/40'
    : 'hover:bg-[var(--bg-hover)]';

  const deNoiseClass =
    dimmed && !selected && !keyboardFocused && !firedUrgent && !isReminderOpen
      ? 'opacity-60 saturate-[0.35] hover:opacity-100 hover:saturate-100 focus-within:opacity-100 focus-within:saturate-100'
      : '';

  return (
    <div
      data-dimmed={dimmed ? 'true' : 'false'}
      className={`group relative flex items-start gap-3 px-3.5 py-3 transition-all duration-150 ${rowSurface} ${
        completing ? 'opacity-45' : deNoiseClass || 'opacity-100'
      }`}
    >
      {/* Completion circle */}
      <button
        type="button"
        onClick={handleCompleteClick}
        aria-label={isDone ? `取消完成「${item.title}」` : `完成「${item.title}」`}
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-all duration-150 ${
          visuallyDone
            ? 'border-[var(--accent-solid)] bg-[var(--accent-solid)] text-[var(--on-accent)] scale-105'
            : showPriorityAccent
            ? 'border-[var(--sem-red)] hover:bg-[var(--sem-red-soft)] text-transparent hover:text-[var(--sem-red-text)]'
            : 'border-[var(--border-control)] hover:border-[var(--accent)] text-transparent hover:text-[var(--accent)]'
        }`}
      >
        <Check className="h-3 w-3 stroke-[2.5]" />
      </button>

      {/* Main clickable body */}
      <div className="min-w-0 flex-1">
        <button
          ref={rowButtonRef}
          type="button"
          tabIndex={rovingTabIndex}
          onClick={onSelect}
          onDoubleClick={onDoubleClick}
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
              <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs font-mono-num">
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

        {/* Subline: project color dot (clickable to pin/group project) + secondary hint */}
        <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-muted)] min-w-0">
          {onClickProject ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClickProject(item.project);
              }}
              title={`点击临时聚拢「${item.project}」项目事项`}
              className="inline-flex items-center gap-1 shrink-0 rounded hover:text-[var(--accent)] transition-colors"
            >
              {projectColorVar && (
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: projectColorVar }}
                />
              )}
              <span className="font-medium">{item.project}</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 shrink-0">
              {projectColorVar && (
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: projectColorVar }}
                />
              )}
              <span>{item.project}</span>
            </span>
          )}
          {subRight && (
            <>
              <span aria-hidden="true">·</span>
              <span
                onClick={onSelect}
                className="truncate cursor-pointer"
              >
                {subRight}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Hover / Selected Actions + Explicit Detail Drawer Trigger */}
      <div
        className={`items-center gap-0.5 shrink-0 ${
          selected || isReminderOpen || isFocus
            ? 'flex'
            : 'hidden sm:group-hover:flex sm:group-focus-within:flex'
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
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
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
          className={`p-1.5 rounded-md transition-colors ${
            isFocus
              ? 'text-[var(--sem-amber)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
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
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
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
    </div>
  );
}
