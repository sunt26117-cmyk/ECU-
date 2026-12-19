import {
  ECR_DOCS,
  ECR_PERSONNEL,
  ECR_STAGES,
  ECR_TRIGGERS,
  MASTER_DEF,
  PROJECT_PHASES,
  STAGE_DOC_NAMES,
  STAGE_PERS_ROLES,
  STAGE_TRIGS,
  TRIGGER_ACTIONS,
  WORK_CATEGORIES,
} from '../data/ecuMatrix';
import type {
  CustomEcrConfig,
  CustomVModelStageTemplate,
  GuideRun,
  ProjectColorKey,
  ProjectProfile,
  SceneGuide,
  VModelCheckItem,
  VModelCheckState,
  WorkspaceCustomConfig,
  WorkspaceData,
} from '../types/schema';

export interface ProjectColorDef {
  key: ProjectColorKey;
  label: string;
  cssVar: string;
}

export const PROJECT_COLOR_PALETTE: ProjectColorDef[] = [
  { key: 'indigo', label: '靛蓝', cssVar: 'var(--proj-indigo)' },
  { key: 'teal', label: '青碧', cssVar: 'var(--proj-teal)' },
  { key: 'amber', label: '琥珀', cssVar: 'var(--proj-amber)' },
  { key: 'purple', label: '紫罗兰', cssVar: 'var(--proj-purple)' },
  { key: 'rose', label: '玫瑰红', cssVar: 'var(--proj-rose)' },
  { key: 'emerald', label: '翠绿', cssVar: 'var(--proj-emerald)' },
];

export const VMODEL_SHORT_LABELS: Record<string, string> = {
  req: '需求分析',
  arch: '架构方案',
  detail: '详细设计',
  analysis: '仿真分析',
  pcb: 'PCB 设计',
  proto: '样机试制',
  unit: '板级调试',
  integration: '软硬联调',
  dv: 'DV 验证',
  pv: 'PV 验证',
  release: '量产放行',
};

export function getProjectColorKey(
  projectName: string,
  projects: ProjectProfile[]
): ProjectColorKey {
  const idx = projects.findIndex((p) => p.name === projectName);
  const found = idx >= 0 ? projects[idx] : undefined;
  if (found?.color) return found.color;
  const fallbackIdx = idx >= 0 ? idx % PROJECT_COLOR_PALETTE.length : 0;
  return PROJECT_COLOR_PALETTE[fallbackIdx].key;
}

export function getProjectColorVar(
  projectName: string,
  projects: ProjectProfile[]
): string {
  const key = getProjectColorKey(projectName, projects);
  return (
    PROJECT_COLOR_PALETTE.find((c) => c.key === key)?.cssVar ?? 'var(--proj-indigo)'
  );
}

export function pickNextProjectColor(projects: ProjectProfile[]): ProjectColorKey {
  const used = new Set(projects.map((p) => p.color).filter(Boolean));
  const unused = PROJECT_COLOR_PALETTE.find((c) => !used.has(c.key));
  if (unused) return unused.key;
  return PROJECT_COLOR_PALETTE[projects.length % PROJECT_COLOR_PALETTE.length].key;
}

/* ── Configurable ECR / V-Model / Vocab Resolvers ── */

export function getDefaultEcrConfig(): CustomEcrConfig {
  return {
    stages: ECR_STAGES.map((st, idx) => ({
      code: st.code,
      legacyCode: st.legacyCode,
      name: st.name,
      cost: Math.min(3, Math.max(0, st.cost)) as 0 | 1 | 2 | 3,
      costText: st.costText,
      mandatory: [...st.mandatory],
      allowedTriggers: [...(STAGE_TRIGS[idx] ?? ECR_TRIGGERS.map((t) => t.code))],
      allowedDocNames: STAGE_DOC_NAMES[idx] ? [...STAGE_DOC_NAMES[idx]!] : null,
      allowedRoles: STAGE_PERS_ROLES[idx] ? [...STAGE_PERS_ROLES[idx]!] : null,
    })),
    triggers: ECR_TRIGGERS.map((tr) => ({
      code: tr.code,
      name: tr.name,
      desc: tr.desc,
      actions: [...(TRIGGER_ACTIONS[tr.code] ?? [])],
    })),
    docs: ECR_DOCS.map((d) => {
      const m: Record<string, 0 | 1 | 2> = {};
      for (const [k, v] of Object.entries(d.m)) {
        m[k] = (v === 2 ? 2 : v === 1 ? 1 : 0) as 0 | 1 | 2;
      }
      return { name: d.name, owner: d.owner, m };
    }),
    personnel: ECR_PERSONNEL.map((p) => ({
      role: p.role,
      acts: { ...p.acts },
    })),
  };
}

