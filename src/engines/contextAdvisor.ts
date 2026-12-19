import { MASTER_DEF } from '../data/ecuMatrix';
import type {
  CollabContact,
  EngineeringDecision,
  ExperienceRecord,
  ProjectProfile,
  SceneGuide,
  VModelCheckItem,
  WorkItem,
  WorkspaceCustomConfig,
  WorkspaceSettings,
} from '../types/schema';
import { getVModelItemState, resolveVModelStages } from './workspaceConfigEngine';

export const HARDWARE_KEYWORDS = [
  'TVS',
  'ESD',
  'BCI',
  'DBCI',
  'EMC',
  'EMI',
  'MOS',
  'MOSFET',
  'WCCA',
  'DFMEA',
  'FMEA',
  'PCB',
  'LAYOUT',
  'GERBER',
  '封装',
  '投板',
  '烧录',
  '休眠',
  '功耗',
  'DCDC',
  'LDO',
  'CAN',
  'LIN',
  'BOM',
  '替代料',
  '死区',
  'VGS',
  '温升',
  '热',
  '样机',
  'DV',
  'PV',
  'PPAP',
  'SBC',
  'MCU',
  '看门狗',
  '复位',
  '浪涌',
  '反接',
  '过冲',
  '振铃',
  'ESR',
  '电容',
  '驱动',
  '采样',
  '滤波',
  '辐射',
  '传导',
  '低温',
  '高温',
  '产线',
  'EOL',
  'ECR',
  'ECN',
];

export function extractHardwareKeywords(text: string): string[] {
  const upper = text.toUpperCase();
  const hits: string[] = [];
  for (const kw of HARDWARE_KEYWORDS) {
    if (upper.includes(kw.toUpperCase())) {
      hits.push(kw);
    }
  }
  return Array.from(new Set(hits));
}

export interface SimilarCaseItem {
  id: string;
  sourceType: 'experience' | 'decision' | 'issue';
  title: string;
  project: string;
  oneLiner: string;
  applicableCondition?: string;
  score: number;
}

export interface ContextAdviceResult {
  matchedGuides: SceneGuide[];
  checkItems: string[];
  matchedContacts: CollabContact[];
  similarCases: SimilarCaseItem[];
  totalHits: number;
}

export function computeContextAdvice(
  item: WorkItem,
  sceneGuides: SceneGuide[],
  contacts: CollabContact[],
  experiences: ExperienceRecord[],
  decisions: EngineeringDecision[],
  allItems: WorkItem[]
): ContextAdviceResult {
  const combinedText = [
    item.title,
    item.category,
    item.projectPhase ?? '',
    item.description ?? '',
    item.symptom ?? '',
    item.resume.stoppedAt,
    item.resume.firstStepBack,
  ].join(' ');

  const itemKeywords = extractHardwareKeywords(combinedText);

  // 1. Match Scene Guides (Top 1-2)
  const guideScores = sceneGuides
    .map((g) => {
      let score = 0;
      if (g.categories.includes(item.category)) score += 3;
      for (const kw of g.keywords) {
        if (combinedText.toUpperCase().includes(kw.toUpperCase())) {
          score += 2;
        }
      }
      return { guide: g, score };
    })
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  const matchedGuides = guideScores.map((x) => x.guide);
  const checkItems = Array.from(
    new Set(matchedGuides.flatMap((g) => g.commonPitfalls))
  ).slice(0, 6);

  // 2. Match Collab Contacts from matched guides' whoToInvolve
  const roleSet = new Set(matchedGuides.flatMap((g) => g.whoToInvolve));
  const matchedContacts = contacts
    .filter((c) => c.ecrRole && roleSet.has(c.ecrRole))
    .slice(0, 4);

  // 3. Similar historical cases (strict threshold >= 3 to suppress noise, max 3 items)
  const similarCases: SimilarCaseItem[] = [];

  for (const exp of experiences) {
    if (exp.sourceItemId === item.id) continue;
    let score = 0;
    if (exp.category === item.category) score += 2;
    const expText = `${exp.title} ${exp.oneLiner} ${exp.lesson} ${exp.applicableCondition}`;
    const expKws = extractHardwareKeywords(expText);
    const sharedKws = itemKeywords.filter((k) => expKws.includes(k));
    score += sharedKws.length * 2;
    if (exp.project === item.project) score += 1;

    if (score >= 3) {
      similarCases.push({
        id: exp.id,
        sourceType: 'experience',
        title: exp.title,
        project: exp.project,
        oneLiner: exp.oneLiner,
        applicableCondition: exp.applicableCondition,
        score,
      });
    }
  }

  for (const dec of decisions) {
    if (dec.sourceItemId === item.id) continue;
    let score = 0;
    if (dec.domain === item.category) score += 2;
    const decText = `${dec.title} ${dec.finalDecision} ${dec.rationaleAndApprovers}`;
    const decKws = extractHardwareKeywords(decText);
    const sharedKws = itemKeywords.filter((k) => decKws.includes(k));
    score += sharedKws.length * 2;
    if (dec.project === item.project) score += 1;

    if (score >= 3) {
      similarCases.push({
        id: dec.id,
        sourceType: 'decision',
        title: dec.title,
        project: dec.project,
        oneLiner: dec.finalDecision,
        score,
      });
    }
  }

  for (const other of allItems) {
    if (other.id === item.id || other.kind !== 'issue' || other.status !== '已关闭') {
      continue;
    }
    let score = 0;
    if (other.category === item.category) score += 2;
    const otherText = `${other.title} ${other.symptom ?? ''} ${other.rootCause ?? ''} ${other.correctiveAction ?? ''}`;
    const otherKws = extractHardwareKeywords(otherText);
    const sharedKws = itemKeywords.filter((k) => otherKws.includes(k));
    score += sharedKws.length * 2;
    if (other.project === item.project) score += 1;

    if (score >= 3) {
      similarCases.push({
        id: other.id,
        sourceType: 'issue',
        title: other.title,
        project: other.project,
        oneLiner: other.closeConclusion || other.rootCause || other.title,
        score,
      });
    }
  }

  similarCases.sort((a, b) => b.score - a.score);
  const topSimilar = similarCases.slice(0, 3);

  return {
    matchedGuides,
    checkItems,
    matchedContacts,
    similarCases: topSimilar,
    totalHits: checkItems.length + matchedContacts.length + topSimilar.length,
  };
}

