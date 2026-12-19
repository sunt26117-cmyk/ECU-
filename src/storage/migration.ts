import {
  MASTER_DEF,
  ecrStageToProjectPhase,
  projectPhaseToEcrStage,
} from '../data/ecuMatrix';
import { createDefaultVModelMap, createEmptyWorkspace } from '../data/demoSeed';
import type {
  AttachmentMeta,
  EcrHistoryEntry,
  EcrStageCode,
  ExperienceRecord,
  MigrationPreviewReport,
  PriorityLevel,
  ProjectPhase,
  ProjectProfile,
  QuickNote,
  RiskLevel,
  SceneGuide,
  VModelCheckItem,
  WorkItem,
  WorkItemKind,
  WorkItemStatus,
  WorkspaceData,
} from '../types/schema';

export const LEGACY_STORAGE_KEYS = [
  'ecu_v10_tasks',
  'ecu_v10_vmodel',
  'ecu_v10_vmodel_projects',
  'ecu_vm_current_project',
  'ecu_v11_notes',
  'ecu_v12_reflections',
  'ecu_v13_workflows',
  'ecuImpactSaved',
  'ecuImpactDone',
  'ecuv2ci',
  'ecu_today_focus_date',
  'ecu_today_focus_tasks',
] as const;

export interface KeyValueStoreLike {
  getItem: (key: string) => string | null;
}

export function extractPriority(raw: unknown): PriorityLevel {
  if (typeof raw === 'string') {
    const match = raw.toUpperCase().match(/P[0-4]/);
    if (match) return match[0] as PriorityLevel;
  }
  return 'P2';
}

export function extractRisk(raw: unknown): RiskLevel {
  if (typeof raw !== 'string') return 'Medium';
  const s = raw.trim().toLowerCase();
  if (s.includes('critical') || s.includes('极高') || s.includes('严重')) return 'Critical';
  if (s.includes('high') || s.includes('高')) return 'High';
  if (s.includes('medium') || s.includes('中')) return 'Medium';
  if (s.includes('low') || s.includes('低')) return 'Low';
  if (s === 'na' || s === '无' || s === '') return 'NA';
  return 'Medium';
}

export function mapLegacyStage(raw: unknown): {
  projectPhase: ProjectPhase;
  ecrStage: EcrStageCode;
} {
  const s = typeof raw === 'string' ? raw.trim() : '';
  // Case 1: Legacy P0..P8 or S0..S8
  const codeMatch = s.toUpperCase().match(/^([PS])([0-8])/);
  if (codeMatch) {
    const ecrStage = `S${codeMatch[2]}` as EcrStageCode;
    return {
      ecrStage,
      projectPhase: ecrStageToProjectPhase(ecrStage),
    };
  }
  // Case 2: Chinese or English phase names
  const upper = s.toUpperCase();
  let phase: ProjectPhase = '设计';
  if (s.includes('需求') || s.includes('方案') || upper.includes('REQ')) phase = '需求';
  else if (s.includes('原理图') || s.includes('设计') || upper.includes('PCB') || upper.includes('SCH')) phase = '设计';
  else if (s.includes('A样') || s === '样机') phase = 'A样';
  else if (s.includes('B样') || upper.includes('DVT')) phase = 'B样/DVT';
  else if (upper.includes('DV')) phase = 'DV';
  else if (upper.includes('PV')) phase = 'PV';
  else if (upper.includes('SOP') || s.includes('量产')) phase = 'SOP';

  return {
    projectPhase: phase,
    ecrStage: projectPhaseToEcrStage(phase),
  };
}

export function mapLegacyStatus(raw: unknown, kind: WorkItemKind): WorkItemStatus {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s.includes('关闭')) return '已关闭';
  if (s.includes('完成') || s.toLowerCase() === 'done') return kind === 'issue' ? '已关闭' : '已完成';
  if (s.includes('等待') || s.includes('跟进')) return '等待外部';
  if (s.includes('阻塞') || s.includes('暂停')) return '已阻塞';
  if (s.includes('进行') || s.includes('排查') || s.includes('处理')) return '进行中';
  return '未开始';
}

