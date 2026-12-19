export type WorkItemKind = 'task' | 'issue' | 'quickMemo';

export type WorkItemStatus = '未开始' | '进行中' | '等待外部' | '已阻塞' | '已完成' | '已关闭';

export type PriorityLevel = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';

export type RiskLevel = 'Critical' | 'High' | 'Medium' | 'Low' | 'NA';

export type ProjectPhase =
  | '需求'
  | '设计'
  | 'A样'
  | 'B样/DVT'
  | 'DV'
  | 'PV'
  | 'SOP'
  | (string & {});

export type EcrStageCode =
  | 'S0'
  | 'S1'
  | 'S2'
  | 'S3'
  | 'S4'
  | 'S5'
  | 'S6'
  | 'S7'
  | 'S8'
  | (string & {});

export type ProjectColorKey = 'indigo' | 'teal' | 'amber' | 'purple' | 'rose' | 'emerald';

export type VModelCheckState = 'todo' | 'doing' | 'waiver' | 'done';

export type ReminderLevel = 'normal' | 'important' | 'urgent';

export type ReminderStatus = 'scheduled' | 'fired' | 'acknowledged' | 'cancelled';

export type ReminderRepeat = 'none' | 'daily_until_done';

export interface ReminderItem {
  id: string;
  triggerAt: string; // ISO string
  level: ReminderLevel;
  note?: string;
  repeat?: ReminderRepeat;
  status: ReminderStatus;
  firedAt?: string;
  acknowledgedAt?: string;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface RecurrenceRule {
  rule: 'daily' | 'weekly' | 'monthly';
  interval: number;
  anchor: 'dueDate' | 'completionDate';
  anchorDay?: number;
  until?: string; // YYYY-MM-DD
}

export type CommitmentOwner = 'mine' | 'theirs';

export interface CommitmentInfo {
  owner: CommitmentOwner;
  counterparty: string;
  promisedDate: string; // YYYY-MM-DD
  summary?: string;
  fulfilled?: boolean;
}

export interface ResumeContext {
  stoppedAt: string;
  ruledOut: string;
  firstStepBack: string;
  updatedAt?: string;
}

export type HypothesisState =
  | 'untested'
  | 'supported'
  | 'insufficient'
  | 'ruled_out'
  | 'confirmed';

export interface HypothesisItem {
  id: string;
  statement: string;
  state: HypothesisState;
  evidence?: string;
  updatedAt: string;
}

export interface ExperimentTrial {
  id: string;
  planCode: string; // e.g. EXP-01
  protoVersion: string; // e.g. A2-#03
  variableChanged: string;
  testCondition: string;
  result: string;
  conclusion: string;
  attachmentIds: string[];
  createdAt: string;
}

export interface AttachmentMeta {
  id: string;
  name: string;
  type: string;
  size: number;
  createdAt: string;
  pairedPdfId?: string; // Office file paired with offline previewable PDF
  pairedPdfName?: string;
}

export interface ProgressLog {
  id: string;
  text: string;
  createdAt: string;
}

export type WorkItemSourceLink =
  | {
      type: 'ecr_sandbox';
      project: string;
      stageCode: EcrStageCode;
      itemKind: 'doc' | 'eval' | 'action';
      name: string;
      checklistKey: string;
    }
  | {
      type: 'ecr_drawer';
      parentItemId: string;
      stageCode: EcrStageCode;
      itemKind: 'doc' | 'eval' | 'action' | 'role';
      name: string;
      ecrKey: string;
    }
  | {
      type: 'vmodel';
      project: string;
      stageId: string;
      checkItemId: string;
    };

export interface WorkItem {
  id: string;
  kind: WorkItemKind;
  title: string;
  project: string;
  category: string;
  status: WorkItemStatus;
  prevStatus?: WorkItemStatus;
  priority: PriorityLevel;
  risk: RiskLevel;
  projectPhase?: ProjectPhase;
  ecrStage?: EcrStageCode;
  triggers?: string[]; // T01..T15 or custom
  ecrChecked?: Record<string, boolean>;
  sourceLink?: WorkItemSourceLink;
  dueDate?: string; // YYYY-MM-DD
  doneDate?: string; // YYYY-MM-DD
  waitingOn?: string;
  waitingContactId?: string;
  followUpDate?: string; // YYYY-MM-DD
  followUpCount?: number;
  commitment?: CommitmentInfo;
  isMilestoneBlocker?: boolean;
  blocksOthers?: boolean;
  needsLeadTime?: boolean;
  blockedByIds?: string[];
  parentId?: string;
  checklist?: ChecklistItem[];
  recurrence?: RecurrenceRule;
  generatedNextId?: string;
  resume: ResumeContext;
  description?: string;
  deliverable?: string;
  // Issue-specific engineering investigation fields
  symptom?: string;
  rootCause?: string;
  correctiveAction?: string;
  verificationEvidence?: string;
  closeConclusion?: string;
  hypotheses?: HypothesisItem[];
  experiments?: ExperimentTrial[];
  // Shared attachments, reminders, progress logs
  reminders: ReminderItem[];
  attachments: AttachmentMeta[];
  logs: ProgressLog[];
  dismissedAlerts?: string[];
  archived?: boolean;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
  // Preserve any legacy fields from V12-V25 losslessly
  rawLegacy?: Record<string, unknown>;
}

export interface DailyPlan {
  date: string; // YYYY-MM-DD
  focusIds: string[];
  eveningCheckedAt?: string;
  notes?: string;
}

export interface ExperienceRecord {
  id: string;
  title: string;
  project: string;
  category: string;
  oneLiner: string;
  fact: string;
  action: string;
  result: string;
  lesson: string;
  applicableCondition: string;
  sideEffects: string;
  notApplicableWhen: string;
  starred?: boolean;
  sourceItemId?: string;
  attachmentIds?: string[];
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
  rawLegacy?: Record<string, unknown>;
}

export interface EngineeringDecision {
  id: string;
  title: string;
  project: string;
  domain: string; // e.g. 电源/MOS/CAN/EMC
  version?: string;
  finalDecision: string;
  decisiveEvidence?: string;
  alternativesRejected: string;
  rationaleAndApprovers: string;
  sourceItemId?: string;
  attachments: AttachmentMeta[];
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SceneGuide {
  id: string;
  title: string;
  categories: string[];
  keywords: string[];
  purpose: string; // Q1: 为什么要做/核心目标
  inputsNeeded: string; // Q2: 开始前需要哪些输入
  steps: string[]; // Q3: 关键执行步骤
  whoToInvolve: string[]; // Q4: 需要拉哪些角色/部门
  outputsExpected: string; // Q5: 交付物与完成标准
  commonPitfalls: string[]; // Q6: 常见坑与检查项
  docs: AttachmentMeta[];
  isBuiltin?: boolean;
  updatedAt: string;
  rawLegacy?: Record<string, unknown>;
}

export interface GuideRun {
  id: string;
  projectId: string;
  guideId: string;
  snapshot: SceneGuide;
  steps: { id: string; text: string; done: boolean }[];
  activeIndex: number;
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface CollabContact {
  id: string;
  scene: string;
  department: string;
  ecrRole?: string;
  primaryPerson: string;
  backupPerson?: string;
  leadTimeDays: number;
  requiredMaterials: string[];
  tips?: string;
}

export interface ProjectMilestone {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  vmodelStageId?: string; // links to V-Model stage id
}

export interface ProjectProfile {
  id: string;
  name: string;
  phase: ProjectPhase;
  goal: string;
  color?: ProjectColorKey;
  isSample?: boolean;
  manualGoalOverride?: string;
  manualTopPriorityOverride?: string;
  milestones: ProjectMilestone[];
  updatedAt: string;
}

export interface VModelCheckItem {
  waiverRecord?: { basis: string; approver: string; date: string };
  id: string;
  text: string;
  done: boolean;
  state?: VModelCheckState;
  note?: string;
}

export interface VModelStageData {
  stageId: string;
  items: VModelCheckItem[];
}

export interface QuickNote {
  id: string;
  title: string;
  project: string;
  category: string; // e.g. 会议结论 / 调试记录 / 器件选型 / 通用
  content: string;
  pinned?: boolean;
  collapsed?: boolean;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
  rawLegacy?: Record<string, unknown>;
}

export interface PrototypeRecord {
  id: string;
  project: string;
  version: string; // e.g. A1, A2, B1
  serialNo: string;
  status: string; // 在手 / 实验室 / 借出 / 损坏
  modifications: string;
  location: string;
  isSample?: boolean;
  updatedAt: string;
}

export interface EcrHistoryEntry {
  id: string;
  project: string;
  stageCode: EcrStageCode;
  triggers: string[];
  summary: string;
  isSample?: boolean;
  createdAt: string;
}

/* ── Configurable Rules Layer (Replaces Hardcoded Matrices & Vocabularies) ── */

export interface EcrStageConfig {
  code: EcrStageCode;
  legacyCode: string;
  name: string;
  cost: 0 | 1 | 2 | 3;
  costText: string;
  mandatory: string[];
  allowedTriggers: string[];
  allowedDocNames: string[] | null; // null = all docs allowed
  allowedRoles: string[] | null; // null = all roles allowed
}

export interface EcrTriggerConfig {
  code: string;
  name: string;
  desc: string;
  actions: string[];
}

export interface EcrDocConfig {
  name: string;
  owner: string;
  m: Record<string, 0 | 1 | 2>; // 0=none, 1=evaluate, 2=mandatory
}

export interface EcrPersonnelConfig {
  role: string;
  acts: Record<string, string>;
}

export interface CustomEcrConfig {
  stages: EcrStageConfig[];
  triggers: EcrTriggerConfig[];
  docs: EcrDocConfig[];
  personnel: EcrPersonnelConfig[];
}

export interface CustomVModelStageTemplate {
  id: string;
  name: string;
  shortName?: string;
  group: string;
  color: string;
  pool: string[];
}

export interface WorkspaceCustomConfig {
  ecr?: CustomEcrConfig;
  vmodelStages?: CustomVModelStageTemplate[];
  workCategories?: string[];
  projectPhases?: string[];
}

export type PrincipleGroup =
  | 'reset_calm'
  | 'creed'
  | 'ten_commandments'
  | 'decision'
  | 'communication_affirm'
  | 'advanced_rules'
  | 'hw_design'
  | 'hw_debug'
  | 'hw_change'
  | 'hw_close'
  | 'training_judgment'
  | 'training_decisive'
  | 'training_boundary'
  | 'quotes_books'
  | 'custom';

export interface PrincipleItem {
  id: string;
  group: PrincipleGroup;
  title?: string;
  content: string;
  favorite?: boolean;
  isBuiltin?: boolean;
  createdAt: string;
}

export interface CommTemplate {
  id: string;
  scene: string;
  template: string;
}

export interface WorkspaceSettings {
  theme: 'light' | 'dark';
  sidebarCollapsed: boolean;
  soundEnabled: boolean;
  browserNotificationsEnabled: boolean;
  showPrincipleBar?: boolean; // default true
  stopLossExperimentThreshold: number; // default 3
  escalationFollowUpThreshold: number; // default 2
  milestoneWarnDays: number; // default 7
  lastBackupAt?: string;
  backupDirName?: string;
  activeProject: string;
}

export type NavTab = 'today' | 'project' | 'guide' | 'knowledge' | 'outcome' | 'mind';

export interface WorkspaceData {
  schemaVersion: 26;
  revision?: number;
  exportedAt?: string;
  workItems: WorkItem[];
  dailyPlans: Record<string, DailyPlan>;
  experiences: ExperienceRecord[];
  decisions: EngineeringDecision[];
  sceneGuides: SceneGuide[];
  guideRuns?: GuideRun[];
  contacts: CollabContact[];
  projects: ProjectProfile[];
  vmProjects: Record<string, Record<string, VModelCheckItem[]>>; // project -> stageId -> items
  notes: QuickNote[];
  prototypes: PrototypeRecord[];
  ecrHistory: EcrHistoryEntry[];
  ecrChecklistDone: Record<string, boolean>;
  pendingKnowledgeIds?: string[];
  principles: PrincipleItem[];
  commTemplates: CommTemplate[];
  customConfig?: WorkspaceCustomConfig;
  settings: WorkspaceSettings;
}

export interface WorkspaceBackupV26 extends WorkspaceData {
  attachmentsData?: Record<
    string,
    {
      id: string;
      name: string;
      type: string;
      size: number;
      dataUrl: string;
    }
  >;
}

export interface MigrationPreviewReport {
  detectedVersion: string;
  sourceType: 'localStorage' | 'jsonFile';
  counts: {
    tasks: number;
    issues: number;
    quickMemos: number;
    vmodelProjects: number;
    notes: number;
    experiences: number;
    workflows: number;
    ecrHistory: number;
    focusDates: number;
    attachments: number;
  };
  fieldMappings: string[];
  rawSnapshot: Record<string, unknown>;
  migratedData: WorkspaceData;
}
