import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Moon, Plus, Search, X } from 'lucide-react';
import { parseQuickCaptureInput } from '../../engines/reminderEngine';
import { getProjectColorVar } from '../../engines/workspaceConfigEngine';
import { fileToDataUrl, storeBrowserFile } from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { AttachmentMeta, WorkItemKind } from '../../types/schema';

interface PastedPreview {
  meta: AttachmentMeta;
  thumbUrl: string;
}

interface QuickCaptureBarProps {
  projectFilter: string;
  isEveningWindow: boolean;
}

const KIND_LABELS: Record<WorkItemKind, string> = {
  quickMemo: '随手办',
  task: '任务',
  issue: '问题',
};

export function QuickCaptureBar({
  projectFilter,
  isEveningWindow,
}: QuickCaptureBarProps) {
  const {
    data,
    quickCaptureTrigger,
    createWorkItem,
    setCommandPaletteOpen,
    setEveningReviewOpen,
    setMeetingModalOpen,
    showNotice,
  } = useWorkspace();

  const quickInputRef = useRef<HTMLInputElement | null>(null);
  const [quickInput, setQuickInput] = useState('');
  const [captureKind, setCaptureKind] = useState<WorkItemKind>('quickMemo');
  const [selectedProj, setSelectedProj] = useState<string>('');
  const [pastedImages, setPastedImages] = useState<PastedPreview[]>([]);

  useEffect(() => {
    if (quickCaptureTrigger > 0) {
      quickInputRef.current?.focus();
      quickInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [quickCaptureTrigger]);

  // Sync default target project with active filter or activeProject
  useEffect(() => {
    if (projectFilter !== 'ALL') {
      setSelectedProj(projectFilter);
    } else if (
      !selectedProj ||
      !data.projects.some((p) => p.name === selectedProj)
    ) {
      setSelectedProj(data.settings.activeProject || data.projects[0]?.name || 'E68');
    }
  }, [projectFilter, data.projects, data.settings.activeProject, selectedProj]);

  const parsedInline = useMemo(() => parseQuickCaptureInput(quickInput), [quickInput]);

  const targetProject =
    selectedProj ||
    (projectFilter !== 'ALL'
      ? projectFilter
      : data.settings.activeProject || data.projects[0]?.name || 'E68');

  const targetProjColor = getProjectColorVar(targetProject, data.projects);

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItems = items.filter((it) => it.type.startsWith('image/'));
    if (imageItems.length === 0) return;

    e.preventDefault();
    const added: PastedPreview[] = [];
    for (const imgItem of imageItems) {
      const file = imgItem.getAsFile();
      if (!file) continue;
      try {
        const stored = await storeBrowserFile(file);
        const thumbUrl = await fileToDataUrl(file);
        added.push({
          meta: {
            id: stored.id,
            name: stored.name,
            type: stored.type,
            size: stored.size,
            createdAt: stored.createdAt,
          },
          thumbUrl,
        });
      } catch {
        showNotice('剪贴板截图保存失败，请检查本地存储权限', 'warning');
      }
    }
    if (added.length > 0) {
      setPastedImages((prev) => [...prev, ...added]);
      showNotice(`已粘贴 ${added.length} 张截图，回车即可随事项保存`);
    }
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickInput.trim();
    if (!clean && pastedImages.length === 0) return;
    const nowIso = new Date().toISOString();
    const titleText = clean
      ? parsedInline.title
      : `截图记录（${new Date().toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
        })}）`;
    const created = createWorkItem({
      kind: captureKind,
      title: titleText,
      project: targetProject,
      risk: captureKind === 'issue' ? 'High' : 'Medium',
      attachments: pastedImages.map((p) => p.meta),
      reminders: parsedInline.reminderAt
        ? [
            {
              id: `rem_${Date.now()}`,
              triggerAt: parsedInline.reminderAt,
              level: parsedInline.reminderLevel ?? 'important',
              status: 'scheduled',
              createdAt: nowIso,
            },
          ]
        : [],
    });
    setQuickInput('');
    setPastedImages([]);
    showNotice(
      parsedInline.timeLabel
        ? `已记下${KIND_LABELS[captureKind]}并设 ${parsedInline.timeLabel} 提醒：${created.title}`
        : `已记下${KIND_LABELS[captureKind]}（${targetProject}）：${created.title}`
    );
  };

  const hasDraft = Boolean(quickInput.trim() || pastedImages.length > 0);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <form
          onSubmit={handleQuickSubmit}
          className="workbench-card relative flex flex-1 min-w-[260px] flex-wrap sm:flex-nowrap items-center gap-2 px-3 py-1.5 focus-within:border-[var(--accent)] transition-colors"
        >
          {/* Compact Inline Kind Switcher (visible on both mobile & desktop) */}
          <div
            role="radiogroup"
            aria-label="快捷录入类型"
            className="flex items-center rounded-md bg-[var(--bg-subtle)] p-0.5 shrink-0"
          >
            {(['quickMemo', 'task', 'issue'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={captureKind === k}
                onClick={() => setCaptureKind(k)}
                className={`rounded px-2 py-0.5 text-xs transition-colors whitespace-nowrap ${
                  captureKind === k
                    ? k === 'issue'
                      ? 'bg-[var(--sem-red-soft)] text-[var(--sem-red-text)] font-medium'
                      : 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {KIND_LABELS[k]}
              </button>
            ))}
          </div>

          {/* Target Project Selector */}
          <div className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 shrink-0">
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: targetProjColor }}
            />
            <select
              aria-label="快捷录入目标项目"
              value={targetProject}
              onChange={(e) => setSelectedProj(e.target.value)}
              className="bg-transparent text-xs font-medium text-[var(--text-secondary)] focus:outline-none cursor-pointer"
            >
              {data.projects.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex basis-full sm:basis-auto sm:flex-1 min-w-0 items-center gap-2 border-t border-[var(--border-hairline)] pt-1.5 sm:border-t-0 sm:pt-0">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] sm:hidden" />
            <input
              ref={quickInputRef}
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              onPaste={handlePaste}
              aria-label="极速录入或搜索"
              placeholder={`记一条${KIND_LABELS[captureKind]}，回车保存（支持 16:00 提醒 与 Ctrl+V 贴图）`}
              className="flex-1 min-w-0 bg-transparent py-1 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          {hasDraft ? (
            <div className="flex items-center gap-2 shrink-0">
              {parsedInline.timeLabel && (
                <span className="text-xs font-mono-num text-[var(--sem-amber-text)] whitespace-nowrap">
                  {parsedInline.timeLabel}
                </span>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                记下
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              title="全局搜索与快捷命令（Ctrl+K）"
              className="hidden sm:inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-xs font-mono-num text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
            >
              Ctrl+K
            </button>
          )}
        </form>

        {/* Compact Right Actions (Meeting + Time-Aware Evening Check) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMeetingModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            会议
          </button>
          <button
            type="button"
            onClick={() => setEveningReviewOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              isEveningWindow
                ? 'border-[var(--accent)]/40 bg-[var(--bg-active)] text-[var(--accent)] hover:bg-[var(--accent-solid)] hover:text-[var(--on-accent)]'
                : 'border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            下班核查
          </button>
        </div>
      </div>

      {/* Live target preview & pasted screenshot strip */}
      {hasDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span>将创建：{KIND_LABELS[captureKind]}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: targetProjColor }}
              />
              {targetProject}
            </span>
            {parsedInline.timeLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-[var(--sem-amber-text)]">
                  {parsedInline.timeLabel} 提醒
                </span>
              </>
            )}
            {pastedImages.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                  <ImageIcon className="h-3 w-3" />
                  含 {pastedImages.length} 张截图
                </span>
              </>
            )}
          </div>
          {pastedImages.length > 0 && (
            <div className="flex items-center gap-1.5">
              {pastedImages.map((img) => (
                <div
                  key={img.meta.id}
                  className="group relative h-8 w-12 overflow-hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                >
                  <img
                    src={img.thumbUrl}
                    alt={img.meta.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPastedImages((prev) =>
                        prev.filter((p) => p.meta.id !== img.meta.id)
                      )
                    }
                    aria-label={`移除截图 ${img.meta.name}`}
                    className="absolute right-0 top-0 rounded-bl bg-black/65 p-0.5 text-white opacity-90 hover:opacity-100"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
