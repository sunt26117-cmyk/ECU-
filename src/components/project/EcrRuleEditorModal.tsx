import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import {
  getDefaultEcrConfig,
  resolveEcrConfig,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type {
  CustomEcrConfig,
  EcrDocConfig,
  EcrPersonnelConfig,
  EcrStageConfig,
  EcrTriggerConfig,
} from '../../types/schema';

interface EcrRuleEditorModalProps {
  open: boolean;
  onClose: () => void;
}

type EditorTab = 'stages' | 'triggers' | 'docs' | 'personnel';

function cloneConfig(cfg: CustomEcrConfig): CustomEcrConfig {
  return {
    stages: cfg.stages.map((s) => ({
      ...s,
      mandatory: [...s.mandatory],
      allowedTriggers: [...s.allowedTriggers],
      allowedDocNames: s.allowedDocNames ? [...s.allowedDocNames] : null,
      allowedRoles: s.allowedRoles ? [...s.allowedRoles] : null,
    })),
    triggers: cfg.triggers.map((t) => ({
      ...t,
      actions: [...t.actions],
    })),
    docs: cfg.docs.map((d) => ({
      ...d,
      m: { ...d.m },
    })),
    personnel: cfg.personnel.map((p) => ({
      ...p,
      acts: { ...p.acts },
    })),
  };
}

export function EcrRuleEditorModal({ open, onClose }: EcrRuleEditorModalProps) {
  const { data, updateCustomConfig, resetEcrConfigToDefault, showNotice } = useWorkspace();

  const [tab, setTab] = useState<EditorTab>('stages');
  const [draft, setDraft] = useState<CustomEcrConfig>(() =>
    cloneConfig(resolveEcrConfig(data.customConfig))
  );
  const [selectedStageIdx, setSelectedStageIdx] = useState(0);
  const [selectedRoleIdx, setSelectedRoleIdx] = useState(0);
  const [confirmResetArmed, setConfirmResetArmed] = useState(false);

  // Quick-add states
  const [newDocName, setNewDocName] = useState('');
  const [newDocOwner, setNewDocOwner] = useState('硬件');
  const [newRoleName, setNewRoleName] = useState('');

  useEffect(() => {
    if (!open) return;
    setDraft(cloneConfig(resolveEcrConfig(data.customConfig)));
    setSelectedStageIdx(0);
    setSelectedRoleIdx(0);
    setConfirmResetArmed(false);
  }, [open, data.customConfig]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeStage = draft.stages[selectedStageIdx] ?? draft.stages[0];
  const activeRole = draft.personnel[selectedRoleIdx] ?? draft.personnel[0];

  const handleSave = () => {
    if (draft.stages.length === 0 || draft.triggers.length === 0) {
      showNotice('至少需要保留 1 个开发阶段和 1 个触发事件', 'warning');
      return;
    }
    updateCustomConfig((prev) => ({
      ...prev,
      ecr: cloneConfig(draft),
    }));
    showNotice('已保存自定义 ECR 变更规则与影响矩阵');
    onClose();
  };

  const handleResetDefault = () => {
    if (!confirmResetArmed) {
      setConfirmResetArmed(true);
      return;
    }
    resetEcrConfigToDefault();
    setDraft(cloneConfig(getDefaultEcrConfig()));
    setConfirmResetArmed(false);
  };

  const updateStage = (idx: number, patch: Partial<EcrStageConfig>) => {
    setDraft((prev) => ({
      ...prev,
      stages: prev.stages.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };

  const handleAddStage = () => {
    const nextNum = draft.stages.length;
    const code = `S${nextNum}`;
    const newStage: EcrStageConfig = {
      code,
      legacyCode: `P${nextNum}`,
      name: `自定义阶段 ${nextNum}`,
      cost: 1,
      costText: '变更代价：中',
      mandatory: ['更新阶段变更记录并同步相关方'],
      allowedTriggers: draft.triggers.map((t) => t.code),
      allowedDocNames: null,
      allowedRoles: null,
    };
    setDraft((prev) => ({ ...prev, stages: [...prev.stages, newStage] }));
    setSelectedStageIdx(draft.stages.length);
  };

  const handleDeleteStage = (idx: number) => {
    if (draft.stages.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      stages: prev.stages.filter((_, i) => i !== idx),
    }));
    setSelectedStageIdx(Math.max(0, idx - 1));
  };

  const updateTrigger = (idx: number, patch: Partial<EcrTriggerConfig>) => {
    setDraft((prev) => ({
      ...prev,
      triggers: prev.triggers.map((t, i) => (i === idx ? { ...t, ...patch } : t)),
    }));
  };

  const handleAddTrigger = () => {
    const nextIdx = draft.triggers.length + 1;
    const code = `T${String(nextIdx).padStart(2, '0')}`;
    const newTr: EcrTriggerConfig = {
      code,
      name: `自定义触发 ${code}`,
      desc: '补充该硬件变更事件的判定说明',
      actions: ['评估对硬件设计及测试的影响'],
    };
    setDraft((prev) => ({
      ...prev,
      triggers: [...prev.triggers, newTr],
      stages: prev.stages.map((s) => ({
        ...s,
        allowedTriggers: [...s.allowedTriggers, code],
      })),
    }));
  };

  const handleDeleteTrigger = (code: string) => {
    if (draft.triggers.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      triggers: prev.triggers.filter((t) => t.code !== code),
      stages: prev.stages.map((s) => ({
        ...s,
        allowedTriggers: s.allowedTriggers.filter((tc) => tc !== code),
      })),
      docs: prev.docs.map((d) => {
        const nextM = { ...d.m };
        delete nextM[code];
        return { ...d, m: nextM };
      }),
      personnel: prev.personnel.map((p) => {
        const nextActs = { ...p.acts };
        delete nextActs[code];
        return { ...p, acts: nextActs };
      }),
    }));
  };

  const cycleDocMatrix = (docIdx: number, trigCode: string) => {
    setDraft((prev) => ({
      ...prev,
      docs: prev.docs.map((d, i) => {
        if (i !== docIdx) return d;
        const cur = d.m[trigCode] ?? 0;
        const next = (cur === 0 ? 1 : cur === 1 ? 2 : 0) as 0 | 1 | 2;
        return { ...d, m: { ...d.m, [trigCode]: next } };
      }),
    }));
  };

  const handleAddDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocName.trim()) return;
    const nextDoc: EcrDocConfig = {
      name: newDocName.trim(),
      owner: newDocOwner.trim() || '硬件',
      m: {},
    };
    setDraft((prev) => ({ ...prev, docs: [...prev.docs, nextDoc] }));
    setNewDocName('');
  };

  const handleDeleteDoc = (docIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      docs: prev.docs.filter((_, i) => i !== docIdx),
    }));
  };

  const handleAddRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    const role: EcrPersonnelConfig = { role: newRoleName.trim(), acts: {} };
    setDraft((prev) => ({ ...prev, personnel: [...prev.personnel, role] }));
    setSelectedRoleIdx(draft.personnel.length);
    setNewRoleName('');
  };

  const handleDeleteRole = (idx: number) => {
    if (draft.personnel.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      personnel: prev.personnel.filter((_, i) => i !== idx),
    }));
    setSelectedRoleIdx(Math.max(0, idx - 1));
  };

  const updateRoleAction = (roleIdx: number, trigCode: string, text: string) => {
    setDraft((prev) => ({
      ...prev,
      personnel: prev.personnel.map((p, i) => {
        if (i !== roleIdx) return p;
        const nextActs = { ...p.acts };
        if (text.trim()) nextActs[trigCode] = text;
        else delete nextActs[trigCode];
        return { ...p, acts: nextActs };
      }),
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="编辑 ECR 变更规则与影响矩阵"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-full max-w-[960px] max-h-[88vh] flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4 shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              自定义 ECR 变更规则与影响矩阵
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              所有阶段、触发事件、必更交付物矩阵及协同角色均可按公司流程自由调整，实时同步至工作台与任务抽屉
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭 ECR 规则编辑器"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-1 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-2 shrink-0 overflow-x-auto">
          {(
            [
              { id: 'stages', label: `开发阶段 (${draft.stages.length})` },
              { id: 'triggers', label: `触发事件 (${draft.triggers.length})` },
              { id: 'docs', label: `交付物与矩阵 (${draft.docs.length})` },
              { id: 'personnel', label: `协同角色 (${draft.personnel.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* TAB 1: Stages */}
          {tab === 'stages' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-[var(--text-secondary)]">阶段列表</span>
                  <button
                    type="button"
                    onClick={handleAddStage}
                    className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新增阶段
                  </button>
                </div>
                {draft.stages.map((st, idx) => (
                  <button
                    key={`${st.code}_${idx}`}
                    type="button"
                    onClick={() => setSelectedStageIdx(idx)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      selectedStageIdx === idx
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="truncate">
                      <strong className="font-mono-num mr-1.5">{st.code}</strong>
                      {st.name}
                    </span>
                    <span className="font-mono-num text-[var(--text-muted)]">
                      代价 {st.cost}/3
                    </span>
                  </button>
                ))}
              </div>

              {activeStage && (
                <div className="md:col-span-8 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)]">
                      编辑阶段 · {activeStage.code} {activeStage.name}
                    </span>
                    {draft.stages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteStage(selectedStageIdx)}
                        className="inline-flex items-center gap-1 text-[var(--sem-red-text)] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除阶段
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[var(--text-muted)]">阶段代码</span>
                      <input
                        type="text"
                        value={activeStage.code}
                        onChange={(e) =>
                          updateStage(selectedStageIdx, { code: e.target.value })
                        }
                        className="workbench-input font-mono-num"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-muted)]">阶段名称</span>
                      <input
                        type="text"
                        value={activeStage.name}
                        onChange={(e) =>
                          updateStage(selectedStageIdx, { name: e.target.value })
                        }
                        className="workbench-input"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-muted)]">变更代价等级</span>
                      <select
                        value={activeStage.cost}
                        onChange={(e) =>
                          updateStage(selectedStageIdx, {
                            cost: Number(e.target.value) as 0 | 1 | 2 | 3,
                          })
                        }
                        className="workbench-select"
                      >
                        <option value={0}>0 · 低成本</option>
                        <option value={1}>1 · 中等成本</option>
                        <option value={2}>2 · 高成本</option>
                        <option value={3}>3 · 极高/冻结</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[var(--text-muted)]">代价提示文案</span>
                    <input
                      type="text"
                      value={activeStage.costText}
                      onChange={(e) =>
                        updateStage(selectedStageIdx, { costText: e.target.value })
                      }
                      className="workbench-input"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[var(--text-muted)]">
                      本阶段强制动作清单（每行 1 条）
                    </span>
                    <textarea
                      rows={4}
                      value={activeStage.mandatory.join('\n')}
                      onChange={(e) =>
                        updateStage(selectedStageIdx, {
                          mandatory: e.target.value
                            .split('\n')
                            .map((x) => x.trim())
                            .filter(Boolean),
                        })
                      }
                      className="workbench-textarea"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className="block text-[var(--text-muted)]">
                      该阶段适用的触发事件（勾选启用）
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.triggers.map((tr) => {
                        const checked = activeStage.allowedTriggers.includes(tr.code);
                        return (
                          <button
                            key={tr.code}
                            type="button"
                            onClick={() =>
                              updateStage(selectedStageIdx, {
                                allowedTriggers: checked
                                  ? activeStage.allowedTriggers.filter((c) => c !== tr.code)
                                  : [...activeStage.allowedTriggers, tr.code],
                              })
                            }
                            className={`rounded-md border px-2 py-1 text-xs transition-colors ${
                              checked
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                                : 'border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                            }`}
                          >
                            {tr.code} {tr.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Triggers */}
          {tab === 'triggers' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">
                  定义硬件变更触发事件及其默认排查动作（每行 1 条动作）
                </span>
                <button
                  type="button"
                  onClick={handleAddTrigger}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增触发事件
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {draft.triggers.map((tr, idx) => (
                  <div
                    key={`${tr.code}_${idx}`}
                    className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 p-3.5 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={tr.code}
                        onChange={(e) => updateTrigger(idx, { code: e.target.value })}
                        className="workbench-input !w-20 font-mono-num font-semibold"
                        aria-label="事件编码"
                      />
                      <input
                        type="text"
                        value={tr.name}
                        onChange={(e) => updateTrigger(idx, { name: e.target.value })}
                        className="workbench-input flex-1 font-medium"
                        aria-label="事件名称"
                      />
                      {draft.triggers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTrigger(tr.code)}
                          aria-label={`删除触发事件 ${tr.name}`}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--sem-red)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={tr.desc}
                      onChange={(e) => updateTrigger(idx, { desc: e.target.value })}
                      placeholder="事件触发条件简述…"
                      className="workbench-input"
                    />
                    <textarea
                      rows={2}
                      value={tr.actions.join('\n')}
                      onChange={(e) =>
                        updateTrigger(idx, {
                          actions: e.target.value
                            .split('\n')
                            .map((x) => x.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="触发后的建议动作（每行 1 条）…"
                      className="workbench-textarea"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: Docs & Impact Matrix */}
          {tab === 'docs' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">
                  点击矩阵单元格循环切换影响等级：
                  <span className="mx-1 font-medium text-[var(--text-muted)]">· 无</span>
                  <span className="mx-1 font-medium text-[var(--sem-amber-text)]">评 需评估</span>
                  <span className="mx-1 font-semibold text-[var(--sem-red-text)]">必 必须更新</span>
                </span>
                <form onSubmit={handleAddDoc} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="新增交付物名称…"
                    className="workbench-input !w-44"
                  />
                  <input
                    type="text"
                    value={newDocOwner}
                    onChange={(e) => setNewDocOwner(e.target.value)}
                    placeholder="责任角色"
                    className="workbench-input !w-24"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-[var(--accent-solid)] px-3 py-1.5 font-medium text-[var(--on-accent)] whitespace-nowrap"
                  >
                    添加文档
                  </button>
                </form>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)]">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                      <th className="sticky left-0 z-10 bg-[var(--bg-subtle)] border-b border-r border-[var(--border-hairline)] px-3 py-2 text-left min-w-[180px]">
                        交付物 / 责任方
                      </th>
                      {draft.triggers.map((tr) => (
                        <th
                          key={tr.code}
                          title={`${tr.code} ${tr.name}`}
                          className="border-b border-[var(--border-hairline)] px-1.5 py-2 text-center font-mono-num whitespace-nowrap"
                        >
                          {tr.code}
                        </th>
                      ))}
                      <th className="border-b border-[var(--border-hairline)] px-2 py-2 text-center">
                        删
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {draft.docs.map((doc, dIdx) => (
                      <tr key={`${doc.name}_${dIdx}`} className="hover:bg-[var(--bg-hover)]/60">
                        <td className="sticky left-0 z-10 bg-[var(--bg-surface)] border-r border-[var(--border-hairline)] px-3 py-1.5">
                          <div className="font-medium text-[var(--text-primary)]">{doc.name}</div>
                          <div className="text-[var(--text-muted)]">{doc.owner}</div>
                        </td>
                        {draft.triggers.map((tr) => {
                          const lvl = doc.m[tr.code] ?? 0;
                          return (
                            <td key={tr.code} className="px-1 py-1 text-center">
                              <button
                                type="button"
                                onClick={() => cycleDocMatrix(dIdx, tr.code)}
                                title={`${doc.name} × ${tr.code} ${tr.name}`}
                                className={`h-7 w-9 rounded font-medium transition-colors ${
                                  lvl === 2
                                    ? 'bg-[var(--sem-red-soft)] text-[var(--sem-red-text)] font-semibold'
                                    : lvl === 1
                                    ? 'bg-[var(--sem-amber-soft)] text-[var(--sem-amber-text)]'
                                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
                                }`}
                              >
                                {lvl === 2 ? '必' : lvl === 1 ? '评' : '·'}
                              </button>
                            </td>
                          );
                        })}
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(dIdx)}
                            aria-label={`删除文档 ${doc.name}`}
                            className="text-[var(--text-muted)] hover:text-[var(--sem-red)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: Personnel */}
          {tab === 'personnel' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
              <div className="md:col-span-4 space-y-2">
                <form onSubmit={handleAddRole} className="flex gap-1.5">
                  <input
                    type="text"
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder="新增协同角色…"
                    className="workbench-input flex-1"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-[var(--accent-solid)] px-3 py-1.5 font-medium text-[var(--on-accent)] whitespace-nowrap"
                  >
                    加角色
                  </button>
                </form>
                <div className="space-y-1">
                  {draft.personnel.map((p, idx) => (
                    <button
                      key={`${p.role}_${idx}`}
                      type="button"
                      onClick={() => setSelectedRoleIdx(idx)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                        selectedRoleIdx === idx
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span className="truncate">{p.role}</span>
                      <span className="font-mono-num text-[var(--text-muted)]">
                        {Object.keys(p.acts).length} 项
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {activeRole && (
                <div className="md:col-span-8 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)]">
                      角色通知动作 · {activeRole.role}
                    </span>
                    {draft.personnel.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRole(selectedRoleIdx)}
                        className="inline-flex items-center gap-1 text-[var(--sem-red-text)] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除角色
                      </button>
                    )}
                  </div>
                  <p className="text-[var(--text-muted)]">
                    填写各触发事件下需通知该角色执行的具体协同动作（留空表示该事件无需通知此角色）。
                  </p>
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {draft.triggers.map((tr) => (
                      <div key={tr.code} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
                        <span className="sm:col-span-4 truncate text-[var(--text-secondary)] font-medium">
                          <span className="font-mono-num mr-1">{tr.code}</span>
                          {tr.name}
                        </span>
                        <input
                          type="text"
                          value={activeRole.acts[tr.code] ?? ''}
                          onChange={(e) =>
                            updateRoleAction(selectedRoleIdx, tr.code, e.target.value)
                          }
                          placeholder="无需通知（留空）"
                          className="sm:col-span-8 workbench-input !py-1"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] px-5 py-3.5 shrink-0 bg-[var(--bg-canvas)]/60">
          <button
            type="button"
            onClick={handleResetDefault}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              confirmResetArmed
                ? 'border-[var(--sem-red)] bg-[var(--sem-red-soft)] text-[var(--sem-red-text)]'
                : 'border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {confirmResetArmed ? '再次点击确认恢复车规默认预设' : '恢复车规默认预设'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-4 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
            >
              <Save className="h-3.5 w-3.5" />
              保存规则
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
