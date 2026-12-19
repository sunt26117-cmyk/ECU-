import type {
  CollabContact,
  EcrStageCode,
  EcrStageConfig,
  WorkspaceCustomConfig,
} from '../types/schema';
import { resolveEcrConfig } from './workspaceConfigEngine';

export interface EcrDocImpact {
  name: string;
  owner: string;
  level: 1 | 2; // 1 = evaluate, 2 = mandatory
}

export interface EcrPersonImpact {
  role: string;
  actions: string[];
  contact?: CollabContact;
}

export interface EcrImpactResult {
  stage: EcrStageConfig;
  allowedTriggers: string[];
  selectedTriggers: string[];
  droppedTriggers: string[];
  mandatoryStageActions: string[];
  triggerActions: Array<{ triggerCode: string; triggerName: string; actions: string[] }>;
  mandatoryDocs: EcrDocImpact[];
  evaluateDocs: EcrDocImpact[];
  personnel: EcrPersonImpact[];
}

export function calculateEcrImpact(
  stageCode: EcrStageCode,
  triggers: string[],
  contacts: CollabContact[] = [],
  customConfig?: WorkspaceCustomConfig
): EcrImpactResult {
  const cfg = resolveEcrConfig(customConfig);
  const stageIdx = Math.max(
    0,
    cfg.stages.findIndex((s) => s.code === stageCode)
  );
  const stage = cfg.stages[stageIdx];
  const allowedTriggers =
    stage.allowedTriggers.length > 0
      ? stage.allowedTriggers
      : cfg.triggers.map((t) => t.code);
  const allowedSet = new Set(allowedTriggers);
  const droppedTriggers: string[] = [];
  const validTriggers: string[] = [];

  for (const t of triggers) {
    if (!cfg.triggers.some((def) => def.code === t)) continue;
    if (allowedSet.has(t)) {
      if (!validTriggers.includes(t)) validTriggers.push(t);
    } else if (!droppedTriggers.includes(t)) {
      droppedTriggers.push(t);
    }
  }

  // Documents filtered by stage scope
  const allowedDocNames = stage.allowedDocNames;
  const mandatoryDocs: EcrDocImpact[] = [];
  const evaluateDocs: EcrDocImpact[] = [];

  for (const doc of cfg.docs) {
    if (allowedDocNames && !allowedDocNames.includes(doc.name)) continue;
    let maxLvl = 0;
    for (const trig of validTriggers) {
      const v = doc.m[trig] ?? 0;
      if (v > maxLvl) maxLvl = v;
    }
    if (maxLvl === 2) {
      mandatoryDocs.push({ name: doc.name, owner: doc.owner, level: 2 });
    } else if (maxLvl === 1) {
      evaluateDocs.push({ name: doc.name, owner: doc.owner, level: 1 });
    }
  }

  // Personnel filtered by stage scope and enriched with CollabContact
  const allowedRoles = stage.allowedRoles;
  const personnel: EcrPersonImpact[] = [];
  for (const p of cfg.personnel) {
    if (allowedRoles && !allowedRoles.includes(p.role)) continue;
    const acts: string[] = [];
    for (const trig of validTriggers) {
      if (p.acts[trig]) acts.push(`${trig}: ${p.acts[trig]}`);
    }
    if (acts.length > 0) {
      const matchedContact = contacts.find((c) => c.ecrRole === p.role);
      personnel.push({
        role: p.role,
        actions: acts,
        contact: matchedContact,
      });
    }
  }

  const triggerActions = validTriggers.map((code) => {
    const def = cfg.triggers.find((t) => t.code === code);
    return {
      triggerCode: code,
      triggerName: def?.name ?? code,
      actions: def?.actions ?? [],
    };
  });

  return {
    stage,
    allowedTriggers,
    selectedTriggers: validTriggers,
    droppedTriggers,
    mandatoryStageActions: stage.mandatory,
    triggerActions,
    mandatoryDocs,
    evaluateDocs,
    personnel,
  };
}

/**
 * Derives deduplicated Checklist items from ECR mandatory documents and stage mandatory actions.
 */
export function deriveMandatoryChecklistFromEcr(
  result: EcrImpactResult,
  existingChecklist: Array<{ id: string; text: string; done: boolean }> = []
): {
  nextChecklist: Array<{ id: string; text: string; done: boolean }>;
  addedCount: number;
} {
  const existingTexts = new Set(existingChecklist.map((c) => c.text.trim()));
  const candidates: string[] = [
    ...result.mandatoryDocs.map((d) => `[ECR必更] 更新 ${d.name}（${d.owner}）`),
    ...result.mandatoryStageActions.map((a) => `[${result.stage.code}强制] ${a}`),
  ];

  const added: Array<{ id: string; text: string; done: boolean }> = [];
  candidates.forEach((text, idx) => {
    if (!existingTexts.has(text)) {
      existingTexts.add(text);
      added.push({
        id: `chk_ecr_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        text,
        done: false,
      });
    }
  });

  return {
    nextChecklist: [...existingChecklist, ...added],
    addedCount: added.length,
  };
}