export function resolveEcrConfig(customConfig?: WorkspaceCustomConfig): CustomEcrConfig {
  if (customConfig?.ecr && customConfig.ecr.stages.length > 0) {
    return customConfig.ecr;
  }
  return getDefaultEcrConfig();
}

export function getDefaultVModelStages(): CustomVModelStageTemplate[] {
  return MASTER_DEF.map((s) => ({
    id: s.id,
    name: s.name,
    shortName: VMODEL_SHORT_LABELS[s.id] ?? s.name.slice(0, 5),
    group: s.group,
    color: s.color,
    pool: [...s.pool],
  }));
}

export function resolveVModelStages(
  customConfig?: WorkspaceCustomConfig
): CustomVModelStageTemplate[] {
  if (customConfig?.vmodelStages && customConfig.vmodelStages.length > 0) {
    return customConfig.vmodelStages;
  }
  return getDefaultVModelStages();
}

export function resolveWorkCategories(customConfig?: WorkspaceCustomConfig): string[] {
  if (customConfig?.workCategories && customConfig.workCategories.length > 0) {
    return customConfig.workCategories;
  }
  return [...WORK_CATEGORIES];
}

export function resolveProjectPhases(customConfig?: WorkspaceCustomConfig): string[] {
  if (customConfig?.projectPhases && customConfig.projectPhases.length > 0) {
    return customConfig.projectPhases;
  }
  return [...PROJECT_PHASES];
}

/* ── V-Model 4-State Check Item Helpers ── */

export function getVModelItemState(item: VModelCheckItem): VModelCheckState {
  if (item.state) return item.state;
  return item.done ? 'done' : 'todo';
}

export function cycleVModelState(current: VModelCheckState): VModelCheckState {
  switch (current) {
    case 'todo':
      return 'doing';
    case 'doing':
      return 'waiver';
    case 'waiver':
      return 'done';
    case 'done':
      return 'todo';
  }
}

export interface VModelStageStats {
  total: number;
  done: number;
  waiver: number;
  doing: number;
  todo: number;
  resolved: number;
  percent: number;
}

export function computeVModelStageStats(items: VModelCheckItem[]): VModelStageStats {
  let done = 0;
  let waiver = 0;
  let doing = 0;
  let todo = 0;
  for (const it of items) {
    const st = getVModelItemState(it);
    if (st === 'done') done += 1;
    else if (st === 'waiver') waiver += 1;
    else if (st === 'doing') doing += 1;
    else todo += 1;
  }
  const total = items.length;
  const resolved = done + waiver;
  const percent = total > 0 ? Math.round((resolved / total) * 100) : 0;
  return { total, done, waiver, doing, todo, resolved, percent };
}

/* ── Project Lifecycle Transactions (Rename Cascade & Safe Migrate/Delete) ── */

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isGuideSnapshot(value: unknown): value is SceneGuide {
  if (!value || typeof value !== 'object') return false;
  const guide = value as Partial<SceneGuide>;
  return (
    typeof guide.id === 'string' &&
    typeof guide.title === 'string' &&
    typeof guide.purpose === 'string' &&
    typeof guide.inputsNeeded === 'string' &&
    typeof guide.outputsExpected === 'string' &&
    typeof guide.updatedAt === 'string' &&
    isStringArray(guide.categories) &&
    isStringArray(guide.keywords) &&
    isStringArray(guide.steps) &&
    isStringArray(guide.whoToInvolve) &&
    isStringArray(guide.commonPitfalls) &&
    Array.isArray(guide.docs) &&
    guide.docs.every((doc) => doc && typeof doc.id === 'string' && typeof doc.name === 'string')
  );
}

function isGuideRun(value: unknown): value is GuideRun {
  if (!value || typeof value !== 'object') return false;
  const run = value as Partial<GuideRun>;
  return (
    typeof run.id === 'string' && run.id.length > 0 &&
    typeof run.projectId === 'string' &&
    typeof run.guideId === 'string' &&
    isGuideSnapshot(run.snapshot) &&
    Array.isArray(run.steps) &&
    run.steps.every((step) =>
      step && typeof step.id === 'string' && typeof step.text === 'string' && typeof step.done === 'boolean'
    ) &&
    Number.isInteger(run.activeIndex) &&
    typeof run.startedAt === 'string' &&
    typeof run.updatedAt === 'string' &&
    (run.completedAt === undefined || typeof run.completedAt === 'string')
  );
}

