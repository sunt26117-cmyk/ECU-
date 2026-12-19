import React, { useState } from 'react';
import { AlertTriangle, Bell, ChevronDown, ChevronRight } from 'lucide-react';
import type { MilestoneWarning } from '../../engines/contextAdvisor';
import { formatReminderClock, type FiredReminderEntry } from '../../engines/reminderEngine';

interface TodayRiskBarProps {
  firedReminders: FiredReminderEntry[];
  milestoneWarnings: MilestoneWarning[];
  onOpenFiredModal: () => void;
  onJumpToProject: (project: string) => void;
}

export function TodayRiskBar({
  firedReminders,
  milestoneWarnings,
  onOpenFiredModal,
  onJumpToProject,
}: TodayRiskBarProps) {
  const [expanded, setExpanded] = useState(false);

  const remCount = firedReminders.length;
  const msCount = milestoneWarnings.length;
  if (remCount === 0 && msCount === 0) return null;

  const hasFired = remCount > 0;

  return (
    <section
      aria-label="关键提醒与节点预警"
      className={`rounded-xl border text-xs transition-colors ${
        hasFired
          ? 'border-[var(--sem-red)]/35 bg-[var(--sem-red-soft)]'
          : 'border-[var(--sem-amber)]/35 bg-[var(--sem-amber-soft)]'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          {hasFired ? (
            <Bell className="h-3.5 w-3.5 shrink-0 text-[var(--sem-red)]" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--sem-amber)]" />
          )}
          <span className="truncate text-[var(--text-primary)]">
            <strong>需要处理：</strong>
            <span>到期提醒 </span>
            <span
              className={`font-mono-num font-semibold ${
                hasFired ? 'text-[var(--sem-red-text)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {remCount}
            </span>
            <span className="mx-1.5 text-[var(--text-muted)]">·</span>
            <span>临近节点 </span>
            <span
              className={`font-mono-num font-semibold ${
                msCount > 0 ? 'text-[var(--sem-amber-text)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {msCount}
            </span>
          </span>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 font-medium whitespace-nowrap ${
            hasFired ? 'text-[var(--sem-red-text)]' : 'text-[var(--sem-amber-text)]'
          }`}
        >
          <span>{expanded ? '收起' : '查看'}</span>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-b-xl px-3.5 py-2.5 space-y-2">
          {firedReminders.map((entry) => {
            const isUrgent = entry.reminder.level === 'urgent';
            return (
              <div
                key={`${entry.workItemId}_${entry.reminder.id}`}
                className="flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 font-mono-num font-semibold ${
                      isUrgent ? 'text-[var(--sem-red-text)]' : 'text-[var(--sem-amber-text)]'
                    }`}
                  >
                    {formatReminderClock(entry.reminder.triggerAt)}
                  </span>
                  <span className="truncate text-[var(--text-primary)]">
                    <strong>{entry.workItemProject}</strong> · {entry.workItemTitle}
                    {entry.reminder.note ? `（${entry.reminder.note}）` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenFiredModal}
                  className="shrink-0 font-medium text-[var(--sem-red-text)] hover:underline whitespace-nowrap"
                >
                  去处置
                </button>
              </div>
            );
          })}

          {milestoneWarnings.map((mw) => (
            <div
              key={`${mw.project}_${mw.milestoneName}`}
              className="flex items-center justify-between gap-3"
            >
              <span className="truncate text-[var(--text-primary)]">
                <strong>{mw.project}</strong> 距「{mw.milestoneName}」
                <span className="font-mono-num font-semibold text-[var(--sem-amber-text)]">
                  {mw.daysLeft < 0
                    ? `已超 ${Math.abs(mw.daysLeft)} 天`
                    : mw.daysLeft === 0
                    ? '就在今天'
                    : `剩 ${mw.daysLeft} 天`}
                </span>
                ，V 模型「{mw.stageName}」已完成{' '}
                <span className="font-mono-num">
                  {mw.doneCount}/{mw.totalCount}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onJumpToProject(mw.project)}
                className="shrink-0 font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                去核查
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