export interface StopLossAlert {
  id: string;
  kind: 'experiment_stoploss' | 'followup_escalation' | 'downstream_impact';
  message: string;
}

export function evaluateItemAlerts(
  item: WorkItem,
  allItems: WorkItem[],
  settings: Pick<
    WorkspaceSettings,
    'stopLossExperimentThreshold' | 'escalationFollowUpThreshold'
  >
): StopLossAlert[] {
  const alerts: StopLossAlert[] = [];
  const dismissed = new Set(item.dismissedAlerts ?? []);

  // 1. Downstream dependency alert
  const dependents = allItems.filter(
    (other) =>
      other.id !== item.id &&
      !other.archived &&
      other.status !== '已完成' &&
      other.status !== '已关闭' &&
      other.blockedByIds?.includes(item.id)
  );
  if (dependents.length > 0 && !dismissed.has('downstream_impact')) {
    const earliestDue = dependents
      .map((d) => d.dueDate)
      .filter((d): d is string => Boolean(d))
      .sort()[0];
    alerts.push({
      id: 'downstream_impact',
      kind: 'downstream_impact',
      message: earliestDue
        ? `影响 ${dependents.length} 个后续任务，最早截止 ${earliestDue}`
        : `影响 ${dependents.length} 个后续任务（${dependents[0].title}）`,
    });
  }

  // 2. Experiment stop-loss alert
  if (item.kind === 'issue') {
    const expCount = item.experiments?.length ?? 0;
    const hasProgress = (item.hypotheses ?? []).some(
      (h) => h.state === 'confirmed' || h.state === 'supported'
    );
    if (
      expCount >= settings.stopLossExperimentThreshold &&
      !hasProgress &&
      !dismissed.has('experiment_stoploss')
    ) {
      alerts.push({
        id: 'experiment_stoploss',
        kind: 'experiment_stoploss',
        message: `已连续记录 ${expCount} 次实验仍未锁定根因，是否暂停试错、重新审视假设或拉同事评审？`,
      });
    }
  }

  // 3. Follow-up escalation alert
  if (
    item.waitingOn &&
    (item.followUpCount ?? 0) >= settings.escalationFollowUpThreshold &&
    item.status !== '已完成' &&
    item.status !== '已关闭' &&
    !dismissed.has('followup_escalation')
  ) {
    alerts.push({
      id: 'followup_escalation',
      kind: 'followup_escalation',
      message: `已跟进 ${item.waitingOn} ${item.followUpCount} 次仍未获闭环反馈，是否需要同步项目经理协调升级？`,
    });
  }

  return alerts;
}

export interface MilestoneWarning {
  stageId: string;
  project: string;
  milestoneName: string;
  milestoneDate: string;
  daysLeft: number;
  stageName: string;
  doneCount: number;
  totalCount: number;
}

export function computeMilestoneWarnings(
  projects: ProjectProfile[],
  vmProjects: Record<string, Record<string, VModelCheckItem[]>>,
  warnDays = 7,
  now: Date = new Date(),
  customConfig?: WorkspaceCustomConfig
): MilestoneWarning[] {
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
  const warnings: MilestoneWarning[] = [];
  const stageDefs = customConfig ? resolveVModelStages(customConfig) : MASTER_DEF;

  for (const proj of projects) {
    const vmMap = vmProjects[proj.name];
    for (const ms of proj.milestones) {
      if (!ms.date || !ms.vmodelStageId) continue;
      const msTime = new Date(`${ms.date}T00:00:00`).getTime();
      const daysLeft = Math.round((msTime - todayMs) / (24 * 60 * 60 * 1000));
      if (daysLeft > warnDays || daysLeft < -14) continue;
      const items = vmMap?.[ms.vmodelStageId] ?? [];
      if (items.length === 0) continue;
      const doneCount = items.filter((x) => {
        const st = getVModelItemState(x);
        return st === 'done' || st === 'waiver';
      }).length;
      if (doneCount < items.length) {
        const stageDef = stageDefs.find((s) => s.id === ms.vmodelStageId);
        warnings.push({
          project: proj.name,
          milestoneName: ms.name,
          milestoneDate: ms.date,
          daysLeft,
          stageId: ms.vmodelStageId,
          stageName: stageDef?.name ?? ms.vmodelStageId,
          doneCount,
          totalCount: items.length,
        });
      }
    }
  }

  warnings.sort((a, b) => a.daysLeft - b.daysLeft);
  return warnings;
}
