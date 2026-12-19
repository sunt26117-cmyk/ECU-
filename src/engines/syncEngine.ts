import type {
  EcrStageCode,
  VModelCheckItem,
  VModelCheckState,
  WorkItem,
  WorkItemSourceLink,
  WorkspaceData,
} from '../types/schema';
import { canTransitionWorkItemStatus } from './recurrenceEngine';
import { getVModelItemState } from './workspaceConfigEngine';

export type EcrItemKind = 'doc' | 'eval' | 'action' | 'role';

export function isWorkItemDoneStatus(status: WorkItem['status']): boolean {
  return status === '已完成' || status === '已关闭';
}

export function buildSandboxEcrKey(
  project: string,
  stageCode: EcrStageCode,
  itemKind: 'doc' | 'eval' | 'action',
  name: string
): string {
  if (itemKind === 'doc') return `${project}_${stageCode}_${name}`;
  if (itemKind === 'eval') return `${project}_${stageCode}_eval_${name}`;
  return `${project}_${stageCode}_act_${name}`;
}

export function buildDrawerEcrKey(
  stageCode: EcrStageCode,
  itemKind: EcrItemKind,
  name: string
): string {
  const token = itemKind === 'action' ? 'act' : itemKind;
  return `${stageCode}_${token}_${name}`;
}

export interface ParsedSandboxKey {
  project: string;
  stageCode: EcrStageCode;
  itemKind: 'doc' | 'eval' | 'action';
  name: string;
}

export function parseSandboxEcrKey(
  key: string,
  knownProjects: string[] = []
): ParsedSandboxKey | null {
  // Prefer matching known project names first (supports project names containing "_")
  const sortedProjects = [...knownProjects].sort((a, b) => b.length - a.length);
  let project = '';
  let rest = '';

  for (const p of sortedProjects) {
    if (key.startsWith(`${p}_`)) {
      project = p;
      rest = key.slice(p.length + 1);
      break;
    }
  }

  if (!project) {
    const firstSep = key.indexOf('_');
    if (firstSep <= 0) return null;
    project = key.slice(0, firstSep);
    rest = key.slice(firstSep + 1);
  }

  const secondSep = rest.indexOf('_');
  if (secondSep <= 0) return null;
  const stageCode = rest.slice(0, secondSep) as EcrStageCode;
  const tail = rest.slice(secondSep + 1);
  if (!tail) return null;

  if (tail.startsWith('act_')) {
    return { project, stageCode, itemKind: 'action', name: tail.slice(4) };
  }
  if (tail.startsWith('eval_')) {
    return { project, stageCode, itemKind: 'eval', name: tail.slice(5) };
  }
  return { project, stageCode, itemKind: 'doc', name: tail };
}

export interface ParsedDrawerEcrKey {
  stageCode: EcrStageCode;
  itemKind: EcrItemKind;
  name: string;
}

export function parseDrawerEcrKey(key: string): ParsedDrawerEcrKey | null {
  const match = key.match(/^([^_]+)_(doc|eval|act|role)_(.+)$/);
  if (!match) return null;
  const [, stageCode, kindToken, name] = match;
  const itemKind: EcrItemKind =
    kindToken === 'act' ? 'action' : (kindToken as EcrItemKind);
  return {
    stageCode: stageCode as EcrStageCode,
    itemKind,
    name,
  };
}

export function parseDerivedEcrChecklistText(
  text: string,
  fallbackStage?: EcrStageCode
): { stageCode: EcrStageCode; itemKind: 'doc' | 'action'; name: string } | null {
  const trimmed = text.trim();
  const docMatch = trimmed.match(/^\[ECR必更\]\s*更新\s+(.+?)(?:（[^）]*）)?$/);
  if (docMatch && fallbackStage) {
    return {
      stageCode: fallbackStage,
      itemKind: 'doc',
      name: docMatch[1].trim(),
    };
  }
  const actMatch = trimmed.match(/^\[([^\]\s]+)强制\]\s*(.+)$/);
  if (actMatch) {
    return {
      stageCode: actMatch[1].trim() as EcrStageCode,
      itemKind: 'action',
      name: actMatch[2].trim(),
    };
  }
  return null;
}

