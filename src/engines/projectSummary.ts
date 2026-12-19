import type {
  EngineeringDecision,
  ProjectMilestone,
  ProjectProfile,
  WorkItem,
} from '../types/schema';
import { scoreWorkItemForToday } from './priorityScorer';

interface DatedMilestone {
  milestone: ProjectMilestone;
  daysLeft: number;
}

export interface ProjectOnePagerSummary {
  project: ProjectProfile;
  effectiveGoal: string;
  manualGoal: string;
  manualPriority: string;
  nextMilestone?: DatedMilestone;
  pastMilestones: DatedMilestone[];
  topPriorityItem?: WorkItem;
  highRiskItems: WorkItem[];
  waitingItems: WorkItem[];
  recentDecisions: EngineeringDecision[];
  urgentNextStep: string;
  activeCount: number;
  doneCount: number;
}

function externalCommitment(item: WorkItem) {
  const { commitment } = item;
  return commitment?.owner === 'theirs' && !commitment.fulfilled ? commitment : undefined;
}

export function isWaitingForExternalFeedback(item: WorkItem): boolean {
  return Boolean(
    item.waitingOn?.trim() || item.waitingContactId ||
    item.status === '等待外部' || externalCommitment(item)
  );
}

export function getExternalFollowUp(item: WorkItem) {
  const commitment = externalCommitment(item);
  return {
    counterparty: item.waitingOn?.trim() || commitment?.counterparty.trim(),
    requested: commitment?.summary?.trim() || item.deliverable?.trim() || item.title,
    followUpDate: item.followUpDate,
    promisedDate: commitment?.promisedDate,
  };
}

export function buildProjectOnePager(
  project: ProjectProfile,
  workItems: WorkItem[],
  decisions: EngineeringDecision[],
  now: Date = new Date()
): ProjectOnePagerSummary {
  const projectItems = new Map<string, WorkItem>();
  for (const item of workItems) {
    if (item.project === project.name && !item.archived && !projectItems.has(item.id)) {
      projectItems.set(item.id, item);
    }
  }
  const activeItems = [...projectItems.values()].filter(
    (item) => item.status !== '已完成' && item.status !== '已关闭'
  );

  const todayMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const milestones = project.milestones
    .map((milestone) => ({
      milestone,
      daysLeft: (Date.parse(`${milestone.date}T00:00:00Z`) - todayMs) / 86_400_000,
    }))
    .filter(({ daysLeft }) => Number.isFinite(daysLeft))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const rankedItems = activeItems
    .map((item) => scoreWorkItemForToday(item, workItems, now))
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .map(({ item }) => item);
  const nextMilestone = milestones.find(({ daysLeft }) => daysLeft >= 0);
  const milestoneStage = nextMilestone?.milestone.vmodelStageId;
  const milestoneAction = nextMilestone && (
    rankedItems.find((item) =>
      item.isMilestoneBlocker && milestoneStage && item.sourceLink?.type === 'vmodel' &&
      item.sourceLink.project === project.name && item.sourceLink.stageId === milestoneStage
    ) || rankedItems.find((item) => item.isMilestoneBlocker)
  );
  const manualPriority = project.manualTopPriorityOverride?.trim() || '';
  const manualGoal = project.manualGoalOverride?.trim() || '';
  const topPriorityItem = manualPriority ? undefined : milestoneAction || rankedItems[0];

  const otherItems = rankedItems.filter((item) => item.id !== topPriorityItem?.id);
  const waitingItems = otherItems
    .filter(isWaitingForExternalFeedback)
    .map((item) => ({ item, followUp: getExternalFollowUp(item) }))
    .sort((a, b) => {
      const aDate = a.followUp.followUpDate || a.followUp.promisedDate;
      const bDate = b.followUp.followUpDate || b.followUp.promisedDate;
      return (aDate || '9999-12-31').localeCompare(bDate || '9999-12-31');
    })
    .slice(0, 2)
    .map(({ item }) => item);

  const highRiskItems = otherItems
    .filter((item) =>
      (item.isMilestoneBlocker || item.risk === 'Critical' || item.risk === 'High' || item.priority === 'P0')
      && !waitingItems.some((waiting) => waiting.id === item.id)
    )
    .slice(0, 2);

  const recentDecisions = decisions
    .filter((decision) => decision.project === project.name)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    project,
    effectiveGoal: manualGoal || project.goal || '暂未设定项目阶段目标',
    manualGoal,
    manualPriority,
    nextMilestone,
    pastMilestones: milestones.filter(({ daysLeft }) => daysLeft < 0).reverse(),
    topPriorityItem,
    highRiskItems,
    waitingItems,
    recentDecisions,
    urgentNextStep: topPriorityItem?.resume?.firstStepBack?.trim() || '',
    activeCount: activeItems.length,
    doneCount: projectItems.size - activeItems.length,
  };
}
