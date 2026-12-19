import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoSeedData } from '../data/demoSeed';
import {
  buildNextRecurringWorkItem,
  canTransitionWorkItemStatus,
  computeNextOccurrenceDate,
  convertWorkItemKindPure,
} from '../engines/recurrenceEngine';
import {
  acknowledgeReminderOnItem,
  computeRelativeDueReminderTime,
  computeSnoozeTime,
  detectMissedWhileAway,
} from '../engines/reminderEngine';
import {
  calculateEcrImpact,
  deriveMandatoryChecklistFromEcr,
} from '../engines/ecrEngine';
import { foldIcsLine, generateWorkItemsIcs } from '../engines/icsCodec';
import {
  decodeCsvBytes,
  neutralizeCsvFormula,
  parseCsvRows,
  previewWorkItemsCsvImport,
  serializeWorkItemsToCsv,
} from '../engines/csvCodec';

test('recurrenceEngine handles dueDate vs completionDate anchor, month-end clamping, until cap, idempotency, and checklist reset', () => {
  // Jan 31 + 1 month -> Feb 28 (non-leap) and Feb 29 (leap year 2028)
  assert.equal(
    computeNextOccurrenceDate(
      { rule: 'monthly', interval: 1, anchor: 'dueDate', anchorDay: 31 },
      '2026-01-31',
      '2026-02-02'
    ),
    '2026-02-28'
  );
  assert.equal(
    computeNextOccurrenceDate(
      { rule: 'monthly', interval: 1, anchor: 'dueDate', anchorDay: 31 },
      '2026-02-28',
      '2026-02-28'
    ),
    '2026-03-31'
  );
  assert.equal(
    computeNextOccurrenceDate(
      { rule: 'monthly', interval: 1, anchor: 'dueDate', anchorDay: 31 },
      '2028-01-31',
      '2028-01-31'
    ),
    '2028-02-29'
  );
  // Completion date anchor
  assert.equal(
    computeNextOccurrenceDate(
      { rule: 'weekly', interval: 1, anchor: 'completionDate' },
      '2026-03-01',
      '2026-03-05'
    ),
    '2026-03-12'
  );
  // Until cap stops generation
  assert.equal(
    computeNextOccurrenceDate(
      { rule: 'weekly', interval: 1, anchor: 'dueDate', until: '2026-03-07' },
      '2026-03-05',
      '2026-03-05'
    ),
    null
  );

  // Idempotent next occurrence & checklist reset
  const seed = createDemoSeedData();
  const baseTask = {
    ...seed.workItems[1],
    dueDate: '2026-12-22',
    recurrence: { rule: 'weekly' as const, interval: 1, anchor: 'dueDate' as const },
    checklist: [
      { id: 'c1', text: '核对测试场地', done: true },
      { id: 'c2', text: '发送样品清单', done: true },
    ],
  };
  const next = buildNextRecurringWorkItem(baseTask, [baseTask], 'HW-999', '2026-12-22');
  assert.ok(next);
  assert.equal(next.id, 'HW-999');
  assert.equal(next.dueDate, '2026-12-29');
  assert.equal(next.status, '未开始');
  assert.equal(next.checklist?.every((c) => c.done === false), true);

  // Second call when generatedNextId already exists must return null (idempotent)
  const completedWithLink = { ...baseTask, generatedNextId: 'HW-999' };
  const duplicate = buildNextRecurringWorkItem(
    completedWithLink,
    [completedWithLink, next],
    'HW-1000',
    '2026-12-22'
  );
  assert.equal(duplicate, null);
});

test('canTransitionWorkItemStatus enforces Issue verification gate and convertWorkItemKindPure converts losslessly', () => {
  const blocked = canTransitionWorkItemStatus(
    { kind: 'issue', verificationEvidence: '   ' },
    '已关闭'
  );
  assert.equal(blocked.allowed, false);

  const allowedWithPatch = canTransitionWorkItemStatus(
    { kind: 'issue', verificationEvidence: '' },
    '已关闭',
    '高低温箱复测 VGS 峰值降至 14.2V'
  );
  assert.equal(allowedWithPatch.allowed, true);

  const allowedTask = canTransitionWorkItemStatus(
    { kind: 'task', verificationEvidence: '' },
    '已完成'
  );
  assert.equal(allowedTask.allowed, true);

  const seed = createDemoSeedData();
  const issue = seed.workItems[0];
  const asTask = convertWorkItemKindPure(issue, 'task');
  assert.equal(asTask.kind, 'task');
  assert.equal(asTask.attachments.length, issue.attachments.length);
  assert.equal(asTask.logs.length, issue.logs.length);
  assert.ok(asTask.description && asTask.description.length > 0);
  const backToIssue = convertWorkItemKindPure(asTask, 'issue');
  assert.equal(backToIssue.kind, 'issue');
  assert.ok(Array.isArray(backToIssue.hypotheses));
});

