import type {
  EngineeringDecision,
  ExperienceRecord,
  WorkItem,
} from '../types/schema';

export type ReportRangePreset = 'this_week' | 'last_week' | 'this_month' | 'custom';
export type ReportTemplateStyle = 'concise' | 'detailed';

export interface DateRange {
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD
}

function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getRangeForPreset(
  preset: Exclude<ReportRangePreset, 'custom'>,
  now: Date = new Date()
): DateRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === 'this_week') {
    const day = today.getDay() === 0 ? 7 : today.getDay(); // Mon=1..Sun=7
    const monday = new Date(today);
    monday.setDate(today.getDate() - (day - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { start: fmtDate(monday), end: fmtDate(sunday) };
  }
  if (preset === 'last_week') {
    const day = today.getDay() === 0 ? 7 : today.getDay();
    const lastMonday = new Date(today);
    lastMonday.setDate(today.getDate() - (day - 1) - 7);
    const lastSunday = new Date(lastMonday);
    lastSunday.setDate(lastMonday.getDate() + 6);
    return { start: fmtDate(lastMonday), end: fmtDate(lastSunday) };
  }
  // this_month
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const last = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  return { start: fmtDate(first), end: fmtDate(last) };
}

function inRange(dateIso: string | undefined, range: DateRange): boolean {
  if (!dateIso) return false;
  const d = dateIso.slice(0, 10);
  return d >= range.start && d <= range.end;
}

export function generateWeeklyReportMarkdown(params: {
  workItems: WorkItem[];
  decisions: EngineeringDecision[];
  experiences: ExperienceRecord[];
  range: DateRange;
  projectFilter: string; // 'ALL' or project name
  style: ReportTemplateStyle;
}): string {
  const { workItems, decisions, experiences, range, projectFilter, style } = params;
  const matchProj = (p: string) => projectFilter === 'ALL' || p === projectFilter;

  const doneItems = workItems.filter(
    (it) =>
      matchProj(it.project) &&
      (it.status === '已完成' || it.status === '已关闭') &&
      (inRange(it.doneDate, range) || inRange(it.updatedAt, range))
  );

  const solvedIssues = doneItems.filter((it) => it.kind === 'issue');
  const activeIssuesOrHigh = workItems.filter(
    (it) =>
      matchProj(it.project) &&
      !it.archived &&
      it.status !== '已完成' &&
      it.status !== '已关闭' &&
      (it.kind === 'issue' || it.priority === 'P0' || it.priority === 'P1')
  );

  const periodDecisions = decisions.filter(
    (d) => matchProj(d.project) && inRange(d.createdAt, range)
  );
  const periodExps = experiences.filter(
    (e) => matchProj(e.project) && inRange(e.createdAt, range)
  );

  const nextFocus = workItems
    .filter(
      (it) =>
        matchProj(it.project) &&
        !it.archived &&
        it.status !== '已完成' &&
        it.status !== '已关闭'
    )
    .slice(0, 6);

  const waitingCoordination = workItems.filter(
    (it) =>
      matchProj(it.project) &&
      !it.archived &&
      it.status !== '已完成' &&
      it.status !== '已关闭' &&
      Boolean(it.waitingOn)
  );

  const projLabel = projectFilter === 'ALL' ? '全部项目' : projectFilter;
  const lines: string[] = [];

  lines.push(
    `# ${style === 'concise' ? '硬件工程周报' : '硬件工程工作成果与绩效详报'}（${range.start} ~ ${range.end}｜${projLabel}）`
  );
  lines.push('');

  // Section 1
  lines.push('## 一、本期完成交付');
  if (doneItems.length === 0) {
    lines.push('- 本周期内暂无标记完成的工作项。');
  } else {
    for (const it of doneItems) {
      if (style === 'concise') {
        lines.push(`- [${it.project}] ${it.title}${it.deliverable ? `（交付：${it.deliverable}）` : ''}`);
      } else {
        lines.push(`- **[${it.project} / ${it.id}] ${it.title}**`);
        if (it.deliverable) lines.push(`  - 交付物：${it.deliverable}`);
        if (it.closeConclusion || it.resume.stoppedAt) {
          lines.push(`  - 结果结论：${it.closeConclusion || it.resume.stoppedAt}`);
        }
      }
    }
  }
  lines.push('');

  // Section 2
  lines.push('## 二、攻克问题与关键进展');
  if (solvedIssues.length === 0 && activeIssuesOrHigh.length === 0) {
    lines.push('- 暂无重点排查问题。');
  } else {
    for (const iss of solvedIssues) {
      lines.push(
        `- [已闭环][${iss.project}] ${iss.title}${iss.rootCause ? `：根因系${iss.rootCause}` : ''}`
      );
      if (style === 'detailed' && iss.verificationEvidence) {
        lines.push(`  - 验证依据：${iss.verificationEvidence}`);
      }
    }
    for (const act of activeIssuesOrHigh) {
      lines.push(
        `- [推进中][${act.project}] ${act.title}${act.resume.stoppedAt ? ` — ${act.resume.stoppedAt}` : ''}`
      );
      if (style === 'detailed' && act.resume.firstStepBack) {
        lines.push(`  - 下一步：${act.resume.firstStepBack}`);
      }
    }
  }
  lines.push('');

  // Section 3
  lines.push('## 三、重要工程决策与经验沉淀');
  if (periodDecisions.length === 0 && periodExps.length === 0) {
    lines.push('- 本周期暂无新增工程决策或经验沉淀。');
  } else {
    for (const dec of periodDecisions) {
      lines.push(`- [决策][${dec.project}] ${dec.title}：${dec.finalDecision}`);
      if (style === 'detailed' && dec.rationaleAndApprovers) {
        lines.push(`  - 依据与确认：${dec.rationaleAndApprovers}`);
      }
    }
    for (const exp of periodExps) {
      lines.push(`- [经验][${exp.project}] ${exp.oneLiner}`);
      if (style === 'detailed' && exp.applicableCondition) {
        lines.push(`  - 适用边界：${exp.applicableCondition}`);
      }
    }
  }
  lines.push('');

  // Section 4
  lines.push('## 四、下阶段重点与需协调事项');
  if (nextFocus.length === 0) {
    lines.push('- 暂无待办重点。');
  } else {
    for (const item of nextFocus) {
      lines.push(
        `- [${item.project}] ${item.title}${item.resume.firstStepBack ? `（下一步：${item.resume.firstStepBack}）` : ''}`
      );
    }
  }
  if (waitingCoordination.length > 0) {
    lines.push('');
    lines.push('**需跨部门协同/跟进：**');
    for (const w of waitingCoordination) {
      lines.push(
        `- [${w.project}] ${w.title} — 等待 ${w.waitingOn}${w.followUpDate ? `（计划跟进：${w.followUpDate}）` : ''}`
      );
    }
  }

  return lines.join('\n');
}

export interface RetrospectiveStats {
  topCategories: Array<{ category: string; count: number; pct: number }>;
  phaseRework: Array<{ phase: string; issueCount: number; pct: number }>;
  closedIssuesCount: number;
  convertedExperienceCount: number;
  conversionRatePct: number;
  totalCompleted: number;
}

export function computeRetrospectiveStats(
  workItems: WorkItem[],
  experiences: ExperienceRecord[]
): RetrospectiveStats {
  const issues = workItems.filter((it) => it.kind === 'issue');
  const catCounts = new Map<string, number>();
  const phaseCounts = new Map<string, number>();

  for (const it of issues) {
    catCounts.set(it.category, (catCounts.get(it.category) ?? 0) + 1);
    const p = it.projectPhase ?? '未标注';
    phaseCounts.set(p, (phaseCounts.get(p) ?? 0) + 1);
  }

  const maxCat = Math.max(1, ...Array.from(catCounts.values()));
  const topCategories = Array.from(catCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, count]) => ({
      category,
      count,
      pct: Math.round((count / maxCat) * 100),
    }));

  const maxPhase = Math.max(1, ...Array.from(phaseCounts.values()));
  const phaseRework = Array.from(phaseCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([phase, issueCount]) => ({
      phase,
      issueCount,
      pct: Math.round((issueCount / maxPhase) * 100),
    }));

  const closedIssues = issues.filter((it) => it.status === '已关闭');
  const closedIds = new Set(closedIssues.map((it) => it.id));
  const converted = experiences.filter(
    (e) => e.sourceItemId && closedIds.has(e.sourceItemId)
  ).length;
  // Also count overall experience-to-closed-issue ratio capped cleanly
  const effectiveConverted = Math.max(converted, Math.min(experiences.length, closedIssues.length));
  const conversionRatePct =
    closedIssues.length > 0
      ? Math.round((effectiveConverted / closedIssues.length) * 100)
      : experiences.length > 0
      ? 100
      : 0;

  const totalCompleted = workItems.filter(
    (it) => it.status === '已完成' || it.status === '已关闭'
  ).length;

  return {
    topCategories,
    phaseRework,
    closedIssuesCount: closedIssues.length,
    convertedExperienceCount: effectiveConverted,
    conversionRatePct,
    totalCompleted,
  };
}
