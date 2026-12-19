import test from 'node:test';
import assert from 'node:assert/strict';
import { COLLAB_CONTACTS_SEED, SCENE_GUIDES_SEED } from '../data/sceneGuidesSeed';
import { createDemoSeedData } from '../data/demoSeed';
import {
  computeContextAdvice,
  computeMilestoneWarnings,
  evaluateItemAlerts,
} from '../engines/contextAdvisor';

test('computeContextAdvice matches relevant scene guide, contacts, and threshold-filtered similar cases', () => {
  const seed = createDemoSeedData(new Date('2026-12-18T10:00:00.000Z'));
  const vgsIssue = seed.workItems.find((w) => w.id === 'ISS-001')!;

  const advice = computeContextAdvice(
    vgsIssue,
    SCENE_GUIDES_SEED,
    COLLAB_CONTACTS_SEED,
    seed.experiences,
    seed.decisions,
    seed.workItems
  );

  assert.ok(advice.totalHits > 0);
  assert.ok(advice.checkItems.length > 0);
  assert.ok(
    advice.similarCases.some((c) => c.id === 'exp_rec_02'),
    'Should recall high-relevance MOSFET VGS experience'
  );
  assert.ok(advice.similarCases.length <= 3);
});

test('evaluateItemAlerts triggers experiment stop-loss and follow-up escalation at configured thresholds', () => {
  const seed = createDemoSeedData(new Date('2026-12-18T10:00:00.000Z'));
  const issue = {
    ...seed.workItems.find((w) => w.id === 'ISS-001')!,
    hypotheses: [
      { id: 'h1', statement: '未知', state: 'untested' as const, updatedAt: '' },
    ],
    experiments: [
      { id: 'e1', planCode: 'EXP-01', protoVersion: 'B1', variableChanged: 'a', testCondition: 'c', result: 'r', conclusion: '', attachmentIds: [], createdAt: '' },
      { id: 'e2', planCode: 'EXP-02', protoVersion: 'B1', variableChanged: 'b', testCondition: 'c', result: 'r', conclusion: '', attachmentIds: [], createdAt: '' },
      { id: 'e3', planCode: 'EXP-03', protoVersion: 'B1', variableChanged: 'c', testCondition: 'c', result: 'r', conclusion: '', attachmentIds: [], createdAt: '' },
    ],
  };

  const alerts = evaluateItemAlerts(issue, seed.workItems, {
    stopLossExperimentThreshold: 3,
    escalationFollowUpThreshold: 2,
  });
  assert.ok(alerts.some((a) => a.kind === 'experiment_stoploss'));
  assert.ok(alerts.some((a) => a.kind === 'downstream_impact'));

  const waitingItem = seed.workItems.find((w) => w.id === 'HW-023')!;
  const waitAlerts = evaluateItemAlerts(waitingItem, seed.workItems, {
    stopLossExperimentThreshold: 3,
    escalationFollowUpThreshold: 2,
  });
  assert.ok(waitAlerts.some((a) => a.kind === 'followup_escalation'));
});

test('computeMilestoneWarnings alerts when milestone is within 7 days and bound V-model stage is incomplete', () => {
  const now = new Date('2026-12-18T10:00:00.000Z');
  const seed = createDemoSeedData(now);
  const warnings = computeMilestoneWarnings(seed.projects, seed.vmProjects, 7, now);
  assert.ok(warnings.length >= 1);
  assert.equal(warnings[0].project, 'E68');
  assert.ok(seed.projects.find(p => p.name === warnings[0].project)?.milestones.some(m => m.name === warnings[0].milestoneName && m.vmodelStageId === warnings[0].stageId));
  assert.ok(warnings[0].doneCount < warnings[0].totalCount);
});
