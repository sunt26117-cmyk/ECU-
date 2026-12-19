import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDemoSeedData } from '../data/demoSeed';
import { calculateEcrImpact } from '../engines/ecrEngine';
import {
  clearSampleDataPure,
  computeVModelStageStats,
  countProjectLinkedEntities,
  countSampleRecords,
  cycleVModelState,
  deleteProjectWithStrategyPure,
  getDefaultEcrConfig,
  renameProjectCascadePure,
} from '../engines/workspaceConfigEngine';

describe('workspaceConfigEngine — Project Lifecycle, V-Model 4-State, Dynamic ECR & Sample Cleanup', () => {
  it('cascade-renames a project across all entity collections, vmProjects, ecrChecklistDone, and activeProject', () => {
    const seed = createDemoSeedData();
    seed.ecrChecklistDone['E68_S5_原理图'] = true;
    const beforeCounts = countProjectLinkedEntities(seed, 'E68');
    assert.ok(beforeCounts.workItems > 0);

    const res = renameProjectCascadePure(seed, 'E68', {
      name: 'E68-RevB',
      color: 'purple',
    });
    assert.equal(res.ok, true);
    assert.ok(res.nextData);

    const next = res.nextData;
    assert.equal(next.settings.activeProject, 'E68-RevB');
    assert.equal(countProjectLinkedEntities(next, 'E68').total, 0);
    assert.equal(countProjectLinkedEntities(next, 'E68-RevB').total, beforeCounts.total);
    assert.ok(next.vmProjects['E68-RevB']);
    assert.equal(next.vmProjects['E68'], undefined);
    assert.equal(next.ecrChecklistDone['E68-RevB_S5_原理图'], true);
    assert.equal(next.ecrChecklistDone['E68_S5_原理图'], undefined);

    // Duplicate rename is rejected
    const dup = renameProjectCascadePure(next, 'E68-RevB', { name: 'X6U' });
    assert.equal(dup.ok, false);
  });

  it('safely deletes a project with migrate strategy preserving all records', () => {
    const seed = createDemoSeedData();
    const totalBefore = seed.workItems.length;
    const e68Counts = countProjectLinkedEntities(seed, 'E68');
    const x6uBefore = countProjectLinkedEntities(seed, 'X6U');

    const res = deleteProjectWithStrategyPure(seed, 'E68', {
      mode: 'migrate',
      targetProject: 'X6U',
    });
    assert.equal(res.ok, true);
    assert.ok(res.nextData);

    const next = res.nextData;
    assert.equal(next.projects.length, 1);
    assert.equal(next.settings.activeProject, 'X6U');
    assert.equal(next.workItems.length, totalBefore);
    assert.equal(
      countProjectLinkedEntities(next, 'X6U').total,
      x6uBefore.total + e68Counts.total
    );

    // Guard: cannot delete the last remaining project
    const blocked = deleteProjectWithStrategyPure(next, 'X6U', { mode: 'deleteAll' });
    assert.equal(blocked.ok, false);
  });

  it('safely deletes a project with deleteAll strategy and cleans dangling dailyPlans/blockedBy references', () => {
    const seed = createDemoSeedData();
    const e68WorkItem = seed.workItems.find((w) => w.project === 'E68')!;
    const x6uWorkItem = seed.workItems.find((w) => w.project === 'X6U')!;
    x6uWorkItem.blockedByIds = [e68WorkItem.id];

    const res = deleteProjectWithStrategyPure(seed, 'E68', { mode: 'deleteAll' });
    assert.equal(res.ok, true);
    assert.ok(res.nextData);
    const next = res.nextData;

    assert.equal(countProjectLinkedEntities(next, 'E68').total, 0);
    const updatedX6u = next.workItems.find((w) => w.id === x6uWorkItem.id)!;
    assert.deepEqual(updatedX6u.blockedByIds, []);
    for (const plan of Object.values(next.dailyPlans)) {
      assert.equal(plan.focusIds.includes(e68WorkItem.id), false);
    }
  });

  it('clearSampleDataPure removes seeded demo records while preserving user-created records and projects', () => {
    const seed = createDemoSeedData();
    assert.ok(countSampleRecords(seed) > 0);

    // Add a real user project & task
    seed.projects.push({
      id: 'proj_user_1',
      name: 'BMS-2026',
      phase: '设计',
      goal: '真实客户项目',
      color: 'amber',
      milestones: [],
      updatedAt: new Date().toISOString(),
    });
    seed.workItems.push({
      ...seed.workItems[0],
      id: 'HW-999',
      title: '用户真实创建的任务',
      project: 'BMS-2026',
      isSample: false,
    });

    const { nextData, removedTotal } = clearSampleDataPure(seed);
    assert.ok(removedTotal > 0);
    assert.equal(countSampleRecords(nextData), 0);
    assert.equal(nextData.workItems.length, 1);
    assert.equal(nextData.workItems[0].id, 'HW-999');
    assert.deepEqual(
      nextData.projects.map((p) => p.name),
      ['BMS-2026']
    );
    assert.equal(nextData.settings.activeProject, 'BMS-2026');
  });

  it('cycles V-Model 4-state check items and treats waiver as resolved in completion percentage', () => {
    assert.equal(cycleVModelState('todo'), 'doing');
    assert.equal(cycleVModelState('doing'), 'waiver');
    assert.equal(cycleVModelState('waiver'), 'done');
    assert.equal(cycleVModelState('done'), 'todo');

    const stats = computeVModelStageStats([
      { id: '1', text: 'A', done: true, state: 'done' },
      { id: '2', text: 'B', done: false, state: 'waiver', note: '客户同意 B2 补测' },
      { id: '3', text: 'C', done: false, state: 'doing' },
      { id: '4', text: 'D', done: false, state: 'todo' },
    ]);
    assert.equal(stats.done, 1);
    assert.equal(stats.waiver, 1);
    assert.equal(stats.doing, 1);
    assert.equal(stats.todo, 1);
    assert.equal(stats.resolved, 2);
    assert.equal(stats.percent, 50);
  });

  it('calculateEcrImpact dynamically consumes customized ECR rules without hardcoding', () => {
    const customEcr = getDefaultEcrConfig();
    customEcr.triggers.push({
      code: 'T99',
      name: '自定义芯片替代',
      desc: '国产 MCU 替代评估',
      actions: ['核对引脚兼容与外设驱动差异'],
    });
    customEcr.stages[0].allowedTriggers.push('T99');
    customEcr.docs.push({
      name: '国产化替代评审表',
      owner: '硬件架构',
      m: { T99: 2 },
    });
    customEcr.personnel.push({
      role: '国产化专项组',
      acts: { T99: '组织芯片替代认证测试' },
    });
    if (customEcr.stages[0].allowedDocNames) {
      customEcr.stages[0].allowedDocNames.push('国产化替代评审表');
    }
    if (customEcr.stages[0].allowedRoles) {
      customEcr.stages[0].allowedRoles.push('国产化专项组');
    }

    const impact = calculateEcrImpact('S0', ['T99'], [], { ecr: customEcr });
    assert.ok(impact.mandatoryDocs.some((d) => d.name === '国产化替代评审表'));
    assert.ok(impact.personnel.some((p) => p.role === '国产化专项组'));
    assert.equal(impact.triggerActions[0]?.triggerCode, 'T99');
  });
});
