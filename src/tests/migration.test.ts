import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMigrationPreview,
  detectLegacyLocalStorage,
  extractPriority,
  mapLegacyStage,
  verifyMigrationIntegrity,
} from '../storage/migration';

test('extractPriority parses legacy verbose priority labels cleanly', () => {
  assert.equal(extractPriority('P0-立即处理'), 'P0');
  assert.equal(extractPriority('p1 重要'), 'P1');
  assert.equal(extractPriority('P4'), 'P4');
  assert.equal(extractPriority('未知'), 'P2');
});

test('mapLegacyStage decouples legacy P0-P8 and Chinese phases into independent projectPhase and ecrStage', () => {
  const fromP5 = mapLegacyStage('P5');
  assert.equal(fromP5.ecrStage, 'S5');
  assert.equal(fromP5.projectPhase, 'B样/DVT');

  const fromP0 = mapLegacyStage('P0-需求');
  assert.equal(fromP0.ecrStage, 'S0');
  assert.equal(fromP0.projectPhase, '需求');

  const fromDv = mapLegacyStage('DV');
  assert.equal(fromDv.projectPhase, 'DV');
  assert.equal(fromDv.ecrStage, 'S6');

  const fromCnDesign = mapLegacyStage('设计');
  assert.equal(fromCnDesign.projectPhase, '设计');
  assert.equal(fromCnDesign.ecrStage, 'S2');
});

test('buildMigrationPreview migrates V12-V25 localStorage losslessly and preserves rawLegacy', () => {
  const mockStore: Record<string, string> = {
    ecu_v10_tasks: JSON.stringify([
      {
        id: 'HW-009',
        kind: 'task',
        name: '原理图 WCCA 核算',
        project: 'E68',
        priority: 'P0-立即处理',
        stage: 'P2',
        next: '补齐 85℃ 漏电计算',
        due: '2026-12-20',
        waiting: '无',
        source: '客户评审会',
        escalation: 'PM已同步',
      },
      {
        id: 'ISS-002',
        kind: 'issue',
        name: 'BCI 200mA 通信丢帧',
        project: 'E68',
        priority: 'P1',
        stage: 'DV',
        risk: 'High',
        waiting: '李工（EMC）',
        followup: '2026-12-19',
      },
      {
        id: 'MEMO-003',
        kind: 'quickMemo',
        name: '催样品寄出',
        project: 'X6U',
      },
    ]),
    ecu_today_focus_date: '2026-12-18',
    ecu_today_focus_tasks: JSON.stringify(['HW-009', 'ISS-002']),
    ecu_v12_reflections: JSON.stringify([
      {
        id: 'ref_1',
        title: 'CAN共模电感选型复盘',
        project: 'E68',
        lesson: '共模电感漏感过大会影响高速 CAN FD 眼图。需做眼图实测确认。',
      },
    ]),
    ecu_v13_workflows: JSON.stringify([
      {
        id: 'wf_1',
        title: '自定义投板SOP',
        description: '确保投板前检查 1:1 封装图',
        steps: ['核对封装', '运行DFM'],
        notes: '注意1脚丝印方向',
        docs: [{ id: 'f_old_1', name: 'checklist.xlsx', pairedPdfId: 'f_old_pdf_1' }],
      },
    ]),
    ecu_v11_notes: JSON.stringify([
      { id: 'n1', title: '会议记录', project: 'E68', content: '确认方案A' },
    ]),
    ecuv2ci: JSON.stringify([
      { id: 'ci1', project: 'E68', stage: 'P5', triggers: ['T04'], summary: 'Pre-EMC整改' },
    ]),
  };

  const detected = detectLegacyLocalStorage({
    getItem: (k) => mockStore[k] ?? null,
  });
  assert.ok(detected);

  const report = buildMigrationPreview(detected, 'localStorage', 2);
  assert.equal(report.counts.tasks, 1);
  assert.equal(report.counts.issues, 1);
  assert.equal(report.counts.quickMemos, 1);
  assert.equal(report.counts.experiences, 1);
  assert.equal(report.counts.workflows, 1);
  assert.equal(report.counts.notes, 1);
  assert.equal(report.counts.ecrHistory, 1);
  assert.equal(report.counts.focusDates, 1);

  const integrity = verifyMigrationIntegrity(report);
  assert.equal(integrity.ok, true);

  const hw009 = report.migratedData.workItems.find((w) => w.id === 'HW-009');
  assert.ok(hw009);
  assert.equal(hw009.title, '原理图 WCCA 核算');
  assert.equal(hw009.priority, 'P0');
  assert.equal(hw009.ecrStage, 'S2');
  assert.equal(hw009.projectPhase, '设计');
  assert.equal(hw009.resume.firstStepBack, '补齐 85℃ 漏电计算');
  assert.equal(hw009.waitingOn, undefined); // "无" stripped cleanly
  assert.equal(hw009.rawLegacy?.source, '客户评审会');
  assert.equal(hw009.rawLegacy?.escalation, 'PM已同步');

  assert.deepEqual(report.migratedData.dailyPlans['2026-12-18']?.focusIds, [
    'HW-009',
    'ISS-002',
  ]);
  assert.equal(
    report.migratedData.experiences[0].oneLiner,
    '共模电感漏感过大会影响高速 CAN FD 眼图'
  );
  assert.equal(report.migratedData.sceneGuides[0].docs[0].pairedPdfId, 'f_old_pdf_1');
});