export interface ResolvedWorkItemLinks {
  sandboxKeys: string[];
  drawerLink?: {
    parentItemId: string;
    stageCode: EcrStageCode;
    itemKind: EcrItemKind;
    name: string;
    ecrKey: string;
  };
  vmodelLink?: {
    project: string;
    stageId: string;
    checkItemId: string;
  };
}

/**
 * Resolves explicit `sourceLink` AND legacy title/parent patterns for WorkItems
 * created before `sourceLink` existed, so already-converted tasks also sync.
 */
export function resolveWorkItemLinks(
  item: WorkItem,
  allWorkItems: WorkItem[] = []
): ResolvedWorkItemLinks {
  const sandboxKeys = new Set<string>();
  let drawerLink: ResolvedWorkItemLinks['drawerLink'];
  let vmodelLink: ResolvedWorkItemLinks['vmodelLink'];

  const link: WorkItemSourceLink | undefined = item.sourceLink;

  if (link?.type === 'ecr_sandbox') {
    sandboxKeys.add(link.checklistKey);
    sandboxKeys.add(
      buildSandboxEcrKey(link.project, link.stageCode, link.itemKind, link.name)
    );
  } else if (link?.type === 'ecr_drawer') {
    drawerLink = {
      parentItemId: link.parentItemId,
      stageCode: link.stageCode,
      itemKind: link.itemKind,
      name: link.name,
      ecrKey: link.ecrKey,
    };
    if (link.itemKind === 'doc' || link.itemKind === 'eval' || link.itemKind === 'action') {
      sandboxKeys.add(
        buildSandboxEcrKey(item.project, link.stageCode, link.itemKind, link.name)
      );
    }
  } else if (link?.type === 'vmodel') {
    vmodelLink = {
      project: link.project,
      stageId: link.stageId,
      checkItemId: link.checkItemId,
    };
  }

  // Legacy pattern fallback for Project ECR Sandbox tasks: `[ECR S5] 更新 BOM` or `[ECR S5] <action>`
  const sandboxTitleMatch = item.title.match(/^\[ECR\s+([^\]]+)\]\s*(.+)$/);
  if (sandboxTitleMatch) {
    const stageCode = (sandboxTitleMatch[1].trim() || item.ecrStage || '') as EcrStageCode;
    const rawBody = sandboxTitleMatch[2].trim();
    if (stageCode && rawBody) {
      if (rawBody.startsWith('更新 ')) {
        const docName = rawBody.slice(3).trim();
        if (docName) {
          sandboxKeys.add(buildSandboxEcrKey(item.project, stageCode, 'doc', docName));
        }
      } else if (rawBody.startsWith('评估 ')) {
        const evalName = rawBody.slice(3).trim();
        if (evalName) {
          sandboxKeys.add(buildSandboxEcrKey(item.project, stageCode, 'eval', evalName));
        }
      } else {
        sandboxKeys.add(buildSandboxEcrKey(item.project, stageCode, 'action', rawBody));
      }
    }
  }

  // Legacy pattern fallback for Drawer ECR child tasks: `[ECR] 更新 BOM（父任务标题）` or `[ECR] <action>（...）`
  const drawerTitleMatch = item.title.match(/^\[ECR\]\s*(.+?)（[^）]*）$/);
  if (!drawerLink && drawerTitleMatch && item.parentId) {
    const parent = allWorkItems.find((w) => w.id === item.parentId);
    const stageCode = (item.ecrStage ?? parent?.ecrStage ?? '') as EcrStageCode;
    const rawBody = drawerTitleMatch[1].trim();
    if (stageCode && rawBody) {
      if (rawBody.startsWith('更新 ')) {
        const docName = rawBody.slice(3).trim();
        drawerLink = {
          parentItemId: item.parentId,
          stageCode,
          itemKind: 'doc',
          name: docName,
          ecrKey: buildDrawerEcrKey(stageCode, 'doc', docName),
        };
        sandboxKeys.add(buildSandboxEcrKey(item.project, stageCode, 'doc', docName));
      } else if (rawBody.startsWith('评估 ')) {
        const evalName = rawBody.slice(3).trim();
        drawerLink = {
          parentItemId: item.parentId,
          stageCode,
          itemKind: 'eval',
          name: evalName,
          ecrKey: buildDrawerEcrKey(stageCode, 'eval', evalName),
        };
        sandboxKeys.add(buildSandboxEcrKey(item.project, stageCode, 'eval', evalName));
      } else if (rawBody.startsWith('协同通知 ')) {
        const roleName = rawBody.slice(5).trim();
        drawerLink = {
          parentItemId: item.parentId,
          stageCode,
          itemKind: 'role',
          name: roleName,
          ecrKey: buildDrawerEcrKey(stageCode, 'role', roleName),
        };
      } else {
        drawerLink = {
          parentItemId: item.parentId,
          stageCode,
          itemKind: 'action',
          name: rawBody,
          ecrKey: buildDrawerEcrKey(stageCode, 'action', rawBody),
        };
        sandboxKeys.add(buildSandboxEcrKey(item.project, stageCode, 'action', rawBody));
      }
    }
  }

  return {
    sandboxKeys: Array.from(sandboxKeys),
    drawerLink,
    vmodelLink,
  };
}