export function sanitizeGuideRuns(data: WorkspaceData): WorkspaceData {
  if (data.guideRuns === undefined) return data;
  if (!Array.isArray(data.guideRuns)) return { ...data, guideRuns: undefined };

  const projectIds = new Set(data.projects.map((project) => project.id));
  const seenRunIds = new Set<string>();
  const guideRuns = data.guideRuns.filter((run) => {
    if (!isGuideRun(run) || !projectIds.has(run.projectId) || seenRunIds.has(run.id)) {
      return false;
    }
    seenRunIds.add(run.id);
    return true;
  });
  return guideRuns.length === data.guideRuns.length ? data : { ...data, guideRuns };
}

export interface ProjectEntityCounts {
  workItems: number;
  decisions: number;
  experiences: number;
  notes: number;
  prototypes: number;
  ecrHistory: number;
  guideRuns: number;
  total: number;
}

export function countProjectLinkedEntities(
  data: WorkspaceData,
  projectName: string
): ProjectEntityCounts {
  const workItems = data.workItems.filter((w) => w.project === projectName).length;
  const decisions = data.decisions.filter((d) => d.project === projectName).length;
  const experiences = data.experiences.filter((e) => e.project === projectName).length;
  const notes = data.notes.filter((n) => n.project === projectName).length;
  const prototypes = data.prototypes.filter((p) => p.project === projectName).length;
  const ecrHistory = data.ecrHistory.filter((h) => h.project === projectName).length;
  const projectId = data.projects.find((project) => project.name === projectName)?.id;
  const guideRuns = data.guideRuns?.filter((run) => run.projectId === projectId).length ?? 0;
  return {
    workItems,
    decisions,
    experiences,
    notes,
    prototypes,
    ecrHistory,
    guideRuns,
    total: workItems + decisions + experiences + notes + prototypes + ecrHistory + guideRuns,
  };
}

export function renameProjectCascadePure(
  data: WorkspaceData,
  oldName: string,
  patch: Partial<ProjectProfile>
): { ok: boolean; error?: string; nextData?: WorkspaceData } {
  const target = data.projects.find((p) => p.name === oldName);
  if (!target) return { ok: false, error: '未找到目标项目' };

  const nextName = (patch.name ?? oldName).trim();
  if (!nextName) return { ok: false, error: '项目名称不能为空' };

  if (
    nextName !== oldName &&
    data.projects.some((p) => p.name.toLowerCase() === nextName.toLowerCase())
  ) {
    return { ok: false, error: `项目「${nextName}」已存在，请换一个名称` };
  }

  const nowIso = new Date().toISOString();
  const renamed = nextName !== oldName;
  const nextId = patch.id ?? target.id;
  const guideRuns = nextId === target.id
    ? data.guideRuns
    : data.guideRuns?.map((run) =>
        run.projectId === target.id ? { ...run, projectId: nextId } : run
      );

  const nextProjects = data.projects.map((p) =>
    p.name === oldName
      ? {
          ...p,
          ...patch,
          id: nextId,
          name: nextName,
          updatedAt: nowIso,
        }
      : p
  );

  if (!renamed) {
    return {
      ok: true,
      nextData: {
        ...data,
        projects: nextProjects,
        ...(guideRuns && { guideRuns }),
      },
    };
  }

  const nextVmProjects = { ...data.vmProjects };
  if (nextVmProjects[oldName]) {
    nextVmProjects[nextName] = nextVmProjects[oldName];
    delete nextVmProjects[oldName];
  }

  const nextEcrChecklistDone: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(data.ecrChecklistDone)) {
    if (key.startsWith(`${oldName}_`)) {
      nextEcrChecklistDone[`${nextName}_${key.slice(oldName.length + 1)}`] = val;
    } else {
      nextEcrChecklistDone[key] = val;
    }
  }

  return {
    ok: true,
    nextData: {
      ...data,
      projects: nextProjects,
      ...(guideRuns && { guideRuns }),
      workItems: data.workItems.map((w) => {
        if (w.project !== oldName) return w;
        let nextSourceLink = w.sourceLink;
        if (nextSourceLink?.type === 'ecr_sandbox' && nextSourceLink.project === oldName) {
          nextSourceLink = {
            ...nextSourceLink,
            project: nextName,
            checklistKey: nextSourceLink.checklistKey.startsWith(`${oldName}_`)
              ? `${nextName}_${nextSourceLink.checklistKey.slice(oldName.length + 1)}`
              : nextSourceLink.checklistKey,
          };
        } else if (nextSourceLink?.type === 'vmodel' && nextSourceLink.project === oldName) {
          nextSourceLink = {
            ...nextSourceLink,
            project: nextName,
          };
        }
        return { ...w, project: nextName, sourceLink: nextSourceLink };
      }),
      decisions: data.decisions.map((d) =>
        d.project === oldName ? { ...d, project: nextName } : d
      ),
      experiences: data.experiences.map((e) =>
        e.project === oldName ? { ...e, project: nextName } : e
      ),
      notes: data.notes.map((n) =>
        n.project === oldName ? { ...n, project: nextName } : n
      ),
      prototypes: data.prototypes.map((pr) =>
        pr.project === oldName ? { ...pr, project: nextName } : pr
      ),
      ecrHistory: data.ecrHistory.map((h) =>
        h.project === oldName ? { ...h, project: nextName } : h
      ),
      vmProjects: nextVmProjects,
      ecrChecklistDone: nextEcrChecklistDone,
      settings: {
        ...data.settings,
        activeProject:
          data.settings.activeProject === oldName ? nextName : data.settings.activeProject,
      },
    },
  };
}

