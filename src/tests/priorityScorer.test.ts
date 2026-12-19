import test from 'node:test';
import assert from 'node:assert/strict';
import {
  recommendTodayTop3,
  scoreWorkItemForToday,
} from '../engines/priorityScorer';
import type { WorkItem } from '../types/schema';

function baseItem(id: string, overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id,
    kind: 'task',
    title: `事项 ${id}`,
    project: 'E68',
    category: '综合事务',
    status: '进行中',
    priority: 'P2',
    risk: 'Low',
    resume: { stoppedAt: '', ruledOut: '', firstStepBack: '' },
    reminders: [],
    attachments: [],
    logs: [],
    createdAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    ...overrides,
  };
}

test('priorityScorer prioritizes milestone blockers + downstream dependencies over ordinary tasks and penalizes waiting not yet due', () => {
  const now = new Date('2026-12-18T10:00:00.000Z');
  const blocker = baseItem('ISS-001', {
    title: '下桥 VGS 过冲复测',
    priority: 'P0',
    risk: 'High',
    isMilestoneBlocker: true,
    dueDate: '2026-12-19',
  });
  const dependent = baseItem('HW-002', {
    title: 'Pre-EMC 摸底',
    blockedByIds: ['ISS-001'],
    needsLeadTime: true,
    dueDate: '2026-12-20',
  });
  const waitingNotDue = baseItem('HW-003', {
    title: '等采购回复替代料',
    waitingOn: '孙工',
    followUpDate: '2026-12-22',
    priority: 'P1',
  });
  const waitingDueToday = baseItem('HW-004', {
    title: '今日需催测试数据',
    waitingOn: '周工',
    followUpDate: '2026-12-18',
    priority: 'P1',
  });

  const all = [blocker, dependent, waitingNotDue, waitingDueToday];
  const sBlocker = scoreWorkItemForToday(blocker, all, now);
  const sWaitNotDue = scoreWorkItemForToday(waitingNotDue, all, now);
  const sWaitDue = scoreWorkItemForToday(waitingDueToday, all, now);

  assert.ok(sBlocker.score > sWaitDue.score);
  assert.ok(sWaitDue.score > sWaitNotDue.score);
  assert.ok(sWaitNotDue.score < 0); // penalized while not due
  assert.ok(sBlocker.reason.length <= 28);

  const top3 = recommendTodayTop3(all, now);
  assert.equal(top3.length, 3);
  assert.equal(top3[0].item.id, 'ISS-001');
  assert.ok(!top3.some((r) => r.item.id === 'HW-003'));
});
