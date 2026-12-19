import React, { useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, Save, Settings2 } from 'lucide-react';
import { formatDateISO } from '../../data/demoSeed';
import { countDownstreamDependents } from '../../engines/priorityScorer';
import { buildProjectOnePager } from '../../engines/projectSummary';
import {
  getProjectColorVar,
  pickNextProjectColor,
  PROJECT_COLOR_PALETTE,
  resolveProjectPhases,
  resolveVModelStages,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { ProjectColorKey, ProjectPhase, WorkItemKind } from '../../types/schema';
import { WorkItemRow } from '../common/WorkItemRow';
import { EcrSandboxPanel } from '../project/EcrSandboxPanel';
import { ProjectManagerModal } from '../project/ProjectManagerModal';
import { PrototypeExperimentPanel } from '../project/PrototypeExperimentPanel';
import { VModelStageWorkspace } from '../project/VModelStageWorkspace';
import { VModelSvgDiagram } from '../project/VModelSvgDiagram';

type ProjectSubTab = 'onepager' | 'items' | 'vmodel' | 'ecr_proto';

export function ProjectView() {
  const {
    data,
    todayDate,
    selectedItemId,
    selectItem,
    setActiveProject,
    addProject,
    updateProject,
    createWorkItem,
    toggleCompleteWorkItem,
    toggleFocusForDate,
    deleteWorkItem,
    showNotice,
  } = useWorkspace();

  const phases = useMemo(
    () => resolveProjectPhases(data.customConfig),
    [data.customConfig]
  );
  const vmodelStages = useMemo(
    () => resolveVModelStages(data.customConfig),
    [data.customConfig]
  );

  const [subTab, setSubTab] = useState<ProjectSubTab>('onepager');
  const [selectedVmStageId, setSelectedVmStageId] = useState<string>(
    vmodelStages[0]?.id ?? 'req'
  );
  const [managerOpen, setManagerOpen] = useState(false);

  // Quick Create Project
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjPhase, setNewProjPhase] = useState<ProjectPhase>(phases[0] ?? '需求');
  const [newProjGoal, setNewProjGoal] = useState('');
  const [newProjColor, setNewProjColor] = useState<ProjectColorKey>(() =>
    pickNextProjectColor(data.projects)
  );

  // One-pager manual override editing
  const [editingOverride, setEditingOverride] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');
  const [topDraft, setTopDraft] = useState('');

  // Items filter
  const [kindFilter, setKindFilter] = useState<'ALL' | WorkItemKind>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ALL' | 'DONE'>('ACTIVE');

  useEffect(() => {
    if (!vmodelStages.some((s) => s.id === selectedVmStageId) && vmodelStages[0]) {
      setSelectedVmStageId(vmodelStages[0].id);
    }
  }, [vmodelStages, selectedVmStageId]);

  const activeProj = useMemo(
    () =>
      data.projects.find((p) => p.name === data.settings.activeProject) ??
      data.projects[0],
    [data.projects, data.settings.activeProject]
  );

  const onePager = useMemo(
    () =>
      activeProj
        ? buildProjectOnePager(activeProj, data.workItems, data.decisions)
        : null,
    [activeProj, data.workItems, data.decisions]
  );

  const todayStr = todayDate || formatDateISO(new Date());
  const todayFocusIds = data.dailyPlans[todayStr]?.focusIds ?? [];

  if (!activeProj || !onePager) return null;

  const activeProjColorVar = getProjectColorVar(activeProj.name, data.projects);

  const projectActiveItems = data.workItems.filter(
    (w) =>
      w.project === activeProj.name &&
      !w.archived &&
      w.status !== '已完成' &&
      w.status !== '已关闭'
  );

  const projectItems = data.workItems.filter((w) => {
    if (w.project !== activeProj.name || w.archived) return false;
    if (kindFilter !== 'ALL' && w.kind !== kindFilter) return false;
    const isDone = w.status === '已完成' || w.status === '已关闭';
    if (statusFilter === 'ACTIVE' && isDone) return false;
    if (statusFilter === 'DONE' && !isDone) return false;
    return true;
  });

  const vmMap = data.vmProjects[activeProj.name] ?? {};

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjName.trim();
    if (!trimmed) return;
    if (data.projects.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      showNotice(`项目「${trimmed}」已存在`, 'warning');
      return;
    }
    addProject(trimmed, newProjPhase, newProjGoal, newProjColor);
    setNewProjName('');
    setNewProjGoal('');
    setNewProjColor(pickNextProjectColor(data.projects));
    setNewProjOpen(false);
    showNotice(`已新建项目 ${trimmed}`);
  };

  const handleStartOverrideEdit = () => {
    setGoalDraft(activeProj.manualGoalOverride ?? activeProj.goal);
    setTopDraft(activeProj.manualTopPriorityOverride ?? '');
    setEditingOverride(true);
  };

  const handleSaveOverride = () => {
    updateProject(activeProj.name, {
      manualGoalOverride: goalDraft.trim() || undefined,
      manualTopPriorityOverride: topDraft.trim() || undefined,
    });
    setEditingOverride(false);
    showNotice('已更新项目一页纸手工摘要');
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-7 py-5 pb-20 md:pb-10 space-y-5">
      {/* Top Project Switcher */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {data.projects.map((p) => {
              const isCurrent = p.name === activeProj.name;
              const pColor = getProjectColorVar(p.name, data.projects);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveProject(p.name)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'bg-[var(--accent-solid)] text-[var(--on-accent)] shadow-xs'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-white/50"
                    style={{ backgroundColor: isCurrent ? '#ffffff' : pColor }}
                  />
                  <span>{p.name}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setNewProjColor(pickNextProjectColor(data.projects));
                setNewProjOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--border-control)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              新建项目
            </button>

            <button
              type="button"
              onClick={() => setManagerOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              <Settings2 className="h-3.5 w-3.5" />
              管理当前项目
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>阶段</span>
            <select
              aria-label="切换项目当前阶段"
              value={activeProj.phase}
              onChange={(e) =>
                updateProject(activeProj.name, {
                  phase: e.target.value as ProjectPhase,
                })
              }
              className="workbench-select workbench-select-auto font-medium"
            >
              {!phases.includes(activeProj.phase) && (
                <option value={activeProj.phase}>{activeProj.phase}</option>
              )}
              {phases.map((ph) => (
                <option key={ph} value={ph}>
                  {ph}
                </option>
              ))}
            </select>
          </div>
        </div>

        {newProjOpen && (
          <form
            onSubmit={handleCreateProject}
            className="workbench-card flex flex-wrap items-center gap-2.5 p-3.5 text-xs"
          >
            <input
              type="text"
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="项目代号（如 P92）"
              className="workbench-input !w-36"
              required
            />
            <select
              value={newProjPhase}
              onChange={(e) => setNewProjPhase(e.target.value as ProjectPhase)}
              className="workbench-select workbench-select-auto"
            >
              {phases.map((ph) => (
                <option key={ph} value={ph}>
                  {ph}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1" aria-label="选择项目标识色">
              {PROJECT_COLOR_PALETTE.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  title={c.label}
                  aria-label={`项目颜色 ${c.label}`}
                  onClick={() => setNewProjColor(c.key)}
                  className={`h-5 w-5 rounded-full transition-transform ${
                    newProjColor === c.key
                      ? 'scale-110 ring-2 ring-offset-1 ring-[var(--accent)]'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.cssVar }}
                />
              ))}
            </div>
            <input
              type="text"
              value={newProjGoal}
              onChange={(e) => setNewProjGoal(e.target.value)}
              placeholder="当前阶段目标…"
              className="workbench-input flex-1 min-w-[180px]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
            >
              创建项目
            </button>
          </form>
        )}

        {/* 4 Sub-tabs */}
        <div
          role="tablist"
          className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 w-fit max-w-full overflow-x-auto"
        >
          {(
            [
              { id: 'onepager', label: '项目一页纸' },
              { id: 'items', label: `任务与问题 (${onePager.activeCount})` },
              { id: 'vmodel', label: 'V 模型门禁' },
              { id: 'ecr_proto', label: 'ECR 变更与样机实验' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* SUBTAB 1: Project One-Pager */}
      {subTab === 'onepager' && (
        <div className="workbench-card p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
            <div className="flex items-start gap-3">
              <span
                className="mt-1.5 h-3.5 w-3.5 rounded-full shrink-0"
                style={{ backgroundColor: activeProjColorVar }}
              />
              <div>
                <div className="text-xs text-[var(--text-muted)]">
                  项目一页纸 · 自动聚合实时状态
                </div>
                <h1 className="mt-1 text-xl font-semibold text-[var(--text-primary)]">
                  {activeProj.name} · {activeProj.phase} 阶段
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={editingOverride ? handleSaveOverride : handleStartOverrideEdit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              {editingOverride ? (
                <>
                  <Save className="h-3.5 w-3.5 text-[var(--accent)]" />
                  保存覆盖
                </>
              ) : (
                <>
                  <Edit3 className="h-3.5 w-3.5" />
                  手工微调
                </>
              )}
            </button>
          </div>

          {editingOverride && (
            <div className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4 space-y-3 text-xs">
              <label className="block">
                <span className="block text-[var(--text-secondary)] mb-1">
                  当前目标（留空恢复自动）
                </span>
                <input
                  type="text"
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  className="workbench-input"
                />
              </label>
              <label className="block">
                <span className="block text-[var(--text-secondary)] mb-1">
                  当前最重要 Top 1（留空自动取评分最高项）
                </span>
                <input
                  type="text"
                  value={topDraft}
                  onChange={(e) => setTopDraft(e.target.value)}
                  placeholder="手工覆盖当前头号关注点…"
                  className="workbench-input"
                />
              </label>
            </div>
          )}

          {/* Row 1: Phase / Goal / Next Milestone */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <div className="text-xs text-[var(--text-muted)] mb-1">当前目标</div>
              <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                {onePager.effectiveGoal}
              </p>
            </div>

            <div>
              <div className="text-xs text-[var(--text-muted)] mb-1">
                下一关键节点与倒计时
              </div>
              {onePager.nextMilestone ? (
                <div>
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    {onePager.nextMilestone.milestone.name}
                  </div>
                  <div
                    className={`mt-1 text-xs font-mono-num ${
                      onePager.nextMilestone.daysLeft < 0
                        ? 'font-semibold text-[var(--sem-red-text)]'
                        : onePager.nextMilestone.daysLeft <= 7
                        ? 'font-semibold text-[var(--sem-amber-text)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {onePager.nextMilestone.milestone.date} ·{' '}
                    {onePager.nextMilestone.daysLeft < 0
                      ? `已逾期 ${Math.abs(onePager.nextMilestone.daysLeft)} 天`
                      : onePager.nextMilestone.daysLeft === 0
                      ? '就在今天'
                      : `剩余 ${onePager.nextMilestone.daysLeft} 天`}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  尚未设定里程碑，可在「V 模型门禁」中添加。
                </p>
              )}
            </div>

            <div>
              <div className="text-xs text-[var(--text-muted)] mb-1">
                当前最重要（Top 1）
              </div>
              <button
                type="button"
                disabled={!onePager.topPriorityItem}
                onClick={() =>
                  onePager.topPriorityItem && selectItem(onePager.topPriorityItem.id)
                }
                className="text-left text-sm font-medium text-[var(--accent)] hover:underline disabled:text-[var(--text-muted)] disabled:no-underline"
              >
                {onePager.topPriorityText}
              </button>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                最紧迫下一步：{onePager.urgentNextStep}
              </p>
            </div>
          </div>

          {/* Row 2: High Risk & Waiting */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-[var(--border-hairline)] pt-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                主要高风险（{onePager.highRiskItems.length}）
              </div>
              {onePager.highRiskItems.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">当前无高风险未闭环项。</p>
              ) : (
                <div className="space-y-1.5">
                  {onePager.highRiskItems.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => selectItem(it.id)}
                      className="flex w-full items-baseline justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {it.title}
                      </span>
                      <span className="shrink-0 font-mono-num flex items-center gap-1">
                        <span
                          className={
                            it.priority === 'P0'
                              ? 'font-semibold text-[var(--sem-red-text)]'
                              : it.priority === 'P1'
                              ? 'font-medium text-[var(--sem-amber-text)]'
                              : 'text-[var(--text-muted)]'
                          }
                        >
                          {it.priority}
                        </span>
                        <span className="text-[var(--text-muted)]">·</span>
                        <span
                          className={
                            it.risk === 'Critical'
                              ? 'font-semibold text-[var(--sem-red-text)]'
                              : it.risk === 'High'
                              ? 'font-medium text-[var(--sem-amber-text)]'
                              : 'text-[var(--text-muted)]'
                          }
                        >
                          {it.risk}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                正在等待的外部反馈（{onePager.waitingItems.length}）
              </div>
              {onePager.waitingItems.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">无外部等待项。</p>
              ) : (
                <div className="space-y-1.5">
                  {onePager.waitingItems.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => selectItem(it.id)}
                      className="flex w-full items-baseline justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate text-[var(--text-primary)]">{it.title}</span>
                      <span
                        className={`shrink-0 ${
                          it.followUpDate && it.followUpDate <= todayStr
                            ? 'font-medium text-[var(--sem-amber-text)]'
                            : 'text-[var(--sem-purple-text)]'
                        }`}
                      >
                        {it.waitingOn || it.commitment?.counterparty}
                        {it.followUpDate ? ` · ${it.followUpDate.slice(5)}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Row 3: Recent 3 Engineering Decisions */}
          <div className="border-t border-[var(--border-hairline)] pt-5 space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              最近 3 条工程决策（EDR）
            </div>
            {onePager.recentDecisions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">该项目暂无工程决策记录。</p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {onePager.recentDecisions.map((dec) => (
                  <div key={dec.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="font-medium text-[var(--text-primary)]">
                      {dec.title}
                    </div>
                    <p className="text-[var(--text-secondary)]">{dec.finalDecision}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: Tasks & Issues Pool */}
      {subTab === 'items' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center rounded-lg bg-[var(--bg-subtle)] p-0.5">
                {(
                  [
                    { id: 'ALL', label: '全部类型' },
                    { id: 'task', label: '任务' },
                    { id: 'issue', label: '问题' },
                    { id: 'quickMemo', label: '随手办' },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setKindFilter(k.id)}
                    className={`rounded-md px-2.5 py-1 whitespace-nowrap ${
                      kindFilter === k.id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center rounded-lg bg-[var(--bg-subtle)] p-0.5">
                {(
                  [
                    { id: 'ACTIVE', label: '进行中' },
                    { id: 'DONE', label: '已完成' },
                    { id: 'ALL', label: '全部状态' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatusFilter(s.id)}
                    className={`rounded-md px-2.5 py-1 whitespace-nowrap ${
                      statusFilter === s.id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const it = createWorkItem({
                    kind: 'task',
                    title: `${activeProj.name} 新任务`,
                    project: activeProj.name,
                    projectPhase: activeProj.phase,
                  });
                  selectItem(it.id);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                新建任务
              </button>
              <button
                type="button"
                onClick={() => {
                  const it = createWorkItem({
                    kind: 'issue',
                    title: `${activeProj.name} 新问题单`,
                    project: activeProj.name,
                    projectPhase: activeProj.phase,
                    risk: 'High',
                  });
                  selectItem(it.id);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                新建问题
              </button>
            </div>
          </div>

          <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
            {projectItems.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                当前筛选条件下暂无工作项。
              </p>
            ) : (
              projectItems.map((it) => (
                <WorkItemRow
                  key={it.id}
                  item={it}
                  selected={selectedItemId === it.id}
                  isFocus={todayFocusIds.includes(it.id)}
                  projectColorVar={activeProjColorVar}
                  downstreamCount={countDownstreamDependents(it.id, data.workItems)}
                  onSelect={() => selectItem(it.id)}
                  onOpenDetail={() => selectItem(it.id)}
                  onToggleComplete={() => toggleCompleteWorkItem(it.id)}
                  onToggleFocus={() => toggleFocusForDate(todayStr, it.id)}
                  onDelete={() => deleteWorkItem(it.id)}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: Graphical Twin-Wing V-Model & Stage Workspace */}
      {subTab === 'vmodel' && (
        <div className="space-y-4">
          <VModelSvgDiagram
            stages={vmodelStages}
            vmMap={vmMap}
            selectedStageId={selectedVmStageId}
            onSelectStage={setSelectedVmStageId}
            milestones={activeProj.milestones}
            activeWorkItems={projectActiveItems}
            todayDate={todayStr}
            milestoneWarnDays={data.settings.milestoneWarnDays}
          />
          <VModelStageWorkspace
            project={activeProj}
            stages={vmodelStages}
            selectedStageId={selectedVmStageId}
            vmMap={vmMap}
            projectActiveItems={projectActiveItems}
          />
        </div>
      )}

      {/* SUBTAB 4: Dynamic ECR Sandbox + Prototypes & Experiments */}
      {subTab === 'ecr_proto' && (
        <div className="space-y-5">
          <EcrSandboxPanel project={activeProj} />
          <PrototypeExperimentPanel project={activeProj} />
        </div>
      )}

      <ProjectManagerModal
        open={managerOpen}
        project={activeProj}
        onClose={() => setManagerOpen(false)}
      />
    </div>
  );
}
