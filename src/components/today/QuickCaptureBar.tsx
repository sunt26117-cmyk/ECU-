import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  FileText,
  Image as ImageIcon,
  MoreHorizontal,
  Moon,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { parseQuickCaptureInput } from '../../engines/reminderEngine';
import { getProjectColorKey } from '../../engines/workspaceConfigEngine';
import { fileToDataUrl, storeBrowserFile } from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { AttachmentMeta, WorkItemKind } from '../../types/schema';
import { ProjectMark } from '../common/ProjectMark';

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

export function QuickCaptureBar({ projectFilter, isEveningWindow }: QuickCaptureBarProps) {
  const {
    data,
    quickCaptureTrigger,
    createWorkItem,
    setEveningReviewOpen,
    setMeetingModalOpen,
    showNotice,
    todayDate,
    toggleFocusForDate,
  } = useWorkspace();

  const quickInputRef = useRef<HTMLInputElement | null>(null);
  const optionsRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const [quickInput, setQuickInput] = useState('');
  const [captureKind, setCaptureKind] = useState<WorkItemKind>('quickMemo');
  const [selectedProj, setSelectedProj] = useState<string>('');
  const [pastedImages, setPastedImages] = useState<PastedPreview[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!optionsOpen && !moreOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!optionsRef.current?.contains(target)) setOptionsOpen(false);
      if (!moreRef.current?.contains(target)) setMoreOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOptionsOpen(false);
        setMoreOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [optionsOpen, moreOpen]);

  useEffect(() => {
    if (quickCaptureTrigger > 0) {
      quickInputRef.current?.focus();
      quickInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [quickCaptureTrigger]);

  const previousFilter = useRef<string | undefined>(undefined);
  // Sync default target project with active filter or activeProject
  useEffect(() => {
    if (projectFilter !== 'ALL' && previousFilter.current !== projectFilter) {
      setSelectedProj(projectFilter);
    } else if (!selectedProj || !data.projects.some((p) => p.name === selectedProj)) {
      setSelectedProj(data.settings.activeProject || data.projects[0]?.name || 'E68');
    }
    previousFilter.current = projectFilter;
  }, [projectFilter, data.projects, data.settings.activeProject, selectedProj]);

  const parsedInline = useMemo(() => parseQuickCaptureInput(quickInput), [quickInput]);

  const targetProject =
    selectedProj ||
    (projectFilter !== 'ALL'
      ? projectFilter
      : data.settings.activeProject || data.projects[0]?.name || 'E68');

  const targetProjColorKey = getProjectColorKey(targetProject, data.projects);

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
        : `已记下${KIND_LABELS[captureKind]}（${targetProject}）：${created.title}`,
      'info',
      {
        action: {
          label: '设为重点',
          onClick: () => toggleFocusForDate(todayDate, created.id, 'add'),
        },
      },
    );
    quickInputRef.current?.focus();
  };

  const hasDraft = Boolean(quickInput.trim() || pastedImages.length > 0);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <form
          onSubmit={handleQuickSubmit}
          className="workbench-card relative flex flex-1 min-w-0 items-center gap-2 px-3 py-1.5 focus-within:border-[var(--accent)] transition-colors"
        >
          <div className="relative shrink-0" ref={optionsRef}>
            <button
              type="button"
              aria-expanded={optionsOpen}
              aria-haspopup="true"
              onClick={() => setOptionsOpen((open) => !open)}
              aria-label={`录入选项：${KIND_LABELS[captureKind]}，${targetProject}`}
              className="inline-flex max-w-[112px] items-center gap-1 rounded-md px-1.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <ProjectMark colorKey={targetProjColorKey} />
              <span className="truncate">{KIND_LABELS[captureKind]}</span>
              <ChevronDown className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
            </button>
            {optionsOpen && (
              <div
                role="group"
                aria-label="录入类型和项目"
                className="absolute left-0 top-full z-30 mt-1 w-56 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] p-3 shadow-lg"
              >
                <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">类型</p>
                <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="快捷录入类型">
                  {(['quickMemo', 'task', 'issue'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={captureKind === k}
                      onClick={() => setCaptureKind(k)}
                      className={`rounded-md px-2 py-1 text-xs ${captureKind === k ? 'bg-[var(--bg-active)] text-[var(--accent)] font-medium' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`}
                    >
                      {KIND_LABELS[k]}
                    </button>
                  ))}
                </div>
                <label
                  className="mt-3 block text-[11px] font-medium text-[var(--text-muted)]"
                  htmlFor="quick-capture-project"
                >
                  项目
                </label>
                <select
                  id="quick-capture-project"
                  aria-label="快捷录入目标项目"
                  value={targetProject}
                  onChange={(e) => setSelectedProj(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <input
              ref={quickInputRef}
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              onPaste={handlePaste}
              aria-label="极速录入或搜索"
              placeholder="记一件事，回车保存"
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
          ) : null}
        </form>

        <div className="relative shrink-0" ref={moreRef}>
          <button
            type="button"
            aria-label="更多操作"
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {moreOpen && (
            <div
              role="menu"
              aria-label="更多操作"
              className="absolute right-0 top-full z-30 mt-1 w-44 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] p-1 shadow-lg"
            >
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setMeetingModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <FileText className="h-3.5 w-3.5" />
                会议记录
              </button>
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setEveningReviewOpen(true);
                }}
                className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)] ${isEveningWindow ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
              >
                <Moon className="h-3.5 w-3.5" />
                下班核查
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Live target preview & pasted screenshot strip */}
      {hasDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span>将创建：{KIND_LABELS[captureKind]}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
              <ProjectMark colorKey={targetProjColorKey} />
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
                  <ImageIcon className="h-3 w-3" />含 {pastedImages.length} 张截图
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
                      setPastedImages((prev) => prev.filter((p) => p.meta.id !== img.meta.id))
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