export function findLinkedWorkItemForSandboxEcr(
  workItems: WorkItem[],
  project: string,
  stageCode: EcrStageCode,
  itemKind: 'doc' | 'eval' | 'action',
  name: string
): WorkItem | undefined {
  const targetKey = buildSandboxEcrKey(project, stageCode, itemKind, name);
  return workItems.find((w) => {
    if (w.archived || w.project !== project) return false;
    const links = resolveWorkItemLinks(w, workItems);
    return links.sandboxKeys.includes(targetKey);
  });
}

export function findLinkedWorkItemForDrawerEcr(
  workItems: WorkItem[],
  parentItemId: string,
  stageCode: EcrStageCode,
  itemKind: EcrItemKind,
  name: string
): WorkItem | undefined {
  const targetKey = buildDrawerEcrKey(stageCode, itemKind, name);
  return workItems.find((w) => {
    if (w.archived) return false;
    const links = resolveWorkItemLinks(w, workItems);
    return (
      links.drawerLink?.parentItemId === parentItemId &&
      links.drawerLink.ecrKey === targetKey
    );
  });
}

export function findLinkedWorkItemForVModel(
  workItems: WorkItem[],
  project: string,
  stageId: string,
  checkItemId: string
): WorkItem | undefined {
  return workItems.find(
    (w) =>
      !w.archived &&
      w.sourceLink?.type === 'vmodel' &&
      w.sourceLink.project === project &&
      w.sourceLink.stageId === stageId &&
      w.sourceLink.checkItemId === checkItemId
  );
}

function applyDoneToWorkItemIfAllowed(
  item: WorkItem,
  nextDone: boolean,
  todayStr: string,
  nowIso: string
): WorkItem {
  const currentlyDone = isWorkItemDoneStatus(item.status);
  if (currentlyDone === nextDone) return item;

  if (nextDone) {
    const targetStatus: WorkItem['status'] = item.kind === 'issue' ? '已关闭' : '已完成';
    const gate = canTransitionWorkItemStatus(item, targetStatus);
    if (!gate.allowed) return item;
    return {
      ...item,
      prevStatus: item.status,
      status: targetStatus,
      doneDate: item.doneDate ?? todayStr,
      commitment: item.commitment
        ? { ...item.commitment, fulfilled: true }
        : item.commitment,
      updatedAt: nowIso,
    };
  }

  const restoredStatus: WorkItem['status'] =
    item.prevStatus && !isWorkItemDoneStatus(item.prevStatus)
      ? item.prevStatus
      : '进行中';
  return {
    ...item,
    status: restoredStatus,
    prevStatus: undefined,
    doneDate: undefined,
    commitment: item.commitment
      ? { ...item.commitment, fulfilled: false }
      : item.commitment,
    updatedAt: nowIso,
  };
}

