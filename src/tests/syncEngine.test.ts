import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoSeedData } from '../data/demoSeed';
import {
  buildDrawerEcrKey,
  buildSandboxEcrKey,
  findLinkedWorkItemForDrawerEcr,
  findLinkedWorkItemForSandboxEcr,
  findLinkedWorkItemForVModel,
  reconcileLegacyCompletedLinks,
  syncWorkspaceOnEcrChecklistToggle,
  syncWorkspaceOnVModelItemChange,
  syncWorkspaceOnWorkItemUpdate,
} from '../engines/syncEngine';
import { getVModelItemState } from '../engines/workspaceConfigEngine';
import type { WorkItem } from '../types/schema';

const TODAY = '2026-12-19';
const NOW = '2026-12-19T10:00:00.000Z';

function makeMemo(overrides: Partial<WorkItem>): WorkItem {
  return {
    id: 'MEMO-901',
    kind: 'quickMemo',
    title: '临时事项',
    project: 'E68',
    category: '变更/ECR',
    status: '未开始',
    priority: 'P2',
    risk: 'Medium',
    resume: { stoppedAt: '', ruledOut: '', firstStepBack: '' },
    reminders: [],
    attachments: [],
    logs: [],
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

test('completing/reopening a Project ECR Sandbox task bidirectionally syncs ecrChecklistDone (both explicit sourceLink and legacy title)', () => {
  const ws = createDemoSeedData();
  const keyDoc = buildSandboxEcrKey('E68', 'S6', 'doc', 'BOM');
  const keyLegacy = buildSandboxEcrKey('E68', 'S6', 'doc', '原理图');

  const linkedTask = makeMemo({
    id: 'MEMO-901',
    title: '[ECR S6] 更新 BOM',
    ecrStage: 'S6',
    sourceLink: {
      type: 'ecr_sandbox',
      project: 'E68',
      stageCode: 'S6',
      itemKind: 'doc',
      name: 'BOM',
      checklistKey: keyDoc,
    },
  });

  // Legacy task created before sourceLink existed
  const legacyTask = makeMemo({
    id: 'MEMO-902',
    title: '[ECR S6] 更新 原理图',
    ecrStage: 'S6',
  });

  ws.workItems = [linkedTask, legacyTask, ...ws.workItems];

  assert.equal(
    findLinkedWorkItemForSandboxEcr(ws.workItems, 'E68', 'S6', 'doc', 'BOM')?.id,
    'MEMO-901'
  );
  assert.equal(
    findLinkedWorkItemForSandboxEcr(ws.workItems, 'E68', 'S6', 'doc', '原理图')?.id,
    'MEMO-902'
  );

  // Complete explicit task -> ecrChecklistDone[keyDoc] becomes true
  const completedExplicit: WorkItem = { ...linkedTask, status: '已完成', doneDate: TODAY };
  const r1 = syncWorkspaceOnWorkItemUpdate(ws, linkedTask, completedExplicit, TODAY, NOW);
  assert.equal(r1.nextData.ecrChecklistDone[keyDoc], true);

  // Complete legacy task -> ecrChecklistDone[keyLegacy] becomes true
  const completedLegacy: WorkItem = { ...legacyTask, status: '已完成', doneDate: TODAY };
  const r2 = syncWorkspaceOnWorkItemUpdate(r1.nextData, legacyTask, completedLegacy, TODAY, NOW);
  assert.equal(r2.nextData.ecrChecklistDone[keyLegacy], true);

  // Reverse direction: unchecking BOM in ECR Sandbox automatically reopens MEMO-901
  const r3 = syncWorkspaceOnEcrChecklistToggle(r2.nextData, keyDoc, TODAY, NOW);
  assert.equal(r3.ecrChecklistDone[keyDoc], false);
  const reopened = r3.workItems.find((w) => w.id === 'MEMO-901')!;
  assert.equal(reopened.status, '进行中');

  // Re-checking BOM in ECR Sandbox completes MEMO-901 again
  const r4 = syncWorkspaceOnEcrChecklistToggle(r3, keyDoc, TODAY, NOW);
  assert.equal(r4.ecrChecklistDone[keyDoc], true);
  assert.equal(r4.workItems.find((w) => w.id === 'MEMO-901')?.status, '已完成');
});

test('Drawer ECR panel, child ECR task, derived subtask checklist, and Project ECR sandbox stay 3-way synchronized', () => {
  const ws = createDemoSeedData();
  const drawerKey = buildDrawerEcrKey('S5', 'doc', 'BOM');
  const sandboxKey = buildSandboxEcrKey('E68', 'S5', 'doc', 'BOM');

  const parent: WorkItem = makeMemo({
    id: 'HW-500',
    kind: 'task',
    title: 'E68 器件替代变更',
    project: 'E68',
    ecrStage: 'S5',
    ecrChecked: {},
    checklist: [{ id: 'chk_1', text: '[ECR必更] 更新 BOM（硬件）', done: false }],
  });

  const child: WorkItem = makeMemo({
    id: 'MEMO-501',
    title: '[ECR] 更新 BOM（E68 器件替代变更）',
    project: 'E68',
    ecrStage: 'S5',
    parentId: 'HW-500',
    sourceLink: {
      type: 'ecr_drawer',
      parentItemId: 'HW-500',
      stageCode: 'S5',
      itemKind: 'doc',
      name: 'BOM',
      ecrKey: drawerKey,
    },
  });

  ws.workItems = [parent, child, ...ws.workItems];

  assert.equal(
    findLinkedWorkItemForDrawerEcr(ws.workItems, 'HW-500', 'S5', 'doc', 'BOM')?.id,
    'MEMO-501'
  );

  // 1) Completing child -> syncs parent.ecrChecked, parent.checklist, AND project ecrChecklistDone
  const childDone: WorkItem = { ...child, status: '已完成', doneDate: TODAY };
  const r1 = syncWorkspaceOnWorkItemUpdate(ws, child, childDone, TODAY, NOW);
  const p1 = r1.nextData.workItems.find((w) => w.id === 'HW-500')!;
  assert.equal(p1.ecrChecked?.[drawerKey], true);
  assert.equal(p1.checklist?.[0].done, true);
  assert.equal(r1.nextData.ecrChecklistDone[sandboxKey], true);

  // 2) Unchecking derived checklist item on parent -> unchecks parent.ecrChecked, reopens child, unchecks sandbox
  const pUncheckedList: WorkItem = {
    ...p1,
    checklist: [{ id: 'chk_1', text: '[ECR必更] 更新 BOM（硬件）', done: false }],
  };
  const r2 = syncWorkspaceOnWorkItemUpdate(r1.nextData, p1, pUncheckedList, TODAY, NOW);
  const p2 = r2.nextData.workItems.find((w) => w.id === 'HW-500')!;
  const c2 = r2.nextData.workItems.find((w) => w.id === 'MEMO-501')!;
  assert.equal(p2.ecrChecked?.[drawerKey], false);
  assert.equal(c2.status, '进行中');
  assert.equal(r2.nextData.ecrChecklistDone[sandboxKey], false);

  // 3) Checking parent.ecrChecked[drawerKey] -> re-checks checklist, re-completes child, re-checks sandbox
  const pRecheckedEcr: WorkItem = {
    ...p2,
    ecrChecked: { ...p2.ecrChecked, [drawerKey]: true },
  };
  const r3 = syncWorkspaceOnWorkItemUpdate(r2.nextData, p2, pRecheckedEcr, TODAY, NOW);
  const p3 = r3.nextData.workItems.find((w) => w.id === 'HW-500')!;
  const c3 = r3.nextData.workItems.find((w) => w.id === 'MEMO-501')!;
  assert.equal(p3.checklist?.[0].done, true);
  assert.equal(c3.status, '已完成');
  assert.equal(r3.nextData.ecrChecklistDone[sandboxKey], true);
});

test('V-Model gate check item and linked WorkItem synchronize bidirectionally', () => {
  const ws = createDemoSeedData();
  const stageId = 'req';
  const checkItem = ws.vmProjects['E68'][stageId][0];
  checkItem.state = 'doing';
  checkItem.done = false;

  const vmTask = makeMemo({
    id: 'HW-701',
    kind: 'task',
    title: `[需求] ${checkItem.text}`,
    project: 'E68',
    status: '进行中',
    sourceLink: {
      type: 'vmodel',
      project: 'E68',
      stageId,
      checkItemId: checkItem.id,
    },
  });
  ws.workItems = [vmTask, ...ws.workItems];

  assert.equal(
    findLinkedWorkItemForVModel(ws.workItems, 'E68', stageId, checkItem.id)?.id,
    'HW-701'
  );

  // Completing linked task -> marks V-Model check item done
  const vmTaskDone: WorkItem = { ...vmTask, status: '已完成', doneDate: TODAY };
  const r1 = syncWorkspaceOnWorkItemUpdate(ws, vmTask, vmTaskDone, TODAY, NOW);
  const updatedChk1 = r1.nextData.vmProjects['E68'][stageId].find((c) => c.id === checkItem.id)!;
  assert.equal(getVModelItemState(updatedChk1), 'done');
  assert.equal(updatedChk1.done, true);

  // Reverting V-Model check item to 'todo' -> reopens linked task to '未开始'
  const r2 = syncWorkspaceOnVModelItemChange(
    r1.nextData,
    'E68',
    stageId,
    checkItem.id,
    'todo',
    TODAY,
    NOW
  );
  assert.equal(r2.workItems.find((w) => w.id === 'HW-701')?.status, '未开始');

  // Marking V-Model check item 'done' -> completes linked task
  const r3 = syncWorkspaceOnVModelItemChange(
    r2,
    'E68',
    stageId,
    checkItem.id,
    'done',
    TODAY,
    NOW
  );
  assert.equal(r3.workItems.find((w) => w.id === 'HW-701')?.status, '已完成');
});

test('completing a WorkItem fulfills commitment, unblocks downstream blocked items, and legacy reconciliation syncs already-completed ECR tasks', () => {
  const ws = createDemoSeedData();
  const blocker = makeMemo({
    id: 'HW-801',
    kind: 'task',
    title: '前置任务 A',
    status: '进行中',
    commitment: {
      owner: 'mine',
      counterparty: 'PM',
      promisedDate: TODAY,
      fulfilled: false,
    },
  });
  const downstream = makeMemo({
    id: 'HW-802',
    kind: 'task',
    title: '下游受阻任务 B',
    status: '已阻塞',
    blockedByIds: ['HW-801'],
  });
  const alreadyDoneLegacyEcr = makeMemo({
    id: 'MEMO-803',
    title: '[ECR S6] 更新 BOM',
    project: 'E68',
    ecrStage: 'S6',
    status: '已完成',
    doneDate: TODAY,
  });

  ws.workItems = [blocker, downstream, alreadyDoneLegacyEcr, ...ws.workItems];

  const blockerDone: WorkItem = { ...blocker, status: '已完成', doneDate: TODAY };
  const r1 = syncWorkspaceOnWorkItemUpdate(ws, blocker, blockerDone, TODAY, NOW);
  assert.equal(r1.nextData.workItems.find((w) => w.id === 'HW-801')?.commitment?.fulfilled, true);
  assert.equal(r1.nextData.workItems.find((w) => w.id === 'HW-802')?.status, '进行中');
  assert.deepEqual(r1.unblockedTitles, ['下游受阻任务 B']);

  // Legacy reconciliation marks unset ECR checklist key as done for already-completed task
  const reconciled = reconcileLegacyCompletedLinks(r1.nextData);
  const key = buildSandboxEcrKey('E68', 'S6', 'doc', 'BOM');
  assert.equal(reconciled.ecrChecklistDone[key], true);

  // Explicit false (user manually unchecked) must NOT be overwritten by reconciliation
  const manuallyUnchecked = {
    ...reconciled,
    ecrChecklistDone: { ...reconciled.ecrChecklistDone, [key]: false },
  };
  const afterSecondReconcile = reconcileLegacyCompletedLinks(manuallyUnchecked);
  assert.equal(afterSecondReconcile.ecrChecklistDone[key], false);
});