export type DeleteProjectStrategy =
  | { mode: 'migrate'; targetProject: string }
  | { mode: 'deleteAll' };

export function deleteProjectWithStrategyPure(
  data: WorkspaceData,
  projectName: string,
  strategy: DeleteProjectStrategy
): { ok: boolean; error?: string; nextData?: WorkspaceData } {
  if (data.projects.length <= 1) {
    return { ok: false, error: '至少需要保留 1 个项目，无法删除最后一个项目' };
  }
  const project = data.projects.find((p) => p.name === projectName);
  if (!project) return { ok: false, error: '未找到要删除的项目' };

  const remainingProjects = data.projects.filter((p) => p.name !== projectName);

  const destination = strategy.mode === 'migrate'
    ? remainingProjects.find((p) => p.name === strategy.targetProject)
    : undefined;
  if (strategy.mode === 'migrate' && (!strategy.targetProject || !destination)) {
    return { ok: false, error: '请选择有效的目标迁移项目' };
  }

  const nextVmProjects = { ...data.vmProjects };
  delete nextVmProjects[projectName];

  const nextEcrChecklistDone: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(data.ecrChecklistDone)) {
    if (!key.startsWith(`${projectName}_`)) {
      nextEcrChecklistDone[key] = val;
    }
  }

  const nextActiveProject =
    data.settings.activeProject === projectName
      ? strategy.mode === 'migrate'
        ? strategy.targetProject
        : remainingProjects[0].name
      : data.settings.activeProject;

  if (destination) {
    const dest = destination.name;
    const guideRuns = data.guideRuns?.map((run) =>
      run.projectId === project.id ? { ...run, projectId: destination.id } : run
    );
    return {
      ok: true,
      nextData: {
        ...data,
        projects: remainingProjects,
        ...(guideRuns && { guideRuns }),
        workItems: data.workItems.map((w) =>
          w.project === projectName ? { ...w, project: dest } : w
        ),
        decisions: data.decisions.map((d) =>
          d.project === projectName ? { ...d, project: dest } : d
        ),
        experiences: data.experiences.map((e) =>
          e.project === projectName ? { ...e, project: dest } : e
        ),
        notes: data.notes.map((n) =>
          n.project === projectName ? { ...n, project: dest } : n
        ),
        prototypes: data.prototypes.map((pr) =>
          pr.project === projectName ? { ...pr, project: dest } : pr
        ),
        ecrHistory: data.ecrHistory.map((h) =>
          h.project === projectName ? { ...h, project: dest } : h
        ),
        vmProjects: nextVmProjects,
        ecrChecklistDone: nextEcrChecklistDone,
        settings: {
          ...data.settings,
          activeProject: nextActiveProject,
        },
      },
    };
  }

  // mode === 'deleteAll'
  const guideRuns = data.guideRuns?.filter((run) => run.projectId !== project.id);
  const removedWorkItemIds = new Set(
    data.workItems.filter((w) => w.project === projectName).map((w) => w.id)
  );
  const nextDailyPlans: WorkspaceData['dailyPlans'] = {};
  for (const [date, plan] of Object.entries(data.dailyPlans)) {
    nextDailyPlans[date] = {
      ...plan,
      focusIds: plan.focusIds.filter((id) => !removedWorkItemIds.has(id)),
    };
  }

  return {
    ok: true,
    nextData: {
      ...data,
      projects: remainingProjects,
      ...(guideRuns && { guideRuns }),
      workItems: data.workItems
        .filter((w) => w.project !== projectName)
        .map((w) => {
          let nextW = w;
          if (w.blockedByIds?.some((bid) => removedWorkItemIds.has(bid))) {
            nextW = {
              ...nextW,
              blockedByIds: w.blockedByIds.filter((bid) => !removedWorkItemIds.has(bid)),
            };
          }
          if (w.parentId && removedWorkItemIds.has(w.parentId)) {
            nextW = { ...nextW, parentId: undefined };
          }
          return nextW;
        }),
      dailyPlans: nextDailyPlans,
      pendingKnowledgeIds: (data.pendingKnowledgeIds ?? []).filter(
        (id) => !removedWorkItemIds.has(id)
      ),
      decisions: data.decisions.filter((d) => d.project !== projectName),
      experiences: data.experiences.filter((e) => e.project !== projectName),
      notes: data.notes.filter((n) => n.project !== projectName),
      prototypes: data.prototypes.filter((pr) => pr.project !== projectName),
      ecrHistory: data.ecrHistory.filter((h) => h.project !== projectName),
      vmProjects: nextVmProjects,
      ecrChecklistDone: nextEcrChecklistDone,
      settings: {
        ...data.settings,
        activeProject: nextActiveProject,
      },
    },
  };
}