function syncDerivedChecklistOnItem(
  item: WorkItem,
  stageCode: EcrStageCode,
  itemKind: EcrItemKind,
  name: string,
  done: boolean
): WorkItem {
  if (!item.checklist || item.checklist.length === 0) return item;
  if (itemKind !== 'doc' && itemKind !== 'action') return item;

  let changed = false;
  const nextChecklist = item.checklist.map((c) => {
    const parsed = parseDerivedEcrChecklistText(c.text, item.ecrStage ?? stageCode);
    if (
      parsed &&
      parsed.itemKind === itemKind &&
      parsed.name === name &&
      (itemKind === 'doc' || parsed.stageCode === stageCode) &&
      c.done !== done
    ) {
      changed = true;
      return { ...c, done };
    }
    return c;
  });

  return changed ? { ...item, checklist: nextChecklist } : item;
}

export interface WorkItemSyncResult {
  nextData: WorkspaceData;
  syncedSummary: string[];
  unblockedTitles: string[];
}

/**
 * Automatically synchronizes ALL related panels & records when a WorkItem changes:
 * 1. Self commitment.fulfilled <-> completion status
 * 2. Project ECR Sandbox `ecrChecklistDone` <-> linked ECR task completion
 * 3. Drawer ECR `parent.ecrChecked` + `parent.checklist` <-> child ECR task completion
 * 4. Parent `item.ecrChecked` <-> `item.checklist` <-> child ECR tasks <-> `ecrChecklistDone`
 * 5. V-Model gate `vmProjects` item state <-> linked V-Model task status
 * 6. Downstream `blockedByIds` auto-unblock (`已阻塞` -> `进行中`) when all blockers finish
 */