function safeParseJson(val: unknown): unknown {
  if (typeof val !== 'string') return val;
  try {
    return JSON.parse(val);
  } catch {
    return val;
  }
}

function normalizeAttachments(raw: unknown): AttachmentMeta[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x) => x && typeof x === 'object')
    .map((x, i) => {
      const obj = x as Record<string, unknown>;
      return {
        id: String(obj.id ?? obj.fileId ?? `att_${Date.now()}_${i}`),
        name: String(obj.name ?? obj.fileName ?? '未命名附件'),
        type: String(obj.type ?? obj.mimeType ?? 'application/octet-stream'),
        size: Number(obj.size ?? 0),
        createdAt: String(obj.createdAt ?? new Date().toISOString()),
        pairedPdfId: typeof obj.pairedPdfId === 'string' ? obj.pairedPdfId : undefined,
        pairedPdfName: typeof obj.pairedPdfName === 'string' ? obj.pairedPdfName : undefined,
      };
    });
}

export function detectLegacyLocalStorage(storage: KeyValueStoreLike): Record<string, unknown> | null {
  const snapshot: Record<string, unknown> = {};
  let found = false;
  for (const key of LEGACY_STORAGE_KEYS) {
    const val = storage.getItem(key);
    if (val !== null && val !== '') {
      snapshot[key] = safeParseJson(val);
      found = true;
    }
  }
  return found ? snapshot : null;
}

export function isLegacyBackupPayload(obj: unknown): obj is Record<string, unknown> {
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  if (rec.schemaVersion === 26) return false;
  if (LEGACY_STORAGE_KEYS.some((k) => k in rec)) return true;
  if (Array.isArray(rec.tasks) || Array.isArray(rec.reflections) || Array.isArray(rec.workflows)) {
    return true;
  }
  if (rec.data && typeof rec.data === 'object') {
    const inner = rec.data as Record<string, unknown>;
    if (LEGACY_STORAGE_KEYS.some((k) => k in inner) || Array.isArray(inner.tasks)) {
      return true;
    }
  }
  return false;
}

const KNOWN_LEGACY_TASK_KEYS = new Set([
  'id',
  'kind',
  'name',
  'title',
  'project',
  'category',
  'status',
  'priority',
  'risk',
  'stage',
  'due',
  'dueDate',
  'done',
  'doneDate',
  'next',
  'waiting',
  'followup',
  'desc',
  'description',
  'notes',
  'deliverable',
  'symptom',
  'rootCause',
  'action',
  'verification',
  'triggers',
  'attachments',
  'files',
  'logs',
  'createdAt',
  'updatedAt',
]);

