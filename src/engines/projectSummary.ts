import type {
  EngineeringDecision,
  ProjectMilestone,
  ProjectProfile,
  WorkItem,
} from '../types/schema';
import { scoreWorkItemForToday } from './priorityScorer';

export interface ProjectOnePagerSummary {
  project: ProjectProfile;
  effectiveGoal: string;
  nextMilestone?: {
    milestone: ProjectMilestone;
    daysLeft: number;
  };
  topPriorityItem?: WorkItem;
  topPriorityText: string;
  highRiskItems: WorkItem[];
  waitingItems: WorkItem[];
  recentDecisions: EngineeringDecision[];
  urgentNextStep: string;
  activeCount: number;
  doneCount: number;
}

export function buildProjectOnePager(
  project: ProjectProfile,
  workItems: WorkItem[],
  decisions: EngineeringDecision[],
  now: Date = new Date()
): ProjectOnePagerSummary {
  const projItems = workItems.filter(
    (it) => it.project === project.name && !it.archived
  );
  const activeItems = projItems.filter(
    (it) => it.status !== '已完成' && it.status !== '已关闭'
  );
  const doneItems = projItems.filter(
    (it) => it.status === '已完成' || it.status === '已关闭'
  );

  // Next upcoming milestone
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
  const sortedMilestones = [...project.milestones]
    .filter((m) => Boolean(m.date))
    .map((m) => ({
      milestone: m,
      daysLeft: Math.round(
        (new Date(`${m.date}T00:00:00`).getTime() - todayMs) / (24 * 60 * 60 * 1000)
      ),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const nextMilestone =
    sortedMilestones.find((m) => m.daysLeft >= -7) ?? sortedMilestones[0];

  // Top 1 priority item
  const scored = activeItems
    .map((it) => scoreWorkItemForToday(it, workItems, now))
    .sort((a, b) => b.score - a.score);
  const topPriorityItem = scored[0]?.item;

  const highRiskItems = activeItems.filter(
    (it) => it.risk === 'Critical' || it.risk === 'High' || it.priority === 'P0'
  );

  const waitingItems = activeItems.filter(
    (it) => Boolean(it.waitingOn) || it.status === '等待外部' || it.commitment?.owner === 'theirs'
  );

  const recentDecisions = decisions
    .filter((d) => d.project === project.name)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 3);

  const urgentNextStep =
    topPriorityItem?.resume.firstStepBack ||
    activeItems.find((it) => it.resume.firstStepBack)?.resume.firstStepBack ||
    '暂无明确的下一步行动，建议在任务中补齐。';

  return {
    project,
    effectiveGoal: project.manualGoalOverride?.trim() || project.goal || '暂未设定项目阶段目标',
    nextMilestone,
    topPriorityItem,
    topPriorityText:
      project.manualTopPriorityOverride?.trim() ||
      (topPriorityItem
        ? `${topPriorityItem.id} · ${topPriorityItem.title}`
        : '当前无进行中重点事项'),
    highRiskItems,
    waitingItems,
    recentDecisions,
    urgentNextStep,
    activeCount: activeItems.length,
    doneCount: doneItems.length,
  };
}