export function syncWorkspaceOnWorkItemUpdate(
  prev: WorkspaceData,
  prevItem: WorkItem,
  updatedItem: WorkItem,
  todayStr: string,
  nowIso: string
): WorkItemSyncResult {
  const syncedSummary: string[] = [];
  const unblockedTitles: string[] = [];

  const wasDone = isWorkItemDoneStatus(prevItem.status);
  const nowDone = isWorkItemDoneStatus(updatedItem.status);
  const doneChanged = wasDone !== nowDone;
  const statusChanged = prevItem.status !== updatedItem.status;

  // 1. Auto-sync commitment.fulfilled on the item itself when completion toggles
  let selfItem = updatedItem;
  if (doneChanged && selfItem.commitment) {
    if (Boolean(selfItem.commitment.fulfilled) !== nowDone) {
      selfItem = {
        ...selfItem,
        commitment: { ...selfItem.commitment, fulfilled: nowDone },
      };
    }
  }

  let nextWorkItems = prev.workItems.map((w) => (w.id === selfItem.id ? selfItem : w));
  let nextEcrChecklistDone = prev.ecrChecklistDone;
  let nextVmProjects = prev.vmProjects;

  const links = resolveWorkItemLinks(selfItem, nextWorkItems);

  // 2. Sync Project ECR Sandbox `ecrChecklistDone` when completion changes
  if (doneChanged && links.sandboxKeys.length > 0) {
    let changed = false;
    const draft = { ...nextEcrChecklistDone };
    for (const key of links.sandboxKeys) {
      if (Boolean(draft[key]) !== nowDone) {
        draft[key] = nowDone;
        changed = true;
      }
    }
    if (changed) {
      nextEcrChecklistDone = draft;
      syncedSummary.push(nowDone ? 'ECR 交付物/动作清单已同步完成' : 'ECR 交付物/动作清单已同步取消勾选');
    }
  }

  // 3. Sync parent WorkItem's `ecrChecked` + derived `checklist` when a child ECR task finishes/reopens
  if (doneChanged && links.drawerLink) {
    const dl = links.drawerLink;
    let parentSynced = false;
    nextWorkItems = nextWorkItems.map((w) => {
      if (w.id !== dl.parentItemId) return w;
      const curChecked = w.ecrChecked ?? {};
      let nextParent = w;
      if (Boolean(curChecked[dl.ecrKey]) !== nowDone) {
        nextParent = {
          ...nextParent,
          ecrChecked: { ...curChecked, [dl.ecrKey]: nowDone },
          updatedAt: nowIso,
        };
        parentSynced = true;
      }
      const withChecklist = syncDerivedChecklistOnItem(
        nextParent,
        dl.stageCode,
        dl.itemKind,
        dl.name,
        nowDone
      );
      if (withChecklist !== nextParent) {
        nextParent = { ...withChecklist, updatedAt: nowIso };
        parentSynced = true;
      }
      return nextParent;
    });
    if (parentSynced) {
      syncedSummary.push('父事项 ECR 清单已同步');
    }
  }

  // Also sync any parent item in same project+stage if a Sandbox ECR task changed
  if (doneChanged && links.sandboxKeys.length > 0 && !links.drawerLink) {
    const knownProjects = prev.projects.map((p) => p.name);
    const parsedList = links.sandboxKeys
      .map((k) => parseSandboxEcrKey(k, knownProjects))
      .filter((p): p is ParsedSandboxKey => Boolean(p));

    if (parsedList.length > 0) {
      nextWorkItems = nextWorkItems.map((w) => {
        if (w.id === selfItem.id || w.project !== selfItem.project) return w;
        let nextParent = w;
        for (const p of parsedList) {
          if (w.ecrStage !== p.stageCode) continue;
          const dKey = buildDrawerEcrKey(p.stageCode, p.itemKind, p.name);
          const curChecked = nextParent.ecrChecked ?? {};
          if (Boolean(curChecked[dKey]) !== nowDone) {
            nextParent = {
              ...nextParent,
              ecrChecked: { ...curChecked, [dKey]: nowDone },
              updatedAt: nowIso,
            };
          }
          nextParent = syncDerivedChecklistOnItem(
            nextParent,
            p.stageCode,
            p.itemKind,
            p.name,
            nowDone
          );
        }
        return nextParent;
      });
    }
  }

  // 4. Bidirectional sync when `item.ecrChecked` OR `item.checklist` was toggled on this item
  const prevEcrChecked = prevItem.ecrChecked ?? {};
  const nextEcrChecked = selfItem.ecrChecked ?? {};
  const changedEcrKeys: Array<{ key: string; done: boolean }> = [];
  const allEcrKeys = new Set([
    ...Object.keys(prevEcrChecked),
    ...Object.keys(nextEcrChecked),
  ]);
  for (const k of allEcrKeys) {
    if (Boolean(prevEcrChecked[k]) !== Boolean(nextEcrChecked[k])) {
      changedEcrKeys.push({ key: k, done: Boolean(nextEcrChecked[k]) });
    }
  }

  if (changedEcrKeys.length > 0) {
    const sandboxDraft = { ...nextEcrChecklistDone };
    let sandboxChanged = false;

    for (const { key, done } of changedEcrKeys) {
      const parsed = parseDrawerEcrKey(key);
      if (!parsed) continue;

      // Sync derived checklist on selfItem
      selfItem = syncDerivedChecklistOnItem(
        selfItem,
        parsed.stageCode,
        parsed.itemKind,
        parsed.name,
        done
      );

      // Sync project ECR sandbox key for doc/eval/action
      if (
        parsed.itemKind === 'doc' ||
        parsed.itemKind === 'eval' ||
        parsed.itemKind === 'action'
      ) {
        const sKey = buildSandboxEcrKey(
          selfItem.project,
          parsed.stageCode,
          parsed.itemKind,
          parsed.name
        );
        if (Boolean(sandboxDraft[sKey]) !== done) {
          sandboxDraft[sKey] = done;
          sandboxChanged = true;
        }
      }

      // Sync linked child WorkItem(s)
      nextWorkItems = nextWorkItems.map((w) => {
        if (w.id === selfItem.id) return selfItem;
        const wLinks = resolveWorkItemLinks(w, nextWorkItems);
        const matchesDrawer =
          wLinks.drawerLink?.parentItemId === selfItem.id &&
          wLinks.drawerLink.ecrKey === key;
        const matchesSandbox =
          (parsed.itemKind === 'doc' ||
            parsed.itemKind === 'eval' ||
            parsed.itemKind === 'action') &&
          wLinks.sandboxKeys.includes(
            buildSandboxEcrKey(
              selfItem.project,
              parsed.stageCode,
              parsed.itemKind,
              parsed.name
            )
          );
        if (!matchesDrawer && !matchesSandbox) return w;
        return applyDoneToWorkItemIfAllowed(w, done, todayStr, nowIso);
      });
    }

    nextWorkItems = nextWorkItems.map((w) => (w.id === selfItem.id ? selfItem : w));
    if (sandboxChanged) nextEcrChecklistDone = sandboxDraft;
  }

  // 4B. When derived `[ECR必更]` / `[S*强制]` checklist item was toggled on selfItem
  const prevChecklist = prevItem.checklist ?? [];
  const nextChecklist = selfItem.checklist ?? [];
  if (prevChecklist !== nextChecklist && changedEcrKeys.length === 0) {
    const prevMap = new Map(prevChecklist.map((c) => [c.id, c.done]));
    const toggledDerived: Array<{
      stageCode: EcrStageCode;
      itemKind: 'doc' | 'action';
      name: string;
      done: boolean;
    }> = [];

    for (const c of nextChecklist) {
      if (prevMap.has(c.id) && prevMap.get(c.id) !== c.done) {
        const parsed = parseDerivedEcrChecklistText(c.text, selfItem.ecrStage);
        if (parsed) {
          toggledDerived.push({ ...parsed, done: c.done });
        }
      }
    }

    if (toggledDerived.length > 0) {
      const ecrCheckedDraft = { ...(selfItem.ecrChecked ?? {}) };
      const sandboxDraft = { ...nextEcrChecklistDone };
      let sandboxChanged = false;

      for (const td of toggledDerived) {
        const dKey = buildDrawerEcrKey(td.stageCode, td.itemKind, td.name);
        ecrCheckedDraft[dKey] = td.done;

        const sKey = buildSandboxEcrKey(
          selfItem.project,
          td.stageCode,
          td.itemKind,
          td.name
        );
        if (Boolean(sandboxDraft[sKey]) !== td.done) {
          sandboxDraft[sKey] = td.done;
          sandboxChanged = true;
        }

        nextWorkItems = nextWorkItems.map((w) => {
          if (w.id === selfItem.id) return w;
          const wLinks = resolveWorkItemLinks(w, nextWorkItems);
          const matchesDrawer =
            wLinks.drawerLink?.parentItemId === selfItem.id &&
            wLinks.drawerLink.ecrKey === dKey;
          const matchesSandbox = wLinks.sandboxKeys.includes(sKey);
          if (!matchesDrawer && !matchesSandbox) return w;
          return applyDoneToWorkItemIfAllowed(w, td.done, todayStr, nowIso);
        });
      }

      selfItem = { ...selfItem, ecrChecked: ecrCheckedDraft };
      nextWorkItems = nextWorkItems.map((w) => (w.id === selfItem.id ? selfItem : w));
      if (sandboxChanged) nextEcrChecklistDone = sandboxDraft;
    }
  }

  // 5. Sync V-Model gate check item when linked V-Model WorkItem status changes
  if (statusChanged && links.vmodelLink) {
    const { project, stageId, checkItemId } = links.vmodelLink;
    const projMap = nextVmProjects[project];
    const stageList = projMap?.[stageId];
    if (stageList) {
      let vmChanged = false;
      const nextStageList: VModelCheckItem[] = stageList.map((chk) => {
        if (chk.id !== checkItemId) return chk;
        const curState = getVModelItemState(chk);
        let nextState: VModelCheckState = curState;
        if (nowDone) {
          nextState = 'done';
        } else if (wasDone && !nowDone) {
          if (curState === 'done') {
            nextState = selfItem.status === '未开始' ? 'todo' : 'doing';
          }
        } else if (
          (selfItem.status === '进行中' || selfItem.status === '等待外部') &&
          curState === 'todo'
        ) {
          nextState = 'doing';
        }
        if (nextState !== curState) {
          vmChanged = true;
          return { ...chk, state: nextState, done: nextState === 'done' };
        }
        return chk;
      });
      if (vmChanged) {
        nextVmProjects = {
          ...nextVmProjects,
          [project]: {
            ...projMap,
            [stageId]: nextStageList,
          },
        };
        syncedSummary.push(nowDone ? 'V 模型门禁项已同步完成' : 'V 模型门禁状态已同步');
      }
    }
  }

  // 6. Auto-unblock downstream WorkItems whose blockers are now ALL completed
  if (!wasDone && nowDone) {
    const doneIds = new Set(
      nextWorkItems.filter((w) => isWorkItemDoneStatus(w.status)).map((w) => w.id)
    );
    nextWorkItems = nextWorkItems.map((w) => {
      if (
        w.id === selfItem.id ||
        w.status !== '已阻塞' ||
        !w.blockedByIds ||
        !w.blockedByIds.includes(selfItem.id)
      ) {
        return w;
      }
      const allBlockersDone = w.blockedByIds.every((bid) => doneIds.has(bid));
      if (!allBlockersDone) return w;
      unblockedTitles.push(w.title);
      return {
        ...w,
        status: '进行中',
        updatedAt: nowIso,
      };
    });
  }

  return {
    nextData: {
      ...prev,
      workItems: nextWorkItems,
      ecrChecklistDone: nextEcrChecklistDone,
      vmProjects: nextVmProjects,
    },
    syncedSummary,
    unblockedTitles,
  };
}

