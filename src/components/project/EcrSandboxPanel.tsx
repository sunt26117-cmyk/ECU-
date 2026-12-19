import { projectPhaseToEcrStage } from '../../data/ecuMatrix';
import { useOpenLibrary } from '../../navigation/LibraryNavigation';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Grid3X3,
  ExternalLink,
  SlidersHorizontal,
  UserCog,
} from 'lucide-react';
import { calculateEcrImpact } from '../../engines/ecrEngine';
import {
  buildSandboxEcrKey,
  findLinkedWorkItemForSandboxEcr,
  isWorkItemDoneStatus,
} from '../../engines/syncEngine';
import { resolveEcrConfig } from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { EcrStageCode, ProjectProfile, WorkItem } from '../../types/schema';
import { Dialog } from '../common/Dialog';
import { EcrImpactMatrix } from './EcrImpactMatrix';
import { ProjectDisclosure } from './ProjectDisclosure';
import { EcrRuleEditorModal } from './EcrRuleEditorModal';

interface EcrSandboxPanelProps {
  project: ProjectProfile;
}

export function EcrSandboxPanel({ project }: EcrSandboxPanelProps) {
  const { data, selectItem, createWorkItem, addEcrHistory, toggleEcrChecklist, showNotice } =
    useWorkspace();

  const ecrConfig = useMemo(() => resolveEcrConfig(data.customConfig), [data.customConfig]);

  const openLibrary = useOpenLibrary();
  const [ecrStage, setEcrStage] = useState<EcrStageCode>(
    () =>
      ecrConfig.stages.find((stage) => stage.name === project.phase)?.code ??
      projectPhaseToEcrStage(project.phase),
  );
  const [ecrTriggers, setEcrTriggers] = useState<string[]>(() => {
    const stage = ecrConfig.stages.find((s) => s.code === ecrStage) ?? ecrConfig.stages[0];
    const allowed = ecrConfig.triggers.filter(
      (t) => !stage.allowedTriggers.length || stage.allowedTriggers.includes(t.code),
    );
    return allowed.length ? [allowed.find((t) => t.code === 'T02')?.code ?? allowed[0].code] : [];
  });
  const [matrixOpen, setMatrixOpen] = useState(false);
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
    [ecrStage, ecrTriggers, data.contacts, data.customConfig],
  );

  useEffect(() => {
    if (ecrTriggers.length !== ecrImpact.selectedTriggers.length) {
      setEcrTriggers(ecrImpact.selectedTriggers);
    }
  }, [ecrImpact.selectedTriggers, ecrTriggers]);

  const { stage, selectedTriggers, mandatoryDocs, evaluateDocs } = ecrImpact;
  const impacted = new Set([...mandatoryDocs, ...evaluateDocs].map((d) => d.name));
  const unrelated = ecrConfig.docs.filter(
    (d) =>
      (!stage.allowedDocNames || stage.allowedDocNames.includes(d.name)) && !impacted.has(d.name),
  );
  const doneCount = mandatoryDocs.filter(
    (doc) => data.ecrChecklistDone[buildSandboxEcrKey(project.name, ecrStage, 'doc', doc.name)],
  ).length;

  const projectEcrHist = useMemo(
    () => data.ecrHistory.filter((h) => h.project === project.name),
    [data.ecrHistory, project.name],
  );

  const handleConvertEcrAction = (itemKind: 'doc' | 'eval' | 'action', name: string) => {
    const existing = findLinkedWorkItemForSandboxEcr(
      data.workItems,
      project.name,
      ecrStage,
      itemKind,
      name,
    );
    if (existing) {
      selectItem(existing.id);
      return;
    }
    const label = itemKind === 'doc' ? `更新 ${name}` : itemKind === 'eval' ? `评估 ${name}` : name;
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
    name: string,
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
        {done ? <CheckCircle2 className="h-3 w-3" /> : <ExternalLink className="h-3 w-3" />}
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

  const renderChecklist = (kind: 'doc' | 'eval' | 'action', names: string[]) =>
    names.length ? (
      names.map((name) => {
        const key = buildSandboxEcrKey(project.name, ecrStage, kind, name);
        const linked = findLinkedWorkItemForSandboxEcr(
          data.workItems,
          project.name,
          ecrStage,
          kind,
          name,
        );
        const doc = kind === 'action' ? undefined : ecrConfig.docs.find((d) => d.name === name);
        const reasons =
          doc && selectedTriggers.filter((code) => doc.m[code] === (kind === 'doc' ? 2 : 1));
        const checked = Boolean(data.ecrChecklistDone[key]);
        return (
          <div key={name} className="flex items-start justify-between gap-3 py-1">
            <label className="flex min-w-0 cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleEcrChecklist(key)}
                className="mt-0.5 shrink-0 accent-[var(--accent)]"
              />
              <span className={checked ? 'break-words line-through opacity-60' : 'break-words'}>
                {name}
                {doc && (
                  <span className="ml-2 text-[var(--text-muted)]">
                    {doc.owner} · {reasons?.join(' / ')}
                  </span>
                )}
              </span>
            </label>
            {renderLinkedTaskAction(linked, kind, name)}
          </div>
        );
      })
    ) : (
      <p>当前选择没有对应检查项。</p>
    );

  return (
    <section className="workbench-card space-y-5 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">ECR 变更评估</h2>
        <button
          type="button"
          onClick={() => setMatrixOpen(true)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[var(--accent)] hover:bg-[var(--accent-soft)]"
        >
          <Grid3X3 className="h-3.5 w-3.5" />
          完整矩阵
        </button>
        <button
          type="button"
          onClick={() => setRuleEditorOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          编辑 ECR 规则
        </button>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(11rem,0.35fr)_1fr]">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          开发阶段
          <select
            className="workbench-select w-full"
            value={ecrStage}
            onChange={(e) => setEcrStage(e.target.value as EcrStageCode)}
          >
            {ecrConfig.stages.map((stage) => (
              <option key={stage.code} value={stage.code}>
                {stage.code} · {stage.name}
              </option>
            ))}
          </select>
        </label>
        {/* Trigger Selector */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">触发事件（可多选）</div>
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
                    aria-pressed={active}
                    onClick={() =>
                      setEcrTriggers((prev) =>
                        active ? prev.filter((x) => x !== tr.code) : [...prev, tr.code],
                      )
                    }
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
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
      </div>
      <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">影响摘要</h3>
          <span className="text-xs text-[var(--text-secondary)]">
            {stage.name} · 已选 {selectedTriggers.length} 个事件 · {stage.costText}
          </span>
        </div>
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg bg-[var(--bg-canvas)] px-4 py-3 text-sm"
        >
          {selectedTriggers.length ? (
            <>
              <strong className="text-[var(--sem-red-text)]">必改 {mandatoryDocs.length} 份</strong>
              <strong className="text-[var(--sem-amber-text)]">
                需评估 {evaluateDocs.length} 份
              </strong>
              <span className="text-[var(--text-secondary)]">无关 {unrelated.length} 份</span>
              <span className="ml-auto text-xs text-[var(--text-muted)]">
                仅统计本阶段交付物，多事件取最高等级
              </span>
            </>
          ) : (
            <span>请选择触发事件，查看本阶段受影响的交付物。</span>
          )}
        </div>
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {selectedTriggers.length > 0 && (
            <div
              className="min-w-0 space-y-2"
              key={JSON.stringify([ecrStage, ...selectedTriggers])}
            >
              <ProjectDisclosure
                defaultOpen
                title="必改交付物"
                count={mandatoryDocs.length}
                hint={
                  mandatoryDocs.length ? `已完成 ${doneCount} / ${mandatoryDocs.length}` : undefined
                }
              >
                {renderChecklist(
                  'doc',
                  mandatoryDocs.map((doc) => doc.name),
                )}
              </ProjectDisclosure>
              <ProjectDisclosure title="需评估文档" count={evaluateDocs.length}>
                {renderChecklist(
                  'eval',
                  evaluateDocs.map((doc) => doc.name),
                )}
              </ProjectDisclosure>
              {unrelated.length > 0 && (
                <ProjectDisclosure title="查看无关文档" count={unrelated.length}>
                  {unrelated.map((doc) => (
                    <p key={doc.name}>
                      {doc.name} <span className="ml-2 text-[var(--text-muted)]">{doc.owner}</span>
                    </p>
                  ))}
                </ProjectDisclosure>
              )}
            </div>
          )}
          <div className="min-w-0 space-y-2">
            <ProjectDisclosure title="阶段强制动作" count={ecrImpact.mandatoryStageActions.length}>
              {renderChecklist('action', ecrImpact.mandatoryStageActions)}
            </ProjectDisclosure>
            <ProjectDisclosure title="协同接口人" count={ecrImpact.personnel.length}>
              <button
                type="button"
                onClick={() => openLibrary({ kind: 'contacts' })}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-[var(--sem-teal-text)] hover:bg-[var(--bg-surface)]/70 transition-colors whitespace-nowrap"
              >
                <UserCog className="h-3.5 w-3.5" />
                编辑接口人
              </button>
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
            </ProjectDisclosure>
          </div>
        </div>
      </div>

      <ProjectDisclosure title="记录与历史变更日志" count={projectEcrHist.length}>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="变更评估结论"
            value={ecrSummaryNote}
            onChange={(e) => setEcrSummaryNote(e.target.value)}
            placeholder="填写本次变更评估结论并归档至项目 ECR 日志…"
            className="workbench-input min-w-0 flex-1 basis-48"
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
      </ProjectDisclosure>

      <Dialog
        open={matrixOpen}
        onClose={() => setMatrixOpen(false)}
        size="xl"
        title="完整影响矩阵 · 热力图"
        panelClassName="!max-w-[1160px] h-[88vh]"
        subtitle="展示全部阶段的规则，带下划线的事件为当前选择。实际影响以本阶段摘要为准。"
      >
        <div className="flex min-h-0 flex-1 flex-col p-4">
          <EcrImpactMatrix config={ecrConfig} selected={selectedTriggers} />
        </div>
      </Dialog>
      <EcrRuleEditorModal open={ruleEditorOpen} onClose={() => setRuleEditorOpen(false)} />
    </section>
  );
}
