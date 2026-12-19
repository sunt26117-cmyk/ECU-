import React, { useState } from 'react';
import { AlertTriangle, Bell, ChevronDown, ChevronRight } from 'lucide-react';
import type { MilestoneWarning } from '../../engines/contextAdvisor';
import type { FiredReminderEntry } from '../../engines/reminderEngine';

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
  const [riskExpanded, setRiskExpanded] = useState(false);

  if (firedReminders.length === 0 && milestoneWarnings.length === 0) return null;

  return (
    <section aria-label="关键提醒与节点预警" className="space-y-2">
      {firedReminders.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--sem-red-soft)] px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="h-3.5 w-3.5 shrink-0 text-[var(--sem-red)]" />
            <span className="truncate font-medium text-[var(--text-primary)]">
              有 {firedReminders.length} 条到期提醒待处置（最紧迫：{firedReminders[0].workItemTitle}）
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenFiredModal}
            className="shrink-0 font-semibold text-[var(--sem-red-text)] hover:underline whitespace-nowrap"
          >
            立即查看
          </button>
        </div>
      )}

      {milestoneWarnings.length === 1 && (
        <div className="workbench-card flex items-center justify-between gap-3 border-[var(--sem-amber)]/35 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--sem-amber)]" />
            <span className="truncate text-[var(--text-primary)]">
              <strong>{milestoneWarnings[0].project}</strong> 距「{milestoneWarnings[0].milestoneName}」
              <span className="font-mono-num font-semibold text-[var(--sem-amber-text)]">
                {milestoneWarnings[0].daysLeft < 0
                  ? `已超 ${Math.abs(milestoneWarnings[0].daysLeft)} 天`
                  : milestoneWarnings[0].daysLeft === 0
                  ? '就在今天'
                  : `剩 ${milestoneWarnings[0].daysLeft} 天`}
              </span>
              ，V 模型「{milestoneWarnings[0].stageName}」已完成{' '}
              <span className="font-mono-num">
                {milestoneWarnings[0].doneCount}/{milestoneWarnings[0].totalCount}
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onJumpToProject(milestoneWarnings[0].project)}
            className="shrink-0 font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            去核查
          </button>
        </div>
      )}

      {milestoneWarnings.length > 1 && (
        <div className="workbench-card border-[var(--sem-amber)]/35 text-xs">
          <button
            type="button"
            onClick={() => setRiskExpanded((v) => !v)}
            aria-expanded={riskExpanded}
            className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--sem-amber)]" />
              <span className="truncate text-[var(--text-primary)]">
                <strong>{milestoneWarnings.length} 个项目节点临近</strong>
                <span className="text-[var(--text-secondary)]">（</span>
                {milestoneWarnings.map((mw, idx) => (
                  <React.Fragment key={`${mw.project}_${mw.milestoneName}`}>
                    {idx > 0 && <span className="text-[var(--text-secondary)]"> · </span>}
                    <span className="text-[var(--text-secondary)]">{mw.project} </span>
                    <span className="font-mono-num font-semibold text-[var(--sem-amber-text)]">
                      {mw.daysLeft < 0
                        ? `已超 ${Math.abs(mw.daysLeft)} 天`
                        : mw.daysLeft === 0
                        ? '今天'
                        : `剩 ${mw.daysLeft} 天`}
                    </span>
                  </React.Fragment>
                ))}
                <span className="text-[var(--text-secondary)]">）</span>
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--accent)] whitespace-nowrap">
              <span>{riskExpanded ? '收起' : '展开核查'}</span>
              {riskExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </span>
          </button>

          {riskExpanded && (
            <div className="border-t border-[var(--border-hairline)] px-3.5 py-2 space-y-2">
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
        </div>
      )}
    </section>
  );
}
