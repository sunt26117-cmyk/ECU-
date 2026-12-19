import React, { useEffect, useRef, useState } from 'react';
import { CalendarPlus, Check, Image as ImageIcon, PanelRightOpen, X } from 'lucide-react';
import { formatDateISO } from '../../data/demoSeed';
import { getFileRecord, storeBrowserFile } from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { WorkItem, WorkItemStatus } from '../../types/schema';

interface TodayInlineQuickEditProps {
  item: WorkItem;
  autoFocusStep?: boolean;
  onOpenFullDrawer: () => void;
  onClose: () => void;
}

export function TodayInlineQuickEdit({
  item,
  autoFocusStep = false,
  onOpenFullDrawer,
  onClose,
}: TodayInlineQuickEditProps) {
  const { updateWorkItem, setPreviewAttachment, showNotice, isReadOnlyTab } = useWorkspace();

  const [firstStep, setFirstStep] = useState(item.resume.firstStepBack);
  const [notes, setNotes] = useState(
    (item.kind === 'issue' ? item.symptom : item.description) ?? ''
  );
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [thumbMap, setThumbMap] = useState<Record<string, string>>({});

  const stepInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemIdRef = useRef(item.id);

  // Sync draft when switching to a different item
  useEffect(() => {
    itemIdRef.current = item.id;
    setFirstStep(item.resume.firstStepBack);
    setNotes((item.kind === 'issue' ? item.symptom : item.description) ?? '');
    setSaveState('idle');
  }, [item.id, item.kind]);

  useEffect(() => {
    if (autoFocusStep) {
      setTimeout(() => stepInputRef.current?.focus(), 20);
    }
  }, [autoFocusStep, item.id]);

  // Load image thumbnails for existing image attachments
  useEffect(() => {
    let active = true;
    const imageAtts = item.attachments.filter((a) => a.type.startsWith('image/')).slice(-4);
    if (imageAtts.length === 0) {
      setThumbMap({});
      return;
    }
    Promise.all(
      imageAtts.map(async (att) => {
        const rec = await getFileRecord(att.id).catch(() => null);
        return rec?.dataUrl ? ([att.id, rec.dataUrl] as const) : null;
      })
    ).then((entries) => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const pair of entries) {
        if (pair) next[pair[0]] = pair[1];
      }
      setThumbMap(next);
    });
    return () => {
      active = false;
    };
  }, [item.id, item.attachments]);

  const scheduleSave = (nextStep: string, nextNotes: string) => {
    if (isReadOnlyTab) return;
    setSaveState('saving');
    if (timerRef.current) clearTimeout(timerRef.current);
    const targetId = item.id;
    const targetKind = item.kind;
    const currentResume = item.resume;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const patch: Partial<WorkItem> = {
        resume: { ...currentResume, firstStepBack: nextStep },
      };
      if (targetKind === 'issue') {
        patch.symptom = nextNotes;
      } else {
        patch.description = nextNotes;
      }
      updateWorkItem(targetId, patch);
      if (itemIdRef.current === targetId) {
        setSaveState('saved');
      }
    }, 400);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItems = items.filter((it) => it.type.startsWith('image/'));
    if (imageItems.length === 0) return;

    e.preventDefault();
    if (isReadOnlyTab) return;
    const addedMetas = [];
    for (const imgItem of imageItems) {
      const file = imgItem.getAsFile();
      if (!file) continue;
      try {
        const stored = await storeBrowserFile(file);
        addedMetas.push({
          id: stored.id,
          name: stored.name,
          type: stored.type,
          size: stored.size,
          createdAt: stored.createdAt,
        });
      } catch {
        showNotice('剪贴板截图保存失败', 'warning');
      }
    }
    if (addedMetas.length > 0) {
      updateWorkItem(item.id, {
        attachments: [...item.attachments, ...addedMetas],
      });
      setSaveState('saved');
      showNotice(`已粘贴 ${addedMetas.length} 张截图到「${item.title}」`);
    }
  };

  const imageAttachments = item.attachments
    .filter((a) => a.type.startsWith('image/'))
    .slice(-4);

  const handleQuickPostpone = (days: number) => {
    if (isReadOnlyTab) return;
    const base = item.dueDate ? new Date(`${item.dueDate}T00:00:00`) : new Date();
    const today = new Date();
    const anchor = base.getTime() < today.getTime() ? today : base;
    const target = new Date(anchor.getTime() + days * 86400000);
    const nextDue = formatDateISO(target);
    updateWorkItem(item.id, { dueDate: nextDue });
    setSaveState('saved');
    showNotice(`已将截止日期顺延至 ${nextDue}`);
  };

  return (
    <div
      onPaste={handlePaste}
      onClick={(e) => e.stopPropagation()}
      className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 px-4 py-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[var(--text-secondary)]">快速直编</span>
          <select
            aria-label="快速切换状态"
            disabled={isReadOnlyTab}
            value={item.status}
            onChange={(e) => {
              updateWorkItem(item.id, { status: e.target.value as WorkItemStatus });
              setSaveState('saved');
            }}
            className="workbench-select workbench-select-auto !min-h-[26px] !py-0.5 !px-2 text-xs"
          >
            {(['未开始', '进行中', '等待外部', '已阻塞'] as const).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={isReadOnlyTab}
            onClick={() => handleQuickPostpone(1)}
            title="截止日期顺延 1 天"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
          >
            <CalendarPlus className="h-3 w-3 text-[var(--text-muted)]" />
            +1天
          </button>
          <button
            type="button"
            disabled={isReadOnlyTab}
            onClick={() => handleQuickPostpone(3)}
            title="截止日期顺延 3 天"
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
          >
            +3天
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {saveState === 'saving' && (
            <span className="text-[var(--text-muted)]">保存中…</span>
          )}
          {saveState === 'saved' && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--sem-green-text)]">
              <Check className="h-3 w-3" />
              已保存
            </span>
          )}
          <button
            type="button"
            onClick={onOpenFullDrawer}
            className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            <PanelRightOpen className="h-3.5 w-3.5" />
            完整详情 (Enter)
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="收起直编面板"
            className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* V24-inspired semantic soft-tinted dual edit fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="block rounded-lg border border-[var(--sem-green)]/25 bg-[var(--sem-green-soft)]/55 p-2 space-y-1">
          <span className="text-xs font-medium text-[var(--sem-green-text)]">
            下一步行动
          </span>
          <input
            ref={stepInputRef}
            type="text"
            value={firstStep}
            disabled={isReadOnlyTab}
            onChange={(e) => {
              const v = e.target.value;
              setFirstStep(v);
              scheduleSave(v, notes);
            }}
            placeholder="回到这件事时最先做的动作…"
            className="workbench-input !bg-[var(--bg-surface)]"
          />
        </label>

        <label className="block rounded-lg border border-[var(--sem-amber)]/25 bg-[var(--sem-amber-soft)]/55 p-2 space-y-1">
          <span className="text-xs font-medium text-[var(--sem-amber-text)]">
            {item.kind === 'issue' ? '异常现象 / 复现条件' : '备注说明'}
          </span>
          <input
            type="text"
            value={notes}
            disabled={isReadOnlyTab}
            onChange={(e) => {
              const v = e.target.value;
              setNotes(v);
              scheduleSave(firstStep, v);
            }}
            placeholder={
              item.kind === 'issue'
                ? '简述失效工况、波形特征或复现率…'
                : '补充关键背景、参数或联系人…'
            }
            className="workbench-input !bg-[var(--bg-surface)]"
          />
        </label>
      </div>

      {imageAttachments.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
            <ImageIcon className="h-3 w-3" />
            截图附件：
          </span>
          {imageAttachments.map((att) => (
            <button
              key={att.id}
              type="button"
              onClick={() => setPreviewAttachment(att)}
              title={`预览 ${att.name}`}
              className="group relative h-10 w-16 overflow-hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent)]"
            >
              {thumbMap[att.id] ? (
                <img
                  src={thumbMap[att.id]}
                  alt={att.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-xs text-[var(--text-muted)]">
                  图
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