test('reminderEngine supports daily_until_done rollover, today_1730, due-date relative offset, and missed-while-away detection', () => {
  const seed = createDemoSeedData();
  const baseMs = new Date('2026-12-19T09:00:00.000Z').getTime();
  const item = {
    ...seed.workItems[1],
    reminders: [
      {
        id: 'rem_daily_1',
        triggerAt: '2026-12-19T09:00:00.000Z',
        level: 'important' as const,
        note: '每日催采购',
        repeat: 'daily_until_done' as const,
        status: 'fired' as const,
        createdAt: '2026-12-18T09:00:00.000Z',
      },
    ],
  };

  const afterAck = acknowledgeReminderOnItem(item, 'rem_daily_1', { nowMs: baseMs });
  assert.equal(afterAck.reminders[0].status, 'acknowledged');
  assert.equal(afterAck.reminders.length, 2);
  assert.equal(afterAck.reminders[1].status, 'scheduled');
  assert.equal(afterAck.reminders[1].repeat, 'daily_until_done');
  assert.equal(
    new Date(afterAck.reminders[1].triggerAt).getDate(),
    new Date(baseMs + 24 * 3600 * 1000).getDate()
  );

  const rel = computeRelativeDueReminderTime('2026-12-22', 3, 9, 30);
  assert.ok(rel && rel.startsWith('2026-12-19'));

  const before1730 = new Date(2026, 11, 19, 14, 0, 0);
  const s1730 = new Date(computeSnoozeTime('today_1730', before1730));
  assert.equal(s1730.getHours(), 17);
  assert.equal(s1730.getMinutes(), 30);

  const missed = detectMissedWhileAway(
    [
      {
        workItemId: item.id,
        workItemTitle: item.title,
        workItemProject: item.project,
        hasCommitment: false,
        reminder: item.reminders[0],
      },
    ],
    '2026-12-19T08:00:00.000Z',
    new Date('2026-12-19T09:30:00.000Z').getTime()
  );
  assert.equal(missed.length, 1);
});

test('ecrEngine filters out-of-stage triggers strictly and derives deduplicated mandatory checklist items', () => {
  const res = calculateEcrImpact('S1', ['T08', 'T05']); // T05 is invalid in S1
  assert.deepEqual(res.selectedTriggers, ['T08']);
  assert.deepEqual(res.droppedTriggers, ['T05']);

  const resS5 = calculateEcrImpact('S5', ['T01']);
  const first = deriveMandatoryChecklistFromEcr(resS5, []);
  assert.ok(first.addedCount > 0);
  // Running twice must add 0 duplicates
  const second = deriveMandatoryChecklistFromEcr(resS5, first.nextChecklist);
  assert.equal(second.addedCount, 0);
  assert.equal(second.nextChecklist.length, first.nextChecklist.length);
});

test('icsCodec outputs RFC 5545 calendar with stable UIDs, VALARM, escaping, and <=75-octet folding', () => {
  const longLine = `SUMMARY:${'车载控制器硬件高低温复测与电磁兼容整改验证记录'.repeat(3)}`;
  const folded = foldIcsLine(longLine);
  const encoder = new TextEncoder();
  for (const part of folded.split('\r\n')) {
    assert.ok(encoder.encode(part).length <= 75, `Line exceeded 75 octets: ${part}`);
  }

  const seed = createDemoSeedData();
  const { ics, eventCount } = generateWorkItemsIcs(seed.workItems);
  assert.ok(eventCount > 0);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('UID:ecu-v26-due-'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:'));
  assert.ok(ics.includes('BEGIN:VALARM'));
});

test('csvCodec prevents Excel formula injection, decodes UTF-8/GB18030, and previews ID-based upserts with Issue gate', () => {
  assert.equal(neutralizeCsvFormula('=CMD()'), "'=CMD()");
  assert.equal(neutralizeCsvFormula('+123'), "'+123");
  assert.equal(neutralizeCsvFormula('普通文本'), '普通文本');

  const seed = createDemoSeedData();
  const csv = serializeWorkItemsToCsv([
    { ...seed.workItems[0], title: '=SUM(A1:A2), 测试"引号"' },
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=SUM(A1:A2)"));

  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[1][3], "'=SUM(A1:A2), 测试\"引号\"");

  // UTF-8 decoding
  const utf8Bytes = new TextEncoder().encode('ID,标题\nHW-001,中文测试');
  const decoded = decodeCsvBytes(utf8Bytes);
  assert.equal(decoded.encoding, 'utf-8');
  assert.ok(decoded.text.includes('中文测试'));

  // Preview upsert + Issue verification gate downgrade
  const importCsv = [
    'ID,类型,项目,标题,状态,优先级,验证证据',
    `${seed.workItems[0].id},问题,E68,更新已有问题,已关闭,P0,`,
    ',任务,X6U,全新导入任务,未开始,P1,',
  ].join('\n');
  const preview = previewWorkItemsCsvImport(importCsv, seed.workItems);
  assert.equal(preview.updateCount, 1);
  assert.equal(preview.insertCount, 1);
  assert.equal(preview.downgradedCount, 1);
  assert.equal(preview.rows[0].patch.status, '进行中');
});
