import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronUp, Trash2, X } from 'lucide-react';
import {
  computeContextAdvice,
  evaluateItemAlerts,
} from '../../engines/contextAdvisor';
import { formatReminderClock } from '../../engines/reminderEngine';
import { storeBrowserFile } from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import {
  DrawerAttachmentsTab,
  DrawerLogsSection,
} from '../drawer/DrawerAttachmentsLogs';
import { DrawerChecklistRecurrence } from '../drawer/DrawerChecklistRecurrence';
import { DrawerContextAdvisor } from '../drawer/DrawerContextAdvisor';
import { DrawerEcrPanel } from '../drawer/DrawerEcrPanel';
import { DrawerHeader } from '../drawer/DrawerHeader';
import { DrawerIssueDiagnosis } from '../drawer/DrawerIssueDiagnosis';
import { DrawerMetadataSection } from '../drawer/DrawerMetadataSection';
import { DrawerResumeCard } from '../drawer/DrawerResumeCard';

export function WorkItemDrawer() {
  const {
    data,
    todayDate,
    selectedItemId,
    focusFieldRequest,
    clearFocusFieldRequest,
    updateWorkItem,
    deleteWorkItem,
    toggleCompleteWorkItem,
    toggleFocusForDate,
    acknowledgeReminder,
    showNotice,
  } = useWorkspace();

  const item = useMemo(
    () => data.workItems.find((w) => w.id === selectedItemId) ?? null,
    [data.workItems, selectedItemId]
  );

  const [innerTab, setInnerTab] = useState<'detail' | 'files' | 'ecr'>('detail');
  const [headerCompact, setHeaderCompact] = useState(false);
  const [highlightVerify, setHighlightVerify] = useState(false);

  // React to store-level verification gate focus requests
  useEffect(() => {
    if (
      focusFieldRequest &&
      item &&
      focusFieldRequest.itemId === item.id &&
      focusFieldRequest.field === 'verificationEvidence'
    ) {
      setInnerTab('detail');
      setHeaderCompact(false);
      setHighlightVerify(true);
      clearFocusFieldRequest();
    }
  }, [focusFieldRequest, item, clearFocusFieldRequest]);

  // Reset compact/highlight when switching items
  useEffect(() => {
    setHighlightVerify(false);
    setHeaderCompact(false);
  }, [selectedItemId]);

  const handleSelectInnerTab = (nextTab: 'detail' | 'files' | 'ecr') => {
    setInnerTab(nextTab);
    if (nextTab === 'files' || nextTab === 'ecr') {
      setHeaderCompact(true);
    } else {
      setHeaderCompact(false);
    }
  };

  useEffect(() => {
    if (item?.verificationEvidence?.trim() && highlightVerify) {
      setHighlightVerify(false);
    }
  }, [item?.verificationEvidence, highlightVerify]);

  const isFocus = item
    ? (data.dailyPlans[todayDate]?.focusIds ?? []).includes(item.id)
    : false;

  const alerts = useMemo(() => {
    if (!item) return [];
    return evaluateItemAlerts(item, data.workItems, data.settings);
  }, [item, data.workItems, data.settings]);

  const advice = useMemo(() => {
    if (!item) return null;
    return computeContextAdvice(
      item,
      data.sceneGuides,
      data.contacts,
      data.experiences,
      data.decisions,
      data.workItems
    );
  }, [
    item,
    data.sceneGuides,
    data.contacts,
    data.experiences,
    data.decisions,
    data.workItems,
  ]);

  if (!item) return null;

  const isDone = item.status === '已完成' || item.status === '已关闭';
  const firedOnItem = item.reminders.filter((r) => r.status === 'fired');

  const handleUploadFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    const added = [];
    for (const f of arr) {
      try {
        const meta = await storeBrowserFile(f);
        added.push(meta);
      } catch {
        showNotice(`附件「${f.name}」存储失败，请检查浏览器存储空间`, 'error');
      }
    }
    if (added.length > 0) {
      updateWorkItem(item.id, {
        attachments: [...item.attachments, ...added],
      });
      showNotice(`已离线保存 ${added.length} 个附件`);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].kind === 'file') {
        const f = items[i].getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      await handleUploadFiles(pastedFiles);
    }
  };

  const candidateDependencies = data.workItems.filter(
    (w) =>
      w.id !== item.id &&
      w.project === item.project &&
      w.status !== '已完成' &&
      w.status !== '已关闭'
  );

  return (
    <aside
      aria-label="工作项详情抽屉"
      onPaste={handlePaste}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[480px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-drawer)]"
    >
      {/* 1. Modular Header + Overflow Actions + Parent/Child Links */}
      <DrawerHeader
        item={item}
        innerTab={innerTab}
        isFocus={isFocus}
        onToggleFocus={() => toggleFocusForDate(todayDate, item.id)}
      />

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Pending Fired Reminders banner inside drawer */}
        {firedOnItem.length > 0 && (
          <div className="rounded-lg border border-[var(--sem-amber)]/40 bg-[var(--sem-amber-soft)] p-3 space-y-2">
            {firedOnItem.map((rem) => (
              <div
                key={rem.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[var(--sem-amber-text)]">
                    {formatReminderClock(rem.triggerAt)} 提醒待处置
                  </span>
                  {rem.note && (
                    <span className="ml-1.5 text-[var(--text-secondary)]">
                      {rem.note}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => acknowledgeReminder(item.id, rem.id)}
                  className="shrink-0 rounded bg-[var(--accent-solid)] px-2 py-0.5 text-[var(--on-accent)] hover:brightness-[0.92]"
                >
                  已处理
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 2. Stop-loss / Dependency Micro-Alerts */}
        {alerts.length > 0 && (
          <div className="space-y-1.5">
            {alerts.map((al) => (
              <div
                key={al.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-[var(--sem-amber)]/35 bg-[var(--sem-amber-soft)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sem-amber)]" />
                  <span className="leading-relaxed">{al.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateWorkItem(item.id, {
                      dismissedAlerts: [...(item.dismissedAlerts ?? []), al.id],
                    })
                  }
                  aria-label="忽略此提示"
                  className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Title + Header Collapse Toggle */}
        <div className="flex items-start gap-2">
          <input
            type="text"
            value={item.title}
            onChange={(e) => updateWorkItem(item.id, { title: e.target.value })}
            aria-label="事项标题"
            placeholder="输入标题…"
            className="flex-1 bg-transparent text-base font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setHeaderCompact((v) => !v)}
            title={headerCompact ? '展开中断恢复与属性区' : '折叠头部以放大编辑区'}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 whitespace-nowrap"
          >
            {headerCompact ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                展开属性
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                精简头部
              </>
            )}
          </button>
        </div>

        {/* Collapsible Resume + Metadata Region */}
        {headerCompact ? (
          <button
            type="button"
            onClick={() => setHeaderCompact(false)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs text-[var(--text-secondary)] hover:border-[var(--accent)]/40"
          >
            <span className="truncate font-mono-num">
              {item.status} · {item.priority}
              {item.dueDate ? ` · 截止 ${item.dueDate}` : ''}
              {item.resume.firstStepBack ? ` · 下一步：${item.resume.firstStepBack}` : ''}
            </span>
            <span className="shrink-0 text-[var(--accent)]">展开</span>
          </button>
        ) : (
          <>
            {/* 3. 3-Line Resume Card */}
            <DrawerResumeCard item={item} />

            {/* 4. Core Status & Metadata Bar */}
            <DrawerMetadataSection item={item} />
          </>
        )}

        {/* 5. Three Embedded Tabs */}
        <div>
          <div
            role="tablist"
            className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 mb-3"
          >
            {(
              [
                { id: 'detail', label: '详情与排查' },
                { id: 'files', label: `附件 (${item.attachments.length})` },
                { id: 'ecr', label: '变更影响' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={innerTab === t.id}
                onClick={() => handleSelectInnerTab(t.id)}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  innerTab === t.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {innerTab === 'detail' && (
            <div className="space-y-4">
              {item.kind !== 'issue' ? (
                <>
                  <label className="block">
                    <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      任务说明
                    </span>
                    <textarea
                      rows={3}
                      value={item.description ?? ''}
                      onChange={(e) =>
                        updateWorkItem(item.id, { description: e.target.value })
                      }
                      placeholder="背景、边界条件或技术细节…"
                      className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      交付物 / 验收标准
                    </span>
                    <input
                      type="text"
                      value={item.deliverable ?? ''}
                      onChange={(e) =>
                        updateWorkItem(item.id, { deliverable: e.target.value })
                      }
                      placeholder="例如：输出 WCCA 表格并经评审关闭"
                      className="workbench-input"
                    />
                  </label>
                </>
              ) : (
                <DrawerIssueDiagnosis
                  item={item}
                  highlightVerification={highlightVerify}
                />
              )}

              {/* Subtask Checklist + Recurrence Rule */}
              <div className="pt-2 border-t border-[var(--border-hairline)]">
                <DrawerChecklistRecurrence item={item} />
              </div>

              {/* Upstream dependency selector */}
              {candidateDependencies.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-hairline)]">
                  <span className="block text-xs text-[var(--text-muted)] mb-1.5">
                    前置依赖任务（勾选本项依赖的上游任务）
                  </span>
                  <div className="max-h-28 overflow-y-auto space-y-1">
                    {candidateDependencies.map((dep) => {
                      const checked = (item.blockedByIds ?? []).includes(dep.id);
                      return (
                        <label
                          key={dep.id}
                          className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer py-0.5"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const prev = item.blockedByIds ?? [];
                              updateWorkItem(item.id, {
                                blockedByIds: e.target.checked
                                  ? [...prev, dep.id]
                                  : prev.filter((x) => x !== dep.id),
                              });
                            }}
                            className="rounded accent-[var(--accent)]"
                          />
                          <span className="font-mono-num text-[var(--text-muted)]">
                            {dep.id}
                          </span>
                          <span className="truncate">{dep.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {innerTab === 'files' && (
            <DrawerAttachmentsTab item={item} onUploadFiles={handleUploadFiles} />
          )}

          {innerTab === 'ecr' && <DrawerEcrPanel item={item} />}
        </div>

        {/* 6. Silent Collapsed Context Advisor Bar */}
        <DrawerContextAdvisor advice={advice} />

        {/* 7. Progress Log Stream */}
        <DrawerLogsSection item={item} />
      </div>

      {/* Bottom Action Bar (Unified store-level Issue verification gate applies here too) */}
      <div className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] px-4 py-3 shrink-0 bg-[var(--bg-surface)]">
        <button
          type="button"
          onClick={() => toggleCompleteWorkItem(item.id)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
            isDone
              ? 'border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              : 'bg-[var(--accent-solid)] text-[var(--on-accent)] hover:brightness-[0.92]'
          }`}
        >
          <Check className="h-3.5 w-3.5" />
          {isDone
            ? '重新打开'
            : item.kind === 'issue'
            ? '关闭问题'
            : '标记完成'}
        </button>

        <button
          type="button"
          onClick={() => deleteWorkItem(item.id)}
          className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs text-[var(--text-muted)] hover:bg-[var(--sem-red-soft)] hover:text-[var(--sem-red-text)] transition-colors whitespace-nowrap"
        >
          <Trash2 className="h-3.5 w-3.5" />
          删除
        </button>
      </div>
    </aside>
  );
}