export function buildMigrationPreview(
  rawSource: Record<string, unknown>,
  sourceType: 'localStorage' | 'jsonFile',
  attachmentCount = 0
): MigrationPreviewReport {
  // Unwrap nested `data` if old JSON backup wraps keys inside `data`
  const bag: Record<string, unknown> =
    rawSource.data && typeof rawSource.data === 'object' && !Array.isArray(rawSource.data)
      ? { ...rawSource, ...(rawSource.data as Record<string, unknown>) }
      : rawSource;

  const base = createEmptyWorkspace();
  const nowIso = new Date().toISOString();

  // Detect rough legacy version
  let detectedVersion = 'V10–V12';
  if (bag.ecu_today_focus_tasks || bag.ecuImpactSaved || bag.ecu_v10_vmodel_projects) {
    detectedVersion = 'V20–V25';
  } else if (bag.ecu_v13_workflows || bag.workflows) {
    detectedVersion = 'V13–V19';
  } else if (bag.ecu_v12_reflections || bag.reflections) {
    detectedVersion = 'V12';
  }

  const rawTasks = (bag.ecu_v10_tasks ?? bag.tasks ?? []) as unknown[];
  const workItems: WorkItem[] = [];
  const usedIds = new Set<string>();
  let taskCount = 0;
  let issueCount = 0;
  let memoCount = 0;
  const discoveredProjects = new Set<string>();

  if (Array.isArray(rawTasks)) {
    rawTasks.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const t = entry as Record<string, unknown>;
      const rawKind = String(t.kind ?? 'task');
      const kind: WorkItemKind =
        rawKind === 'issue' ? 'issue' : rawKind === 'quickMemo' ? 'quickMemo' : 'task';
      if (kind === 'issue') issueCount++;
      else if (kind === 'quickMemo') memoCount++;
      else taskCount++;

      let id = String(
        t.id ??
          (kind === 'issue'
            ? `ISS-${String(idx + 1).padStart(3, '0')}`
            : kind === 'quickMemo'
            ? `MEMO-${String(idx + 1).padStart(3, '0')}`
            : `HW-${String(idx + 1).padStart(3, '0')}`)
      );
      while (usedIds.has(id)) {
        id = `${id}_${idx + 1}`;
      }
      usedIds.add(id);

      const project = String(t.project ?? 'E68').trim() || 'E68';
      discoveredProjects.add(project);

      const { projectPhase, ecrStage } = mapLegacyStage(t.stage);
      const rawWaiting = typeof t.waiting === 'string' ? t.waiting.trim() : '';
      const waitingOn = rawWaiting && rawWaiting !== '无' ? rawWaiting : undefined;

      // Capture all extra legacy keys into rawLegacy
      const rawLegacy: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(t)) {
        if (!KNOWN_LEGACY_TASK_KEYS.has(k) && v !== undefined) {
          rawLegacy[k] = v;
        }
      }
      if (t.stage !== undefined) rawLegacy._originalStage = t.stage;
      if (t.priority !== undefined) rawLegacy._originalPriority = t.priority;

      const nextText = typeof t.next === 'string' ? t.next : '';
      const attachments = normalizeAttachments(t.attachments ?? t.files);

      const item: WorkItem = {
        id,
        kind,
        title: String(t.name ?? t.title ?? '未命名事项'),
        project,
        category: String(t.category ?? '综合事务'),
        status: mapLegacyStatus(t.status, kind),
        priority: extractPriority(t.priority),
        risk: extractRisk(t.risk),
        projectPhase,
        ecrStage,
        triggers: Array.isArray(t.triggers) ? t.triggers.map(String) : undefined,
        dueDate: typeof (t.due ?? t.dueDate) === 'string' && String(t.due ?? t.dueDate).trim() ? String(t.due ?? t.dueDate).trim() : undefined,
        doneDate: typeof (t.done ?? t.doneDate) === 'string' && String(t.done ?? t.doneDate).trim() ? String(t.done ?? t.doneDate).trim() : undefined,
        waitingOn,
        followUpDate: typeof t.followup === 'string' && t.followup.trim() ? t.followup.trim() : undefined,
        followUpCount: waitingOn ? 1 : 0,
        resume: {
          stoppedAt: typeof t.notes === 'string' ? t.notes : '',
          ruledOut: '',
          firstStepBack: nextText,
          updatedAt: String(t.updatedAt ?? nowIso),
        },
        description: typeof (t.description ?? t.desc) === 'string' ? String(t.description ?? t.desc) : '',
        deliverable: typeof t.deliverable === 'string' ? t.deliverable : undefined,
        symptom: typeof t.symptom === 'string' ? t.symptom : undefined,
        rootCause: typeof t.rootCause === 'string' ? t.rootCause : undefined,
        correctiveAction: typeof t.action === 'string' ? t.action : undefined,
        verificationEvidence: typeof t.verification === 'string' ? t.verification : undefined,
        hypotheses: kind === 'issue' ? [] : undefined,
        experiments: kind === 'issue' ? [] : undefined,
        reminders: [],
        attachments,
        logs: Array.isArray(t.logs)
          ? t.logs.map((l, li) => {
              if (typeof l === 'string') {
                return { id: `log_${id}_${li}`, text: l, createdAt: nowIso };
              }
              const lo = l as Record<string, unknown>;
              return {
                id: String(lo.id ?? `log_${id}_${li}`),
                text: String(lo.text ?? lo.content ?? ''),
                createdAt: String(lo.createdAt ?? lo.time ?? nowIso),
              };
            })
          : [],
        createdAt: String(t.createdAt ?? nowIso),
        updatedAt: String(t.updatedAt ?? nowIso),
        rawLegacy: Object.keys(rawLegacy).length > 0 ? rawLegacy : undefined,
      };
      workItems.push(item);
    });
  }

  // Migrate today focus
  const dailyPlans: WorkspaceData['dailyPlans'] = {};
  const focusDate = typeof bag.ecu_today_focus_date === 'string' ? bag.ecu_today_focus_date.trim() : '';
  const focusTasks = Array.isArray(bag.ecu_today_focus_tasks)
    ? bag.ecu_today_focus_tasks.map(String)
    : [];
  if (focusDate && focusTasks.length > 0) {
    dailyPlans[focusDate] = {
      date: focusDate,
      focusIds: focusTasks,
    };
  }

  // Migrate V-Model projects
  const vmProjects: Record<string, Record<string, VModelCheckItem[]>> = {};
  const rawVmProjects = bag.ecu_v10_vmodel_projects;
  const rawSingleVm = bag.ecu_v10_vmodel;
  const currentVmProj =
    typeof bag.ecu_vm_current_project === 'string' && bag.ecu_vm_current_project.trim()
      ? bag.ecu_vm_current_project.trim()
      : 'E68';

  const normalizeVmMap = (raw: unknown): Record<string, VModelCheckItem[]> => {
    const result = createDefaultVModelMap();
    if (!raw || typeof raw !== 'object') return result;
    const obj = raw as Record<string, unknown>;
    for (const stage of MASTER_DEF) {
      const stageRaw = obj[stage.id];
      if (Array.isArray(stageRaw)) {
        result[stage.id] = stageRaw.map((item, idx) => {
          if (typeof item === 'string') {
            return { id: `vm_${stage.id}_${idx + 1}`, text: item, done: false };
          }
          const io = item as Record<string, unknown>;
          return {
            id: String(io.id ?? `vm_${stage.id}_${idx + 1}`),
            text: String(io.text ?? io.name ?? `检查项 ${idx + 1}`),
            done: Boolean(io.done ?? io.checked),
          };
        });
      }
    }
    return result;
  };

  if (rawVmProjects && typeof rawVmProjects === 'object' && !Array.isArray(rawVmProjects)) {
    for (const [projName, vmData] of Object.entries(rawVmProjects as Record<string, unknown>)) {
      discoveredProjects.add(projName);
      vmProjects[projName] = normalizeVmMap(vmData);
    }
  } else if (rawSingleVm && typeof rawSingleVm === 'object') {
    discoveredProjects.add(currentVmProj);
    vmProjects[currentVmProj] = normalizeVmMap(rawSingleVm);
  }

  // Migrate notes
  const rawNotes = (bag.ecu_v11_notes ?? bag.notes ?? []) as unknown[];
  const notes: QuickNote[] = Array.isArray(rawNotes)
    ? rawNotes
        .filter((n) => n && typeof n === 'object')
        .map((n, idx) => {
          const no = n as Record<string, unknown>;
          return {
            id: String(no.id ?? `note_mig_${idx + 1}`),
            title: String(no.title ?? no.name ?? '历史笔记'),
            project: String(no.project ?? currentVmProj),
            category: String(no.category ?? '通用'),
            content: String(no.content ?? no.text ?? ''),
            pinned: Boolean(no.pinned),
            collapsed: false,
            createdAt: String(no.createdAt ?? nowIso),
            updatedAt: String(no.updatedAt ?? nowIso),
            rawLegacy: no,
          };
        })
    : [];

  // Migrate reflections -> ExperienceRecord[]
  const rawReflections = (bag.ecu_v12_reflections ?? bag.reflections ?? []) as unknown[];
  const experiences: ExperienceRecord[] = Array.isArray(rawReflections)
    ? rawReflections
        .filter((r) => r && typeof r === 'object')
        .map((r, idx) => {
          const ro = r as Record<string, unknown>;
          const lesson = String(ro.lesson ?? ro.takeaway ?? ro.summary ?? '');
          const firstSentence = lesson.split(/[。\n.!?]/).find((s) => s.trim().length > 0)?.trim();
          const title = String(ro.title ?? ro.topic ?? `历史复盘 ${idx + 1}`);
          return {
            id: String(ro.id ?? `exp_mig_${idx + 1}`),
            title,
            project: String(ro.project ?? currentVmProj),
            category: String(ro.category ?? '综合事务'),
            oneLiner: firstSentence || title,
            fact: String(ro.fact ?? ro.background ?? ro.symptom ?? ''),
            action: String(ro.action ?? ro.solution ?? ''),
            result: String(ro.result ?? ro.outcome ?? ''),
            lesson,
            applicableCondition: String(ro.applicableCondition ?? '（待补充适用电路与工况）'),
            sideEffects: String(ro.sideEffects ?? ''),
            notApplicableWhen: String(ro.notApplicableWhen ?? ''),
            createdAt: String(ro.createdAt ?? nowIso),
            updatedAt: String(ro.updatedAt ?? nowIso),
            rawLegacy: ro,
          };
        })
    : [];

  // Migrate workflows -> SceneGuide[] (merged with builtin 11 guides)
  const rawWorkflows = (bag.ecu_v13_workflows ?? bag.workflows ?? []) as unknown[];
  const migratedGuides: SceneGuide[] = Array.isArray(rawWorkflows)
    ? rawWorkflows
        .filter((w) => w && typeof w === 'object')
        .map((w, idx) => {
          const wo = w as Record<string, unknown>;
          const steps = Array.isArray(wo.steps)
            ? wo.steps.map((s) => (typeof s === 'string' ? s : String((s as Record<string, unknown>).text ?? '')))
            : typeof wo.steps === 'string'
            ? wo.steps.split('\n').filter(Boolean)
            : [];
          const pitfalls = Array.isArray(wo.notes)
            ? wo.notes.map(String)
            : typeof wo.notes === 'string' && wo.notes.trim()
            ? wo.notes.split('\n').filter(Boolean)
            : [];
          return {
            id: String(wo.id ?? `sg_mig_${idx + 1}`),
            title: String(wo.title ?? wo.name ?? `历史流程 ${idx + 1}`),
            categories: Array.isArray(wo.categories) ? wo.categories.map(String) : ['综合事务'],
            keywords: Array.isArray(wo.keywords) ? wo.keywords.map(String) : [],
            purpose: String(wo.description ?? wo.purpose ?? ''),
            inputsNeeded: String(wo.inputs ?? ''),
            steps,
            whoToInvolve: Array.isArray(wo.roles) ? wo.roles.map(String) : [],
            outputsExpected: String(wo.outputs ?? ''),
            commonPitfalls: pitfalls,
            docs: normalizeAttachments(wo.docs ?? wo.files),
            isBuiltin: false,
            updatedAt: String(wo.updatedAt ?? nowIso),
            rawLegacy: wo,
          };
        })
    : [];

  // Migrate ECR history & checklist done
  const rawEcrHist = (bag.ecuv2ci ?? bag.ecuImpactSaved ?? []) as unknown[];
  const ecrHistory: EcrHistoryEntry[] = Array.isArray(rawEcrHist)
    ? rawEcrHist
        .filter((e) => e && typeof e === 'object')
        .map((e, idx) => {
          const eo = e as Record<string, unknown>;
          const { ecrStage } = mapLegacyStage(eo.stage ?? eo.stageCode ?? 'S2');
          return {
            id: String(eo.id ?? `ecrh_mig_${idx + 1}`),
            project: String(eo.project ?? currentVmProj),
            stageCode: ecrStage,
            triggers: Array.isArray(eo.triggers) ? eo.triggers.map(String) : [],
            summary: String(eo.summary ?? eo.note ?? eo.title ?? '历史变更分析记录'),
            createdAt: String(eo.createdAt ?? eo.time ?? nowIso),
          };
        })
    : [];

  const ecrChecklistDone: Record<string, boolean> =
    bag.ecuImpactDone && typeof bag.ecuImpactDone === 'object' && !Array.isArray(bag.ecuImpactDone)
      ? (bag.ecuImpactDone as Record<string, boolean>)
      : {};

  // Build project profiles
  if (discoveredProjects.size === 0) discoveredProjects.add(currentVmProj);
  const projects: ProjectProfile[] = Array.from(discoveredProjects).map((name) => {
    if (!vmProjects[name]) vmProjects[name] = createDefaultVModelMap();
    return {
      id: `proj_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      name,
      phase: '设计',
      goal: `推进 ${name} 项目硬件开发与验证闭环`,
      milestones: [],
      updatedAt: nowIso,
    };
  });

  const migratedData: WorkspaceData = {
    ...base,
    workItems,
    dailyPlans,
    experiences,
    sceneGuides: [...migratedGuides, ...base.sceneGuides],
    projects,
    vmProjects,
    notes,
    ecrHistory,
    ecrChecklistDone,
    settings: {
      ...base.settings,
      activeProject: projects[0]?.name ?? 'E68',
    },
  };

  return {
    detectedVersion,
    sourceType,
    counts: {
      tasks: taskCount,
      issues: issueCount,
      quickMemos: memoCount,
      vmodelProjects: Object.keys(vmProjects).length,
      notes: notes.length,
      experiences: experiences.length,
      workflows: migratedGuides.length,
      ecrHistory: ecrHistory.length,
      focusDates: Object.keys(dailyPlans).length,
      attachments: attachmentCount,
    },
    fieldMappings: [
      'task.name → item.title；task.next → 3 行思路恢复卡（切回第一步）',
      'task.priority（如 "P0-立即处理"）→ 纯净优先级 P0–P4',
      'task.stage 彻底拆分为独立编码域：项目大阶段（需求/设计/A样/B样/DV/PV/SOP）与 ECR 阶段（S0–S8）',
      '未显式展示的历史字段完整保存在每条记录的 rawLegacy 中，绝不丢失',
      'ecu_v12_reflections → 带适用条件工程经验；ecu_v13_workflows → 工程场景指南（保留配套 PDF 附件索引）',
    ],
    rawSnapshot: rawSource,
    migratedData,
  };
}

export function verifyMigrationIntegrity(report: MigrationPreviewReport): {
  ok: boolean;
  reason?: string;
} {
  const expectedWorkCount =
    report.counts.tasks + report.counts.issues + report.counts.quickMemos;
  if (report.migratedData.workItems.length !== expectedWorkCount) {
    return {
      ok: false,
      reason: `工作项数量核对不一致（预期 ${expectedWorkCount}，实际 ${report.migratedData.workItems.length}）`,
    };
  }
  if (report.migratedData.experiences.length !== report.counts.experiences) {
    return {
      ok: false,
      reason: '复盘经验条数核对不一致',
    };
  }
  return { ok: true };
}
