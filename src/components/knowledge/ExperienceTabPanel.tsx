import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { resolveWorkCategories } from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';
import { PendingKnowledgeInbox } from './PendingKnowledgeInbox';

interface ExperienceTabPanelProps {
  searchQuery: string;
}

export function ExperienceTabPanel({ searchQuery }: ExperienceTabPanelProps) {
  const {
    data,
    pendingKnowledgeItems,
    removePendingKnowledge,
    prefillExperienceSource,
    startExperienceFromWorkItem,
    clearPrefillExperienceSource,
    upsertExperience,
    toggleExperienceStar,
    deleteExperience,
    addCustomPrinciple,
    showNotice,
  } = useWorkspace();

  const [addingExp, setAddingExp] = useState(false);
  const [boundaryOpen, setBoundaryOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [sourceItemId, setSourceItemId] = useState<string | undefined>(undefined);

  const workCategories = useMemo(
    () => resolveWorkCategories(data.customConfig),
    [data.customConfig]
  );

  // Structured 4-step form fields
  const [expTitle, setExpTitle] = useState('');
  const [expProj, setExpProj] = useState(
    data.settings.activeProject || data.projects[0]?.name || 'E68'
  );
  const [expCat, setExpCat] = useState(workCategories[0] || '电源/功耗');
  const [expOneLiner, setExpOneLiner] = useState('');
  const [expFact, setExpFact] = useState('');
  const [expAction, setExpAction] = useState('');
  const [expResult, setExpResult] = useState('');
  const [expLesson, setExpLesson] = useState('');
  const [expApplicable, setExpApplicable] = useState('');
  const [expSideEffects, setExpSideEffects] = useState('');
  const [expNotApplicable, setExpNotApplicable] = useState('');

  // Auto-populate when triggered from CompletionPromptBar or PendingKnowledgeInbox
  useEffect(() => {
    if (!prefillExperienceSource) return;
    const src = prefillExperienceSource;
    setAddingExp(true);
    setSourceItemId(src.id);
    setExpTitle(src.title);
    setExpProj(src.project);
    setExpCat(src.category);
    setExpOneLiner(
      src.closeConclusion || src.correctiveAction || src.resume.stoppedAt || src.title
    );
    setExpFact(src.symptom || src.description || src.title);
    setExpAction(src.correctiveAction || src.resume.firstStepBack || '');
    setExpResult(src.verificationEvidence || src.closeConclusion || '已完成验证闭环');
    setExpLesson(src.rootCause || src.closeConclusion || '');
    setExpApplicable(`${src.projectPhase ?? '车载 ECU'} · ${src.category} 相关电路与工况`);
    setExpSideEffects('');
    setExpNotApplicable('');
    clearPrefillExperienceSource();
  }, [prefillExperienceSource, clearPrefillExperienceSource]);

  const q = searchQuery.trim().toLowerCase();

  const filteredExperiences = useMemo(() => {
    return [...data.experiences]
      .filter(
        (e) =>
          !q ||
          e.title.toLowerCase().includes(q) ||
          e.oneLiner.toLowerCase().includes(q) ||
          e.project.toLowerCase().includes(q) ||
          e.fact.toLowerCase().includes(q) ||
          e.lesson.toLowerCase().includes(q) ||
          e.applicableCondition.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const starDiff = Number(Boolean(b.starred)) - Number(Boolean(a.starred));
        if (starDiff !== 0) return starDiff;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [data.experiences, q]);

  const allExpanded =
    filteredExperiences.length > 0 &&
    filteredExperiences.every((e) => Boolean(expandedIds[e.id]));

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const e of filteredExperiences) next[e.id] = true;
      setExpandedIds(next);
    }
  };

  const resetForm = () => {
    setAddingExp(false);
    setBoundaryOpen(false);
    setSourceItemId(undefined);
    setExpTitle('');
    setExpOneLiner('');
    setExpFact('');
    setExpAction('');
    setExpResult('');
    setExpLesson('');
    setExpApplicable('');
    setExpSideEffects('');
    setExpNotApplicable('');
  };

  const handleSaveExp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim()) return;
    const created = upsertExperience({
      title: expTitle.trim(),
      project: expProj,
      category: expCat,
      oneLiner: expOneLiner.trim() || expLesson.trim() || expTitle.trim(),
      fact: expFact.trim(),
      action: expAction.trim(),
      result: expResult.trim(),
      lesson: expLesson.trim(),
      applicableCondition: expApplicable.trim(),
      sideEffects: expSideEffects.trim(),
      notApplicableWhen: expNotApplicable.trim(),
      sourceItemId,
    });
    if (sourceItemId) {
      removePendingKnowledge(sourceItemId);
    }
    setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
    resetForm();
    showNotice('已按四步法沉淀带适用边界的工程经验');
  };

  return (
    <div className="space-y-4">
      <PendingKnowledgeInbox
        items={pendingKnowledgeItems}
        onStartReview={(it) => startExperienceFromWorkItem(it)}
        onDismiss={(id) => removePendingKnowledge(id)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleToggleAll}
          disabled={filteredExperiences.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          {allExpanded ? (
            <>
              <ChevronsDownUp className="h-3.5 w-3.5" />
              一键全部折叠
            </>
          ) : (
            <>
              <ChevronsUpDown className="h-3.5 w-3.5" />
              一键全部展开
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setAddingExp((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
        >
          <Plus className="h-3.5 w-3.5" />
          沉淀一条四步法经验
        </button>
      </div>

      {/* Structured 4-Step Review Form */}
      {addingExp && (
        <form
          onSubmit={handleSaveExp}
          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--text-primary)]">
              结构化四步法经验复盘（事实 → 行动 → 后果 → 经验）
            </span>
            {sourceItemId && (
              <span className="font-mono-num text-[var(--accent)]">
                关联源自：{sourceItemId}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="案例标题（如：高边驱动负压尖峰导致复位）"
              required
              className="workbench-input sm:col-span-2"
            />
            <select
              value={expProj}
              onChange={(e) => setExpProj(e.target.value)}
              className="workbench-select w-full"
            >
              {data.projects.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={expCat}
              onChange={(e) => setExpCat(e.target.value)}
              className="workbench-select w-full"
            >
              {!workCategories.includes(expCat) && expCat && (
                <option value={expCat}>{expCat}</option>
              )}
              {workCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={expOneLiner}
            onChange={(e) => setExpOneLiner(e.target.value)}
            placeholder="一句话核心结论（折叠态一行摘要，方便未来快速扫读）"
            className="workbench-input"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-secondary)]">
                1. 发生了什么事实
              </span>
              <AutoResizeTextarea
                rows={2}
                value={expFact}
                onChange={(e) => setExpFact(e.target.value)}
                placeholder="客观现象、发生工况、实测波形或失效比例…"
                className="w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-secondary)]">
                2. 采取了什么行动
              </span>
              <AutoResizeTextarea
                rows={2}
                value={expAction}
                onChange={(e) => setExpAction(e.target.value)}
                placeholder="排查路径、电路修改、参数调整或协同动作…"
                className="w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-secondary)]">
                3. 产生了什么后果
              </span>
              <AutoResizeTextarea
                rows={2}
                value={expResult}
                onChange={(e) => setExpResult(e.target.value)}
                placeholder="量化复测结果、温升/余量变化、是否彻底闭环…"
                className="w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-[var(--accent)]">
                4. 总结了什么经验
              </span>
              <AutoResizeTextarea
                rows={2}
                value={expLesson}
                onChange={(e) => setExpLesson(e.target.value)}
                placeholder="下一次如何一眼避坑或提前在原理图评审拦截…"
                className="w-full rounded-md border border-[var(--accent)]/40 bg-[var(--bg-canvas)] p-2 text-xs"
              />
            </label>
          </div>

          {/* Optional boundary fields folded by default */}
          <div className="border-t border-[var(--border-hairline)] pt-2">
            <button
              type="button"
              onClick={() => setBoundaryOpen((v) => !v)}
              aria-expanded={boundaryOpen}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {boundaryOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>适用边界与副作用（选填，防止未来误套用）</span>
            </button>

            {boundaryOpen && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={expApplicable}
                  onChange={(e) => setExpApplicable(e.target.value)}
                  placeholder="适用电路与工况（边界）"
                  className="workbench-input"
                />
                <input
                  type="text"
                  value={expSideEffects}
                  onChange={(e) => setExpSideEffects(e.target.value)}
                  placeholder="可能副作用（如增加功耗/成本）"
                  className="workbench-input"
                />
                <input
                  type="text"
                  value={expNotApplicable}
                  onChange={(e) => setExpNotApplicable(e.target.value)}
                  placeholder="不适用条件"
                  className="workbench-input"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 text-[var(--text-muted)]"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--accent-solid)] px-3.5 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
            >
              保存四步法经验
            </button>
          </div>
        </form>
      )}

      {/* Default Collapsed 1-Line Summary List (Starred Classics Pinned on Top) */}
      <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        {filteredExperiences.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
            暂无匹配的工程经验记录。
          </div>
        ) : (
          filteredExperiences.map((exp) => {
            const expanded = Boolean(expandedIds[exp.id]);
            return (
              <article key={exp.id} className="px-5 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({ ...prev, [exp.id]: !expanded }))
                    }
                    aria-expanded={expanded}
                    className="flex flex-1 items-start gap-2.5 text-left min-w-0"
                  >
                    {expanded ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {exp.oneLiner}
                        </span>
                        {exp.starred && (
                          <span className="shrink-0 text-xs font-medium text-[var(--sem-amber-text)]">
                            经典案例
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                        {exp.project} · {exp.category} · {exp.title}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleExperienceStar(exp.id)}
                      aria-label={exp.starred ? '取消经典案例星标' : '标星为经典案例'}
                      title={exp.starred ? '取消经典案例置顶' : '标星置顶经典案例'}
                      className={`rounded p-1 transition-colors ${
                        exp.starred
                          ? 'text-[var(--focus)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${exp.starred ? 'fill-current' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addCustomPrinciple(exp.title, exp.oneLiner, true);
                        showNotice('已提炼为个人准则并加入首页轮播');
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
                    >
                      <Sparkles className="h-3 w-3 text-[var(--accent)]" />
                      提炼准则
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteExperience(exp.id)}
                      aria-label={`删除经验 ${exp.title}`}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-4 pl-6 space-y-3 text-xs leading-relaxed">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">
                          1. 发生事实：
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {exp.fact || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">
                          2. 采取行动：
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {exp.action || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">
                          3. 产生后果：
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {exp.result || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">
                          4. 总结经验：
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {exp.lesson || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                      <div>
                        <div className="font-semibold text-[var(--text-primary)] mb-0.5">
                          适用电路与工况
                        </div>
                        <div className="text-[var(--text-secondary)]">
                          {exp.applicableCondition || '未限定'}
                        </div>
                      </div>
                      <div>
                        <div className="font-semibold text-[var(--sem-amber-text)] mb-0.5">
                          可能副作用
                        </div>
                        <div className="text-[var(--text-secondary)]">
                          {exp.sideEffects || '无明显副作用'}
                        </div>
                      </div>
                      <div>
                        <div className="font-semibold text-[var(--sem-red-text)] mb-0.5">
                          不适用条件
                        </div>
                        <div className="text-[var(--text-secondary)]">
                          {exp.notApplicableWhen || '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
