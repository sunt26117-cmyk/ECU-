import { useLibraryTarget } from '../../navigation/LibraryNavigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  FileText,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { resolveEcrConfig } from '../../engines/workspaceConfigEngine';
import { storeBrowserFile } from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { AttachmentMeta, CollabContact, GuideRun, SceneGuide } from '../../types/schema';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';
import { OfflineFilePreviewPane } from '../common/OfflineFilePreviewPane';
import { LibraryHeader } from '../layout/LibraryHeader';
import { GuideSteps } from '../guide/GuideSteps';

type GuideTab = 'center' | 'contacts';


function countDone(run: GuideRun) {
  return run.steps.filter((step) => step.done).length;
}

const secondaryButton = 'rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]';
const primaryButton = 'rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-sm font-medium text-[var(--on-accent)] hover:brightness-[0.92] disabled:opacity-50';

export function GuideView() {
  const {
    data,
    saveGuideRun,
    upsertSceneGuide,
    deleteSceneGuide,
    reorderSceneGuide,
    upsertContact,
    deleteContact,
    setPreviewAttachment,
    showNotice,
  } = useWorkspace();

  const [tab, setTab] = useState<GuideTab>('center');
  const [query, setQuery] = useState('');
  const [selectedGuideId, setSelectedGuideId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [runChoices, setRunChoices] = useState<Record<string, string | null>>({});
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [contactRole, setContactRole] = useState('');


  // Add / Edit guide form
  const [editingGuideMode, setEditingGuideMode] = useState<'none' | 'create' | 'edit'>('none');
  const [editingGuideId, setEditingGuideId] = useState('');
  const [gTitle, setGTitle] = useState('');
  const [gPurpose, setGPurpose] = useState('');
  const [gInputs, setGInputs] = useState('');
  const [gSteps, setGSteps] = useState('');
  const [gWho, setGWho] = useState('');
  const [gOutputs, setGOutputs] = useState('');
  const [gPitfalls, setGPitfalls] = useState('');

  // Add / Edit contact form
  const [contactFormOpen, setContactFormOpen] = useState(false);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [cScene, setCScene] = useState('');
  const [cDept, setCDept] = useState('');
  const [cRole, setCRole] = useState('');
  const [cPerson, setCPerson] = useState('');
  const [cBackup, setCBackup] = useState('');
  const [cLeadDays, setCLeadDays] = useState(3);
  const [cMaterials, setCMaterials] = useState('');
  const [cTips, setCTips] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfPairInputRef = useRef<HTMLInputElement | null>(null);
  const [pairingDocId, setPairingDocId] = useState<string | null>(null);

  const ecrPersonnel = useMemo(
    () => resolveEcrConfig(data.customConfig).personnel,
    [data.customConfig]
  );

  const project = data.projects.find((entry) => entry.id === projectId)
    ?? data.projects.find((entry) => entry.name === data.settings.activeProject)
    ?? data.projects[0];

  const runsByGuide = new Map<string, GuideRun[]>();
  for (const run of data.guideRuns ?? []) {
    if (run.projectId !== project?.id) continue;
    const runs = runsByGuide.get(run.guideId) ?? [];
    runs.push(run);
    runsByGuide.set(run.guideId, runs);
  }
  for (const runs of runsByGuide.values()) {
    runs.sort((left, right) => right.startedAt.localeCompare(left.startedAt));
  }

  const liveGuideIds = new Set(data.sceneGuides.map((guide) => guide.id));
  const archivedGuides = Array.from(runsByGuide)
    .filter(([guideId]) => !liveGuideIds.has(guideId))
    .map(([, runs]) => runs[0].snapshot);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredGuides = [...data.sceneGuides, ...archivedGuides].filter((guide) =>
    !normalizedQuery ||
    [guide.title, guide.purpose, guide.inputsNeeded, guide.outputsExpected, ...guide.steps, ...guide.whoToInvolve, ...guide.commonPitfalls, ...guide.keywords, ...guide.docs.map((doc) => doc.name)]
      .some((value) => value?.toLowerCase().includes(normalizedQuery))
  );

  const currentGuide =
    filteredGuides.find((guide) => guide.id === selectedGuideId) ?? filteredGuides[0];
  const directory = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = directory.current;
    const row = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !row) return;
    const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (offset < 0 || offset + row.offsetHeight > list.clientHeight) list.scrollTop += offset - 8;
  }, [tab, currentGuide?.id, normalizedQuery]);
  const liveGuide = data.sceneGuides.find((guide) => guide.id === currentGuide?.id);
  const runs = currentGuide ? runsByGuide.get(currentGuide.id) ?? [] : [];
  const resumeRun = runs.find((run) => !run.completedAt) ?? runs[0];
  const runChoiceKey = JSON.stringify([project?.id, currentGuide?.id]);
  const chosenRun = runs.find((run) => run.id === runChoices[runChoiceKey]);
  const activeRun = chosenRun ?? (liveGuide ? undefined : resumeRun);
  const displayedGuide = activeRun?.snapshot ?? currentGuide;
  const activePreviewDoc = editingGuideMode === 'none'
    ? displayedGuide?.docs.find((doc) => doc.id === selectedDocId)
    : undefined;

  const openRun = (id: string | null) => {
    setRunChoices((previous) => ({ ...previous, [runChoiceKey]: id }));
    setSelectedDocId(null);
  };

  const [sorting, setSorting] = useState(false);
  useLibraryTarget('guide', target => {
    if (target.kind === 'contacts') {
      setContactRole('');
      setTab('contacts');
      return;
    }
    const { id } = target;
    setTab('center');
    setEditingGuideMode('none');
    setQuery('');
    setSelectedGuideId(id);
    setSelectedDocId(null);
    setRunChoices(previous => ({...previous, [JSON.stringify([project?.id, id])]: null}));
  });

  const startRun = () => {
    if (!project || !liveGuide?.steps.length) return;
    const now = new Date().toISOString();
    const id = `gr_${crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
    const run: GuideRun = {
      id,
      projectId: project.id,
      guideId: liveGuide.id,
      snapshot: structuredClone(liveGuide),
      steps: liveGuide.steps.map((text, index) => ({
        id: `${id}_${index + 1}`,
        text,
        done: false,
      })),
      activeIndex: 0,
      startedAt: now,
      updatedAt: now,
    };
    saveGuideRun(run);
    openRun(run.id);
  };

  const browseStep = (index: number) => {
    if (!activeRun || activeRun.activeIndex === index) return;
    saveGuideRun({ ...activeRun, activeIndex: index, updatedAt: new Date().toISOString() });
  };

  const checkStep = (id: string, done: boolean) => {
    if (!activeRun) return;
    const steps = activeRun.steps.map((step) => step.id === id ? { ...step, done } : step);
    const now = new Date().toISOString();
    saveGuideRun({
      ...activeRun,
      steps,
      updatedAt: now,
      completedAt: steps.every((step) => step.done) ? activeRun.completedAt ?? now : undefined,
    });
  };

  const openCreateGuide = () => {
    setEditingGuideMode('create');
    setGTitle('');
    setGPurpose('');
    setGInputs('');
    setGSteps('');
    setGWho('');
    setGOutputs('');
    setGPitfalls('');
  };

  const openEditGuide = (g: SceneGuide) => {
    setEditingGuideMode('edit');
    setEditingGuideId(g.id);
    setGTitle(g.title);
    setGPurpose(g.purpose);
    setGInputs(g.inputsNeeded);
    setGSteps(g.steps.join('\n'));
    setGWho(g.whoToInvolve.join('、'));
    setGOutputs(g.outputsExpected);
    setGPitfalls(g.commonPitfalls.join('\n'));
  };

  const handleSaveGuide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gTitle.trim()) return;
    const existing = editingGuideMode === 'edit'
      ? data.sceneGuides.find((guide) => guide.id === editingGuideId)
      : undefined;
    if (editingGuideMode === 'edit' && !existing) return;
    const nextGuide: SceneGuide = {
      id: existing ? existing.id : `sg_custom_${Date.now()}`,
      title: gTitle.trim(),
      categories: existing ? existing.categories : ['综合事务'],
      keywords: existing
        ? Array.from(new Set([...existing.keywords, gTitle.trim()]))
        : [gTitle.trim()],
      purpose: gPurpose.trim(),
      inputsNeeded: gInputs.trim(),
      steps: gSteps
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      whoToInvolve: gWho
        .split(/[,，、\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
      outputsExpected: gOutputs.trim(),
      commonPitfalls: gPitfalls
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      docs: existing ? existing.docs : [],
      isBuiltin: existing ? existing.isBuiltin : false,
      updatedAt: new Date().toISOString(),
    };
    upsertSceneGuide(nextGuide);
    setQuery('');
    setSelectedGuideId(nextGuide.id);
    setEditingGuideMode('none');
    showNotice(existing ? `已更新流程「${nextGuide.title}」` : `已新增流程「${nextGuide.title}」`);
  };

  const handleUploadGuideDoc = async (guide: SceneGuide, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const metas: AttachmentMeta[] = [];
    for (const f of Array.from(files)) {
      const m = await storeBrowserFile(f);
      metas.push(m);
    }
    upsertSceneGuide({
      ...guide,
      docs: [...guide.docs, ...metas],
      updatedAt: new Date().toISOString(),
    });
    if (metas[0]) setSelectedDocId(metas[0].id);
    showNotice(`已离线挂载 ${metas.length} 份参考文档`);
  };

  const handleBindPairedPdf = async (
    guide: SceneGuide,
    docId: string,
    file: File | undefined
  ) => {
    if (!file) return;
    const pdfMeta = await storeBrowserFile(file);
    upsertSceneGuide({
      ...guide,
      docs: guide.docs.map((d) =>
        d.id === docId
          ? { ...d, pairedPdfId: pdfMeta.id, pairedPdfName: pdfMeta.name }
          : d
      ),
      updatedAt: new Date().toISOString(),
    });
    setPairingDocId(null);
    setSelectedDocId(docId);
    showNotice('已绑定配套 PDF，右侧已自动切换为纯离线预览');
  };

  const openCreateContact = () => {
    setEditingContactId(null);
    setCScene('');
    setCDept('');
    setCRole(ecrPersonnel.some((entry) => entry.role === contactRole) ? contactRole : '');
    setCPerson('');
    setCBackup('');
    setCLeadDays(3);
    setCMaterials('');
    setCTips('');
    setContactFormOpen(true);
  };

  const openEditContact = (c: CollabContact) => {
    setEditingContactId(c.id);
    setCScene(c.scene);
    setCDept(c.department);
    setCRole(c.ecrRole ?? '');
    setCPerson(c.primaryPerson);
    setCBackup(c.backupPerson ?? '');
    setCLeadDays(c.leadTimeDays);
    setCMaterials(c.requiredMaterials.join('，'));
    setCTips(c.tips ?? '');
    setContactFormOpen(true);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cScene.trim()) return;
    const contact: CollabContact = {
      id: editingContactId ?? `cc_${Date.now()}`,
      scene: cScene.trim(),
      department: cDept.trim() || '相关部门',
      ecrRole: cRole || undefined,
      primaryPerson: cPerson.trim(),
      backupPerson: cBackup.trim() || undefined,
      leadTimeDays: Number(cLeadDays) || 1,
      requiredMaterials: cMaterials
        .split(/[,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
      tips: cTips.trim() || undefined,
    };
    upsertContact(contact);
    setContactFormOpen(false);
    setEditingContactId(null);
    showNotice(
      editingContactId
        ? '已更新协作接口人配置'
        : '已添加协作地图接口人（ECR 矩阵与等待对象将自动联动）'
    );
  };

  const visibleContacts = contactRole
    ? data.contacts.filter((contact) => contact.ecrRole === contactRole ||
      [contact.department, contact.scene, contact.primaryPerson].includes(contactRole))
    : data.contacts;
  const totalDocs = data.sceneGuides.reduce((acc, g) => acc + g.docs.length, 0);

  return (
    <div className="mx-auto w-full max-w-[1680px] px-4 sm:px-7 xl:px-10 py-5 pb-20 md:pb-8 space-y-4">
      <LibraryHeader />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="流程与指南子视图"
          className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1"
        >
          {(
            [
              {
                id: 'center',
                label: `流程与离线文档 (${data.sceneGuides.length} · ${totalDocs}文档)`,
              },
              { id: 'contacts', label: `协作地图 (${data.contacts.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => {
                setContactRole('');
                setTab(t.id);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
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

      {tab === 'center' && (
        <div className={`workbench-card grid grid-cols-1 items-start overflow-clip ${activePreviewDoc
          ? 'lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1.15fr)_minmax(20rem,1fr)]'
          : 'lg:grid-cols-[15rem_minmax(0,1fr)]'}`}>
          <aside className="lg:sticky lg:top-3 border-b lg:border-b-0 lg:border-r border-[var(--border-hairline)] flex flex-col bg-[var(--bg-canvas)]/55">
            <div className="p-3 border-b border-[var(--border-hairline)] space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜流程或文档名…"
                  className="workbench-input !pl-8 !py-1.5"
                />
              </div>
              <button
                type="button"
                onClick={openCreateGuide}
                className={`inline-flex items-center gap-1 whitespace-nowrap ${secondaryButton}`}
              >
                <Plus className="h-3.5 w-3.5" />
                新建流程
              </button>
              {!normalizedQuery && <button type="button" aria-pressed={sorting} className="ml-3 text-xs" onClick={() => setSorting(!sorting)}>{sorting ? '完成排序' : '排序'}</button>}
            </div>

            <div ref={directory} className="flex-1 overflow-y-auto p-2 space-y-0.5 max-h-36 lg:max-h-[52vh]">
              {filteredGuides.map((g, idx) => {
                const isSelected = currentGuide?.id === g.id && editingGuideMode !== 'create';
                const canReorder = sorting && !normalizedQuery && liveGuideIds.has(g.id);
                const guideRuns = runsByGuide.get(g.id) ?? [];
                const directoryRun = guideRuns.find((run) => run.id === runChoices[JSON.stringify([project?.id, g.id])])
                  ?? guideRuns.find((run) => !run.completedAt) ?? guideRuns[0];
                return (
                  <div
                    key={g.id}
                    className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-active)] text-[var(--accent)] font-medium'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGuideId(g.id);
                        const layout = directory.current?.closest('.workbench-card');
                        if (layout && layout.getBoundingClientRect().top < 0) {
                          layout.scrollIntoView({ block: 'start' });
                        }
                        setSelectedDocId(null);
                        setEditingGuideMode('none');
                      }}
                      aria-current={isSelected ? 'true' : undefined}
                      className="flex flex-1 items-center justify-between gap-1.5 min-w-0 text-left text-sm py-1"
                    >
                      <span className="min-w-0">
                        <span className="block [overflow-wrap:anywhere]">{g.title}</span>
                        {directoryRun && (
                          <span className="block text-xs text-[var(--text-muted)]">
                            {directoryRun.completedAt ? '已完成' : '进行中'} · {countDone(directoryRun)}/{directoryRun.steps.length} 步
                          </span>
                        )}
                      </span>
                    </button>

                    {canReorder && (
                      <div className="flex items-center shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => reorderSceneGuide(g.id, 'up')}
                          aria-label={`上移流程 ${g.title}`}
                          className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === data.sceneGuides.length - 1}
                          onClick={() => reorderSceneGuide(g.id, 'down')}
                          aria-label={`下移流程 ${g.title}`}
                          className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          <div className="@container [overflow-wrap:anywhere] min-w-0 space-y-4 p-4 sm:p-6">
            {editingGuideMode !== 'none' ? (
              <form onSubmit={handleSaveGuide} className="space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {editingGuideMode === 'create' ? '新建工程流程指南' : '编辑流程指南'}
                  </h2>
                </div>
                <label className="block space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">流程名称</span>
                  <input
                    type="text"
                    value={gTitle}
                    onChange={(e) => setGTitle(e.target.value)}
                    placeholder="如：高低温可靠性试验准备"
                    required
                    className="workbench-input"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">Q1 · 核心目标</span>
                  <input
                    type="text"
                    value={gPurpose}
                    onChange={(e) => setGPurpose(e.target.value)}
                    placeholder="为什么要做？解决什么风险？"
                    className="workbench-input"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">Q2 · 开始前必备输入</span>
                  <input
                    type="text"
                    value={gInputs}
                    onChange={(e) => setGInputs(e.target.value)}
                    placeholder="原理图 / 样机编号 / 测试规范…"
                    className="workbench-input"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">
                    Q3 · 关键执行步骤（每行 1 步）
                  </span>
                  <AutoResizeTextarea
                    rows={4}
                    value={gSteps}
                    onChange={(e) => setGSteps(e.target.value)}
                    className="workbench-textarea"
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[var(--text-secondary)] font-medium">Q4 · 协同角色</span>
                    <input
                      type="text"
                      value={gWho}
                      onChange={(e) => setGWho(e.target.value)}
                      placeholder="用顿号或逗号分隔"
                      className="workbench-input"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[var(--text-secondary)] font-medium">Q5 · 交付标准</span>
                    <input
                      type="text"
                      value={gOutputs}
                      onChange={(e) => setGOutputs(e.target.value)}
                      placeholder="测试报告 / 签核单…"
                      className="workbench-input"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">
                    Q6 · 常见工程坑（每行 1 条，将自动提示至任务抽屉）
                  </span>
                  <AutoResizeTextarea
                    rows={3}
                    value={gPitfalls}
                    onChange={(e) => setGPitfalls(e.target.value)}
                    className="workbench-textarea"
                  />
                </label>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingGuideMode('none')}
                    className="rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    保存流程
                  </button>
                </div>
              </form>
            ) : displayedGuide ? (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                  <div>
                    <h2 className="text-2xl font-semibold text-[var(--text-primary)]">
                      {displayedGuide.title}
                    </h2>
                    <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {displayedGuide.categories.join(' / ')}
                    </div>
                  </div>
                  {!activeRun && liveGuide && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditGuide(liveGuide)}
                        className={`inline-flex items-center gap-1 ${secondaryButton}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        编辑
                      </button>
                      {!liveGuide.isBuiltin && (
                        <button
                          type="button"
                          onClick={() => deleteSceneGuide(liveGuide.id)}
                          aria-label={`删除流程 ${liveGuide.title}`}
                          className="rounded-lg border border-[var(--border-control)] p-2 text-[var(--text-muted)] hover:bg-[var(--sem-red-soft)] hover:text-[var(--sem-red-text)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 whitespace-nowrap">
                <span className="text-xs font-medium text-[var(--text-secondary)]">执行项目</span>
                <select
                  className="workbench-select !w-auto max-w-40"
                  value={project?.id ?? ''}
                  onChange={(event) => {
                    setProjectId(event.target.value);
                    setSelectedDocId(null);
                  }}
                  disabled={!data.projects.length}
                >
                  {data.projects.length === 0 && <option value="">暂无项目</option>}
                  {data.projects.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                </select>
              </label>
                  {activeRun && (
                    <>
                      <span role="status" className="text-sm font-semibold text-[var(--text-primary)]">
                        {activeRun.completedAt ? '已完成' : '进行中'} · {countDone(activeRun)}/{activeRun.steps.length} 步
                      </span>
                      {liveGuide && (
                        <button type="button" className={secondaryButton} onClick={() => openRun(null)}>查看模板</button>
                      )}
                    </>
                  )}
                  {!activeRun && resumeRun && (
                    <button type="button" className={primaryButton} onClick={() => openRun(resumeRun.id)}>
                      {resumeRun.completedAt ? '查看上次执行' : '继续上次执行'} · {countDone(resumeRun)}/{resumeRun.steps.length}
                    </button>
                  )}
                  {!activeRun && liveGuide && liveGuide.steps.length > 0 && (
                    <button
                      type="button"
                      className={resumeRun ? secondaryButton : primaryButton}
                      disabled={!project}
                      onClick={startRun}
                    >
                      {resumeRun ? '新建执行批次' : '开始执行'}
                    </button>
                  )}
                  {runs.length > 1 && (
                    <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      执行批次
                      <select
                        value={activeRun?.id ?? ''}
                        className="workbench-select"
                        onChange={(event) => openRun(event.target.value || null)}
                      >
                        {liveGuide && <option value="">流程模板</option>}
                        {runs.map((run, index) => (
                          <option key={run.id} value={run.id}>
                            批次 {runs.length - index} · {new Date(run.startedAt).toLocaleDateString()} · {countDone(run)}/{run.steps.length}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <GuideSteps key={activeRun?.id ?? displayedGuide.id}
                  guide={displayedGuide}
                  run={activeRun}
                  onBrowseStep={browseStep}
                  onCheckStep={checkStep}
                  onOpenContacts={(role) => {
                    setContactRole(role);
                    setTab('contacts');
                  }}
                />

                {/* Dual-Bound Reference Docs Section */}
                <details key={"documents-" + displayedGuide.id} className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
                  <summary className="cursor-pointer text-sm font-medium">关联离线参考文档 / SOP（{displayedGuide.docs.length}）</summary>
                  <div className="flex items-center justify-between gap-2">
                    {!activeRun && liveGuide && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            handleUploadGuideDoc(displayedGuide, e.target.files);
                            e.target.value = '';
                          }}
                        />
                        <input
                          ref={pdfPairInputRef}
                          type="file"
                          accept="application/pdf,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            if (pairingDocId) {
                              handleBindPairedPdf(
                                displayedGuide,
                                pairingDocId,
                                e.target.files?.[0]
                              );
                            }
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] whitespace-nowrap"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          挂载文档
                        </button>
                      </>
                    )}
                  </div>

                  {displayedGuide.docs.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-[var(--border-control)] p-4 text-center text-xs text-[var(--text-muted)]">
                      暂无参考文档。
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {displayedGuide.docs.map((doc) => {
                        const isOffice = /\.(docx?|xlsx?|pptx?)$/i.test(doc.name);
                        const isSelected = selectedDocId === doc.id;
                        return (
                          <div
                            key={doc.id}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                              isSelected
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedDocId(isSelected ? null : doc.id)}
                              aria-expanded={isSelected}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left"
                            >
                              <FileText className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                              <div className="min-w-0">
                                <div className="truncate font-medium text-[var(--text-primary)]">
                                  {doc.name}
                                </div>
                                {doc.pairedPdfName && (
                                  <div className="text-xs text-[var(--sem-green-text)] truncate">
                                    配套 PDF：{doc.pairedPdfName}
                                  </div>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              {isOffice && !activeRun && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPairingDocId(doc.id);
                                    pdfPairInputRef.current?.click();
                                  }}
                                  className="text-xs text-[var(--accent)] hover:underline whitespace-nowrap"
                                >
                                  配 PDF
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPreviewAttachment(doc)}
                                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
                              >
                                全屏
                              </button>
                              {!activeRun && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    upsertSceneGuide({
                                      ...displayedGuide,
                                      docs: displayedGuide.docs.filter((d) => d.id !== doc.id),
                                    })
                                  }
                                  aria-label={`移除文档 ${doc.name}`}
                                  className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </details>
              </>
            ) : (
              <p className="py-12 text-center text-xs text-[var(--text-muted)]">
                无匹配流程，可清空搜索词或点击左侧「新建工作流程」。
              </p>
            )}
          </div>

          {activePreviewDoc && (
            <aside className="flex xl:sticky xl:top-3 h-[min(70vh,720px)] min-w-0 flex-col border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] lg:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3 py-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">资料预览</h3>
                <button
                  type="button"
                  aria-label="关闭资料预览"
                  className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  onClick={() => setSelectedDocId(null)}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <OfflineFilePreviewPane
                attachment={activePreviewDoc}
                compact
                onExpandFullscreen={setPreviewAttachment}
              />
            </aside>
          )}
        </div>
      )}

      {/* TAB 2: Collaboration Contact Map */}
      {tab === 'contacts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {contactRole && (
              <div className="mr-auto flex flex-wrap items-center gap-2">
                <button type="button" className={secondaryButton} onClick={() => setTab('center')}>返回流程</button>
                <span className="text-sm font-semibold text-[var(--text-primary)]">{contactRole}</span>
                <button type="button" className={secondaryButton} onClick={() => setContactRole('')}>查看全部接口人</button>
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                contactFormOpen ? setContactFormOpen(false) : openCreateContact()
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
            >
              <Plus className="h-3.5 w-3.5" />
              {contactFormOpen ? '收起表单' : '新增接口人'}
            </button>
          </div>

          {contactFormOpen && (
            <form
              onSubmit={handleSaveContact}
              className="workbench-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
            >
              <input
                type="text"
                value={cScene}
                onChange={(e) => setCScene(e.target.value)}
                placeholder="协作场景（如：三防漆与环境可靠性测试）"
                required
                className="workbench-input"
              />
              <input
                type="text"
                value={cDept}
                onChange={(e) => setCDept(e.target.value)}
                placeholder="所属部门"
                className="workbench-input"
              />
              <input
                type="text"
                value={cPerson}
                onChange={(e) => setCPerson(e.target.value)}
                placeholder="主接口人姓名（选填，留空则仅显示角色）"
                className="workbench-input"
              />
              <input
                type="text"
                value={cBackup}
                onChange={(e) => setCBackup(e.target.value)}
                placeholder="备份接口人（可选）"
                className="workbench-input"
              />
              <select
                value={cRole}
                onChange={(e) => setCRole(e.target.value)}
                className="workbench-select"
              >
                <option value="">映射 ECR 角色（可选）</option>
                {ecrPersonnel.map((p) => (
                  <option key={p.role} value={p.role}>
                    {p.role}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={cLeadDays}
                onChange={(e) => setCLeadDays(Number(e.target.value))}
                placeholder="提前沟通天数"
                className="workbench-input font-mono-num"
              />
              <input
                type="text"
                value={cMaterials}
                onChange={(e) => setCMaterials(e.target.value)}
                placeholder="必备材料（用逗号分隔）"
                className="sm:col-span-2 workbench-input"
              />
              <input
                type="text"
                value={cTips}
                onChange={(e) => setCTips(e.target.value)}
                placeholder="推进避坑技巧（可选）"
                className="sm:col-span-2 workbench-input"
              />
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setContactFormOpen(false);
                    setEditingContactId(null);
                  }}
                  className="rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                >
                  {editingContactId ? '更新接口人' : '保存接口人'}
                </button>
              </div>
            </form>
          )}

          {contactRole && visibleContacts.length === 0 && (
            <p className="workbench-card p-4 text-sm text-[var(--text-secondary)]">协作地图暂无该角色的接口人。</p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            {visibleContacts.map((c) => {
              const displayTarget = c.primaryPerson.trim() || c.department || c.scene;
              return (
              <div key={c.id} className="workbench-card p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {c.scene}
                    </div>
                    <div className="mt-0.5 text-[var(--text-muted)]">
                      {c.department}
                      {c.primaryPerson.trim()
                        ? ` · ${c.primaryPerson.trim()}`
                        : ' · 未填写具体接口人'}
                      {c.backupPerson?.trim() ? ` / 备：${c.backupPerson.trim()}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded bg-[var(--sem-amber-soft)] px-2 py-0.5 font-mono-num font-medium text-[var(--sem-amber-text)]">
                      提前 {c.leadTimeDays} 天
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditContact(c)}
                      aria-label={`编辑联系人 ${displayTarget}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteContact(c.id)}
                      aria-label={`删除联系人 ${displayTarget}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--sem-red-soft)] hover:text-[var(--sem-red-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {c.ecrRole && (
                  <div className="inline-flex items-center rounded bg-[var(--sem-teal-soft)] px-2 py-0.5 text-xs font-medium text-[var(--sem-teal-text)]">
                    ECR 角色：{c.ecrRole}
                  </div>
                )}

                {c.requiredMaterials.length > 0 && (
                  <div className="text-[var(--text-secondary)]">
                    必备材料：{c.requiredMaterials.join(' · ')}
                  </div>
                )}

                {c.tips && (
                  <div className="text-xs text-[var(--text-muted)] leading-relaxed border-t border-[var(--border-hairline)] pt-2">
                    避坑提示：{c.tips}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
