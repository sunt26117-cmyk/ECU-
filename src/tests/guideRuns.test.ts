import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDemoSeedData } from '../data/demoSeed';
import {
  clearSampleDataPure,
  countProjectLinkedEntities,
  deleteProjectWithStrategyPure,
  renameProjectCascadePure,
  sanitizeGuideRuns,
} from '../engines/workspaceConfigEngine';
import type { GuideRun, WorkspaceData } from '../types/schema';

function workspaceWithRuns() {
  const data = createDemoSeedData();
  const source = data.projects.find((project) => project.name === 'E68')!;
  const destination = data.projects.find((project) => project.name === 'X6U')!;
  const guide = data.sceneGuides[0];
  const startedAt = '2026-01-01T12:00:00.000Z';
  const sourceRun: GuideRun = {
    id: 'run-source',
    projectId: source.id,
    guideId: guide.id,
    snapshot: structuredClone(guide),
    steps: guide.steps.map((text, index) => ({ id: `step-${index}`, text, done: index === 0 })),
    activeIndex: 1,
    startedAt,
    updatedAt: startedAt,
  };
  const destinationRun: GuideRun = { ...sourceRun, id: 'run-destination', projectId: destination.id };
  data.guideRuns = [sourceRun, destinationRun];
  return { data, source, destination, sourceRun, destinationRun };
}

describe('guide runs in the project lifecycle', () => {
  it('keeps run snapshots and progress associated after a project rename', () => {
    const { data, source, sourceRun, destinationRun } = workspaceWithRuns();
    const renamed = renameProjectCascadePure(data, source.name, { name: 'E68-RevB' }).nextData;
    assert.ok(renamed);
    assert.deepEqual(renamed.guideRuns, [sourceRun, destinationRun]);
    assert.equal(countProjectLinkedEntities(renamed, 'E68-RevB').guideRuns, 1);
    assert.equal(countProjectLinkedEntities(renamed, source.name).guideRuns, 0);
  });

  it('reassigns guide runs alongside other records during project migration', () => {
    const { data, source, destination, sourceRun, destinationRun } = workspaceWithRuns();
    const migrated = deleteProjectWithStrategyPure(data, source.name, {
      mode: 'migrate',
      targetProject: destination.name,
    }).nextData;
    assert.ok(migrated);
    assert.deepEqual(migrated.guideRuns, [{ ...sourceRun, projectId: destination.id }, destinationRun]);
    assert.equal(migrated.guideRuns?.[1], destinationRun);
    assert.equal(sourceRun.projectId, source.id);
    assert.equal(countProjectLinkedEntities(migrated, destination.name).guideRuns, 2);
  });

  it('deletes guide runs only for the removed project', () => {
    const { data, source, destinationRun } = workspaceWithRuns();
    const deleted = deleteProjectWithStrategyPure(data, source.name, { mode: 'deleteAll' }).nextData;
    assert.ok(deleted);
    assert.deepEqual(deleted.guideRuns, [destinationRun]);
    assert.equal(deleted.sceneGuides, data.sceneGuides);
  });

  it('keeps a sample project with guide runs when clearing demo records', () => {
    const { data, source, sourceRun } = workspaceWithRuns();
    data.guideRuns = [sourceRun];
    const { nextData } = clearSampleDataPure(data);
    assert.deepEqual(nextData.projects.map((project) => project.id), [source.id]);
    assert.deepEqual(nextData.guideRuns, [sourceRun]);
    assert.equal(nextData.workItems.length, 0);
  });
});

describe('guide run compatibility with saved workspaces', () => {
  it('accepts workspaces without guide runs', () => {
    const data = createDemoSeedData();
    delete data.guideRuns;
    assert.equal(sanitizeGuideRuns(data), data);
    assert.equal(countProjectLinkedEntities(data, data.projects[0].name).guideRuns, 0);
  });

  it('preserves valid saved runs after their original guide is removed', () => {
    const { data } = workspaceWithRuns();
    const loaded = JSON.parse(JSON.stringify({ ...data, sceneGuides: [] })) as WorkspaceData;
    assert.equal(sanitizeGuideRuns(loaded), loaded);
    assert.deepEqual(loaded.guideRuns, data.guideRuns);
  });

  it('filters malformed, orphaned, and duplicate runs without changing the rest of the workspace', () => {
    const { data, sourceRun, destinationRun } = workspaceWithRuns();
    const loaded = {
      ...data,
      guideRuns: [
        sourceRun,
        null,
        { ...sourceRun, id: 'run-orphan', projectId: 'deleted-project' },
        { ...sourceRun, id: 'run-malformed', steps: null },
        { ...sourceRun, projectId: destinationRun.projectId },
        destinationRun,
      ],
    } as WorkspaceData;
    assert.deepEqual(sanitizeGuideRuns(loaded), data);
    assert.equal(sanitizeGuideRuns(loaded).workItems, data.workItems);
    assert.equal(sanitizeGuideRuns({ ...data, guideRuns: null } as unknown as WorkspaceData).guideRuns, undefined);
  });
});
