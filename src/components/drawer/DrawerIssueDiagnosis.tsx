import React, { useEffect, useRef, useState } from 'react';
import { Copy, Paperclip, Plus, Trash2, X } from 'lucide-react';
import { storeBrowserFile } from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type {
  ExperimentTrial,
  HypothesisItem,
  HypothesisState,
  WorkItem,
} from '../../types/schema';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';

// Dual-coded (shape + semantic color) 5-state hypothesis indicators for color-vision accessibility
const HYPOTHESIS_STATES: Array<{
  state: HypothesisState;
  label: string;
  symbol: string;
  symbolClass: string;
  textClass: string;
}> = [
  {
    state: 'untested',
    label: '待验证',
    symbol: '○',
    symbolClass: 'text-[var(--text-muted)]',
    textClass: 'text-[var(--text-muted)]',
  },
  {
    state: 'supported',
    label: '有证据支持',
    symbol: '◐',
    symbolClass: 'text-[var(--accent)]',
    textClass: 'text-[var(--accent)]',
  },
  {
    state: 'insufficient',
    label: '证据不足',
    symbol: '?',
    symbolClass: 'text-[var(--sem-amber-text)]',
    textClass: 'text-[var(--sem-amber-text)]',
  },
  {
    state: 'ruled_out',
    label: '已排除',
    symbol: '✕',
    symbolClass: 'text-[var(--text-muted)]',
    textClass: 'text-[var(--text-muted)] line-through',
  },
  {
    state: 'confirmed',
    label: '已确认',
    symbol: '✓',
    symbolClass: 'text-[var(--sem-green-text)]',
    textClass: 'text-[var(--sem-green-text)] font-medium',
  },
];

function nextHypothesisState(curr: HypothesisState): HypothesisState {
  const idx = HYPOTHESIS_STATES.findIndex((s) => s.state === curr);
  return HYPOTHESIS_STATES[(idx + 1) % HYPOTHESIS_STATES.length].state;
}

interface DrawerIssueDiagnosisProps {
  item: WorkItem;
  highlightVerification?: boolean;
}