/* ── Safe Sample Data Cleanup (Preserves All User-Created Records) ── */

const LEGACY_DEMO_WORKITEM_IDS = new Set([
  'ISS-001',
  'HW-021',
  'HW-022',
  'HW-023',
  'MEMO-001',
  'HW-018',
  'ISS-000',
]);
const LEGACY_DEMO_EXPERIENCE_IDS = new Set(['exp_rec_01', 'exp_rec_02']);
const LEGACY_DEMO_DECISION_IDS = new Set(['edr_01', 'edr_02']);
const LEGACY_DEMO_NOTE_IDS = new Set(['note_01']);
const LEGACY_DEMO_PROTO_IDS = new Set(['proto_01', 'proto_02']);
const LEGACY_DEMO_ECR_IDS = new Set(['ecrh_01']);
const LEGACY_DEMO_PROJECT_IDS = new Set(['proj_e68', 'proj_x6u']);

export function countSampleRecords(data: WorkspaceData): number {
  const w = data.workItems.filter(
    (x) => x.isSample || LEGACY_DEMO_WORKITEM_IDS.has(x.id)
  ).length;
  const e = data.experiences.filter(
    (x) => x.isSample || LEGACY_DEMO_EXPERIENCE_IDS.has(x.id)
  ).length;
  const d = data.decisions.filter(
    (x) => x.isSample || LEGACY_DEMO_DECISION_IDS.has(x.id)
  ).length;
  const n = data.notes.filter((x) => x.isSample || LEGACY_DEMO_NOTE_IDS.has(x.id)).length;
  const p = data.prototypes.filter(
    (x) => x.isSample || LEGACY_DEMO_PROTO_IDS.has(x.id)
  ).length;
  const h = data.ecrHistory.filter(
    (x) => x.isSample || LEGACY_DEMO_ECR_IDS.has(x.id)
  ).length;
  return w + e + d + n + p + h;
}

