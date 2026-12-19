import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acknowledgeReminderOnItem,
  parseQuickCaptureInput,
  scanDueReminders,
  snoozeReminderOnItem,
} from '../engines/reminderEngine';
import type { WorkItem } from '../types/schema';

function makeWorkItem(overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id: 'HW-100',
    kind: 'task',
    title: '催测试反馈 BCI 排期',
    project: 'E68',
    category: 'EMC/ESD',
    status: '进行中',
    priority: 'P1',
    risk: 'Medium',
    waitingOn: '李工（EMC）',
    followUpCount: 1,
    resume: { stoppedAt: '', ruledOut: '', firstStepBack: '' },
    reminders: [],
    attachments: [],
    logs: [],
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  };
}

test('scanDueReminders transitions scheduled -> fired without completing WorkItem and sorts urgent first', () => {
  const nowMs = new Date('2026-12-18T16:05:00.000Z').getTime();
  const item = makeWorkItem({
    reminders: [
      {
        id: 'r_norm',
        triggerAt: '2026-12-18T16:00:00.000Z',
        level: 'normal',
        status: 'scheduled',
        createdAt: '2026-12-18T08:00:00.000Z',
      },
      {
        id: 'r_urg',
        triggerAt: '2026-12-18T16:02:00.000Z',
        level: 'urgent',
        status: 'scheduled',
        createdAt: '2026-12-18T08:00:00.000Z',
      },
      {
        id: 'r_future',
        triggerAt: '2026-12-18T18:00:00.000Z',
        level: 'important',
        status: 'scheduled',
        createdAt: '2026-12-18T08:00:00.000Z',
      },
    ],
  });

  const res = scanDueReminders([item], nowMs);
  assert.equal(res.newlyFired.length, 2);
  assert.equal(res.newlyFired[0].reminder.id, 'r_urg');
  assert.equal(res.newlyFired[1].reminder.id, 'r_norm');
  assert.equal(res.workItems[0].status, '进行中'); // never auto-completed
  assert.equal(res.workItems[0].reminders[2].status, 'scheduled');
});

test('snooze creates a fresh scheduled reminder so scanner catches it again (no dead snoozed state)', () => {
  const nowMs = new Date('2026-12-18T16:05:00.000Z').getTime();
  const item = makeWorkItem({
    reminders: [
      {
        id: 'r1',
        triggerAt: '2026-12-18T16:00:00.000Z',
        level: 'urgent',
        status: 'fired',
        createdAt: '2026-12-18T08:00:00.000Z',
      },
    ],
  });

  const snoozedAt = '2026-12-18T16:20:00.000Z';
  const updated = snoozeReminderOnItem(item, 'r1', snoozedAt, nowMs);
  assert.equal(updated.reminders.length, 2);
  assert.equal(updated.reminders[0].status, 'acknowledged');
  assert.equal(updated.reminders[1].status, 'scheduled');
  assert.equal(updated.reminders[1].triggerAt, snoozedAt);

  // Re-scanning at 16:21 fires the new snoozed reminder
  const rescan = scanDueReminders([updated], new Date('2026-12-18T16:21:00.000Z').getTime());
  assert.equal(rescan.newlyFired.length, 1);
  assert.equal(rescan.newlyFired[0].reminder.level, 'urgent');
});

test('acknowledgeReminderOnItem chains optional follow-up reminder and increments followUpCount without completing task', () => {
  const item = makeWorkItem({
    reminders: [
      {
        id: 'r1',
        triggerAt: '2026-12-18T16:00:00.000Z',
        level: 'important',
        status: 'fired',
        createdAt: '2026-12-18T08:00:00.000Z',
      },
    ],
  });
  const next = acknowledgeReminderOnItem(item, 'r1', {
    nextFollowUpAt: '2026-12-19T02:00:00.000Z',
  });
  assert.equal(next.status, '进行中');
  assert.equal(next.followUpCount, 2);
  assert.equal(next.reminders.length, 2);
  assert.equal(next.reminders[1].status, 'scheduled');
});

test('parseQuickCaptureInput extracts Chinese and numeric times cleanly', () => {
  const base = new Date(2026, 11, 18, 9, 0, 0);

  const a = parseQuickCaptureInput('16:00 催测试反馈BCI排期', base);
  assert.equal(a.title, '催测试反馈BCI排期');
  assert.equal(a.timeLabel, '16:00');
  assert.equal(a.reminderLevel, 'important');
  assert.ok(a.reminderAt);

  const b = parseQuickCaptureInput('下午4点 复测波形', base);
  assert.equal(b.title, '复测波形');
  assert.equal(b.timeLabel, '16:00');

  const c = parseQuickCaptureInput('明天9:30 温箱复测', base);
  assert.equal(c.title, '温箱复测');
  assert.equal(c.timeLabel, '明天 09:30');

  const d = parseQuickCaptureInput('核对原理图封装尺寸', base);
  assert.equal(d.title, '核对原理图封装尺寸');
  assert.equal(d.reminderAt, undefined);
});