export function DrawerIssueDiagnosis({
  item,
  highlightVerification = false,
}: DrawerIssueDiagnosisProps) {
  const { updateWorkItem, setPreviewAttachment, showNotice } = useWorkspace();
  const [newHypText, setNewHypText] = useState('');
  const verifyRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (highlightVerification && verifyRef.current) {
      verifyRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      verifyRef.current.focus();
    }
  }, [highlightVerification]);

  const handleAddHypothesis = () => {
    const clean = newHypText.trim();
    if (!clean) return;
    const next: HypothesisItem = {
      id: `hyp_${Date.now()}`,
      statement: clean,
      state: 'untested',
      evidence: '',
      updatedAt: new Date().toISOString(),
    };
    updateWorkItem(item.id, {
      hypotheses: [...(item.hypotheses ?? []), next],
    });
    setNewHypText('');
  };

  const handleCycleHypState = (hypId: string) => {
    const now = new Date().toISOString();
    updateWorkItem(item.id, {
      hypotheses: (item.hypotheses ?? []).map((h) =>
        h.id === hypId ? { ...h, state: nextHypothesisState(h.state), updatedAt: now } : h
      ),
    });
  };

  const handleUpdateHyp = (hypId: string, patch: Partial<HypothesisItem>) => {
    const now = new Date().toISOString();
    updateWorkItem(item.id, {
      hypotheses: (item.hypotheses ?? []).map((h) =>
        h.id === hypId ? { ...h, ...patch, updatedAt: now } : h
      ),
    });
  };

  const handleDeleteHyp = (hypId: string) => {
    updateWorkItem(item.id, {
      hypotheses: (item.hypotheses ?? []).filter((h) => h.id !== hypId),
    });
  };

  const handleAddExperiment = (copyPrevCondition = false) => {
    const existing = item.experiments ?? [];
    const last = existing[existing.length - 1];
    const nextNum = existing.length + 1;
    const nextTrial: ExperimentTrial = {
      id: `exp_${Date.now()}`,
      planCode: `EXP-${String(nextNum).padStart(2, '0')}`,
      protoVersion: last?.protoVersion ?? 'B1-#01',
      variableChanged: '',
      testCondition: copyPrevCondition && last ? last.testCondition : '',
      result: '',
      conclusion: '',
      attachmentIds: [],
      createdAt: new Date().toISOString(),
    };
    updateWorkItem(item.id, {
      experiments: [...existing, nextTrial],
    });
  };

  const handleUpdateExperiment = (expId: string, patch: Partial<ExperimentTrial>) => {
    updateWorkItem(item.id, {
      experiments: (item.experiments ?? []).map((e) =>
        e.id === expId ? { ...e, ...patch } : e
      ),
    });
  };

  const handleDeleteExperiment = (expId: string) => {
    updateWorkItem(item.id, {
      experiments: (item.experiments ?? []).filter((e) => e.id !== expId),
    });
  };

  const handleExperimentPasteImage = async (expId: string, e: React.ClipboardEvent) => {
    const clip = e.clipboardData?.items;
    if (!clip) return;
    for (let i = 0; i < clip.length; i++) {
      if (clip[i].kind === 'file') {
        const f = clip[i].getAsFile();
        if (f) {
          e.preventDefault();
          e.stopPropagation();
          const meta = await storeBrowserFile(f);
          updateWorkItem(item.id, {
            attachments: [...item.attachments, meta],
            experiments: (item.experiments ?? []).map((ex) =>
              ex.id === expId
                ? { ...ex, attachmentIds: [...ex.attachmentIds, meta.id] }
                : ex
            ),
          });
          showNotice('已将波形截图粘贴至该实验记录');
          return;
        }
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* 5-state Hypothesis Checklist */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-[var(--text-primary)]">
            5 态假设清单
          </h4>
          <span className="text-xs text-[var(--text-muted)]">点击图标切换状态</span>
        </div>

        <div className="space-y-2">
          {(item.hypotheses ?? []).map((hyp) => {
            const meta =
              HYPOTHESIS_STATES.find((s) => s.state === hyp.state) ??
              HYPOTHESIS_STATES[0];
            return (
              <div
                key={hyp.id}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => handleCycleHypState(hyp.id)}
                    title={`当前：${meta.label}（点击切换）`}
                    aria-label={`切换假设状态，当前为${meta.label}`}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--border-control)] bg-[var(--bg-surface)] text-xs font-bold leading-none hover:bg-[var(--bg-hover)] ${meta.symbolClass}`}
                  >
                    <span aria-hidden="true">{meta.symbol}</span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs ${meta.textClass}`}>{hyp.statement}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs text-[var(--text-muted)]">
                          {meta.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteHyp(hyp.id)}
                          aria-label="删除假设"
                          className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <AutoResizeTextarea
                      rows={1}
                      maxHeight={160}
                      value={hyp.evidence ?? ''}
                      onChange={(e) =>
                        handleUpdateHyp(hyp.id, { evidence: e.target.value })
                      }
                      placeholder="填写验证依据或排除证据…"
                      className="mt-1 w-full bg-transparent text-xs leading-relaxed text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex gap-1.5">
          <input
            type="text"
            value={newHypText}
            onChange={(e) => setNewHypText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddHypothesis();
              }
            }}
            placeholder="新增一条根因假设，回车添加…"
            className="workbench-input flex-1"
          />
          <button
            type="button"
            onClick={handleAddHypothesis}
            className="rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
          >
            添加
          </button>
        </div>
      </div>

      {/* Hardware Experiment Comparison Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-[var(--text-primary)]">
            硬件实验对比表（{(item.experiments ?? []).length}）
          </h4>
          <div className="flex items-center gap-1.5">
            {(item.experiments ?? []).length > 0 && (
              <button
                type="button"
                onClick={() => handleAddExperiment(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
              >
                <Copy className="h-3 w-3" />
                复制工况新增
              </button>
            )}
            <button
              type="button"
              onClick={() => handleAddExperiment(false)}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-2 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              <Plus className="h-3 w-3" />
              新实验
            </button>
          </div>
        </div>

        {(item.experiments ?? []).length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-2">
            暂无实验记录。点击「新实验」控制变量记录每次测试与波形图。
          </p>
        ) : (
          <div className="space-y-2">
            {(item.experiments ?? []).map((exp) => (
              <div
                key={exp.id}
                onPaste={(e) => handleExperimentPasteImage(exp.id, e)}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num font-semibold text-[var(--accent)]">
                      {exp.planCode}
                    </span>
                    <input
                      type="text"
                      value={exp.protoVersion}
                      onChange={(e) =>
                        handleUpdateExperiment(exp.id, {
                          protoVersion: e.target.value,
                        })
                      }
                      placeholder="样机版本"
                      aria-label="样机版本"
                      className="w-24 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs font-mono-num text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[var(--text-muted)]">
                      Ctrl+V 可贴波形图
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteExperiment(exp.id)}
                      aria-label="删除实验记录"
                      className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <AutoResizeTextarea
                    rows={1}
                    maxHeight={140}
                    value={exp.variableChanged}
                    onChange={(e) =>
                      handleUpdateExperiment(exp.id, {
                        variableChanged: e.target.value,
                      })
                    }
                    placeholder="修改变量（如 Rg 改为 100R）"
                    className="w-full rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs leading-snug text-[var(--text-primary)]"
                  />
                  <AutoResizeTextarea
                    rows={1}
                    maxHeight={140}
                    value={exp.testCondition}
                    onChange={(e) =>
                      handleUpdateExperiment(exp.id, {
                        testCondition: e.target.value,
                      })
                    }
                    placeholder="测试工况（电压/负载/温度）"
                    className="w-full rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs leading-snug text-[var(--text-primary)]"
                  />
                  <AutoResizeTextarea
                    rows={1}
                    maxHeight={140}
                    value={exp.result}
                    onChange={(e) =>
                      handleUpdateExperiment(exp.id, { result: e.target.value })
                    }
                    placeholder="实测结果数据"
                    className="w-full rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs leading-snug text-[var(--text-primary)]"
                  />
                  <AutoResizeTextarea
                    rows={1}
                    maxHeight={140}
                    value={exp.conclusion}
                    onChange={(e) =>
                      handleUpdateExperiment(exp.id, {
                        conclusion: e.target.value,
                      })
                    }
                    placeholder="阶段结论"
                    className="w-full rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs leading-snug text-[var(--text-primary)]"
                  />
                </div>

                {exp.attachmentIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {exp.attachmentIds.map((aid) => {
                      const meta = item.attachments.find((a) => a.id === aid);
                      if (!meta) return null;
                      return (
                        <button
                          key={aid}
                          type="button"
                          onClick={() => setPreviewAttachment(meta)}
                          className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline"
                        >
                          <Paperclip className="h-3 w-3" />
                          {meta.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Issue closure & root cause fields */}
      <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
        <label className="block">
          <span className="block text-xs text-[var(--text-muted)] mb-1">
            故障现象与边界条件
          </span>
          <AutoResizeTextarea
            rows={2}
            value={item.symptom ?? ''}
            onChange={(e) => updateWorkItem(item.id, { symptom: e.target.value })}
            className="workbench-textarea"
          />
        </label>
        <label className="block">
          <span className="block text-xs text-[var(--text-muted)] mb-1">
            根因与整改措施
          </span>
          <AutoResizeTextarea
            rows={2}
            value={item.correctiveAction ?? ''}
            onChange={(e) =>
              updateWorkItem(item.id, { correctiveAction: e.target.value })
            }
            className="workbench-textarea"
          />
        </label>
        <label className="block">
          <span
            className={`block text-xs mb-1 ${
              highlightVerification
                ? 'font-semibold text-[var(--sem-red-text)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            验证依据（关闭硬件问题前必填）
          </span>
          <AutoResizeTextarea
            ref={verifyRef}
            rows={2}
            value={item.verificationEvidence ?? ''}
            onChange={(e) =>
              updateWorkItem(item.id, {
                verificationEvidence: e.target.value,
              })
            }
            placeholder="填写复测样本数、温箱工况、波形/报告编号…"
            className={`workbench-textarea ${
              highlightVerification
                ? '!border-[var(--sem-red)] ring-2 ring-[var(--sem-red)]/25'
                : ''
            }`}
          />
        </label>
        {highlightVerification && !item.verificationEvidence?.trim() && (
          <p className="text-xs text-[var(--sem-red-text)]">
            请补充验证依据（如复测样本数、工况或测试波形编号）后再关闭此硬件问题。
          </p>
        )}
      </div>
    </div>
  );
}
