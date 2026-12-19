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
} from 'lucide-react';
import { resolveEcrConfig } from '../../engines/workspaceConfigEngine';
import { storeBrowserFile } from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { AttachmentMeta, CollabContact, SceneGuide } from '../../types/schema';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';
import { OfflineFilePreviewPane } from '../common/OfflineFilePreviewPane';
import { LibraryHeader } from '../layout/LibraryHeader';

type GuideTab = 'center' | 'contacts';

export function GuideView() {
  const {
    data,
    upsertSceneGuide,
    deleteSceneGuide,
    reorderSceneGuide,
    upsertContact,
    deleteContact,
    setPreviewAttachment,
    showNotice,
  } = useWorkspace();

  const [tab, setTab] = useState<GuideTab>(() => {
    const pending = (window as unknown as { __ECU_PENDING_GUIDE_TAB__?: string })
      .__ECU_PENDING_GUIDE_TAB__;
    if (pending === 'contacts') {
      delete (window as unknown as { __ECU_PENDING_GUIDE_TAB__?: string })
        .__ECU_PENDING_GUIDE_TAB__;
      return 'contacts';
    }
    return 'center';
  });

  useEffect(() => {
    const onOpenTab = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === 'contacts' || detail === 'center') {
        delete (window as unknown as { __ECU_PENDING_GUIDE_TAB__?: string })
          .__ECU_PENDING_GUIDE_TAB__;
        setTab(detail);
      }
    };
    window.addEventListener('ecu:open-guide-tab', onOpenTab);
    return () => window.removeEventListener('ecu:open-guide-tab', onOpenTab);
  }, []);
  const [query, setQuery] = useState('');
  const [selectedGuideId, setSelectedGuideId] = useState<string>(
    data.sceneGuides[0]?.id ?? ''
  );
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  // Add / Edit guide form
  const [editingGuideMode, setEditingGuideMode] = useState<'none' | 'create' | 'edit'>('none');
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

  const filteredGuides = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.sceneGuides;
    return data.sceneGuides.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.purpose.toLowerCase().includes(q) ||
        g.keywords.some((k) => k.toLowerCase().includes(q)) ||
        g.docs.some((d) => d.name.toLowerCase().includes(q))
    );
  }, [data.sceneGuides, query]);

  const currentGuide =
    filteredGuides.find((g) => g.id === selectedGuideId) ?? filteredGuides[0] ?? null;

  // Auto-select first doc of the active guide for live right-pane preview
  useEffect(() => {
    if (!currentGuide) {
      setSelectedDocId(null);
      return;
    }
    if (!currentGuide.docs.some((d) => d.id === selectedDocId)) {
      setSelectedDocId(currentGuide.docs[0]?.id ?? null);
    }
  }, [currentGuide, selectedDocId]);

  const activePreviewDoc: AttachmentMeta | null =
    currentGuide?.docs.find((d) => d.id === selectedDocId) ?? null;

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
    const isEdit = editingGuideMode === 'edit' && currentGuide;
    const nextGuide: SceneGuide = {
      id: isEdit ? currentGuide.id : `sg_custom_${Date.now()}`,
      title: gTitle.trim(),
      categories: isEdit ? currentGuide.categories : ['综合事务'],
      keywords: isEdit
        ? Array.from(new Set([...currentGuide.keywords, gTitle.trim()]))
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
      docs: isEdit ? currentGuide.docs : [],
      isBuiltin: isEdit ? currentGuide.isBuiltin : false,
      updatedAt: new Date().toISOString(),
    };
    upsertSceneGuide(nextGuide);
    setSelectedGuideId(nextGuide.id);
    setEditingGuideMode('none');
    showNotice(isEdit ? `已更新流程「${nextGuide.title}」` : `已新增流程「${nextGuide.title}」`);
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
    setCRole('');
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

  const totalDocs = data.sceneGuides.reduce((acc, g) => acc + g.docs.length, 0);

  return (
    <div className="mx-auto w-full max-w-[1680px] px-4 sm:px-7 xl:px-10 py-5 pb-20 md:pb-8 space-y-4">
      <LibraryHeader subtitle="离线 SOP 流程、参考文档实时预览与跨部门协作地图" />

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
              onClick={() => setTab(t.id)}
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

      {/* TAB 1: 3-Column Workflow & Offline Document Center */}
      {tab === 'center' && (
        <div className="workbench-card grid grid-cols-1 lg:grid-cols-12 overflow-hidden min-h-[600px]">
          {/* Col 1: Ordered Workflow Directory (3 cols) */}
          <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[var(--border-hairline)] flex flex-col bg-[var(--bg-canvas)]/55">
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
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
              >
                <Plus className="h-3.5 w-3.5" />
                新建工作流程
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-0.5 max-h-[320px] lg:max-h-[580px]">
              {filteredGuides.map((g, idx) => {
                const isSelected = currentGuide?.id === g.id && editingGuideMode !== 'create';
                const canReorder = !query.trim();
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
                        setEditingGuideMode('none');
                      }}
                      className="flex flex-1 items-center justify-between gap-1.5 min-w-0 text-left text-xs py-0.5"
                    >
                      <span className="truncate">
                        <span className="font-mono-num text-[var(--text-muted)] mr-1.5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {g.title}
                      </span>
                      {g.docs.length > 0 && (
                        <span className="shrink-0 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono-num text-xs text-[var(--text-muted)]">
                          {g.docs.length}
                        </span>
                      )}
                    </button>

                    {canReorder && (
                      <div className="flex items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 shrink-0">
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
                          disabled={idx === filteredGuides.length - 1}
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

          {/* Col 2: Workflow Details / Editor + Dual-Bound Reference Docs (5 cols) */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[var(--border-hairline)] p-4 overflow-y-auto max-h-[680px] space-y-3">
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
            ) : currentGuide ? (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {currentGuide.title}
                    </h2>
                    <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {currentGuide.categories.join(' / ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditGuide(currentGuide)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      编辑
                    </button>
                    {!currentGuide.isBuiltin && (
                      <button
                        type="button"
                        onClick={() => deleteSceneGuide(currentGuide.id)}
                        aria-label={`删除流程 ${currentGuide.title}`}
                        className="rounded-lg border border-[var(--border-control)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--sem-red-soft)] hover:text-[var(--sem-red-text)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Q1-Q6 Details */}
                <div className="space-y-2.5 text-xs leading-relaxed">
                  {currentGuide.purpose && (
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        Q1 · 核心目标
                      </div>
                      <p className="text-[var(--text-secondary)]">{currentGuide.purpose}</p>
                    </div>
                  )}

                  {currentGuide.inputsNeeded && (
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        Q2 · 必备输入
                      </div>
                      <p className="text-[var(--text-secondary)]">{currentGuide.inputsNeeded}</p>
                    </div>
                  )}

                  {currentGuide.steps.length > 0 && (
                    <div>
                      <div className="font-semibold text-[var(--text-primary)] mb-0.5">
                        Q3 · 关键执行步骤
                      </div>
                      <ol className="list-decimal pl-4 space-y-0.5 text-[var(--text-secondary)]">
                        {currentGuide.steps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-2.5">
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        Q4 · 协同角色
                      </div>
                      <p className="text-[var(--text-secondary)]">
                        {currentGuide.whoToInvolve.join(' · ') || 'HW 独立完成'}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        Q5 · 交付标准
                      </div>
                      <p className="text-[var(--text-secondary)]">
                        {currentGuide.outputsExpected || '按项目检查表关闭'}
                      </p>
                    </div>
                  </div>

                  {currentGuide.commonPitfalls.length > 0 && (
                    <div className="rounded-lg border border-[var(--sem-amber)]/30 bg-[var(--sem-amber-soft)]/75 p-2.5">
                      <div className="font-semibold text-[var(--sem-amber-text)] mb-0.5">
                        Q6 · 常见工程坑与检查项
                      </div>
                      <ul className="space-y-0.5 text-[var(--text-primary)]">
                        {currentGuide.commonPitfalls.map((p, idx) => (
                          <li key={idx}>• {p}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Dual-Bound Reference Docs Section */}
                <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      关联离线参考文档 / SOP（{currentGuide.docs.length}）
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleUploadGuideDoc(currentGuide, e.target.files);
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
                            currentGuide,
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
                  </div>

                  {currentGuide.docs.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-[var(--border-control)] p-4 text-center text-xs text-[var(--text-muted)]">
                      暂未挂载 SOP 或规范文档；上传 PDF / 截图 / Office 原件后可在右侧实时预览，并在任务抽屉侧滑查阅。
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {currentGuide.docs.map((doc) => {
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
                              onClick={() => setSelectedDocId(doc.id)}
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
                              {isOffice && (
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
                              <button
                                type="button"
                                onClick={() =>
                                  upsertSceneGuide({
                                    ...currentGuide,
                                    docs: currentGuide.docs.filter((d) => d.id !== doc.id),
                                  })
                                }
                                aria-label={`移除文档 ${doc.name}`}
                                className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="py-12 text-center text-xs text-[var(--text-muted)]">
                无匹配流程，可清空搜索词或点击左侧「新建工作流程」。
              </p>
            )}
          </div>

          {/* Col 3: Persistent Live Offline File Preview Pane (4 cols) */}
          <div className="lg:col-span-4 flex flex-col bg-[var(--bg-canvas)]/40 min-h-[360px] lg:max-h-[680px]">
            {activePreviewDoc ? (
              <OfflineFilePreviewPane
                attachment={activePreviewDoc}
                compact
                onExpandFullscreen={(att) => setPreviewAttachment(att)}
              />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="space-y-1 max-w-[260px]">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    右侧离线文档实时预览区
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    支持挂载 PDF、原理图/示波器截图、文本规范，或 Word/PPT/Excel 原件加配 PDF，100% 本地零外网预览。
                  </p>
                </div>
                {currentGuide && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    为「{currentGuide.title.slice(0, 10)}
                    {currentGuide.title.length > 10 ? '…' : ''}」挂载文档
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Collaboration Contact Map */}
      {tab === 'contacts' && (
        <div className="space-y-4">
          <div className="flex justify-end">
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

          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            {data.contacts.map((c) => {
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