/**
 * Synchronizes linked WorkItems (and parent Drawer ECR state) when a user toggles
 * a checkbox directly in `EcrSandboxPanel`.
 */
export function syncWorkspaceOnEcrChecklistToggle(
  prev: WorkspaceData,
  key: string,
  todayStr: string,
  nowIso: string
): WorkspaceData {
  const nextChecked = !prev.ecrChecklistDone[key];
  const nextEcrChecklistDone = {
    ...prev.ecrChecklistDone,
    [key]: nextChecked,
  };

  const knownProjects = prev.projects.map((p) => p.name);
  const parsed = parseSandboxEcrKey(key, knownProjects);

  const nextWorkItems = prev.workItems.map((w) => {
    const links = resolveWorkItemLinks(w, prev.workItems);
    if (links.sandboxKeys.includes(key)) {
      return applyDoneToWorkItemIfAllowed(w, nextChecked, todayStr, nowIso);
    }
    // Also sync parent WorkItems in the same project+stage that track this doc/action in `ecrChecked`/`checklist`
    if (parsed && w.project === parsed.project && w.ecrStage === parsed.stageCode) {
      const dKey = buildDrawerEcrKey(parsed.stageCode, parsed.itemKind, parsed.name);
      const curChecked = w.ecrChecked ?? {};
      let nextW = w;
      if (Boolean(curChecked[dKey]) !== nextChecked) {
        nextW = {
          ...nextW,
          ecrChecked: { ...curChecked, [dKey]: nextChecked },
          updatedAt: nowIso,
        };
      }
      nextW = syncDerivedChecklistOnItem(
        nextW,
        parsed.stageCode,
        parsed.itemKind,
        parsed.name,
        nextChecked
      );
      return nextW;
    }
    return w;
  });

  return {
    ...prev,
    ecrChecklistDone: nextEcrChecklistDone,
    workItems: nextWorkItems,
  };
}

