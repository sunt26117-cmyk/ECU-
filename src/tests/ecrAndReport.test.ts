import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoSeedData } from '../data/demoSeed';
import {
  COLLAB_CONTACTS_SEED,
  sanitizeLegacyContactPlaceholders,
} from '../data/sceneGuidesSeed';
import { calculateEcrImpact } from '../engines/ecrEngine';
import { buildProjectOnePager } from '../engines/projectSummary';
import {
  computeRetrospectiveStats,
  generateWeeklyReportMarkdown,
  getRangeForPreset,
} from '../engines/reportGenerator';

test('calculateEcrImpact computes mandatory docs and maps contacts without hardcoded fake names', () => {
  const impact = calculateEcrImpact('S5', ['T01', 'T04'], COLLAB_CONTACTS_SEED);
  assert.equal(impact.stage.code, 'S5');
  assert.ok(impact.mandatoryDocs.some((d) => d.name === 'BOM'));
  assert.ok(impact.mandatoryDocs.some((d) => d.name === 'EMC测试报告'));

  const emcPerson = impact.personnel.find((p) => p.role === 'EMC工程师');
  assert.ok(emcPerson);
  assert.equal(emcPerson.contact?.department, 'EMC 实验室');
  assert.equal(emcPerson.contact?.primaryPerson, '');
  assert.equal(emcPerson.contact?.leadTimeDays, 5);

  // Sanitizer strips legacy demo placeholder names while keeping user-entered names
  const sanitized = sanitizeLegacyContactPlaceholders([
    { ...COLLAB_CONTACTS_SEED[0], primaryPerson: '李工（EMC）', backupPerson: '陈工' },
    { ...COLLAB_CONTACTS_SEED[1], primaryPerson: '真实同事A', backupPerson: '真实同事B' },
  ]);
  assert.equal(sanitized[0].primaryPerson, '');
  assert.equal(sanitized[0].backupPerson, undefined);
  assert.equal(sanitized[1].primaryPerson, '真实同事A');
  assert.equal(sanitized[1].backupPerson, '真实同事B');
});

test('buildProjectOnePager aggregates Top 1, high risk, waiting items, and recent EDRs', () => {
  const now = new Date('2026-12-18T10:00:00.000Z');
  const seed = createDemoSeedData(now);
  const e68 = seed.projects.find((p) => p.name === 'E68')!;
  const summary = buildProjectOnePager(e68, seed.workItems, seed.decisions, now);

  assert.equal(summary.project.name, 'E68');
  assert.equal(summary.topPriorityItem?.id, 'ISS-001');
  assert.ok(summary.highRiskItems.length >= 1);
  assert.ok(summary.waitingItems.some((w) => w.id === 'HW-023'));
  assert.ok(summary.recentDecisions.length >= 1);
});

test('generateWeeklyReportMarkdown outputs structured concise and detailed reports plus retrospective stats', () => {
  const now = new Date('2026-12-18T10:00:00.000Z');
  const seed = createDemoSeedData(now);
  const range = getRangeForPreset('this_week', now);

  const concise = generateWeeklyReportMarkdown({
    workItems: seed.workItems,
    decisions: seed.decisions,
    experiences: seed.experiences,
    range,
    projectFilter: 'ALL',
    style: 'concise',
  });
  assert.ok(concise.includes('## 一、本期完成交付'));
  assert.ok(concise.includes('## 四、下阶段重点与需协调事项'));

  const detailed = generateWeeklyReportMarkdown({
    workItems: seed.workItems,
    decisions: seed.decisions,
    experiences: seed.experiences,
    range,
    projectFilter: 'E68',
    style: 'detailed',
  });
  assert.ok(detailed.includes('硬件工程工作成果与绩效详报'));

  const stats = computeRetrospectiveStats(seed.workItems, seed.experiences);
  assert.equal(stats.closedIssuesCount, 1);
  assert.ok(stats.conversionRatePct > 0);
});
