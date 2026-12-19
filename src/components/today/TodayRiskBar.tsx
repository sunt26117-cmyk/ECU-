import React from 'react';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import type { MilestoneWarning } from '../../engines/contextAdvisor';
import { useOpenGate } from '../../navigation/GateNavigation';

export function TodayRiskBar({ milestoneWarnings }: { milestoneWarnings: MilestoneWarning[] }) {
  const openGate = useOpenGate();
  const [expanded, setExpanded] = React.useState(false);
  const visibleWarnings = expanded ? milestoneWarnings : milestoneWarnings.slice(0, 2);
  if (!milestoneWarnings.length) return null;

  return (
    <section aria-label="节点预警" className="min-w-0 text-xs">
      {visibleWarnings.map(({ project, stageId, stageName, milestoneName, daysLeft, doneCount, totalCount }, index) => {
        const timing = daysLeft < 0 ? `已超 ${-daysLeft} 天` : daysLeft === 0 ? '今天到期' : `剩 ${daysLeft} 天`;
        return (
          <button
            key={JSON.stringify([project, stageId, milestoneName, index])}
            type="button"
            title={`${project} · ${milestoneName} · ${stageName} · 已完成 ${doneCount}/${totalCount}，点击核查阶段`}
            onClick={() => openGate(project, stageId)}
            className="flex w-full items-center gap-1.5 py-1.5 text-left text-[var(--text-secondary)] hover:text-[var(--accent)]"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--sem-amber)]" />
            <span className="truncate">{project} · {milestoneName}</span>
            <span className="ml-auto shrink-0 text-[var(--sem-amber-text)]">{timing}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        );
      })}
      {milestoneWarnings.length > 2 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="py-1.5 text-[var(--accent)] hover:underline"
        >
          {expanded ? '收起节点' : `展开更多节点（${milestoneWarnings.length - 2}）`}
        </button>
      )}
    </section>
  );
}
