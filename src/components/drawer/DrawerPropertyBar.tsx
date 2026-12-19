import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, Flag, ShieldAlert, CircleDot } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type {
  PriorityLevel,
  RiskLevel,
  WorkItem,
  WorkItemStatus,
} from '../../types/schema';

interface DrawerPropertyBarProps {
  item: WorkItem;
}

type OpenChip = 'status' | 'priority' | 'dueDate' | 'risk' | null;

const STATUS_OPTIONS: WorkItemStatus[] = [
  '未开始',
  '进行中',
  '等待外部',
  '已阻塞',
  '已完成',
  '已关闭',
];

const PRIORITY_OPTIONS: PriorityLevel[] = ['P0', 'P1', 'P2', 'P3', 'P4'];

const RISK_OPTIONS: Array<{ value: RiskLevel; label: string }> = [
  { value: 'Critical', label: 'Critical · 严重' },
  { value: 'High', label: 'High · 高风险' },
  { value: 'Medium', label: 'Medium · 中风险' },
  { value: 'Low', label: 'Low · 低风险' },
  { value: 'NA', label: 'NA · 无' },
];

export function DrawerPropertyBar({ item }: DrawerPropertyBarProps) {
  const { updateWorkItem } = useWorkspace();
  const [openChip, setOpenChip] = useState<OpenChip>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpenChip(null);
  }, [item.id]);

  useEffect(() => {
    if (!openChip) return;
    const onPointerDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenChip(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        e.stopPropagation();
        setOpenChip(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [openChip]);

  const statusTone =
    item.status === '已完成' || item.status === '已关闭'
      ? 'text-[var(--done-text)] border-[var(--sem-green)]/40 bg-[var(--sem-green-soft)]'
      : item.status === '已阻塞'
      ? 'text-[var(--sem-red-text)] border-[var(--sem-red)]/40 bg-[var(--sem-red-soft)]'
      : item.status === '等待外部'
      ? 'text-[var(--sem-purple-text)] border-[var(--sem-purple)]/40 bg-[var(--sem-purple-soft)]'
      : 'text-[var(--text-primary)] border-[var(--border-hairline)] bg-[var(--bg-canvas)]';

  const priorityTone =
    item.priority === 'P0'
      ? 'text-[var(--sem-red-text)] border-[var(--sem-red)]/40 bg-[var(--sem-red-soft)] font-semibold'
      : item.priority === 'P1'
      ? 'text-[var(--sem-amber-text)] border-[var(--sem-amber)]/40 bg-[var(--sem-amber-soft)] font-medium'
      : 'text-[var(--text-secondary)] border-[var(--border-hairline)] bg-[var(--bg-canvas)]';

  const riskTone =
    item.risk === 'Critical' || item.risk === 'High'
      ? 'text-[var(--sem-red-text)] border-[var(--sem-red)]/40 bg-[var(--sem-red-soft)]'
      : item.risk === 'Medium'
      ? 'text-[var(--text-secondary)] border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
      : 'text-[var(--text-muted)] border-[var(--border-hairline)] bg-[var(--bg-canvas)]';

  return (
    <div
      ref={barRef}
      aria-label="核心属性快捷条"
      className="flex flex-wrap items-center gap-1.5"
    >
      {/* 1. Status Chip */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenChip((v) => (v === 'status' ? null : 'status'))}
          aria-expanded={openChip === 'status'}
          aria-haspopup="listbox"
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors hover:border-[var(--border-control)] ${statusTone}`}
        >
          <CircleDot className="h-3 w-3 shrink-0" />
          <span>{item.status}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
        {openChip === 'status' && (
          <div
            role="listbox"
            aria-label="选择事项状态"
            className="absolute left-0 top-8 z-[var(--z-popover)] w-36 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-modal)] space-y-0.5"
          >
            {STATUS_OPTIONS.map((st) => (
              <button
                key={st}
                type="button"
                role="option"
                aria-selected={item.status === st}
                onClick={() => {
                  updateWorkItem(item.id, { status: st });
                  setOpenChip(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                  item.status === st
                    ? 'bg-[var(--bg-active)] font-medium text-[var(--accent)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span>{st}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Priority Chip */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenChip((v) => (v === 'priority' ? null : 'priority'))}
          aria-expanded={openChip === 'priority'}
          aria-haspopup="listbox"
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-mono-num transition-colors hover:border-[var(--border-control)] ${priorityTone}`}
        >
          <Flag className="h-3 w-3 shrink-0" />
          <span>{item.priority}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
        {openChip === 'priority' && (
          <div
            role="radiogroup"
            aria-label="选择优先级"
            className="absolute left-0 top-8 z-[var(--z-popover)] flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-modal)]"
          >
            {PRIORITY_OPTIONS.map((p) => {
              const active = item.priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    updateWorkItem(item.id, { priority: p });
                    setOpenChip(null);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-mono-num transition-colors ${
                    active
                      ? p === 'P0'
                        ? 'bg-[var(--sem-red-solid)] text-[var(--on-accent)] font-semibold'
                        : 'bg-[var(--accent-solid)] text-[var(--on-accent)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Due Date Chip */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenChip((v) => (v === 'dueDate' ? null : 'dueDate'))}
          aria-expanded={openChip === 'dueDate'}
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-control)] hover:text-[var(--text-primary)]"
        >
          <Calendar className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
          <span className="font-mono-num">{item.dueDate ?? '无截止'}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
        {openChip === 'dueDate' && (
          <div className="absolute left-0 top-8 z-[var(--z-popover)] w-56 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-modal)] space-y-2">
            <label className="block">
              <span className="block t-label mb-1">截止日期</span>
              <input
                type="date"
                value={item.dueDate ?? ''}
                onChange={(e) => {
                  updateWorkItem(item.id, { dueDate: e.target.value || undefined });
                }}
                className="workbench-input font-mono-num"
              />
            </label>
            <div className="flex items-center justify-between pt-0.5 text-xs">
              {item.dueDate ? (
                <button
                  type="button"
                  onClick={() => {
                    updateWorkItem(item.id, { dueDate: undefined });
                    setOpenChip(null);
                  }}
                  className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                >
                  清除日期
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setOpenChip(null)}
                className="font-medium text-[var(--accent)] hover:underline"
              >
                完成
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. Risk Chip */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenChip((v) => (v === 'risk' ? null : 'risk'))}
          aria-expanded={openChip === 'risk'}
          aria-haspopup="listbox"
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors hover:border-[var(--border-control)] ${riskTone}`}
        >
          <ShieldAlert className="h-3 w-3 shrink-0" />
          <span>风险 {item.risk}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
        {openChip === 'risk' && (
          <div
            role="listbox"
            aria-label="选择风险等级"
            className="absolute right-0 sm:left-0 sm:right-auto top-8 z-[var(--z-popover)] w-44 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-modal)] space-y-0.5"
          >
            {RISK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={item.risk === opt.value}
                onClick={() => {
                  updateWorkItem(item.id, { risk: opt.value });
                  setOpenChip(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                  item.risk === opt.value
                    ? 'bg-[var(--bg-active)] font-medium text-[var(--accent)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
