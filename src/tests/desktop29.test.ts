import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoSeedData } from '../data/demoSeed';
import { computeMilestoneWarnings } from '../engines/contextAdvisor';
import { referencedFiles } from '../storage/attachmentReferences';

test('node alerts retain all destinations, even when only two are shown initially', () => {
  const now = new Date(2026, 11, 18, 10);
  const seed = createDemoSeedData(now);
  const project = seed.projects[0];
  const milestone = project.milestones[0];
  project.milestones.push({ ...milestone, id: 'third', name: '复测' });
  const alerts = computeMilestoneWarnings(seed.projects, seed.vmProjects, 7, now);
  assert.ok(alerts.length > 2);
  assert.equal(alerts.find(a => a.milestoneName === '复测')?.stageId, milestone.vmodelStageId);
  assert.ok(alerts.every((a, i) => !i || alerts[i - 1].daysLeft <= a.daysLeft));
});

test('removing a task attachment preserves shared originals and companion PDFs', () => {
  const seed = createDemoSeedData();
  const file = { id: 'doc', name: 'sample.docx', type: 'application/octet-stream',
    size: 4, createdAt: new Date().toISOString(), pairedPdfId: 'paired' };
  seed.workItems[0].attachments.push(file);
  seed.sceneGuides[0].docs.push(file);
  seed.workItems[0].attachments = [];
  const { ids } = referencedFiles(seed);
  assert.ok(ids.has('doc') && ids.has('paired'));
  seed.sceneGuides[0].docs = [];
  assert.ok(!referencedFiles(seed).ids.has('paired'));
});