export function clearSampleDataPure(data: WorkspaceData): {
  nextData: WorkspaceData;
  removedTotal: number;
  removedProjects: number;
} {
  const isSampleWork = (id: string, flag?: boolean) =>
    Boolean(flag) || LEGACY_DEMO_WORKITEM_IDS.has(id);
  const isSampleExp = (id: string, flag?: boolean) =>
    Boolean(flag) || LEGACY_DEMO_EXPERIENCE_IDS.has(id);
  const isSampleDec = (id: string, flag?: boolean) =>
    Boolean(flag) || LEGACY_DEMO_DECISION_IDS.has(id);
  const isSampleNote = (id: string, flag?: boolean) =>
    Boolean(flag) || LEGACY_DEMO_NOTE_IDS.has(id);
  const isSampleProto = (id: string, flag?: boolean) =>
    Boolean(flag) || LEGACY_DEMO_PROTO_IDS.has(id);
  const isSampleEcr = (id: string, flag?: boolean) =>
    Boolean(flag) || LEGACY_DEMO_ECR_IDS.has(id);
  const isSampleProj = (id: string, flag?: boolean) =>
    Boolean(flag) || LEGACY_DEMO_PROJECT_IDS.has(id);

  const removedWorkIds = new Set(
    data.workItems.filter((w) => isSampleWork(w.id, w.isSample)).map((w) => w.id)
  );

  const nextWorkItems = data.workItems
    .filter((w) => !removedWorkIds.has(w.id))
    .map((w) => ({
      ...w,
      blockedByIds: w.blockedByIds?.filter((bid) => !removedWorkIds.has(bid)),
      parentId: w.parentId && removedWorkIds.has(w.parentId) ? undefined : w.parentId,
    }));

  const nextExperiences = data.experiences.filter((e) => !isSampleExp(e.id, e.isSample));
  const nextDecisions = data.decisions.filter((d) => !isSampleDec(d.id, d.isSample));
  const nextNotes = data.notes.filter((n) => !isSampleNote(n.id, n.isSample));
  const nextProtos = data.prototypes.filter((p) => !isSampleProto(p.id, p.isSample));
  const nextEcrHist = data.ecrHistory.filter((h) => !isSampleEcr(h.id, h.isSample));

  const removedTotal =
    removedWorkIds.size +
    (data.experiences.length - nextExperiences.length) +
    (data.decisions.length - nextDecisions.length) +
    (data.notes.length - nextNotes.length) +
    (data.prototypes.length - nextProtos.length) +
    (data.ecrHistory.length - nextEcrHist.length);

  // Determine which sample projects now have ZERO user-created records
  const projectsWithUserData = new Set<string>([
    ...nextWorkItems.map((w) => w.project),
    ...nextExperiences.map((e) => e.project),
    ...nextDecisions.map((d) => d.project),
    ...nextNotes.map((n) => n.project),
    ...nextProtos.map((p) => p.project),
    ...nextEcrHist.map((h) => h.project),
  ]);
  const projectIdsWithGuideRuns = new Set(data.guideRuns?.map((run) => run.projectId));

  let nextProjects = data.projects.filter(
    (p) => !isSampleProj(p.id, p.isSample) || projectsWithUserData.has(p.name) ||
      projectIdsWithGuideRuns.has(p.id)
  );

  // Always keep at least 1 clean default project if all projects were empty sample projects
  if (nextProjects.length === 0) {
    const first = data.projects[0];
    nextProjects = [
      {
        id: `proj_default_${Date.now()}`,
        name: first?.name ?? '默认项目',
        phase: first?.phase ?? '需求',
        goal: '开始规划你的第一个 ECU 硬件项目阶段目标',
        color: first?.color ?? 'indigo',
        milestones: [],
        updatedAt: new Date().toISOString(),
      },
    ];
  }

  const keptProjectNames = new Set(nextProjects.map((p) => p.name));
  const nextVmProjects: WorkspaceData['vmProjects'] = {};
  for (const name of keptProjectNames) {
    if (data.vmProjects[name]) {
      nextVmProjects[name] = data.vmProjects[name];
    }
  }

  const nextDailyPlans: WorkspaceData['dailyPlans'] = {};
  for (const [date, plan] of Object.entries(data.dailyPlans)) {
    nextDailyPlans[date] = {
      ...plan,
      focusIds: plan.focusIds.filter((id) => !removedWorkIds.has(id)),
    };
  }

  const removedProjects = Math.max(0, data.projects.length - nextProjects.length);

  return {
    nextData: {
      ...data,
      workItems: nextWorkItems,
      dailyPlans: nextDailyPlans,
      experiences: nextExperiences,
      decisions: nextDecisions,
      notes: nextNotes,
      prototypes: nextProtos,
      ecrHistory: nextEcrHist,
      pendingKnowledgeIds: (data.pendingKnowledgeIds ?? []).filter(
        (id) => !removedWorkIds.has(id)
      ),
      projects: nextProjects,
      vmProjects: nextVmProjects,
      settings: {
        ...data.settings,
        activeProject: keptProjectNames.has(data.settings.activeProject)
          ? data.settings.activeProject
          : nextProjects[0].name,
      },
    },
    removedTotal,
    removedProjects,
  };
}