/**
 * Synchronizes linked WorkItem(s) when a V-Model check item's state changes
 * (via `toggleVModelItem`, `cycleVModelItemState`, or `updateVModelItem`).
 */
export function syncWorkspaceOnVModelItemChange(
  prev: WorkspaceData,
  projectName: string,
  stageId: string,
  checkItemId: string,
  nextState: VModelCheckState,
  todayStr: string,
  nowIso: string
): WorkspaceData {
  let changed = false;
  const nextWorkItems: WorkItem[] = prev.workItems.map((w): WorkItem => {
    if (
      w.sourceLink?.type !== 'vmodel' ||
      w.sourceLink.project !== projectName ||
      w.sourceLink.stageId !== stageId ||
      w.sourceLink.checkItemId !== checkItemId
    ) {
      return w;
    }

    if (nextState === 'done') {
      const updated = applyDoneToWorkItemIfAllowed(w, true, todayStr, nowIso);
      if (updated !== w) changed = true;
      return updated;
    }

    if (nextState === 'todo' || nextState === 'doing') {
      if (isWorkItemDoneStatus(w.status)) {
        const reopened = applyDoneToWorkItemIfAllowed(w, false, todayStr, nowIso);
        const alignedStatus: WorkItem['status'] =
          nextState === 'todo' ? '未开始' : '进行中';
        changed = true;
        return { ...reopened, status: alignedStatus };
      }
      if (nextState === 'doing' && w.status === '未开始') {
        changed = true;
        return { ...w, status: '进行中', updatedAt: nowIso };
      }
    }

    return w;
  });

  return changed ? { ...prev, workItems: nextWorkItems } : prev;
}

