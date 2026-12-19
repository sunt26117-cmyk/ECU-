import type { AttachmentMeta, WorkspaceData } from '../types/schema';

type SearchTarget =
  | { kind: 'item' | 'decision' | 'experience' | 'guide' | 'note'; id: string }
  | { kind: 'attachment'; attachment: AttachmentMeta };

export interface SearchHit {
  title: string;
  detail: string;
  target: SearchTarget;
}

export function searchWorkspace(data: WorkspaceData, query: string): SearchHit[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];

  const groups = new Map<SearchTarget['kind'], SearchHit[]>();
  const files = new Set<string>();
  function add(hit: SearchHit, ...fields: (string | undefined)[]) {
    const text = [hit.title, hit.detail, ...fields].join(' ').toLowerCase();
    if (!terms.every((term) => text.includes(term))) return;
    const group = groups.get(hit.target.kind) ?? [];
    group.push(hit);
    groups.set(hit.target.kind, group);
  }

  function attachments(entries: AttachmentMeta[], owner: string) {
    for (const attachment of entries ?? []) {
      if (files.has(attachment.id)) continue;
      files.add(attachment.id);
      add({ title: attachment.name, detail: owner, target: { kind: 'attachment', attachment } });
    }
  }

  for (const item of data.workItems) {
    add(
      {
        title: item.title,
        detail: [item.project, item.status, item.archived && '已归档'].filter(Boolean).join(' · '),
        target: { kind: 'item', id: item.id },
      },
      item.id,
      item.category,
      item.description,
      item.resume.firstStepBack,
      item.resume.stoppedAt,
      item.symptom,
      item.rootCause,
      item.correctiveAction,
      item.verificationEvidence,
      item.closeConclusion,
      (item.logs ?? []).map((log) => log.text).join(' '),
    );
    attachments(item.attachments, item.title);
  }
  for (const decision of data.decisions) {
    add(
      { title: decision.title, detail: decision.project, target: { kind: 'decision', id: decision.id } },
      decision.finalDecision,
      decision.decisiveEvidence,
      decision.domain,
      decision.alternativesRejected,
      decision.rationaleAndApprovers,
      decision.version,
    );
    attachments(decision.attachments, decision.title);
  }
  for (const exp of data.experiences) {
    add(
      {
        title: exp.oneLiner || exp.title,
        detail: [exp.project, exp.title].join(' · '),
        target: { kind: 'experience', id: exp.id },
      },
      exp.category,
      exp.fact,
      exp.action,
      exp.result,
      exp.lesson,
      exp.applicableCondition,
      exp.sideEffects,
      exp.notApplicableWhen,
    );
  }
  for (const note of data.notes) {
    add(
      { title: note.title || note.content, detail: note.project, target: { kind: 'note', id: note.id } },
      note.category,
      note.content,
    );
  }
  for (const guide of data.sceneGuides) {
    add(
      {
        title: guide.title,
        detail: guide.categories.join(' · '),
        target: { kind: 'guide', id: guide.id },
      },
      guide.purpose,
      guide.inputsNeeded,
      guide.outputsExpected,
      ...guide.keywords,
      ...guide.steps,
    );
    attachments(guide.docs, guide.title);
  }
  // Round-robin keeps matching knowledge and files in reach even in a large task list.
  const results: SearchHit[] = [];
  for (let i = 0; ; i++) {
    const before = results.length;
    for (const group of groups.values()) {
      if (group[i]) results.push(group[i]);
    }
    if (results.length === before) break;
  }
  return results;
}
