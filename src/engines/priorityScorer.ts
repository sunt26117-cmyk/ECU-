import type { PriorityLevel, RiskLevel, WorkItem } from '../types/schema';

export const SCORE_WEIGHTS = {
  milestoneBlocker: 35,
  downstreamBase: 25,
  downstreamPerItem: 5,
  downstreamMaxExtra: 15,
  blocksOthers: 20,
  risk: {
    Critical: 30,
    High: 20,
    Medium: 8,
    Low: 0,
    NA: 0,
  } as Record<RiskLevel, number>,
  priority: {
    P0: 25,
    P1: 15,
    P2: 5,
    P3: 0,
    P4: 0,
  } as Record<PriorityLevel, number>,
  deadline: {
    overdue: 30,
    today: 25,
    within2Days: 18,
    within5Days: 10,
  },
  needsLeadTime: 15,
  staleInProgress: 8,
  waitingNotDuePenalty: -40,
  waitingFollowUpDueBonus: 18,
} as const;

export interface ScoredRecommendation {
  item: WorkItem;
  score: number;
  reason: string;
  factors: Array<{ label: string; points: number }>;
}

function daysBetweenISO(fromDateStr: string, toDateStr: string): number {
  const from = new Date(`${fromDateStr}T00:00:00`);
  const to = new Date(`${toDateStr}T00:00:00`);
  return Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
}

function getTodayISO(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function countDownstreamDependents(
  itemId: string,
  allItems: WorkItem[]
): number {
  return allItems.filter(
    (other) =>
      other.id !== itemId &&
      !other.archived &&
      other.status !== '已完成' &&
      other.status !== '已关闭' &&
      Array.isArray(other.blockedByIds) &&
      other.blockedByIds.includes(itemId)
  ).length;
}

export function scoreWorkItemForToday(
  item: WorkItem,
  allItems: WorkItem[],
  now: Date = new Date()
): ScoredRecommendation {
  const todayStr = getTodayISO(now);
  const factors: Array<{ label: string; points: number }> = [];
  let totalScore = 0;

  const pushFactor = (label: string, points: number) => {
    totalScore += points;
    if (points > 0) {
      factors.push({ label, points });
    }
  };

  if (item.isMilestoneBlocker) {
    pushFactor('影响项目关键节点', SCORE_WEIGHTS.milestoneBlocker);
  }

  const downstreamCount = countDownstreamDependents(item.id, allItems);
  if (downstreamCount > 0) {
    const pts =
      SCORE_WEIGHTS.downstreamBase +
      Math.min(
        downstreamCount * SCORE_WEIGHTS.downstreamPerItem,
        SCORE_WEIGHTS.downstreamMaxExtra
      );
    pushFactor(`阻塞 ${downstreamCount} 个后续任务`, pts);
  }

  if (item.blocksOthers) {
    pushFactor('当前正阻塞他人推进', SCORE_WEIGHTS.blocksOthers);
  }

  const riskPts = SCORE_WEIGHTS.risk[item.risk] ?? 0;
  if (riskPts > 0) {
    pushFactor(
      item.risk === 'Critical' ? '严重风险需优先收敛' : '高风险事项需盯紧',
      riskPts
    );
  }

  const prioPts = SCORE_WEIGHTS.priority[item.priority] ?? 0;
  if (prioPts > 0) {
    pushFactor(item.priority === 'P0' ? 'P0 最高优先级' : `${item.priority} 重要事项`, prioPts);
  }

  // Deadline urgency (take the tighter of dueDate and my commitment promisedDate)
  let bestDeadlineDiff: number | null = null;
  let isMyCommitmentDue = false;
  if (item.dueDate) {
    bestDeadlineDiff = daysBetweenISO(todayStr, item.dueDate);
  }
  if (item.commitment?.owner === 'mine' && item.commitment.promisedDate && !item.commitment.fulfilled) {
    const cDiff = daysBetweenISO(todayStr, item.commitment.promisedDate);
    if (bestDeadlineDiff === null || cDiff <= bestDeadlineDiff) {
      bestDeadlineDiff = cDiff;
      isMyCommitmentDue = true;
    }
  }

  if (bestDeadlineDiff !== null) {
    if (bestDeadlineDiff < 0) {
      pushFactor(
        isMyCommitmentDue
          ? `答应${item.commitment?.counterparty}已逾期`
          : `已逾期 ${Math.abs(bestDeadlineDiff)} 天`,
        SCORE_WEIGHTS.deadline.overdue
      );
    } else if (bestDeadlineDiff === 0) {
      pushFactor(
        isMyCommitmentDue
          ? `答应${item.commitment?.counterparty}今日给结论`
          : '今日到期需收口',
        SCORE_WEIGHTS.deadline.today
      );
    } else if (bestDeadlineDiff <= 2) {
      pushFactor(
        bestDeadlineDiff === 1 ? '明天截止' : '2日内截止',
        SCORE_WEIGHTS.deadline.within2Days
      );
    } else if (bestDeadlineDiff <= 5) {
      pushFactor('5日内到期', SCORE_WEIGHTS.deadline.within5Days);
    }
  }

  if (item.needsLeadTime) {
    pushFactor('需提前预约实验室或长周期物料', SCORE_WEIGHTS.needsLeadTime);
  }

  // Stale in-progress bonus (>5 days since updated)
  if (item.status === '进行中' && item.updatedAt) {
    const updatedMs = new Date(item.updatedAt).getTime();
    if (!Number.isNaN(updatedMs)) {
      const daysSince = Math.floor((now.getTime() - updatedMs) / (24 * 60 * 60 * 1000));
      if (daysSince > 5) {
        pushFactor(`已超 ${daysSince} 天未推进`, SCORE_WEIGHTS.staleInProgress);
      }
    }
  }

  // Waiting penalty vs follow-up due bonus
  if (item.waitingOn && item.waitingOn.trim()) {
    const followDiff = item.followUpDate
      ? daysBetweenISO(todayStr, item.followUpDate)
      : null;
    const dueDiff = item.dueDate ? daysBetweenISO(todayStr, item.dueDate) : null;
    const isOverdueBy3Days = dueDiff !== null && dueDiff <= -3;

    if (followDiff !== null && followDiff <= 0) {
      pushFactor(
        `已到约定跟进日，今天需催${item.waitingOn}`,
        SCORE_WEIGHTS.waitingFollowUpDueBonus
      );
    } else if (!isOverdueBy3Days) {
      totalScore += SCORE_WEIGHTS.waitingNotDuePenalty;
    }
  }

  // Compose concise human-readable reason (<= 28 chars) from top 1-2 positive factors
  factors.sort((a, b) => b.points - a.points);
  let reason = '综合优先级靠前，建议优先推进';
  if (factors.length === 1) {
    reason = factors[0].label;
  } else if (factors.length >= 2) {
    const combined = `${factors[0].label}，${factors[1].label}`;
    reason = combined.length <= 28 ? combined : factors[0].label;
  }
  if (reason.length > 28) {
    reason = reason.slice(0, 27) + '…';
  }

  return {
    item,
    score: totalScore,
    reason,
    factors,
  };
}

export function recommendTodayTop3(
  allItems: WorkItem[],
  now: Date = new Date()
): ScoredRecommendation[] {
  const active = allItems.filter(
    (it) => !it.archived && it.status !== '已完成' && it.status !== '已关闭'
  );
  const scored = active.map((it) => scoreWorkItemForToday(it, allItems, now));
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.id.localeCompare(b.item.id);
  });
  return scored.slice(0, 3);
}
