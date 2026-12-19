import type { WorkspaceData } from '../types/schema';

/** The same original or companion PDF can occur in both a guide and its snapshots. */
export function referencedFiles(data: WorkspaceData) {
  const groups = [
    ...data.workItems.map(item => item.attachments),
    ...data.decisions.map(item => item.attachments),
    ...data.sceneGuides.map(guide => guide.docs),
    ...(data.guideRuns ?? []).map(run => run.snapshot.docs),
  ];
  const ids = new Set<string>();
  for (const group of groups) {
    for (const file of group ?? []) {
      ids.add(file.id);
      if (file.pairedPdfId) ids.add(file.pairedPdfId);
    }
  }
  return { groups, ids };
}
