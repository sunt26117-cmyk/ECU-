import React, { useState } from 'react';
import { Repeat, X } from 'lucide-react';
import {
  computeRelativeDueReminderTime,
  computeSnoozeTime,
} from '../../engines/reminderEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { ReminderLevel } from '../../types/schema';

interface QuickReminderPopoverProps {
  itemId: string;
  dueDate?: string;
  onClose: () => void;
}

export function QuickReminderPopover({
  itemId,
  dueDate,
  onClose,
}: QuickReminderPopoverProps) {
  const { addReminder, showNotice } = useWorkspace();
  const [level, setLevel] = useState<ReminderLevel>('important');
  const [dailyRepeat, setDailyRepeat] = useState(false);
  const [customDateTime, setCustomDateTime] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [note, setNote] = useState('');

  const handlePreset = (
    preset: '15m' | '1h' | 'today_1730' | 'tomorrow_0930'
  ) => {
    addReminder(
      itemId,
      computeSnoozeTime(preset),
      level,
      note,
      dailyRepeat ? 'daily_until_done' : 'none'
    );
    showNotice(dailyRepeat ? '已添加每日持续催办提醒' : '已添加定时提醒');
    onClose();
  };

  const handleRelativeDue = (daysBefore: number) => {
    if (!dueDate) return;
    const iso = computeRelativeDueReminderTime(dueDate, daysBefore, 9, 30);
    if (!iso) return;
    addReminder(
      itemId,
      iso,
      level,
      note || `截止前 ${daysBefore} 天提醒`,
      dailyRepeat ? 'daily_until_done' : 'none'
    );
    showNotice(`已添加截止前 ${daysBefore} 天（09:30）提醒`);
    onClose();
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customDateTime) return;
    const iso = new Date(customDateTime).toISOString();
    addReminder(
      itemId,
      iso,
      level,
      note,
      dailyRepeat ? 'daily_until_done' : 'none'
    );
    showNotice(dailyRepeat ? '已添加每日持续催办提醒' : '已添加定时提醒');
    onClose();
  };

  return (
    <div
      className="absolute right-0 top-8 z-30 w-76 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-modal)]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          快捷设置提醒
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭提醒浮层"
          className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Level selector */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 mb-2.5">
        {(
          [
            { id: 'normal', label: '普通' },
            { id: 'important', label: '重要' },
            { id: 'urgent', label: '强提醒' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setLevel(opt.id)}
            className={`rounded-md py-1 text-xs font-medium transition-colors ${
              level === opt.id
                ? opt.id === 'urgent'
                  ? 'bg-[var(--sem-red-solid)] text-[var(--on-accent)] hover:brightness-[0.92]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Quick presets */}
      <div className="grid grid-cols-2 gap-1.5 mb-2">
        <button
          type="button"
          onClick={() => handlePreset('15m')}
          className="rounded-md border border-[var(--border-hairline)] py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
        >
          15 分钟后
        </button>
        <button
          type="button"
          onClick={() => handlePreset('1h')}
          className="rounded-md border border-[var(--border-hairline)] py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
        >
          1 小时后
        </button>
        <button
          type="button"
          onClick={() => handlePreset('today_1730')}
          className="rounded-md border border-[var(--border-hairline)] py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
        >
          下班前 17:30
        </button>
        <button
          type="button"
          onClick={() => handlePreset('tomorrow_0930')}
          className="rounded-md border border-[var(--border-hairline)] py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
        >
          明早 09:30
        </button>
      </div>

      {/* Relative due-date reminders */}
      {dueDate && (
        <div className="grid grid-cols-2 gap-1.5 mb-2.5">
          <button
            type="button"
            onClick={() => handleRelativeDue(1)}
            className="rounded-md border border-[var(--accent)]/30 bg-[var(--accent-soft)] py-1 text-xs text-[var(--accent)] hover:opacity-90 whitespace-nowrap"
          >
            截止前 1 天 09:30
          </button>
          <button
            type="button"
            onClick={() => handleRelativeDue(3)}
            className="rounded-md border border-[var(--accent)]/30 bg-[var(--accent-soft)] py-1 text-xs text-[var(--accent)] hover:opacity-90 whitespace-nowrap"
          >
            截止前 3 天 09:30
          </button>
        </div>
      )}

      {/* Daily persistent follow-up toggle */}
      <label className="mb-2.5 flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={dailyRepeat}
          onChange={(e) => setDailyRepeat(e.target.checked)}
          className="h-3.5 w-3.5 accent-[var(--accent)]"
        />
        <Repeat className="h-3 w-3 text-[var(--text-muted)]" />
        <span>每日持续催办（直到关闭或取消）</span>
      </label>

      <form onSubmit={handleCustomSubmit} className="space-y-2">
        <input
          type="datetime-local"
          value={customDateTime}
          onChange={(e) => setCustomDateTime(e.target.value)}
          aria-label="自定义提醒时间"
          className="workbench-input font-mono-num"
        />
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="备注（可选，如催测试排期）"
          className="workbench-input"
        />
        <button
          type="submit"
          className="w-full rounded-md bg-[var(--accent-solid)] py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] transition-colors"
        >
          确认设时
        </button>
      </form>
    </div>
  );
}
