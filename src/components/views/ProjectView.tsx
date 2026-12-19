import { useGateNavigation } from '../../navigation/GateNavigation';
import { computeVModelStageStats } from '../../engines/workspaceConfigEngine';
import React, { useMemo, useState } from 'react';
import { Plus, Settings2 } from 'lucide-react';
import { formatDateISO } from '../../data/demoSeed';
import { countDownstreamDependents } from '../../engines/priorityScorer';
import { buildProjectOnePager } from '../../engines/projectSummary';
import {
  getProjectColorKey,
  pickNextProjectColor,
  PROJECT_COLOR_PALETTE,
  resolveProjectPhases,
  resolveVModelStages,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { ProjectColorKey, ProjectPhase, WorkItemKind } from '../../types/schema';
import { ProjectMark } from '../common/ProjectMark';
import { WorkItemRow } from '../common/WorkItemRow';
import { EcrSandboxPanel } from '../project/EcrSandboxPanel';
import { ProjectOverview } from '../project/ProjectOverview';
import { ProjectManagerModal } from '../project/ProjectManagerModal';
import { PrototypeExperimentPanel } from '../project/PrototypeExperimentPanel';

import { GateWorkspace } from '../project/GateWorkspace';

type ProjectSubTab = 'onepager' | 'items' | 'vmodel' | 'ecr_proto';

export function ProjectView() {
  const {
    data,
    todayDate,
    selectedItemId,
    selectItem,
    setActiveProject,
    addProject,

    createWorkItem,
    toggleCompleteWorkItem,
    toggleFocusForDate,
    deleteWorkItem,
    showNotice,
  } = useWorkspace();

  const phases = useMemo(() => resolveProjectPhases(data.customConfig), [data.customConfig]);
  const vmodelStages = useMemo(() => resolveVModelStages(data.customConfig), [data.customConfig]);

  const [subTab, setSubTab] = useState<ProjectSubTab>('onepager');
  const [stageByProject, setStageByProject] = useState<Record<string, string>>({});
  const [managerOpen, setManagerOpen] = useState(false);

  // Quick Create Project
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjPhase, setNewProjPhase] = useState<ProjectPhase>(phases[0] ?? '需求');
  const [newProjGoal, setNewProjGoal] = useState('');
  const [newProjColor, setNewProjColor] = useState<ProjectColorKey>(() =>
    pickNextProjectColor(data.projects),
  );

  const [configOpen, setConfigOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('default');
  // Items filter
  const [kindFilter, setKindFilter] = useState<'ALL' | WorkItemKind>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ALL' | 'DONE'>('ACTIVE');

  const activeProj = useMemo(
    () => data.projects.find((p) => p.name === data.settings.activeProject) ?? data.projects[0],
    [data.projects, data.settings.activeProject],
  );

  const vmMap = data.vmProjects[activeProj?.name] ?? {};
  const selectedVmStageId =
    vmodelStages.find((stage) => stage.id === stageByProject[activeProj?.id])?.id ??
    vmodelStages.find((stage) => {
      const stats = computeVModelStageStats(vmMap[stage.id] ?? []);
      return stats.resolved < stats.total;
    })?.id ??
    vmodelStages[0]?.id ??
    'req';
  const setSelectedVmStageId = (id: string) =>
    setStageByProject((prev) => ({ ...prev, [activeProj.id]: id }));
  const { pending, consume } = useGateNavigation();
  React.useLayoutEffect(() => {
    if (!pending || pending.projectName !== activeProj?.name) return;
    if (!vmodelStages.some(stage => stage.id === pending.stageId)) {
      showNotice('该节点对应的阶段已移除，请检查项目配置。');
      consume(pending);
      return;
    }
    setConfigOpen(false);
    setNewProjOpen(false);
    setSubTab('vmodel');
    setStageByProject(prev => ({ ...prev, [activeProj.id]: pending.stageId }));
  }, [pending, activeProj, vmodelStages, consume, showNotice]);

  React.useEffect(() => {
    if (pending) return;
    if (activeProj && stageByProject[activeProj.id] !== selectedVmStageId) {
      setStageByProject((prev) => ({ ...prev, [activeProj.id]: selectedVmStageId }));
    }
  }, [activeProj, stageByProject, selectedVmStageId, pending]);

  const todayStr = todayDate || formatDateISO(new Date());
  const onePager = useMemo(
    () =>
      activeProj
        ? buildProjectOnePager(activeProj, data.workItems, data.decisions, new Date(`${todayStr}T12:00:00`))
        : null,
    [activeProj, data.workItems, data.decisions, todayStr],
  );

  const todayFocusIds = data.dailyPlans[todayStr]?.focusIds ?? [];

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
    setConfigOpen(false);
    showNotice(`已新建项目 ${trimmed}`);
  };

  const projectForm = (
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
      <div className="flex items-center gap-1.5" aria-label="选择项目标识色">
        {PROJECT_COLOR_PALETTE.map((c) => (
          <button
            key={c.key}
            type="button"
            title={c.label}
            aria-label={`项目标识 ${c.label}`}
            onClick={() => setNewProjColor(c.key)}
            className={`flex h-6 w-6 items-center justify-center rounded-md border transition-transform ${
              newProjColor === c.key
                ? 'scale-105 border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-control)]'
            }`}
          >
            <ProjectMark colorKey={c.key} size="md" />
          </button>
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
  );
  if (!activeProj || !onePager)
    return (
      <section className="mx-auto max-w-3xl space-y-4 p-5">
        <h2 className="text-lg font-semibold">新建第一个项目</h2>
        {projectForm}
      </section>
    );

  const activeProjColorKey = getProjectColorKey(activeProj.name, data.projects);

  const projectActiveItems = data.workItems.filter(
    (w) => w.project === activeProj.name && !w.archived && w.status !== '已完成' && w.status !== '已关闭',
  );

  const projectItems = data.workItems.filter((w) => {
    if (w.project !== activeProj.name || w.archived) return false;
    if (kindFilter !== 'ALL' && w.kind !== kindFilter) return false;
    if (
      query.trim() &&
      ![w.title, w.id, w.description, w.resume?.firstStepBack, w.category]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    )
      return false;
    const isDone = w.status === '已完成' || w.status === '已关闭';
    if (statusFilter === 'ACTIVE' && isDone) return false;
    if (statusFilter === 'DONE' && !isDone) return false;
    return true;
  });

  if (sort === 'date') projectItems.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  if (sort === 'priority') projectItems.sort((a, b) => a.priority.localeCompare(b.priority));

  const openOverviewGate = (stageId?: string, checkItemId?: string, setMilestone = false) => {
    if (stageId && vmodelStages.some((stage) => stage.id === stageId)) {
      setSelectedVmStageId(stageId);
    }
    setSubTab('vmodel');

    const focusCheckItem = () => {
      const row =
        checkItemId &&
        document.querySelector<HTMLElement>(
          `.gate-current [data-vmodel-check-id="${CSS.escape(checkItemId)}"]`,
        );
      if (!row) return false;
      row.scrollIntoView({ block: 'nearest' });
      row.focus({ preventScroll: true });
      return true;
    };

    requestAnimationFrame(() => {
      if (setMilestone || !checkItemId) {
        const add = document.querySelector<HTMLButtonElement>('.gate-current [data-add-milestone]');
        const details = add?.closest('details');
        if (details) details.open = true;
        if (setMilestone) add?.click();
        add?.scrollIntoView({ block: 'nearest' });
      } else if (checkItemId && !focusCheckItem()) {
        document.querySelector<HTMLButtonElement>('.gate-current [data-vmodel-all]')?.click();
        requestAnimationFrame(focusCheckItem);
      }
    });
  };

  return (
    <div className="mx-auto w-full max-w-[1680px] px-4 sm:px-7 xl:px-10 py-5 pb-20 md:pb-5 space-y-5">
      {/* Top Project Switcher */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="选择项目"
              className="workbench-select workbench-select-auto font-semibold max-w-[200px]"
              value={activeProj.name}
              onChange={(e) => setActiveProject(e.target.value)}
            >
              {data.projects.map((p) => (
                <option key={p.id}>{p.name}</option>
              ))}
            </select>
            <span className="text-sm text-[var(--text-secondary)] [overflow-wrap:anywhere]">
              当前阶段 · {activeProj.phase}
            </span>
          </div>
          <button
            type="button"
            aria-expanded={configOpen}
            onClick={() => setConfigOpen(!configOpen)}
            className="flex items-center gap-1.5 px-2 py-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--accent)]"
          >
            <Settings2 size={15} /> 项目设置
          </button>
        </div>
        {configOpen && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewProjColor(pickNextProjectColor(data.projects));
                  setNewProjOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                新建项目
              </button>

              <button
                type="button"
                onClick={() => setManagerOpen(true)}
                className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
              >
                <Settings2 className="h-3.5 w-3.5" />
                管理当前项目
              </button>
            </div>
            {newProjOpen && projectForm}
          </div>
        )}

        {/* 4 Sub-tabs */}
        <div
          role="tablist"
          className="flex items-center gap-4 border-b border-[var(--border-hairline)] overflow-x-auto"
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
              className={`border-b-2 px-1 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'border-[var(--accent)] text-[var(--accent)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <ProjectOverview
        key={activeProj.id}
        summary={onePager}
        activeItems={projectActiveItems}
        today={todayStr}
        visible={subTab === 'onepager'}
        onOpenMilestone={openOverviewGate}
        onSetMilestone={() => openOverviewGate(undefined, undefined, true)}
        getSourceAction={(item) => {
          const source = item.sourceLink;
          if (!source) return;
          if (
            source.type === 'vmodel' &&
            source.project === activeProj.name &&
            vmodelStages.some((stage) => stage.id === source.stageId) &&
            vmMap[source.stageId]?.some((check) => check.id === source.checkItemId)
          ) {
            return { label: '打开门禁', open: () => openOverviewGate(source.stageId, source.checkItemId) };
          }
          if (source.type === 'ecr_sandbox' && source.project === activeProj.name) {
            return { label: '打开变更流程', open: () => setSubTab('ecr_proto') };
          }
          if (
            source.type === 'ecr_drawer' &&
            data.workItems.some(
              (parent) =>
                parent.id === source.parentItemId && parent.project === activeProj.name && !parent.archived,
            )
          ) {
            return { label: '打开变更来源', open: () => selectItem(source.parentItemId) };
          }
        }}
      />

      {/* SUBTAB 2: Tasks & Issues Pool */}
      {subTab === 'items' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="search"
                aria-label="搜索项目事项"
                className="workbench-input sm:!w-52"
                placeholder="搜索任务与问题"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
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
              <details>
                <summary className="cursor-pointer py-2 text-[var(--text-secondary)]">
                  筛选与排序{(kindFilter !== 'ALL' || sort !== 'default') && ' · 已应用'}
                </summary>
                <div className="flex gap-2">
                  <select
                    className="workbench-select"
                    aria-label="事项类型"
                    value={kindFilter}
                    onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
                  >
                    <option value="ALL">全部类型</option>
                    <option value="task">任务</option>
                    <option value="issue">问题</option>
                    <option value="quickMemo">随手办</option>
                  </select>
                  <select
                    className="workbench-select"
                    aria-label="事项排序"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="default">默认排序</option>
                    <option value="priority">优先级</option>
                    <option value="date">截止日</option>
                  </select>
                </div>
              </details>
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
                className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                新建问题
              </button>
            </div>
          </div>

          <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
            {projectItems.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">当前筛选条件下暂无工作项。</p>
            ) : (
              projectItems.map((it) => (
                <WorkItemRow
                  key={it.id}
                  item={it}
                  selected={selectedItemId === it.id}
                  isFocus={todayFocusIds.includes(it.id)}
                  projectColorKey={activeProjColorKey}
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
        <GateWorkspace
          key={activeProj.id}
          project={activeProj}
          stages={vmodelStages}
          selectedStageId={selectedVmStageId}
          onSelectStage={setSelectedVmStageId}
          vmMap={vmMap}
          projectActiveItems={projectActiveItems}
        />
      )}

      {/* SUBTAB 4: Dynamic ECR Sandbox + Prototypes & Experiments */}
      {subTab === 'ecr_proto' && (
        <div key={activeProj.id} className="space-y-5">
          <EcrSandboxPanel key={activeProj.id} project={activeProj} />
          <PrototypeExperimentPanel key={activeProj.id + "-samples"} project={activeProj} />
        </div>
      )}

      <ProjectManagerModal open={managerOpen} project={activeProj} onClose={() => setManagerOpen(false)} />
    </div>
  );
}
