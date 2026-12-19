import React, { useMemo } from 'react';
import { CheckCircle2, ExternalLink, ListChecks } from 'lucide-react';
import {
  calculateEcrImpact,
  deriveMandatoryChecklistFromEcr,
} from '../../engines/ecrEngine';
import {
  buildDrawerEcrKey,
  findLinkedWorkItemForDrawerEcr,
  isWorkItemDoneStatus,
  parseDerivedEcrChecklistText,
  type EcrItemKind,
} from '../../engines/syncEngine';
import { resolveEcrConfig } from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { EcrStageCode, WorkItem } from '../../types/schema';

interface DrawerEcrPanelProps {
  item: WorkItem;
}

const COST_BARS = [
  { level: 0, label: '低', bg: 'bg-[var(--sem-green)]' },
  { level: 1, label: '中', bg: 'bg-[var(--accent)]' },
  { level: 2, label: '高', bg: 'bg-[var(--sem-amber)]' },
  { level: 3, label: '冻结', bg: 'bg-[var(--sem-red)]' },
] as const;

export function DrawerEcrPanel({ item }: DrawerEcrPanelProps) {
  const { data, updateWorkItem, createWorkItem, selectItem, showNotice } = useWorkspace();

  const ecrConfig = useMemo(
    () => resolveEcrConfig(data.customConfig),
    [data.customConfig]
  );

  const stage: EcrStageCode =
    item.ecrStage && ecrConfig.stages.some((s) => s.code === item.ecrStage)
      ? item.ecrStage
      : ecrConfig.stages[2]?.code ?? ecrConfig.stages[0]?.code ?? 'S2';

  const ecrImpact = useMemo(
    () => calculateEcrImpact(stage, item.triggers ?? [], data.contacts, data.customConfig),
    [stage, item.triggers, data.contacts, data.customConfig]
  );

  const ecrChecked = item.ecrChecked ?? {};

  const toggleEcrCheck = (key: string) => {
    updateWorkItem(item.id, {
      ecrChecked: {
        ...ecrChecked,
        [key]: !ecrChecked[key],
      },
    });
  };

  const handleStageChange = (nextStage: EcrStageCode) => {
    const preview = calculateEcrImpact(
      nextStage,
      item.triggers ?? [],
      data.contacts,
      data.customConfig
    );
    updateWorkItem(item.id, {
      ecrStage: nextStage,
      triggers: preview.selectedTriggers,
    });
    if (preview.droppedTriggers.length > 0) {
      showNotice(
        `已切换至 ${nextStage}，自动过滤 ${preview.droppedTriggers.length} 项不适用触发事件（${preview.droppedTriggers.join(', ')}）`
      );
    }
  };

  const handleDeriveChecklist = () => {
    const { nextChecklist, addedCount } = deriveMandatoryChecklistFromEcr(
      ecrImpact,
      item.checklist ?? []
    );
    if (addedCount === 0) {
      showNotice('必须更新项均已存在于检查清单中，未重复添加');
      return;
    }
    const syncedChecklist = nextChecklist.map((c) => {
      const parsed = parseDerivedEcrChecklistText(c.text, stage);
      if (!parsed) return c;
      const key = buildDrawerEcrKey(parsed.stageCode, parsed.itemKind, parsed.name);
      return ecrChecked[key] ? { ...c, done: true } : c;
    });
    updateWorkItem(item.id, { checklist: syncedChecklist });
    showNotice(`已将 ${addedCount} 条 ECR 必更/强制项派生至子任务检查清单（双向同步）`);
  };

  const handleConvertEcrToTodo = (itemKind: EcrItemKind, name: string) => {
    const existing = findLinkedWorkItemForDrawerEcr(
      data.workItems,
      item.id,
      stage,
      itemKind,
      name
    );
    if (existing) {
      selectItem(existing.id);
      return;
    }
    const titleText =
      itemKind === 'doc'
        ? `更新 ${name}`
        : itemKind === 'eval'
        ? `评估 ${name}`
        : itemKind === 'role'
        ? `协同通知 ${name}`
        : name;
    const fullTitle = `[ECR] ${titleText}（${item.title.slice(0, 14)}）`;
    const ecrKey = buildDrawerEcrKey(stage, itemKind, name);
    const alreadyDone = Boolean(ecrChecked[ecrKey]);
    createWorkItem({
      kind: 'quickMemo',
      title: fullTitle,
      project: item.project,
      category: '变更/ECR',
      status: alreadyDone ? '已完成' : '未开始',
      projectPhase: item.projectPhase,
      ecrStage: stage,
      parentId: item.id,
      sourceLink: {
        type: 'ecr_drawer',
        parentItemId: item.id,
        stageCode: stage,
        itemKind,
        name,
        ecrKey,
      },
      resume: {
        stoppedAt: `源自 ${item.id} 变更影响评估`,
        ruledOut: '',
        firstStepBack: `完成 ${titleText}`,
      },
    });
    showNotice(`已转为待办并双向自动同步：${titleText}`);
  };

  const renderLinkedBadge = (
    linked: WorkItem | undefined,
    itemKind: EcrItemKind,
    name: string
  ) => {
    if (!linked) {
      return (
        <button
          type="button"
          onClick={() => handleConvertEcrToTodo(itemKind, name)}
          className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
        >
          + 转为待办
        </button>
      );
    }
    const done = isWorkItemDoneStatus(linked.status);
    return (
      <button
        type="button"
        onClick={() => selectItem(linked.id)}
        title={`点击查看子待办 ${linked.id}（状态自动双向同步）`}
        className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
          done
            ? 'bg-[var(--sem-green-soft)] text-[var(--sem-green-text)] hover:brightness-95'
            : 'bg-[var(--accent-soft)] text-[var(--accent)] hover:brightness-95'
        }`}
      >
        {done ? (
          <CheckCircle2 className="h-3 w-3" />
        ) : (
          <ExternalLink className="h-3 w-3" />
        )}
        <span>{done ? '已完成' : linked.status}</span>
      </button>
    );
  };

  const allKeys = [
    ...ecrImpact.mandatoryStageActions.map((a) => buildDrawerEcrKey(stage, 'action', a)),
    ...ecrImpact.mandatoryDocs.map((d) => buildDrawerEcrKey(stage, 'doc', d.name)),
    ...ecrImpact.evaluateDocs.map((d) => buildDrawerEcrKey(stage, 'eval', d.name)),
    ...ecrImpact.personnel.map((p) => buildDrawerEcrKey(stage, 'role', p.role)),
  ];
  const checkedCount = allKeys.filter((k) => ecrChecked[k]).length;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--text-muted)]">
            ECR 开发阶段（动态规则，与 P0–P4 优先级隔离）
          </span>
          {allKeys.length > 0 && (
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              已核查 {checkedCount}/{allKeys.length}
            </span>
          )}
        </div>
        <select
          aria-label="ECR 开发阶段"
          value={stage}
          onChange={(e) => handleStageChange(e.target.value as EcrStageCode)}
          className="workbench-select w-full"
        >
          {ecrConfig.stages.map((st) => (
            <option key={st.code} value={st.code}>
              {st.code} · {st.name}（{st.costText}）
            </option>
          ))}
        </select>

        {/* Compact 4-segment cost indicator */}
        <div className="grid grid-cols-4 gap-1.5 pt-0.5">
          {COST_BARS.map((bar) => {
            const active = ecrImpact.stage.cost >= bar.level;
            return (
              <div key={bar.level} className="space-y-0.5 text-center">
                <div
                  className={`h-1.5 w-full rounded-full ${
                    active ? bar.bg : 'bg-[var(--bg-subtle)]'
                  }`}
                />
                <div
                  className={`text-xs ${
                    ecrImpact.stage.cost === bar.level
                      ? 'font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {bar.label}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <span className="block text-xs text-[var(--text-muted)] mb-1.5">
          {stage} 阶段适用触发事件（已按阶段过滤）
        </span>
        <div className="flex flex-wrap gap-1.5">
          {ecrConfig.triggers
            .filter((t) => ecrImpact.allowedTriggers.includes(t.code))
            .map((tr) => {
              const active = ecrImpact.selectedTriggers.includes(tr.code);
              return (
                <button
                  key={tr.code}
                  type="button"
                  onClick={() => {
                    const prev = ecrImpact.selectedTriggers;
                    updateWorkItem(item.id, {
                      triggers: active
                        ? prev.filter((x) => x !== tr.code)
                        : [...prev, tr.code],
                    });
                  }}
                  className={`rounded-md px-2 py-1 text-xs transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--accent-solid)] text-[var(--on-accent)] font-medium'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {tr.code} {tr.name}
                </button>
              );
            })}
        </div>
      </div>

      {/* One-click derive mandatory checklist */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleDeriveChecklist}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:opacity-90 whitespace-nowrap"
        >
          <ListChecks className="h-3.5 w-3.5" />
          将必须更新项派生为检查清单
        </button>
      </div>

      {/* 1. Mandatory stage actions */}
      <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 space-y-1.5">
        <div className="text-xs font-semibold text-[var(--text-primary)]">
          1. {ecrImpact.stage.code} 阶段强制动作（{ecrImpact.stage.costText}）
        </div>
        {ecrImpact.mandatoryStageActions.map((act) => {
          const key = buildDrawerEcrKey(stage, 'action', act);
          const done = Boolean(ecrChecked[key]);
          const linked = findLinkedWorkItemForDrawerEcr(
            data.workItems,
            item.id,
            stage,
            'action',
            act
          );
          return (
            <div
              key={act}
              className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]"
            >
              <label className="flex flex-1 items-start gap-2 cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={done}
                  onChange={() => toggleEcrCheck(key)}
                  className="mt-0.5 rounded accent-[var(--accent)]"
                />
                <span className={done ? 'line-through opacity-60' : ''}>{act}</span>
              </label>
              {renderLinkedBadge(linked, 'action', act)}
            </div>
          );
        })}
      </div>

      {/* 2. Documents (Mandatory + Evaluate) */}
      {(ecrImpact.mandatoryDocs.length > 0 || ecrImpact.evaluateDocs.length > 0) && (
        <div className="space-y-2">
          {ecrImpact.mandatoryDocs.length > 0 && (
            <div className="rounded-lg border border-[var(--sem-red)]/30 bg-[var(--sem-red-soft)] p-3 space-y-1.5">
              <div className="text-xs font-semibold text-[var(--sem-red-text)]">
                2A. 必须更新交付物（{ecrImpact.mandatoryDocs.length}）
              </div>
              {ecrImpact.mandatoryDocs.map((doc) => {
                const key = buildDrawerEcrKey(stage, 'doc', doc.name);
                const done = Boolean(ecrChecked[key]);
                const linked = findLinkedWorkItemForDrawerEcr(
                  data.workItems,
                  item.id,
                  stage,
                  'doc',
                  doc.name
                );
                return (
                  <div
                    key={doc.name}
                    className="flex items-center justify-between gap-2 text-xs text-[var(--text-primary)]"
                  >
                    <label className="flex flex-1 items-start gap-2 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleEcrCheck(key)}
                        className="mt-0.5 rounded accent-[var(--accent)]"
                      />
                      <span className={done ? 'line-through opacity-60' : ''}>
                        {doc.name}
                        <span className="ml-1.5 text-xs text-[var(--text-muted)]">
                          {doc.owner}
                        </span>
                      </span>
                    </label>
                    {renderLinkedBadge(linked, 'doc', doc.name)}
                  </div>
                );
              })}
            </div>
          )}

          {ecrImpact.evaluateDocs.length > 0 && (
            <div className="rounded-lg border border-[var(--sem-amber)]/30 bg-[var(--sem-amber-soft)]/70 p-3 space-y-1.5">
              <div className="text-xs font-semibold text-[var(--sem-amber-text)]">
                2B. 建议评估更新交付物（{ecrImpact.evaluateDocs.length}）
              </div>
              {ecrImpact.evaluateDocs.map((doc) => {
                const key = buildDrawerEcrKey(stage, 'eval', doc.name);
                const done = Boolean(ecrChecked[key]);
                const linked = findLinkedWorkItemForDrawerEcr(
                  data.workItems,
                  item.id,
                  stage,
                  'eval',
                  doc.name
                );
                return (
                  <div
                    key={doc.name}
                    className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]"
                  >
                    <label className="flex flex-1 items-start gap-2 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleEcrCheck(key)}
                        className="mt-0.5 rounded accent-[var(--accent)]"
                      />
                      <span className={done ? 'line-through opacity-60' : ''}>
                        {doc.name}
                        <span className="ml-1.5 text-[var(--text-muted)]">{doc.owner}</span>
                      </span>
                    </label>
                    {renderLinkedBadge(linked, 'eval', doc.name)}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. Personnel notification matrix */}
      {ecrImpact.personnel.length > 0 && (
        <div className="rounded-lg border border-[var(--sem-teal)]/30 bg-[var(--sem-teal-soft)]/75 p-3 space-y-2">
          <div className="text-xs font-semibold text-[var(--sem-teal-text)]">
            3. 人员通知矩阵（{ecrImpact.personnel.length}）
          </div>
          {ecrImpact.personnel.map((p) => {
            const key = buildDrawerEcrKey(stage, 'role', p.role);
            const done = Boolean(ecrChecked[key]);
            const linked = findLinkedWorkItemForDrawerEcr(
              data.workItems,
              item.id,
              stage,
              'role',
              p.role
            );
            return (
              <div
                key={p.role}
                className="flex items-start justify-between gap-2 text-xs"
              >
                <label className="flex flex-1 items-start gap-2 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() => toggleEcrCheck(key)}
                    className="mt-0.5 rounded accent-[var(--accent)]"
                  />
                  <div className={done ? 'line-through opacity-60 space-y-0.5' : 'space-y-0.5'}>
                    <div className="font-medium text-[var(--text-primary)]">
                      {p.role}
                      {p.contact && (
                        <span className="ml-1.5 font-normal text-[var(--sem-teal-text)]">
                          {p.contact.primaryPerson?.trim()
                            ? `· ${p.contact.primaryPerson.trim()}（需提前 ${p.contact.leadTimeDays} 天）`
                            : `（需提前 ${p.contact.leadTimeDays} 天）`}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {p.actions.join('；')}
                    </p>
                  </div>
                </label>
                {renderLinkedBadge(linked, 'role', p.role)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
