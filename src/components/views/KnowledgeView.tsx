import React, { useEffect, useMemo, useState } from 'react';
import { Edit3, Pin, Plus, Search, Trash2, X } from 'lucide-react';
import {
  getProjectColorVar,
  resolveWorkCategories,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { EngineeringDecision, QuickNote } from '../../types/schema';
import { ExperienceTabPanel } from '../knowledge/ExperienceTabPanel';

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
  const [edrFinal, setEdrFinal] = useState('');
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

  const q = search.trim().toLowerCase();

  const filteredDecisions = useMemo(
    () =>
      data.decisions.filter(
        (d) =>
          !q ||
          d.title.toLowerCase().includes(q) ||
          d.project.toLowerCase().includes(q) ||
          d.domain.toLowerCase().includes(q) ||
          d.finalDecision.toLowerCase().includes(q)
      ),
    [data.decisions, q]
  );

  const filteredNotes = useMemo(
    () =>
      [...data.notes]
        .filter(
          (n) =>
            !q ||
            n.title.toLowerCase().includes(q) ||
            n.content.toLowerCase().includes(q) ||
            n.project.toLowerCase().includes(q)
        )
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))),
    [data.notes, q]
  );

  const selectedNote = useMemo(
    () => filteredNotes.find((n) => n.id === selectedNoteId) ?? null,
    [filteredNotes, selectedNoteId]
  );

  const closedIssues = useMemo(
    () =>
      data.workItems.filter(
        (w) =>
          w.kind === 'issue' &&
          w.status === '已关闭' &&
          (!q ||
            w.title.toLowerCase().includes(q) ||
            w.project.toLowerCase().includes(q) ||
            (w.rootCause ?? '').toLowerCase().includes(q))
      ),
    [data.workItems, q]
  );

  const openCreateEdr = () => {
    setEditingEdrId(null);
    setEdrTitle('');
    setEdrProj(data.settings.activeProject || data.projects[0]?.name || 'E68');
    setEdrDomain(categories[0] ?? '电源/功耗');
    setEdrFinal('');
    setEdrAlt('');
    setEdrRat('');
    setEdrFormOpen(true);
  };

  const openEditEdr = (dec: EngineeringDecision) => {
    setEditingEdrId(dec.id);
    setEdrTitle(dec.title);
    setEdrProj(dec.project);
    setEdrDomain(dec.domain);
    setEdrFinal(dec.finalDecision);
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
    upsertDecision({
      id: editingEdrId ?? undefined,
      title: edrTitle.trim(),
      project: edrProj,
      domain: edrDomain,
      finalDecision: edrFinal.trim(),
      alternativesRejected: edrAlt.trim(),
      rationaleAndApprovers: edrRat.trim(),
      attachments: existing?.attachments ?? [],
      sourceItemId: existing?.sourceItemId,
    });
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
    upsertNote({
      id: editingNoteId ?? undefined,
      title: noteTitle.trim(),
      project: noteProj,
      category: noteCat,
      content: noteContent.trim(),
      pinned: existing?.pinned,
    });
    setNoteFormOpen(false);
    setEditingNoteId(null);
    showNotice(editingNoteId ? '已更新快速笔记' : '已保存快速笔记');
  };

  return (
    <div className="mx-auto w-full max-w-[1060px] px-4 sm:px-7 py-5 pb-24 md:pb-14 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            工程知识库
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            重要决策留依据，四步法沉淀带适用电路与副作用的工程经验，避免盲目套用。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="按项目/器件/关键词秒搜…"
              className="workbench-input !w-52 !pl-8 !py-1.5"
            />
          </div>

          <div
            role="tablist"
            className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1"
          >
            {(
              [
                { id: 'edr', label: `工程决策 (${data.decisions.length})` },
                {
                  id: 'experience',
                  label:
                    pendingKnowledgeItems.length > 0
                      ? `工程经验 (${data.experiences.length} · 待沉淀 ${pendingKnowledgeItems.length})`
                      : `工程经验 (${data.experiences.length})`,
                },
                { id: 'notes', label: `快速笔记 (${data.notes.length})` },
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
      </header>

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
              <textarea
                rows={2}
                value={edrFinal}
                onChange={(e) => setEdrFinal(e.target.value)}
                placeholder="1. 最终结论：决定采用什么方案？"
                className="workbench-textarea"
              />
              <textarea
                rows={2}
                value={edrAlt}
                onChange={(e) => setEdrAlt(e.target.value)}
                placeholder="2. 备选与舍弃原因：放弃了哪些方案，为什么？"
                className="workbench-textarea"
              />
              <textarea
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

          <div className="space-y-3">
            {filteredDecisions.map((dec) => {
              const pColor = getProjectColorVar(dec.project, data.projects);
              return (
                <article key={dec.id} className="workbench-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                        {dec.title}
                      </h2>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: pColor }}
                        />
                        <span>{dec.project}</span>
                        <span>·</span>
                        <span>{dec.domain}</span>
                        <span>·</span>
                        <span className="font-mono-num">{dec.createdAt.slice(0, 10)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditEdr(dec)}
                        aria-label={`编辑决策 ${dec.title}`}
                        className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDecision(dec.id)}
                        aria-label={`删除决策 ${dec.title}`}
                        className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--sem-red-soft)] hover:text-[var(--sem-red-text)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 text-xs leading-relaxed">
                    <div>
                      <div className="font-medium text-[var(--text-muted)] mb-1">
                        最终结论
                      </div>
                      <p className="text-[var(--text-primary)]">{dec.finalDecision}</p>
                    </div>
                    <div>
                      <div className="font-medium text-[var(--text-muted)] mb-1">
                        备选与舍弃原因
                      </div>
                      <p className="text-[var(--text-secondary)]">
                        {dec.alternativesRejected || '—'}
                      </p>
                    </div>
                    <div>
                      <div className="font-medium text-[var(--text-muted)] mb-1">
                        依据与确认人
                      </div>
                      <p className="text-[var(--text-secondary)]">
                        {dec.rationaleAndApprovers || '—'}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Bounded Engineering Experiences */}
      {tab === 'experience' && <ExperienceTabPanel searchQuery={search} />}

      {/* TAB 3: Quick Notes + Sticky Bottom Shared Action Bar */}
      {tab === 'notes' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--text-muted)]">
              点击任意笔记卡片可选中并在底部快捷置顶、编辑或删除
            </span>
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
                  {['会议结论', '调试记录', '器件选型', '通用'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={4}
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

          <div className="space-y-3">
            {filteredNotes.map((note) => {
              const isSelected = selectedNote?.id === note.id;
              const pColor = getProjectColorVar(note.project, data.projects);
              return (
                <article
                  key={note.id}
                  onClick={() =>
                    setSelectedNoteId((prev) => (prev === note.id ? null : note.id))
                  }
                  className={`workbench-card cursor-pointer p-4 space-y-2 transition-colors ${
                    isSelected
                      ? '!border-[var(--accent)] !bg-[var(--bg-focus-tint)]'
                      : 'hover:border-[var(--border-control)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {note.pinned && (
                          <Pin
                            className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                            aria-label="已置顶"
                          />
                        )}
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {note.title}
                        </h3>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: pColor }}
                        />
                        <span>{note.project}</span>
                        <span>·</span>
                        <span>{note.category}</span>
                        <span>·</span>
                        <span className="font-mono-num">{note.updatedAt.slice(0, 10)}</span>
                      </div>
                    </div>
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => upsertNote({ ...note, pinned: !note.pinned })}
                        aria-label={note.pinned ? '取消置顶' : '置顶笔记'}
                        className={`p-1 rounded ${
                          note.pinned
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditNote(note)}
                        aria-label={`编辑笔记 ${note.title}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNote(note.id)}
                        aria-label={`删除笔记 ${note.title}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--text-secondary)]">
                    {note.content}
                  </pre>
                </article>
              );
            })}
          </div>

          {/* Sticky Bottom Shared Action Bar for Selected Note */}
          {selectedNote && (
            <div className="sticky bottom-4 z-20 mx-auto flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-surface)] px-4 py-2.5 text-xs shadow-lg">
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent)] shrink-0">
                  已选笔记
                </span>
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {selectedNote.title}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    upsertNote({ ...selectedNote, pinned: !selectedNote.pinned })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] px-2.5 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Pin className="h-3.5 w-3.5" />
                  {selectedNote.pinned ? '取消置顶' : '置顶'}
                </button>
                <button
                  type="button"
                  onClick={() => openEditNote(selectedNote)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] px-2.5 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteNote(selectedNote.id);
                    setSelectedNoteId(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--sem-red)]/35 bg-[var(--sem-red-soft)] px-2.5 py-1 text-[var(--sem-red-text)] hover:brightness-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  删除
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedNoteId(null)}
                  aria-label="取消选中笔记"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Closed Issues Archive */}
      {tab === 'history' && (
        <div className="space-y-3">
          {closedIssues.length === 0 ? (
            <div className="workbench-card py-10 text-center text-xs text-[var(--text-muted)]">
              暂无已关闭的历史问题单。
            </div>
          ) : (
            closedIssues.map((iss) => (
              <article key={iss.id} className="workbench-card p-5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => selectItem(iss.id)}
                      className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] text-left"
                    >
                      {iss.id} · {iss.title}
                    </button>
                    <div className="mt-0.5 text-[var(--text-muted)]">
                      {iss.project} · {iss.category} · 关闭于{' '}
                      <span className="font-mono-num">
                        {iss.doneDate ?? iss.updatedAt.slice(0, 10)}
                      </span>
                    </div>
                  </div>
                </div>

                {iss.rootCause && (
                  <p className="text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">根因：</strong>
                    {iss.rootCause}
                  </p>
                )}
                {iss.correctiveAction && (
                  <p className="text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">整改：</strong>
                    {iss.correctiveAction}
                  </p>
                )}
                {iss.verificationEvidence && (
                  <p className="text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">验证依据：</strong>
                    {iss.verificationEvidence}
                  </p>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
