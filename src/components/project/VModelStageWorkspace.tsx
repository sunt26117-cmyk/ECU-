import { Dialog } from '../common/Dialog';
import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  FileText,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
} from 'lucide-react';
import { findLinkedWorkItemForVModel, isWorkItemDoneStatus } from '../../engines/syncEngine';
import {
  computeVModelStageStats,
  getDefaultVModelStages,
  getVModelItemState,
  VMODEL_SHORT_LABELS,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type {
  CustomVModelStageTemplate,
  ProjectProfile,
  VModelCheckItem,
  VModelCheckState,
  WorkItem,
} from '../../types/schema';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';

export interface VModelStageWorkspaceProps {
  project: ProjectProfile;
  stages: CustomVModelStageTemplate[];
  selectedStageId: string;
  vmMap: Record<string, VModelCheckItem[]>;
  projectActiveItems: WorkItem[];
}

const STATE_META: Record<
  VModelCheckState,
  {
    label: string;
    badgeClass: string;
    icon: React.ReactNode;
  }
> = {
  todo: {
    label: '未开始',
    badgeClass: 'border-[var(--border-control)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
    icon: <Circle className="h-3.5 w-3.5" />,
  },
  doing: {
    label: '进行中',
    badgeClass:
      'border-[var(--sem-amber)]/35 bg-[var(--sem-amber-soft)] text-[var(--sem-amber-text)]',
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  waiver: {
    label: '特采',
    badgeClass:
      'border-[var(--sem-purple)]/35 bg-[var(--sem-purple-soft)] text-[var(--sem-purple-text)]',
    icon: <AlertCircle className="h-3.5 w-3.5" />,
  },
  done: {
    label: '已完成',
    badgeClass:
      'border-[var(--sem-green)]/35 bg-[var(--sem-green-soft)] text-[var(--sem-green-text)]',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
};

const STAGE_PHASE_MAP: Record<string, string[]> = {
  req: ['需求'],
  arch: ['需求', '设计'],
  detail: ['设计'],
  analysis: ['设计', 'A样'],
  pcb: ['设计', 'A样'],
  proto: ['A样', 'B样/DVT'],
  unit: ['A样', 'B样/DVT'],
  integration: ['B样/DVT'],
  dv: ['DV', 'B样/DVT'],
  pv: ['PV'],
  release: ['SOP'],
};

export function VModelStageWorkspace({
  project,
  stages,
  selectedStageId,
  vmMap,
  projectActiveItems,
}: VModelStageWorkspaceProps) {
  const {
    data,
    updateProject,
    todayDate,
    updateVModelItem,
    addVModelItem,
    deleteVModelItem,
    updateCustomConfig,
    createWorkItem,
    selectItem,
    showNotice,
  } = useWorkspace();

  const stage = useMemo(
    () => stages.find((s) => s.id === selectedStageId) ?? stages[0],
    [stages, selectedStageId],
  );

  const [newItemText, setNewItemText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] = useState(false);
  const [templateDraft, setTemplateDraft] = useState('');

  // Milestone quick add
  const [msOpen, setMsOpen] = useState(false);
  const [msName, setMsName] = useState('');
  const [msDate, setMsDate] = useState('');
  const [msStage, setMsStage] = useState(selectedStageId);

  // Filter toggle for right pane
  const [showAllProjItems, setShowAllProjItems] = useState(false);

  const [showAll, setShowAll] = useState(false);
  const [waiving, setWaiving] = useState<VModelCheckItem | null>(null);
  if (!stage) return null;

  const items = vmMap[stage.id] ?? [];
  const stats = computeVModelStageStats(items);

  const pending = items.filter((item) => ['todo', 'doing'].includes(getVModelItemState(item)));
  const visible = showAll ? items : pending;
  const setState = (item: VModelCheckItem, state: VModelCheckState) => {
    if (state === 'waiver') {
      setWaiving(item);
      return;
    }
    const previous = getVModelItemState(item);
    updateVModelItem(project.name, stage.id, item.id, { state });
    showNotice(item.text + ' · ' + STATE_META[state].label, 'info', {
      action: {
        label: '撤销',
        onClick: () => updateVModelItem(project.name, stage.id, item.id, { state: previous }),
      },
    });
  };

  const stagePhases = STAGE_PHASE_MAP[stage.id] ?? [];
  const stageShort = stage.shortName ?? VMODEL_SHORT_LABELS[stage.id] ?? stage.name;
  const linkedItems = showAllProjItems
    ? projectActiveItems
    : projectActiveItems.filter((w) =>
        w.sourceLink?.type === 'vmodel'
          ? w.sourceLink.stageId === stage.id
          : (w.projectPhase && stagePhases.includes(w.projectPhase)) ||
            w.title.includes(stageShort),
      );

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemText.trim()) return;
    addVModelItem(project.name, stage.id, newItemText.trim());
    setNewItemText('');
  };

  const handleConvertCheckToTask = (chk: VModelCheckItem) => {
    const existing = findLinkedWorkItemForVModel(data.workItems, project.name, stage.id, chk.id);
    if (existing) {
      selectItem(existing.id);
      return;
    }
    const curState = getVModelItemState(chk);
    createWorkItem({
      kind: 'task',
      title: `[${stageShort}] ${chk.text}`,
      project: project.name,
      category: 'V模型门禁',
      projectPhase: stagePhases[0] ?? project.phase,
      status: curState === 'done' ? '已完成' : '进行中',
      sourceLink: {
        type: 'vmodel',
        project: project.name,
        stageId: stage.id,
        checkItemId: chk.id,
      },
      resume: {
        stoppedAt: `源自 V 模型门禁「${stage.name}」`,
        ruledOut: '',
        firstStepBack: `完成门禁检查项：${chk.text}`,
      },
    });
    if (curState === 'todo') {
      updateVModelItem(project.name, stage.id, chk.id, { state: 'doing' });
    }
    showNotice(`已转为待办并与门禁双向同步：${chk.text}`);
  };

  const handleOpenTemplateEditor = () => {
    setTemplateDraft(stage.pool.join('\n'));
    setEditingTemplate(true);
  };

  const handleSaveTemplate = () => {
    const nextPool = templateDraft
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (nextPool.length === 0) {
      showNotice('默认检查项模板不能为空', 'warning');
      return;
    }
    updateCustomConfig((prev) => {
      const base =
        prev.vmodelStages && prev.vmodelStages.length > 0
          ? prev.vmodelStages
          : getDefaultVModelStages();
      return {
        ...prev,
        vmodelStages: base.map((s) => (s.id === stage.id ? { ...s, pool: nextPool } : s)),
      };
    });
    setEditingTemplate(false);
    showNotice(`已更新「${stageShort}」新建项目默认模板（${nextPool.length} 项）`);
  };

  const handleResetTemplate = () => {
    const def = getDefaultVModelStages().find((s) => s.id === stage.id);
    if (!def) return;
    updateCustomConfig((prev) => {
      if (!prev.vmodelStages) return prev;
      return {
        ...prev,
        vmodelStages: prev.vmodelStages.map((s) =>
          s.id === stage.id ? { ...s, pool: [...def.pool] } : s,
        ),
      };
    });
    setTemplateDraft(def.pool.join('\n'));
    showNotice(`已恢复「${stageShort}」车规默认检查模板`);
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msName.trim() || !msDate) return;
    updateProject(project.name, {
      milestones: [
        ...project.milestones,
        {
          id: `ms_${Date.now()}`,
          name: msName.trim(),
          date: msDate,
          vmodelStageId: msStage || stage.id,
        },
      ],
    });
    setMsName('');
    setMsDate('');
    setMsOpen(false);
    showNotice('已绑定项目里程碑（≤7天未完成将自动在「今天」预警）');
  };

  const handleDeleteMilestone = (id: string) => {
    updateProject(project.name, {
      milestones: project.milestones.filter((m) => m.id !== id),
    });
  };

  return (
    <div className="space-y-4">
      {/* Compact Milestones Bar */}
      <details className="border-b border-[var(--border-hairline)] pb-3 text-sm">
        <summary className="cursor-pointer text-[var(--text-secondary)]">
          里程碑与节点绑定 · {project.milestones.length}
        </summary>
        <section className="pt-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Calendar className="h-3.5 w-3.5 text-[var(--sem-teal-text)]" />
              <span className="font-semibold text-[var(--text-primary)]">
                项目里程碑门禁绑定（{project.milestones.length}）
              </span>
              <span className="text-[var(--text-muted)] hidden sm:inline">
                · 距节点 ≤ {data.settings.milestoneWarnDays} 天且门禁未闭环时自动预警
              </span>
            </div>
            <button
              type="button"
              data-add-milestone
              onClick={() => {
                setMsStage(stage.id);
                setMsOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {msOpen ? '收起' : '添加里程碑'}
            </button>
          </div>

          {project.milestones.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {project.milestones.map((ms) => {
                const stDef = stages.find((s) => s.id === ms.vmodelStageId);
                const stStats = computeVModelStageStats(
                  ms.vmodelStageId ? (vmMap[ms.vmodelStageId] ?? []) : [],
                );
                const isCurrentStage = ms.vmodelStageId === stage.id;
                return (
                  <div
                    key={ms.id}
                    className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                      isCurrentStage
                        ? 'border-[var(--sem-teal)]/45 bg-[var(--sem-teal-soft)] text-[var(--sem-teal-text)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="font-medium text-[var(--text-primary)]">{ms.name}</span>
                    <span className="font-mono-num">{ms.date}</span>
                    {stDef && (
                      <span className="font-mono-num">
                        · {stDef.shortName ?? stDef.name} ({stStats.percent}%)
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteMilestone(ms.id)}
                      aria-label={`删除里程碑 ${ms.name}`}
                      className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--sem-red)]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {msOpen && (
            <form
              onSubmit={handleAddMilestone}
              className="flex flex-wrap items-center gap-2 pt-1 text-xs"
            >
              <input
                type="text"
                value={msName}
                onChange={(e) => setMsName(e.target.value)}
                placeholder="节点名（如 B样投板 / DV送样）"
                className="workbench-input flex-1 min-w-[160px]"
                required
              />
              <input
                type="date"
                value={msDate}
                onChange={(e) => setMsDate(e.target.value)}
                aria-label="里程碑日期"
                className="workbench-input !w-auto font-mono-num"
                required
              />
              <select
                value={msStage}
                onChange={(e) => setMsStage(e.target.value)}
                aria-label="绑定 V 模型阶段"
                className="workbench-select workbench-select-auto"
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-md bg-[var(--accent-solid)] px-3 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
              >
                保存节点
              </button>
            </form>
          )}
        </section>
      </details>
      <div className="grid grid-cols-1 min-[1500px]:grid-cols-[minmax(0,1fr)_310px] gap-5">
        {/* Left: 4-State Stage Checklist (7 cols) */}
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <div className="text-xs text-[var(--text-muted)]">{stage.group}</div>
              <h3 className="mt-0.5 text-base font-semibold text-[var(--text-primary)]">
                {stage.name}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] font-mono-num">
                <span>闭环 {stats.percent}%</span>
                <span>·</span>
                <span className="text-[var(--sem-green-text)]">已完成 {stats.done}</span>
                <span className="text-[var(--sem-purple-text)]">特采 {stats.waiver}</span>
                <span className="text-[var(--sem-amber-text)]">进行中 {stats.doing}</span>
                <span className="text-[var(--text-muted)]">未开始 {stats.todo}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={editingTemplate ? () => setEditingTemplate(false) : handleOpenTemplateEditor}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {editingTemplate ? '返回清单' : '编辑默认模板'}
            </button>
          </div>

          {editingTemplate ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-2 text-[var(--text-secondary)]">
                修改「{stageShort}」的默认门禁模板（每行 1
                条，新建项目时自动应用；不影响已有项目已勾选记录）。
              </div>
              <AutoResizeTextarea
                rows={6}
                maxHeight={520}
                value={templateDraft}
                onChange={(e) => setTemplateDraft(e.target.value)}
                className="workbench-textarea font-mono-num"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleResetTemplate}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  恢复车规默认
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTemplate(false)}
                    className="rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTemplate}
                    className="rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                  >
                    保存模板
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-sm">
                <strong>
                  {showAll ? '全部检查项' : '待核查'} · {visible.length}
                </strong>
                <button
                  data-vmodel-all
                  className="text-[var(--accent)]"
                  onClick={() => setShowAll(!showAll)}
                >
                  {showAll ? '只看未闭环' : '显示全部'}
                </button>
              </div>
              <Dialog open={!!waiving} title="记录特采" onClose={() => setWaiving(null)}>
                {waiving && (
                  <form
                    className="p-5 grid gap-4 text-sm"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const values = new FormData(e.currentTarget);
                      const basis = String(values.get('basis')).trim();
                      const approver = String(values.get('approver')).trim();
                      if (!basis || !approver) return;
                      updateVModelItem(project.name, stage.id, waiving.id, {
                        state: 'waiver',
                        waiverRecord: { basis, approver, date: todayDate },
                      });
                      setWaiving(null);
                      setShowAll(true);
                      showNotice('已记录特采，关联任务需单独确认');
                    }}
                  >
                    <p>
                      {waiving.text} · {todayDate}
                    </p>
                    <label>
                      依据或审批单号
                      <input name="basis" required pattern=".*\S.*" className="workbench-input" />
                    </label>
                    <label>
                      批准人
                      <input
                        name="approver"
                        required
                        pattern=".*\S.*"
                        className="workbench-input"
                      />
                    </label>
                    <button className="rounded-md bg-[var(--accent-solid)] text-[var(--on-accent)] p-2">
                      确认记录
                    </button>
                  </form>
                )}
              </Dialog>
              <div className="divide-y divide-[var(--border-hairline)]">
                {visible.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    {items.length
                      ? '本阶段已闭环，可显示全部记录。'
                      : '该阶段暂无门禁检查项，可在下方新增。'}
                  </p>
                ) : (
                  visible.map((chk) => {
                    const st = getVModelItemState(chk);
                    const meta = STATE_META[st];
                    const linkedTask = findLinkedWorkItemForVModel(
                      data.workItems,
                      project.name,
                      stage.id,
                      chk.id,
                    );
                    const linkedDone = linkedTask ? isWorkItemDoneStatus(linkedTask.status) : false;
                    const showNoteInput = editingNoteId === chk.id;
                    return (
                      <div
                        key={chk.id}
                        data-vmodel-check-id={chk.id}
                        tabIndex={-1}
                        className="py-3 space-y-1.5"
                      >
                        <div className="group flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1 basis-56">
                            <input
                              type="checkbox"
                              className="size-4 shrink-0 accent-[var(--accent)]"
                              aria-label={'完成检查项 ' + chk.text}
                              checked={st === 'done'}
                              onChange={() => setState(chk, st === 'done' ? 'todo' : 'done')}
                            />
                            <select
                              aria-label={'检查状态 ' + chk.text}
                              className={`rounded-md py-1 px-1 text-xs ${meta.badgeClass}`}
                              value={st}
                              onChange={(e) => setState(chk, e.target.value as VModelCheckState)}
                            >
                              <option value="todo">未开始</option>
                              <option value="doing">进行中</option>
                              <option value="done">已完成</option>
                              <option value="waiver">特采…</option>
                            </select>
                            <span
                              className={`break-words min-w-0 text-sm ${
                                st === 'done'
                                  ? 'line-through text-[var(--text-muted)]'
                                  : st === 'waiver'
                                    ? 'text-[var(--sem-purple-text)] font-medium'
                                    : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {chk.text}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {linkedTask ? (
                              <button
                                type="button"
                                onClick={() => selectItem(linkedTask.id)}
                                title={`点击查看关联任务 ${linkedTask.id}（状态自动双向同步）`}
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                                  linkedDone
                                    ? 'bg-[var(--sem-green-soft)] text-[var(--sem-green-text)] hover:brightness-95'
                                    : 'bg-[var(--accent-soft)] text-[var(--accent)] hover:brightness-95'
                                }`}
                              >
                                {linkedDone ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : (
                                  <ExternalLink className="h-3 w-3" />
                                )}
                                <span>{linkedDone ? '已同步完成' : linkedTask.status}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleConvertCheckToTask(chk)}
                                className="rounded px-1.5 py-0.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] whitespace-nowrap transition-colors"
                              >
                                + 转待办
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setEditingNoteId((prev) => (prev === chk.id ? null : chk.id))
                              }
                              aria-label={`编辑备注 ${chk.text}`}
                              title="添加特采依据或验证说明"
                              className={`rounded p-1 transition-colors ${
                                chk.note
                                  ? 'text-[var(--sem-purple-text)] bg-[var(--sem-purple-soft)]'
                                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteVModelItem(project.name, stage.id, chk.id)}
                              aria-label={`删除检查项 ${chk.text}`}
                              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--sem-red-soft)] hover:text-[var(--sem-red-text)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {st === 'waiver' && (
                          <div className="text-xs text-[var(--sem-purple-text)]">
                            {chk.waiverRecord ? (
                              [
                                chk.waiverRecord.basis,
                                chk.waiverRecord.approver,
                                chk.waiverRecord.date,
                              ].join(' · ')
                            ) : (
                              <button onClick={() => setWaiving(chk)}>补录特采依据与批准人</button>
                            )}
                            {linkedTask && !linkedDone && ' · 关联任务仍在办'}
                          </div>
                        )}
                        {chk.note && editingNoteId !== chk.id && (
                          <div className="pl-[86px] text-xs text-[var(--text-secondary)]">
                            说明：{chk.note}
                          </div>
                        )}

                        {showNoteInput && (
                          <div className="pl-[86px] flex items-center gap-2">
                            <input
                              type="text"
                              value={chk.note ?? ''}
                              onChange={(e) =>
                                updateVModelItem(project.name, stage.id, chk.id, {
                                  note: e.target.value,
                                })
                              }
                              placeholder={
                                st === 'waiver'
                                  ? '填写特采豁免依据 / 审批人（如：客户同意 B2 补测）…'
                                  : '填写验证记录 / 报告编号…'
                              }
                              className="workbench-input !py-1"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="rounded-md border border-[var(--border-control)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
                            >
                              收起
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleAddItem} className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={newItemText}
                  onChange={(e) => setNewItemText(e.target.value)}
                  placeholder={`为「${stageShort}」新增门禁检查项…`}
                  className="workbench-input flex-1"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  加项
                </button>
              </form>
            </>
          )}
        </section>

        {/* Right: Linked Active WorkItems for this Stage (5 cols) */}
        <section className="min-w-0 border-t min-[1500px]:border-t-0 min-[1500px]:border-l border-[var(--border-hairline)] pt-4 min-[1500px]:pt-0 min-[1500px]:pl-5 space-y-3 flex flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                关联在办工作项（{linkedItems.length}）
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {showAllProjItems
                  ? `显示 ${project.name} 全部未完成项`
                  : `自动匹配「${stagePhases.join(' / ') || stageShort}」阶段工作项`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllProjItems((v) => !v)}
              className="rounded-md border border-[var(--border-control)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              {showAllProjItems ? '仅看本阶段' : '看本项目全部'}
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto max-h-[380px] pr-0.5">
            {linkedItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-control)] p-5 text-center text-xs text-[var(--text-muted)]">
                当前阶段暂无关联在办任务或问题。
              </div>
            ) : (
              linkedItems.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => selectItem(it.id)}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 text-left transition-colors hover:border-[var(--accent)]/45 hover:bg-[var(--bg-hover)] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-num font-medium text-[var(--text-muted)]">
                      {it.id} ·{' '}
                      {it.kind === 'issue' ? '问题' : it.kind === 'quickMemo' ? '随手办' : '任务'}
                    </span>
                    <span
                      className={`font-mono-num font-semibold ${
                        it.priority === 'P0'
                          ? 'text-[var(--sem-red-text)]'
                          : it.priority === 'P1'
                            ? 'text-[var(--sem-amber-text)]'
                            : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {it.priority} · {it.status}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-[var(--text-primary)] line-clamp-2">
                    {it.title}
                  </div>
                  {it.resume.firstStepBack && (
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      下一步：{it.resume.firstStepBack}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => {
                const it = createWorkItem({
                  kind: 'task',
                  title: `[${stageShort}] ${project.name} 新任务`,
                  project: project.name,
                  projectPhase: stagePhases[0] ?? project.phase,
                });
                selectItem(it.id);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              新建该阶段任务
            </button>
            <button
              type="button"
              onClick={() => {
                const it = createWorkItem({
                  kind: 'issue',
                  title: `[${stageShort}] ${project.name} 门禁问题`,
                  project: project.name,
                  projectPhase: stagePhases[0] ?? project.phase,
                  risk: 'High',
                });
                selectItem(it.id);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              新建该阶段问题
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
