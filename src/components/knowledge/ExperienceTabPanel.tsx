import { ReaderLayout } from './ReaderLayout';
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
  selectedId: string;
  setSelectedId: (id: string) => void;
  searchQuery: string;
  projectFilter?: string;
  domainFilter?: string;
}

export function ExperienceTabPanel({ selectedId, setSelectedId, searchQuery, projectFilter = '', domainFilter = '' }: ExperienceTabPanelProps) {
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
    selectItem,
  } = useWorkspace();

  const [editingId, setEditingId] = useState<string>();
  const [addingExp, setAddingExp] = useState(false);
  const [boundaryOpen, setBoundaryOpen] = useState(false);
  const [showAllDetails, setShowAllDetails] = useState(false);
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
    setEditingId(undefined);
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
    setExpResult(src.verificationEvidence || src.closeConclusion || '');
    setExpLesson(src.rootCause || src.closeConclusion || '');
    setExpApplicable(src.projectPhase ?? '');
    setExpSideEffects('');
    setExpNotApplicable('');
    clearPrefillExperienceSource();
  }, [prefillExperienceSource, clearPrefillExperienceSource]);

  const q = searchQuery.trim().toLowerCase();

  const filteredExperiences = useMemo(() => {
    return [...data.experiences]
      .filter((experience) =>
        (!projectFilter || experience.project === projectFilter) &&
        (!domainFilter || experience.category === domainFilter) &&
        (!q || [
          experience.title, experience.oneLiner, experience.project, experience.category,
          experience.fact, experience.action, experience.result, experience.lesson,
          experience.applicableCondition, experience.sideEffects, experience.notApplicableWhen,
        ].some((field) => field?.toLowerCase().includes(q)))
      )
      .sort((a, b) => {
        const starDiff = Number(Boolean(b.starred)) - Number(Boolean(a.starred));
        if (starDiff !== 0) return starDiff;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [data.experiences, domainFilter, projectFilter, q]);

  const selectedExperience = filteredExperiences.find((experience) => experience.id === selectedId)
    ?? filteredExperiences[0];
  const readingRecords = showAllDetails ? filteredExperiences : selectedExperience ? [selectedExperience] : [];

  const resetForm = () => {
    setEditingId(undefined);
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

  const editRecord = (exp: typeof selectedExperience) => {
    setEditingId(exp.id);
    setSourceItemId(exp.sourceItemId);
    setExpTitle(exp.title);
    setExpProj(exp.project);
    setExpCat(exp.category);
    setExpOneLiner(exp.oneLiner);
    setExpFact(exp.fact);
    setExpAction(exp.action);
    setExpResult(exp.result);
    setExpLesson(exp.lesson);
    setExpApplicable(exp.applicableCondition ?? '');
    setExpSideEffects(exp.sideEffects ?? '');
    setExpNotApplicable(exp.notApplicableWhen ?? '');
    setBoundaryOpen(true);
    setAddingExp(true);
  };

  const handleSaveExp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim()) return;
    const created = upsertExperience({
      ...data.experiences.find((record) => record.id === editingId),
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
    setSelectedId(created.id);
    setShowAllDetails(false);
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
          onClick={() => setShowAllDetails((value) => !value)}
          aria-pressed={showAllDetails}
          disabled={filteredExperiences.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          {showAllDetails ? (
            <>
              <ChevronsDownUp className="h-3.5 w-3.5" />
              返回单条阅读
            </>
          ) : (
            <>
              <ChevronsUpDown className="h-3.5 w-3.5" />
              展开全部经验
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => addingExp ? resetForm() : setAddingExp(true)}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
        >
          <Plus className="h-3.5 w-3.5" />
          {addingExp ? '取消' : '新增经验'}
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
              {expProj && !data.projects.some(p => p.name === expProj) && <option>{expProj}</option>}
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

      {selectedExperience ? (
        <ReaderLayout label="工程经验结果" activeId={selectedExperience.id}
          results={filteredExperiences.map(exp => ({
            id: exp.id, title: exp.title,
            summary: exp.oneLiner || exp.lesson || exp.title,
            scope: [exp.starred && '★', exp.project, exp.category].filter(Boolean).join(' · '),
          }))}
          onSelect={(id) => { setSelectedId(id); setShowAllDetails(false); }}>
          <div className="min-w-0 space-y-4">
            {readingRecords.map((exp) => (
              <article key={exp.id} className="workbench-card space-y-5 p-5 sm:p-7">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">{exp.project} · {exp.category}</p>
                    <h2 className="mt-1 text-lg font-semibold text-[var(--text-primary)]">{exp.title}</h2>
                  </div>
                  <details className="text-xs">
                    <summary className="cursor-pointer py-2">管理</summary>
                    <div className="flex flex-wrap items-center gap-2">
                    <button type="button" disabled={addingExp} onClick={() => editRecord(exp)}>编辑</button>
                    <button type="button" onClick={() => toggleExperienceStar(exp.id)}
                      aria-pressed={Boolean(exp.starred)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
                      <Star className={`h-3.5 w-3.5 ${exp.starred ? 'fill-current text-[var(--sem-amber-text)]' : ''}`} />
                      {exp.starred ? '取消星标' : '标为经典'}
                    </button>
                    <button type="button" onClick={() => {
                      addCustomPrinciple(exp.title, exp.oneLiner, true);
                      showNotice('已提炼为个人准则并加入首页轮播');
                    }} className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" /> 提炼准则
                    </button>
                    <button type="button" disabled={editingId === exp.id} onClick={() => deleteExperience(exp.id)} aria-label={`删除经验 ${exp.title}`}
                      className="rounded-md border border-[var(--border-control)] px-2.5 py-1.5 text-[var(--text-muted)] hover:text-[var(--sem-red-text)]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    </div>
                  </details>
                </header>

                <dl className="space-y-3 text-sm leading-relaxed">
                  {exp.applicableCondition && <div><dt className="font-semibold">适用条件</dt><dd>{exp.applicableCondition}</dd></div>}
                  {exp.action && <div className="rounded-lg bg-[var(--accent-soft)] p-4">
                    <dt className="text-xs font-semibold text-[var(--accent)]">最有效动作</dt>
                    <dd className="mt-1 whitespace-pre-wrap text-base font-medium">{exp.action}</dd>
                  </div>}
                  {exp.sideEffects && <div><dt className="font-semibold text-[var(--sem-amber-text)]">可能副作用</dt><dd>{exp.sideEffects}</dd></div>}
                  {exp.notApplicableWhen && <div><dt className="font-semibold">不适用场景</dt><dd>{exp.notApplicableWhen}</dd></div>}
                </dl>

                <details open={showAllDetails ? true : undefined} className="border-t border-[var(--border-hairline)] pt-3">
                  <summary className="cursor-pointer text-sm font-medium">事实、结果与来源</summary>
                  <dl className="mt-3 space-y-2 text-sm text-[var(--text-secondary)]">
                    {([
                      ['事实', exp.fact], ['验证结果', exp.result],
                      ['经验结论', exp.oneLiner], ['总结经验', exp.lesson],
                    ] as const).map(([label, value]) => value && (
                      <div key={label}><dt className="inline font-semibold text-[var(--text-primary)]">{label} </dt><dd className="inline whitespace-pre-wrap">{value}</dd></div>
                    ))}
                  </dl>
                  {exp.sourceItemId && (
                    <button type="button" onClick={() => selectItem(exp.sourceItemId!)}
                      className="mt-3 rounded-md border border-[var(--border-control)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
                      查看来源问题 {exp.sourceItemId}
                    </button>
                  )}
                </details>
              </article>
            ))}
          </div>
        </ReaderLayout>
      ) : (
        <p className="workbench-card px-5 py-8 text-center text-sm text-[var(--text-muted)]">暂无匹配的工程经验。</p>
      )}
    </div>
  );
}
