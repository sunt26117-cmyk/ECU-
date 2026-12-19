import { ReaderEmpty, ReaderLayout } from '../knowledge/ReaderLayout';
import { useLibraryTarget } from '../../navigation/LibraryNavigation';
import React, { useEffect, useMemo, useState } from 'react';
import { Pin, Plus, Search } from 'lucide-react';
import {
  getProjectColorKey,
  resolveWorkCategories,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { EngineeringDecision, QuickNote } from '../../types/schema';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';
import { ProjectMark } from '../common/ProjectMark';
import { ExperienceTabPanel } from '../knowledge/ExperienceTabPanel';
import { LibraryHeader } from '../layout/LibraryHeader';

type KnowledgeTab = 'edr' | 'experience' | 'notes' | 'history';

export function KnowledgeView() {
  const {
    data,
    pendingKnowledgeItems,
    prefillExperienceSource,
    upsertDecision,
    deleteDecision,
    upsertNote,
    deleteNote,
    selectItem,
    setPreviewAttachment,
    showNotice,
  } = useWorkspace();

  const categories = useMemo(
    () => resolveWorkCategories(data.customConfig),
    [data.customConfig]
  );

  const [tab, setTab] = useState<KnowledgeTab>(() =>
    prefillExperienceSource ? 'experience' : 'edr'
  );
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('');
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const projectOptions = [...new Set([
    ...data.projects.map((project) => project.name),
    ...[...data.decisions, ...data.notes, ...data.experiences, ...data.workItems].map((record) => record.project),
  ].filter(Boolean))];
  const domainOptions = [...new Set([
    ...categories,
    ...data.decisions.map((record) => record.domain),
    ...[...data.notes, ...data.experiences, ...data.workItems].map((record) => record.category),
  ].filter(Boolean))];

  useEffect(() => {
    if (prefillExperienceSource) {
      setTab('experience');
    }
  }, [prefillExperienceSource]);

  // EDR form (supports both create & edit)
  const [edrFormOpen, setEdrFormOpen] = useState(false);
  const [editingEdrId, setEditingEdrId] = useState<string | null>(null);
  const [edrTitle, setEdrTitle] = useState('');
  const [edrProj, setEdrProj] = useState(data.settings.activeProject || data.projects[0]?.name || 'E68');
  const [edrDomain, setEdrDomain] = useState(categories[0] ?? '电源/功耗');
  const [edrVersion, setEdrVersion] = useState('');
  const [edrFinal, setEdrFinal] = useState('');
  const [edrEvidence, setEdrEvidence] = useState('');
  const [edrAlt, setEdrAlt] = useState('');
  const [edrRat, setEdrRat] = useState('');

  // Note form (supports both create & edit) + V24-style selection & bottom shared bar
  const [noteFormOpen, setNoteFormOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteProj, setNoteProj] = useState(data.settings.activeProject || data.projects[0]?.name || 'E68');
  const [noteCat, setNoteCat] = useState('调试记录');
  const [noteContent, setNoteContent] = useState('');

  const [experienceTarget, setExperienceTarget] = useState<{id: string; key: number}>({id: '', key: 0});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const clearFilters = () => {
    setSearch('');
    setProjectFilter('');
    setDomainFilter('');
    setFiltersOpen(false);
  };
  useLibraryTarget('knowledge', ({kind, id}) => {
    clearFilters();
    setEdrFormOpen(false);
    setNoteFormOpen(false);
    if (kind === 'experience') setExperienceTarget(previous => ({id, key: previous.key + 1}));
    if (kind === 'decision') setSelectedDecisionId(id);
    if (kind === 'note') setSelectedNoteId(id);
    if (kind === 'history') setSelectedIssueId(id);
    setTab(kind === 'decision' ? 'edr' : kind === 'note' ? 'notes' : kind);
  });

  const q = search.trim().toLowerCase();

  const matchesScope = (project: string, domain: string) =>
    (!projectFilter || project === projectFilter) && (!domainFilter || domain === domainFilter);
  const matchesQuery = (...fields: Array<string | undefined>) =>
    !q || fields.some((field) => field?.toLowerCase().includes(q));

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

  const filteredDecisions = data.decisions.filter((decision) =>
    matchesScope(decision.project, decision.domain) &&
    matchesQuery(decision.title, decision.project, decision.domain, decision.finalDecision,
      decision.alternativesRejected, decision.rationaleAndApprovers, decision.version, decision.decisiveEvidence)
  );
  const filteredNotes = data.notes
    .filter((note) => matchesScope(note.project, note.category) &&
      matchesQuery(note.title, note.content, note.project, note.category))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  const closedIssues = data.workItems.filter((issue) =>
    issue.kind === 'issue' && issue.status === '已关闭' &&
    matchesScope(issue.project, issue.category) &&
    matchesQuery(issue.id, issue.title, issue.project, issue.category, issue.rootCause,
      issue.closeConclusion, issue.symptom, issue.description, issue.correctiveAction, issue.verificationEvidence)
  );

  const selectedDecision = filteredDecisions.find((d) => d.id === selectedDecisionId) ?? filteredDecisions[0];
  const selectedNote = filteredNotes.find((n) => n.id === selectedNoteId) ?? filteredNotes[0];
  const selectedIssue = closedIssues.find((issue) => issue.id === selectedIssueId) ?? closedIssues[0];

  const openCreateEdr = () => {
    setEditingEdrId(null);
    setEdrTitle('');
    setEdrProj(data.settings.activeProject || data.projects[0]?.name || 'E68');
    setEdrDomain(categories[0] ?? '电源/功耗');
    setEdrVersion('');
    setEdrFinal('');
    setEdrEvidence('');
    setEdrAlt('');
    setEdrRat('');
    setEdrFormOpen(true);
  };

  const openEditEdr = (dec: EngineeringDecision) => {
    setEditingEdrId(dec.id);
    setEdrTitle(dec.title);
    setEdrProj(dec.project);
    setEdrDomain(dec.domain);
    setEdrVersion(dec.version ?? '');
    setEdrFinal(dec.finalDecision);
    setEdrEvidence(dec.decisiveEvidence ?? '');
    setEdrAlt(dec.alternativesRejected);
    setEdrRat(dec.rationaleAndApprovers);
    setEdrFormOpen(true);
  };

  const handleSaveEdr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!edrTitle.trim()) return;
    const existing = editingEdrId
      ? data.decisions.find((d) => d.id === editingEdrId)
      : undefined;
    const saved = upsertDecision({
      id: editingEdrId ?? undefined,
      title: edrTitle.trim(),
      project: edrProj,
      domain: edrDomain,
      version: edrVersion.trim() || undefined,
      finalDecision: edrFinal.trim(),
      decisiveEvidence: edrEvidence.trim() || undefined,
      isSample: existing?.isSample,
      alternativesRejected: edrAlt.trim(),
      rationaleAndApprovers: edrRat.trim(),
      attachments: existing?.attachments ?? [],
      sourceItemId: existing?.sourceItemId,
    });
    clearFilters();
    setSelectedDecisionId(saved.id);
    setEdrFormOpen(false);
    setEditingEdrId(null);
    showNotice(editingEdrId ? '已更新工程决策（EDR）' : '已记录工程决策（EDR）');
  };

  const openCreateNote = () => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteProj(data.settings.activeProject || data.projects[0]?.name || 'E68');
    setNoteCat('调试记录');
    setNoteContent('');
    setNoteFormOpen(true);
  };

  const openEditNote = (note: QuickNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteProj(note.project);
    setNoteCat(note.category);
    setNoteContent(note.content);
    setNoteFormOpen(true);
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    const existing = editingNoteId
      ? data.notes.find((n) => n.id === editingNoteId)
      : undefined;
    const saved = upsertNote({
      id: editingNoteId ?? undefined,
      title: noteTitle.trim(),
      project: noteProj,
      category: noteCat,
      content: noteContent.trim(),
      pinned: existing?.pinned,
    });
    clearFilters();
    setSelectedNoteId(saved.id);
    setNoteFormOpen(false);
    setEditingNoteId(null);
    showNotice(editingNoteId ? '已更新快速笔记' : '已保存快速笔记');
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-7 xl:px-10 py-5 pb-24 md:pb-14 space-y-5">
      <LibraryHeader />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="搜索知识库"
            placeholder="搜索标题、器件或关键词"
            className="workbench-input !w-56 !pl-8 !py-1.5"
          />
          </div>
          <button type="button" aria-expanded={filtersOpen} className={actionClass} onClick={() => setFiltersOpen(!filtersOpen)}>
            {[projectFilter, domainFilter].filter(Boolean).join(' · ') || '筛选'}
          </button>
          {(search || projectFilter || domainFilter) && (
            <button type="button" className="px-1 py-1.5 text-xs text-[var(--accent)] hover:underline"
              onClick={clearFilters}>清除筛选</button>
          )}
          {filtersOpen && <>
          <select aria-label="筛选项目" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)} className="workbench-select !w-auto">
            <option value="">所有项目</option>
            {projectOptions.map((project) => <option key={project}>{project}</option>)}
          </select>
          <select aria-label="筛选领域" value={domainFilter} onChange={(event) => setDomainFilter(event.target.value)} className="workbench-select !w-auto">
            <option value="">所有领域</option>
            {domainOptions.map((domain) => <option key={domain}>{domain}</option>)}
          </select>
          </>}
        </div>
        <div
          role="tablist"
          aria-label="知识库子分类"
          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[var(--bg-subtle)] p-1"
        >
          {(
            [
              { id: 'edr', label: `工程决策 (${filteredDecisions.length})` },
              {
                id: 'experience',
                label:
                  pendingKnowledgeItems.length > 0
                    ? `工程经验 (${filteredExperiences.length} · 待沉淀 ${pendingKnowledgeItems.length})`
                    : `工程经验 (${filteredExperiences.length})`,
              },
              { id: 'notes', label: `快速笔记 (${filteredNotes.length})` },
              { id: 'history', label: `历史问题 (${closedIssues.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>


      </div>

      {/* TAB 1: Engineering Decision Records (EDR) */}
      {tab === 'edr' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => (edrFormOpen ? setEdrFormOpen(false) : openCreateEdr())}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
            >
              <Plus className="h-3.5 w-3.5" />
              {edrFormOpen ? '收起表单' : '记一条工程决策'}
            </button>
          </div>

          {edrFormOpen && (
            <form onSubmit={handleSaveEdr} className="workbench-card p-4 space-y-3 text-xs">
              <div className="font-semibold text-[var(--text-primary)]">
                {editingEdrId ? '编辑工程决策（EDR）' : '新建工程决策（EDR）'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={edrTitle}
                  onChange={(e) => setEdrTitle(e.target.value)}
                  placeholder="决策标题（如：B1 版下桥驱动电阻选型）"
                  required
                  className="workbench-input sm:col-span-2"
                />
                <select
                  value={edrProj}
                  onChange={(e) => setEdrProj(e.target.value)}
                  className="workbench-select"
                >
                  {!data.projects.some((project) => project.name === edrProj) && <option>{edrProj}</option>}
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={edrDomain}
                  onChange={(e) => setEdrDomain(e.target.value)}
                  className="workbench-select"
                >
                  {!categories.includes(edrDomain) && (
                    <option value={edrDomain}>{edrDomain}</option>
                  )}
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <input value={edrVersion} onChange={(event) => setEdrVersion(event.target.value)}
                aria-label="适用项目版本" placeholder="适用项目版本（例如 B1）" className="workbench-input" />
              <AutoResizeTextarea
                rows={2}
                value={edrFinal}
                onChange={(e) => setEdrFinal(e.target.value)}
                placeholder="1. 最终结论：决定采用什么方案？"
                className="workbench-textarea"
              />
              <AutoResizeTextarea rows={2} value={edrEvidence}
                onChange={(event) => setEdrEvidence(event.target.value)}
                aria-label="决定性依据" placeholder="决定性依据（例如低温启动最低电压）" className="workbench-textarea" />
              <AutoResizeTextarea
                rows={2}
                value={edrAlt}
                onChange={(e) => setEdrAlt(e.target.value)}
                placeholder="2. 备选与舍弃原因：放弃了哪些方案，为什么？"
                className="workbench-textarea"
              />
              <AutoResizeTextarea
                rows={2}
                value={edrRat}
                onChange={(e) => setEdrRat(e.target.value)}
                placeholder="3. 依据与确认人：计算/波形/评审依据及签核人"
                className="workbench-textarea"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEdrFormOpen(false);
                    setEditingEdrId(null);
                  }}
                  className="rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                >
                  {editingEdrId ? '更新 EDR' : '保存 EDR'}
                </button>
              </div>
            </form>
          )}

          {selectedDecision ? (
            <ReaderLayout label="工程决策结果" results={filteredDecisions.map((decision) => ({
              id: decision.id,
              title: decision.title,
              scope: [decision.project, decision.version, decision.domain].filter(Boolean).join(' · '),
              summary: decision.finalDecision,
            }))} activeId={selectedDecision.id} onSelect={setSelectedDecisionId}>
              <article key={selectedDecision.id} className="workbench-card min-w-0 p-5 sm:p-7 space-y-5">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <ProjectMark colorKey={getProjectColorKey(selectedDecision.project, data.projects)} />
                      {[selectedDecision.project, selectedDecision.version, selectedDecision.domain, selectedDecision.createdAt.slice(0, 10)].filter(Boolean).join(' · ')}
                    </div>
                    <h2 className="mt-1 text-lg font-semibold text-[var(--text-primary)]">{selectedDecision.title}</h2>
                  </div>
                  <details className="text-xs">
                    <summary className="cursor-pointer py-2">管理</summary>
                  <div className="flex items-center gap-2">
                    <button type="button" className={actionClass} onClick={() => openEditEdr(selectedDecision)}>编辑</button>
                    <button type="button" className={actionClass} onClick={() => deleteDecision(selectedDecision.id)}>删除</button>
                  </div>
                  </details>
                </header>
                {(selectedDecision.decisiveEvidence || selectedDecision.rationaleAndApprovers) && (
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--text-muted)]">决定性依据</h3>
                    <p className="mt-1 text-sm">{selectedDecision.decisiveEvidence || selectedDecision.rationaleAndApprovers.split(/\n| ｜ /)[0]}</p>
                  </div>
                )}
                <details className="border-t border-[var(--border-hairline)] pt-3">
                  <summary className="cursor-pointer text-sm font-medium">完整决策、备选方案与附件</summary>
                  <div className="mt-3 space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                    <p className="whitespace-pre-wrap"><strong>最终选择 </strong>{selectedDecision.finalDecision || '暂无结论'}</p>
                    <p className="whitespace-pre-wrap"><strong>其他方案与取舍 </strong>{selectedDecision.alternativesRejected || '暂无记录'}</p>
                    <p className="whitespace-pre-wrap"><strong>依据与确认人 </strong>{selectedDecision.rationaleAndApprovers || '暂无记录'}</p>
                    {selectedDecision.attachments?.length > 0 && <ul className="list-disc pl-5">
                      {selectedDecision.attachments.map((attachment) => <li key={attachment.id}>
                        <button type="button" className="text-[var(--accent)] underline" onClick={() => setPreviewAttachment(attachment)}>{attachment.name}</button>
                      </li>)}
                    </ul>}
                    {selectedDecision.sourceItemId && (
                      <button type="button" className={actionClass} onClick={() => selectItem(selectedDecision.sourceItemId!)}>查看来源工作项</button>
                    )}
                  </div>
                </details>
              </article>
            </ReaderLayout>
          ) : <ReaderEmpty text="暂无匹配的工程决策。" />}
        </div>
      )}

      {tab === 'experience' && <ExperienceTabPanel key={experienceTarget.key} selectedId={experienceTarget.id} setSelectedId={id => setExperienceTarget(previous => ({...previous, id}))} filteredExperiences={filteredExperiences} onSaved={clearFilters} />}

      {tab === 'notes' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => (noteFormOpen ? setNoteFormOpen(false) : openCreateNote())}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
            >
              <Plus className="h-3.5 w-3.5" />
              {noteFormOpen ? '收起表单' : '新建笔记'}
            </button>
          </div>


          {noteFormOpen && (
            <form onSubmit={handleSaveNote} className="workbench-card p-4 space-y-3 text-xs">
              <div className="font-semibold text-[var(--text-primary)]">
                {editingNoteId ? '编辑快速笔记' : '新建快速笔记'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="笔记标题"
                  required
                  className="workbench-input sm:col-span-2"
                />
                <select
                  value={noteProj}
                  onChange={(e) => setNoteProj(e.target.value)}
                  className="workbench-select"
                >
                  {!data.projects.some((project) => project.name === noteProj) && <option>{noteProj}</option>}
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={noteCat}
                  onChange={(e) => setNoteCat(e.target.value)}
                  className="workbench-select"
                >
                  {[...new Set(['会议结论', '调试记录', '器件选型', '通用', noteCat])].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <AutoResizeTextarea
                rows={4}
                maxHeight={520}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="记录要点…"
                className="workbench-textarea leading-relaxed"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNoteFormOpen(false);
                    setEditingNoteId(null);
                  }}
                  className="rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                >
                  {editingNoteId ? '更新笔记' : '保存笔记'}
                </button>
              </div>
            </form>
          )}

          {selectedNote ? (
            <ReaderLayout label="快速笔记结果" results={filteredNotes.map((note) => ({
              id: note.id, title: note.title, scope: [note.project, note.updatedAt.slice(0,10)].join(' · '), summary: note.content || note.title,
            }))} activeId={selectedNote.id} onSelect={setSelectedNoteId}>
              <article key={selectedNote.id} className="workbench-card min-w-0 p-5 sm:p-7 space-y-4">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">{selectedNote.project} · {selectedNote.category} · {selectedNote.updatedAt.slice(0, 10)}</p>
                    <h2 className="mt-1 text-lg font-semibold text-[var(--text-primary)]">{selectedNote.title}</h2>
                  </div>
                  <details className="text-xs">
                    <summary className="cursor-pointer py-2">管理</summary>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={actionClass} onClick={() => upsertNote({ ...selectedNote, pinned: !selectedNote.pinned })}>
                      <Pin className="h-3.5 w-3.5" /> {selectedNote.pinned ? '取消置顶' : '置顶'}
                    </button>
                    <button type="button" className={actionClass} onClick={() => openEditNote(selectedNote)}>编辑</button>
                    <button type="button" className={actionClass} onClick={() => deleteNote(selectedNote.id)}>删除</button>
                  </div>
                  </details>
                </header>
                <details>
                  <summary className="cursor-pointer text-sm font-medium">笔记全文</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-secondary)]">{selectedNote.content}</p>
                </details>
              </article>
            </ReaderLayout>
          ) : <ReaderEmpty text="暂无匹配的笔记。" />}
        </div>
      )}

      {tab === 'history' && (selectedIssue ? (
        <ReaderLayout label="历史问题结果" results={closedIssues.map((issue) => ({
          id: issue.id, title: issue.title, scope: [issue.project, issue.category].join(' · '),
          summary: issue.closeConclusion || issue.symptom || issue.title,
        }))} activeId={selectedIssue.id} onSelect={setSelectedIssueId}>
          <article key={selectedIssue.id} className="workbench-card min-w-0 p-5 sm:p-7 space-y-4">
            <p className="text-xs text-[var(--text-muted)]">
              {selectedIssue.project} · {selectedIssue.category} · 关闭于 {selectedIssue.doneDate ?? selectedIssue.updatedAt.slice(0, 10)}
            </p>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">{selectedIssue.title}</h2>
            {selectedIssue.correctiveAction && <p className="rounded-lg bg-[var(--accent-soft)] p-4 text-sm"><strong>整改 </strong>{selectedIssue.correctiveAction}</p>}
            {selectedIssue.rootCause && <p className="text-sm"><strong>根因 </strong>{selectedIssue.rootCause}</p>}

            {(selectedIssue.verificationEvidence || selectedIssue.closeConclusion || selectedIssue.symptom) && <details className="border-t border-[var(--border-hairline)] pt-3">
              <summary className="cursor-pointer text-sm font-medium">现象、关闭结论与验证依据</summary>
              <p className="mt-2 whitespace-pre-wrap text-sm">{selectedIssue.symptom}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm">{selectedIssue.closeConclusion}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{selectedIssue.verificationEvidence}</p>
            </details>}
            <button type="button" className={actionClass} onClick={() => selectItem(selectedIssue.id)}>查看问题 {selectedIssue.id}</button>
          </article>
        </ReaderLayout>
      ) : <ReaderEmpty text="暂无匹配的历史问题。" />)}
    </div>
  );
}

const actionClass = 'inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]';