/**
 * Non-destructively reconciles already-completed ECR/V-Model tasks & commitments
 * in persisted workspaces (only fills unset `undefined` flags so explicit manual unchecks are respected).
 */
export function reconcileLegacyCompletedLinks(ws: WorkspaceData): WorkspaceData {
  let ecrChanged = false;
  const nextEcrDone = { ...ws.ecrChecklistDone };
  let itemsChanged = false;
  let nextWorkItems = [...ws.workItems];
  let vmChanged = false;
  const nextVmProjects: WorkspaceData['vmProjects'] = { ...ws.vmProjects };

  // Collect updates needed on parent items
  const parentUpdates = new Map<string, Array<{ ecrKey: string; stageCode: EcrStageCode; itemKind: EcrItemKind; name: string }>>();

  for (let i = 0; i < nextWorkItems.length; i++) {
    const item = nextWorkItems[i];
    if (!isWorkItemDoneStatus(item.status)) continue;

    // Reconcile commitment.fulfilled
    if (item.commitment && item.commitment.fulfilled === undefined) {
      nextWorkItems[i] = {
        ...item,
        commitment: { ...item.commitment, fulfilled: true },
      };
      itemsChanged = true;
    }

    const links = resolveWorkItemLinks(item, nextWorkItems);

    // Reconcile Project ECR Sandbox checklist (only when key was never explicitly set)
    for (const sKey of links.sandboxKeys) {
      if (nextEcrDone[sKey] === undefined) {
        nextEcrDone[sKey] = true;
        ecrChanged = true;
      }
    }

    // Collect parent Drawer ECR updates
    if (links.drawerLink) {
      const list = parentUpdates.get(links.drawerLink.parentItemId) ?? [];
      list.push(links.drawerLink);
      parentUpdates.set(links.drawerLink.parentItemId, list);
    }

    // Reconcile V-Model gate check item
    if (links.vmodelLink) {
      const { project, stageId, checkItemId } = links.vmodelLink;
      const projMap = nextVmProjects[project];
      const stageList = projMap?.[stageId];
      if (stageList) {
        const idx = stageList.findIndex((c) => c.id === checkItemId);
        if (idx !== -1 && getVModelItemState(stageList[idx]) !== 'done' && getVModelItemState(stageList[idx]) !== 'waiver') {
          const updatedList = [...stageList];
          updatedList[idx] = { ...updatedList[idx], state: 'done', done: true };
          nextVmProjects[project] = { ...projMap, [stageId]: updatedList };
          vmChanged = true;
        }
      }
    }
  }

  if (parentUpdates.size > 0) {
    nextWorkItems = nextWorkItems.map((w) => {
      const updates = parentUpdates.get(w.id);
      if (!updates) return w;
      let nextW = w;
      const curChecked = { ...(w.ecrChecked ?? {}) };
      let pChanged = false;
      for (const u of updates) {
        if (curChecked[u.ecrKey] === undefined) {
          curChecked[u.ecrKey] = true;
          pChanged = true;
        }
        const withChk = syncDerivedChecklistOnItem(nextW, u.stageCode, u.itemKind, u.name, true);
        if (withChk !== nextW) {
          nextW = withChk;
          pChanged = true;
        }
      }
      if (pChanged) {
        itemsChanged = true;
        return { ...nextW, ecrChecked: curChecked };
      }
      return w;
    });
  }

  if (!ecrChanged && !itemsChanged && !vmChanged) return ws;
  return {
    ...ws,
    workItems: itemsChanged ? nextWorkItems : ws.workItems,
    ecrChecklistDone: ecrChanged ? nextEcrDone : ws.ecrChecklistDone,
    vmProjects: vmChanged ? nextVmProjects : ws.vmProjects,
  };
}
