import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, ExternalLink, SlidersHorizontal, UserCog } from 'lucide-react';
import { calculateEcrImpact } from '../../engines/ecrEngine';
import {
  buildSandboxEcrKey,
  findLinkedWorkItemForSandboxEcr,
  isWorkItemDoneStatus,
} from '../../engines/syncEngine';
import { resolveEcrConfig } from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { EcrStageCode, ProjectProfile, WorkItem } from '../../types/schema';
import { EcrRuleEditorModal } from './EcrRuleEditorModal';

interface EcrSandboxPanelProps {
  project: ProjectProfile;
}

const COST_SEGMENTS = [
  { level: 0, label: '低', activeBg: 'bg-[var(--sem-green)]' },
  { level: 1, label: '中', activeBg: 'bg-[var(--accent)]' },
  { level: 2, label: '高', activeBg: 'bg-[var(--sem-amber)]' },
  { level: 3, label: '极高冻结', activeBg: 'bg-[var(--sem-red)]' },
] as const;

export function EcrSandboxPanel({ project }: EcrSandboxPanelProps) {
  const {
    data,
    setActiveTab,
    selectItem,
    createWorkItem,
    addEcrHistory,
    toggleEcrChecklist,
    showNotice,
  } = useWorkspace();

  const ecrConfig = useMemo(
    () => resolveEcrConfig(data.customConfig),
    [data.customConfig]
  );

  const [ecrStage, setEcrStage] = useState<EcrStageCode>(
    ecrConfig.stages[5]?.code ?? ecrConfig.stages[0]?.code ?? 'S5'
  );
  const [ecrTriggers, setEcrTriggers] = useState<string[]>(['T02']);
  const [ecrSummaryNote, setEcrSummaryNote] = useState('');
  const [ruleEditorOpen, setRuleEditorOpen] = useState(false);

  // Ensure selected stage still exists if user deleted a custom stage
  useEffect(() => {
    if (!ecrConfig.stages.some((s) => s.code === ecrStage) && ecrConfig.stages[0]) {
      setEcrStage(ecrConfig.stages[0].code);
    }
  }, [ecrConfig.stages, ecrStage]);

  const ecrImpact = useMemo(
    () => calculateEcrImpact(ecrStage, ecrTriggers, data.contacts, data.customConfig),
    [ecrStage, ecrTriggers, data.contacts, data.customConfig]
  );

  const projectEcrHist = useMemo(
    () => data.ecrHistory.filter((h) => h.project === project.name),
    [data.ecrHistory, project.name]
  );

  const handleConvertEcrAction = (
    itemKind: 'doc' | 'eval' | 'action',
    name: string
  ) => {
    const existing = findLinkedWorkItemForSandboxEcr(
      data.workItems,
      project.name,
      ecrStage,
      itemKind,
      name
    );
    if (existing) {
      selectItem(existing.id);
      return;
    }
    const label =
      itemKind === 'doc' ? `更新 ${name}` : itemKind === 'eval' ? `评估 ${name}` : name;
    const title = `[ECR ${ecrStage}] ${label}`;
    const checklistKey = buildSandboxEcrKey(project.name, ecrStage, itemKind, name);
    const alreadyChecked = Boolean(data.ecrChecklistDone[checklistKey]);
    createWorkItem({
      kind: 'quickMemo',
      title,
      project: project.name,
      category: '变更/ECR',
      status: alreadyChecked ? '已完成' : '未开始',
      ecrStage,
      triggers: ecrImpact.selectedTriggers,
      sourceLink: {
        type: 'ecr_sandbox',
        project: project.name,
        stageCode: ecrStage,
        itemKind,
        name,
        checklistKey,
      },
      resume: {
        stoppedAt: `源自项目 ECR 沙盘（${ecrStage} / ${ecrImpact.selectedTriggers.join(',')}）`,
        ruledOut: '',
        firstStepBack: `执行 ${label}`,
      },
    });
    showNotice(`已转为待办并自动关联同步：${label}`);
  };

  const renderLinkedTaskAction = (
    linked: WorkItem | undefined,
    itemKind: 'doc' | 'eval' | 'action',
    name: string
  ) => {
    if (!linked) {
      return (
        <button
          type="button"
          onClick={() => handleConvertEcrAction(itemKind, name)}
          className="text-xs text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
        >
          + 转待办
        </button>
      );
    }
    const done = isWorkItemDoneStatus(linked.status);
    return (
      <button
        type="button"
        onClick={() => selectItem(linked.id)}
        title={`点击查看关联事项 ${linked.id}（状态自动双向同步）`}
        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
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

  const handleSaveEcrLog = () => {
    addEcrHistory({
      project: project.name,
      stageCode: ecrStage,
      triggers: ecrImpact.selectedTriggers,
      summary:
        ecrSummaryNote.trim() ||
        `${ecrStage} 阶段变更推演（${ecrImpact.selectedTriggers.join(', ')}），必更文档 ${ecrImpact.mandatoryDocs.length} 份`,
    });
    setEcrSummaryNote('');
    showNotice('已归档本次 ECR 变更影响评估日志');
  };

  const costLevel = ecrImpact.stage.cost;

  return (
    <section className="workbench-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            ECR 变更影响矩阵推演（动态规则引擎）
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            选定所处阶段与触发事件，自动计算必更交付物、强制动作与协同接口人，支持自定义规则。
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRuleEditorOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          编辑 ECR 规则
        </button>
      </div>

      {/* 4-Segment Cost Gauge */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs">
          <span className="font-mono-num font-semibold text-[var(--text-primary)]">
            {ecrImpact.stage.code} · {ecrImpact.stage.name}
          </span>
          <span className="mx-2 text-[var(--text-muted)]">|</span>
          <span
            className={`font-medium ${
              costLevel >= 3
                ? 'text-[var(--sem-red-text)]'
                : costLevel === 2
                ? 'text-[var(--sem-amber-text)]'
                : costLevel === 1
                ? 'text-[var(--accent)]'
                : 'text-[var(--sem-green-text)]'
            }`}
          >
            {ecrImpact.stage.costText}
          </span>
        </div>

        <div className="flex items-center gap-1.5" aria-label={`变更代价等级 ${costLevel + 1} / 4`}>
          {COST_SEGMENTS.map((seg) => {
            const active = costLevel >= seg.level;
            return (
              <div key={seg.level} className="flex flex-col items-center gap-0.5">
                <span
                  className={`h-2 w-12 rounded-full transition-colors ${
                    active ? seg.activeBg : 'bg-[var(--bg-subtle)]'
                  }`}
                />
                <span
                  className={`text-xs ${
                    costLevel === seg.level
                      ? 'font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {seg.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stage Selector */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[var(--text-secondary)]">1. 选择所处开发阶段</div>
        <div className="flex flex-wrap gap-1.5">
          {ecrConfig.stages.map((st) => (
            <button
              key={st.code}
              type="button"
              onClick={() => setEcrStage(st.code)}
              className={`rounded-md px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                ecrStage === st.code
                  ? 'bg-[var(--accent-solid)] text-[var(--on-accent)] font-medium'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {st.code} {st.name}
            </button>
          ))}
        </div>
      </div>

      {/* Trigger Selector */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          2. 勾选变更触发事件（已按阶段过滤适用事件）
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ecrConfig.triggers
            .filter((t) => ecrImpact.allowedTriggers.includes(t.code))
            .map((tr) => {
              const active = ecrTriggers.includes(tr.code);
              return (
                <button
                  key={tr.code}
                  type="button"
                  title={tr.desc}
                  onClick={() =>
                    setEcrTriggers((prev) =>
                      active ? prev.filter((x) => x !== tr.code) : [...prev, tr.code]
                    )
                  }
                  className={`rounded-md border px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                      : 'border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {tr.code} {tr.name}
                </button>
              );
            })}
        </div>
      </div>

      {/* 3-Column Impact Results */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
        {/* Col 1: Mandatory Docs */}
        <div className="rounded-xl border border-[var(--sem-red)]/30 bg-[var(--sem-red-soft)] p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-[var(--sem-red-text)]">
              必须更新交付物（{ecrImpact.mandatoryDocs.length}）
            </div>
            {ecrImpact.mandatoryDocs.length > 0 && (
              <span className="font-mono-num text-[var(--sem-red-text)]/80">
                {
                  ecrImpact.mandatoryDocs.filter((doc) =>
                    Boolean(
                      data.ecrChecklistDone[
                        buildSandboxEcrKey(project.name, ecrStage, 'doc', doc.name)
                      ]
                    )
                  ).length
                }
                /{ecrImpact.mandatoryDocs.length}
              </span>
            )}
          </div>
          {ecrImpact.mandatoryDocs.length === 0 ? (
            <p className="text-[var(--text-muted)]">当前勾选暂无强制必更文档。</p>
          ) : (
            ecrImpact.mandatoryDocs.map((doc) => {
              const key = buildSandboxEcrKey(project.name, ecrStage, 'doc', doc.name);
              const linked = findLinkedWorkItemForSandboxEcr(
                data.workItems,
                project.name,
                ecrStage,
                'doc',
                doc.name
              );
              const checked = Boolean(data.ecrChecklistDone[key]);
              return (
                <div key={doc.name} className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEcrChecklist(key)}
                      className="rounded accent-[var(--accent)] shrink-0"
                    />
                    <span
                      className={`truncate ${
                        checked ? 'line-through opacity-60' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {doc.name}
                    </span>
                  </label>
                  {renderLinkedTaskAction(linked, 'doc', doc.name)}
                </div>
              );
            })
          )}
        </div>

        {/* Col 2: Evaluate Docs + Stage Mandatory Actions */}
        <div className="rounded-xl border border-[var(--sem-amber)]/30 bg-[var(--sem-amber-soft)] p-3.5 space-y-3 text-xs">
          <div className="space-y-1.5">
            <div className="font-semibold text-[var(--sem-amber-text)]">
              需评估文档（{ecrImpact.evaluateDocs.length}）
            </div>
            {ecrImpact.evaluateDocs.length === 0 ? (
              <p className="text-[var(--text-muted)]">无额外评估项。</p>
            ) : (
              <div className="space-y-1.5">
                {ecrImpact.evaluateDocs.map((doc) => {
                  const key = buildSandboxEcrKey(project.name, ecrStage, 'eval', doc.name);
                  const linked = findLinkedWorkItemForSandboxEcr(
                    data.workItems,
                    project.name,
                    ecrStage,
                    'eval',
                    doc.name
                  );
                  const checked = Boolean(data.ecrChecklistDone[key]);
                  return (
                    <div key={doc.name} className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEcrChecklist(key)}
                          className="rounded accent-[var(--accent)] shrink-0"
                        />
                        <span
                          className={`truncate ${
                            checked ? 'line-through opacity-60' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {doc.name}
                        </span>
                      </label>
                      {renderLinkedTaskAction(linked, 'eval', doc.name)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-[var(--sem-amber)]/25 pt-2.5 space-y-1.5">
            <div className="font-semibold text-[var(--text-primary)]">
              {ecrImpact.stage.code} 阶段强制动作（{ecrImpact.mandatoryStageActions.length}）
            </div>
            {ecrImpact.mandatoryStageActions.map((act) => {
              const key = buildSandboxEcrKey(project.name, ecrStage, 'action', act);
              const linked = findLinkedWorkItemForSandboxEcr(
                data.workItems,
                project.name,
                ecrStage,
                'action',
                act
              );
              const checked = Boolean(data.ecrChecklistDone[key]);
              return (
                <div key={act} className="flex items-start justify-between gap-2">
                  <label className="flex items-start gap-2 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEcrChecklist(key)}
                      className="mt-0.5 rounded accent-[var(--accent)] shrink-0"
                    />
                    <span
                      className={
                        checked
                          ? 'line-through opacity-60 text-[var(--text-secondary)]'
                          : 'text-[var(--text-secondary)]'
                      }
                    >
                      {act}
                    </span>
                  </label>
                  {renderLinkedTaskAction(linked, 'action', act)}
                </div>
              );
            })}
          </div>
        </div>

        {/* Col 3: Personnel Matrix */}
        <div className="flex flex-col rounded-xl border border-[var(--sem-teal)]/30 bg-[var(--sem-teal-soft)] p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-[var(--sem-teal-text)]">
              协同接口人矩阵（{ecrImpact.personnel.length}）
            </div>
            <button
              type="button"
              onClick={() => {
                (window as unknown as { __ECU_PENDING_GUIDE_TAB__?: string }).__ECU_PENDING_GUIDE_TAB__ = 'contacts';
                window.dispatchEvent(new CustomEvent('ecu:open-guide-tab', { detail: 'contacts' }));
                setActiveTab('guide');
              }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-[var(--sem-teal-text)] hover:bg-[var(--bg-surface)]/70 transition-colors whitespace-nowrap"
            >
              <UserCog className="h-3.5 w-3.5" />
              编辑接口人
            </button>
          </div>
          {ecrImpact.personnel.length === 0 ? (
            <p className="text-[var(--text-muted)]">当前变更不涉及额外跨部门通知。</p>
          ) : (
            <div className="space-y-2">
              {ecrImpact.personnel.map((p) => {
                const personName = p.contact?.primaryPerson?.trim();
                return (
                  <div
                    key={p.role}
                    className="rounded-lg bg-[var(--bg-surface)]/85 border border-[var(--border-hairline)] p-2 space-y-0.5"
                  >
                    <div className="font-medium text-[var(--text-primary)]">
                      {p.role}
                      {p.contact && (
                        <span className="ml-1.5 font-normal text-[var(--sem-teal-text)]">
                          {personName
                            ? `· ${personName}（提前 ${p.contact.leadTimeDays} 天）`
                            : `（提前 ${p.contact.leadTimeDays} 天）`}
                        </span>
                      )}
                    </div>
                    <div className="text-[var(--text-secondary)]">{p.actions.join('；')}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Save ECR Log */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-hairline)]">
        <input
          type="text"
          value={ecrSummaryNote}
          onChange={(e) => setEcrSummaryNote(e.target.value)}
          placeholder="填写本次变更评估结论并归档至项目 ECR 日志…"
          className="workbench-input flex-1 min-w-[200px]"
        />
        <button
          type="button"
          onClick={handleSaveEcrLog}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
        >
          <Check className="h-3.5 w-3.5" />
          记录变更日志
        </button>
      </div>

      {projectEcrHist.length > 0 && (
        <div className="space-y-1.5 pt-2">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            历史变更日志（{projectEcrHist.length}）
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {projectEcrHist.map((h) => (
              <div
                key={h.id}
                className="flex items-baseline justify-between gap-2 text-xs text-[var(--text-secondary)] py-1.5"
              >
                <span>
                  <strong className="font-mono-num text-[var(--text-primary)]">
                    {h.stageCode}
                  </strong>{' '}
                  · {h.summary}
                </span>
                <span className="shrink-0 font-mono-num text-[var(--text-muted)]">
                  {h.createdAt.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <EcrRuleEditorModal
        open={ruleEditorOpen}
        onClose={() => setRuleEditorOpen(false)}
      />
    </section>
  );
}
