import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoSeedData } from '../data/demoSeed';
import { buildProjectOnePager, getExternalFollowUp } from '../engines/projectSummary';

const now = new Date(2026, 11, 18, 12);
const seed = createDemoSeedData(now);
const project = seed.projects.find((candidate) => candidate.name === 'E68')!;
const topItem = seed.workItems.find((item) => item.id === 'ISS-001')!;

test('one-pager separates past milestones from today and future dates', () => {
  const milestones = [
    { id: 'old', name: 'A 样冻结', date: '2026-12-15' },
    { id: 'today', name: 'B 样冻结', date: '2026-12-18' },
    { id: 'later', name: '送样', date: '2026-12-21' },
    { id: 'unknown', name: '日期未定', date: '' },
  ];
  const makeSummary = (milestoneList: typeof milestones) =>
    buildProjectOnePager({ ...project, milestones: milestoneList }, [], [], now);

  const withToday = makeSummary(milestones);
  assert.equal(withToday.nextMilestone?.milestone.id, 'today');
  assert.equal(withToday.nextMilestone?.daysLeft, 0);
  assert.deepEqual(withToday.pastMilestones.map(({ milestone }) => milestone.id), ['old']);

  const withPastOnly = makeSummary(milestones.slice(0, 1));
  assert.equal(withPastOnly.nextMilestone, undefined);
  assert.equal(withPastOnly.pastMilestones[0]?.milestone.id, 'old');
});

test('the primary task never borrows another task’s next step or a manual priority title', () => {
  const blankStep = { ...topItem, resume: { ...topItem.resume, firstStepBack: ' ' } };
  const items = seed.workItems.map((item) => item.id === topItem.id ? blankStep : item);

  const automatic = buildProjectOnePager(project, items, seed.decisions, now);
  assert.equal(automatic.topPriorityItem?.id, topItem.id);
  assert.equal(automatic.urgentNextStep, '');

  const manual = buildProjectOnePager(
    { ...project, manualGoalOverride: ' 样品验证 ', manualTopPriorityOverride: ' 排期待审批 ' },
    items, seed.decisions, now
  );
  assert.equal(manual.manualPriority, '排期待审批');
  assert.equal(manual.effectiveGoal, '样品验证');
  assert.equal(manual.topPriorityItem, undefined);
  assert.equal(manual.urgentNextStep, '');
});

test('the one-pager caps risk and follow-up lists, deduplicates tasks, and orders follow-ups by date', () => {
  const items = [
    topItem,
    { ...topItem },
    ...['1', '2', '3'].map((id) => ({
      ...topItem,
      id: `risk-${id}`,
      isMilestoneBlocker: false,
    })),
    ...['20', '17', '18'].map((day) => ({
      ...topItem,
      id: `wait-${day}`,
      isMilestoneBlocker: false,
      status: '等待外部' as const,
      followUpDate: `2026-12-${day}`,
      waitingOn: '采购',
    })),
  ];
  const result = buildProjectOnePager(project, items, seed.decisions, now);
  const ids = [result.topPriorityItem!, ...result.highRiskItems, ...result.waitingItems].map((item) => item.id);
  assert.equal(result.activeCount, 7);
  assert.equal(new Set(ids).size, 5);
  assert.equal(result.highRiskItems.length, 2);
  assert.deepEqual(result.waitingItems.map((item) => item.id), ['wait-17', 'wait-18']);
});

test('external commitments keep promised dates distinct from scheduled follow-up dates', () => {
  const waiting = seed.workItems.find((item) => item.id === 'HW-023')!;
  const details = getExternalFollowUp(waiting);
  assert.equal(details.counterparty, '采购 / SCM');
  assert.equal(details.requested, waiting.commitment?.summary);
  assert.equal(details.followUpDate, waiting.followUpDate);
  assert.equal(details.promisedDate, waiting.commitment?.promisedDate);
});
