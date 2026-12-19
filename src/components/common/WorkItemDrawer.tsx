import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Trash2, X } from 'lucide-react';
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
import type { DrawerLayout } from '../../hooks/useDrawerLayout';
import { DrawerResizeHandle } from '../drawer/DrawerResizeHandle';
import { DrawerHeader } from '../drawer/DrawerHeader';
import { DrawerIssueDiagnosis } from '../drawer/DrawerIssueDiagnosis';
import { DrawerMetadataSection } from '../drawer/DrawerMetadataSection';
import { DrawerPropertyBar } from '../drawer/DrawerPropertyBar';
import { DrawerResumeCard } from '../drawer/DrawerResumeCard';
import { AutoResizeTextarea } from './AutoResizeTextarea';

export function WorkItemDrawer({ layout }: { layout: DrawerLayout }) {
  const {
    data,
    isReadOnlyTab,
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
  const [moreMetaOpen, setMoreMetaOpen] = useState(false);
  const [highlightVerify, setHighlightVerify] = useState(false);
  const [titleDraft, setTitleDraft] = useState(item?.title ?? '');
  const titleInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Sync local title draft whenever switching items or external title updates occur
  useEffect(() => {
    setTitleDraft(item?.title ?? '');
  }, [item?.id, item?.title]);

  // Reset highlight & secondary attributes fold when switching items
  useEffect(() => {
    setHighlightVerify(false);
    setInnerTab('detail');
    setMoreMetaOpen(false);
  }, [selectedItemId]);

  // React to store-level focus requests (verification gate or 'e' shortcut title focus)
  useEffect(() => {
    if (!focusFieldRequest || !item || focusFieldRequest.itemId !== item.id) {
      return;
    }
    if (focusFieldRequest.field === 'verificationEvidence') {
      setInnerTab('detail');
      setMoreMetaOpen(true);
      setHighlightVerify(true);
      clearFocusFieldRequest();
    } else if (focusFieldRequest.field === 'title') {
      requestAnimationFrame(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      });
      clearFocusFieldRequest();
    }
  }, [focusFieldRequest, item, clearFocusFieldRequest]);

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

  const commitTitleDraft = () => {
    const clean = titleDraft.trim();
    if (!clean) {
      setTitleDraft(item.title);
      return;
    }
    if (clean !== item.title) {
      updateWorkItem(item.id, { title: clean });
    }
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (isReadOnlyTab) {
      showNotice('此窗口只读，请先接管编辑权再上传附件。', 'warning');
      return;
    }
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

  return (
    <aside
      ref={layout.panel}
      id="work-item-drawer"
      tabIndex={-1}
      role={layout.overlay ? 'dialog' : undefined}
      aria-modal={layout.overlay || undefined}
      data-expanded={layout.expanded}
      aria-label="工作项详情抽屉"
      onPaste={handlePaste}
      className="fixed inset-y-0 right-0 z-[var(--z-drawer)] detail-drawer flex flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-drawer)]"
    >
      {!layout.expanded && <DrawerResizeHandle width={layout.width} resize={layout.resize} />}
      {/* 1. Simplified Header + Overflow Actions + Parent/Child Links */}
      <DrawerHeader
        key={item.id}
        expanded={layout.expanded}
        onToggleExpanded={layout.toggleExpanded}
        item={item}
        isFocus={isFocus}
        onToggleFocus={() => toggleFocusForDate(todayDate, item.id)}
      />

      {/* Scrollable Body */}
      <div key={item.id} className="detail-scroll flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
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

        {/* 3. Local-state Title Input (commits onBlur / Enter) */}
        <div>
          <AutoResizeTextarea
            ref={titleInputRef}
            rows={1}
            maxHeight={140}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitleDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                commitTitleDraft();
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setTitleDraft(item.title);
                e.currentTarget.blur();
              }
            }}
            aria-label="事项标题"
            placeholder="输入标题…"
            className="workbench-field-inline w-full py-1 text-base font-semibold leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        {/* 4. Compact Property Chip Strip (Status / Priority / Due Date / Risk) */}
        <DrawerPropertyBar item={item} />

        {/* 5. Conditional 3-Line Resume Card (only when firstStepBack non-empty or >4h since update) */}
        <DrawerResumeCard item={item} />

        {/* 6. Collapsible More Attributes (Domain, Phase, Waiting, Commitment, Dependencies, Reminders) */}
        <DrawerMetadataSection
          item={item}
          open={moreMetaOpen}
          onToggleOpen={() => setMoreMetaOpen((v) => !v)}
        />

        {/* 7. Three Embedded Tabs */}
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
                onClick={() => setInnerTab(t.id)}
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
                    <span className="block t-label mb-1">任务说明</span>
                    <AutoResizeTextarea
                      rows={2}
                      value={item.description ?? ''}
                      onChange={(e) =>
                        updateWorkItem(item.id, { description: e.target.value })
                      }
                      placeholder="背景、边界条件或技术细节…"
                      className="workbench-textarea"
                    />
                  </label>
                  <label className="block">
                    <span className="block t-label mb-1">交付物 / 验收标准</span>
                    <AutoResizeTextarea
                      rows={1}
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
            </div>
          )}

          {innerTab === 'files' && (
            <DrawerAttachmentsTab key={item.id} item={item} onUploadFiles={handleUploadFiles} />
          )}

          {innerTab === 'ecr' && <DrawerEcrPanel item={item} />}
        </div>

        {/* 8. Silent Collapsed Context Advisor Bar */}
        <DrawerContextAdvisor key={item.id} advice={advice} />

        {/* 9. Progress Log Stream */}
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
              : 'bg-[var(--done-solid)] text-[var(--on-accent)] hover:brightness-[0.92]'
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
