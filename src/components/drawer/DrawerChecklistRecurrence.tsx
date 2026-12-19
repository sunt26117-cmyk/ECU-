import React, { useState } from 'react';
import { ListChecks, Plus, Repeat, X } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { RecurrenceRule, WorkItem } from '../../types/schema';

interface DrawerChecklistRecurrenceProps {
  item: WorkItem;
}

export function DrawerChecklistRecurrence({ item }: DrawerChecklistRecurrenceProps) {
  const { updateWorkItem } = useWorkspace();
  const [newCheckText, setNewCheckText] = useState('');

  const checklist = item.checklist ?? [];
  const doneCount = checklist.filter((c) => c.done).length;

  const handleAddChecklistItem = () => {
    const clean = newCheckText.trim();
    if (!clean) return;
    updateWorkItem(item.id, {
      checklist: [
        ...checklist,
        { id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: clean, done: false },
      ],
    });
    setNewCheckText('');
  };

  const handleToggleChecklistItem = (chkId: string) => {
    updateWorkItem(item.id, {
      checklist: checklist.map((c) => (c.id === chkId ? { ...c, done: !c.done } : c)),
    });
  };

  const handleDeleteChecklistItem = (chkId: string) => {
    updateWorkItem(item.id, {
      checklist: checklist.filter((c) => c.id !== chkId),
    });
  };

  const handleFreqChange = (val: string) => {
    if (!val) {
      updateWorkItem(item.id, { recurrence: undefined });
      return;
    }
    const rule = val as RecurrenceRule['rule'];
    const anchorDay = item.dueDate ? Number(item.dueDate.slice(8, 10)) || undefined : undefined;
    updateWorkItem(item.id, {
      recurrence: {
        rule,
        interval: item.recurrence?.interval ?? 1,
        anchor: item.recurrence?.anchor ?? 'dueDate',
        anchorDay: rule === 'monthly' ? item.recurrence?.anchorDay ?? anchorDay : undefined,
        until: item.recurrence?.until,
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Subtask Checklist */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <ListChecks className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>子任务检查清单</span>
          </h4>
          {checklist.length > 0 && (
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              {doneCount}/{checklist.length}
            </span>
          )}
        </div>

        {checklist.length > 0 && (
          <div className="space-y-1.5">
            {checklist.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
              >
                <label className="flex flex-1 items-start gap-2 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={chk.done}
                    onChange={() => handleToggleChecklistItem(chk.id)}
                    className="mt-0.5 rounded accent-[var(--accent)]"
                  />
                  <span
                    className={
                      chk.done
                        ? 'line-through text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]'
                    }
                  >
                    {chk.text}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => handleDeleteChecklistItem(chk.id)}
                  aria-label={`删除子任务 ${chk.text}`}
                  className="shrink-0 text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-1.5">
          <input
            type="text"
            value={newCheckText}
            onChange={(e) => setNewCheckText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddChecklistItem();
              }
            }}
            placeholder="新增子任务检查项，回车添加…"
            className="workbench-input flex-1"
          />
          <button
            type="button"
            onClick={handleAddChecklistItem}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
          >
            <Plus className="h-3 w-3" />
            添加
          </button>
        </div>
      </section>

      {/* Recurrence Configuration */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Repeat className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>周期重复规则</span>
          </span>
          <select
            aria-label="周期重复频率"
            value={item.recurrence?.rule ?? ''}
            onChange={(e) => handleFreqChange(e.target.value)}
            className="workbench-select workbench-select-auto py-1"
          >
            <option value="">不重复</option>
            <option value="daily">按天重复</option>
            <option value="weekly">按周重复</option>
            <option value="monthly">按月重复</option>
          </select>
        </div>

        {item.recurrence && (
          <div className="grid grid-cols-3 gap-2 text-xs">
            <label className="block">
              <span className="block text-[var(--text-muted)] mb-1">
                间隔（{item.recurrence.rule === 'daily' ? '天' : item.recurrence.rule === 'weekly' ? '周' : '月'}）
              </span>
              <input
                type="number"
                min={1}
                max={30}
                value={item.recurrence.interval}
                onChange={(e) =>
                  updateWorkItem(item.id, {
                    recurrence: {
                      ...item.recurrence!,
                      interval: Math.max(1, Number(e.target.value) || 1),
                    },
                  })
                }
                className="workbench-input font-mono-num"
              />
            </label>

            <label className="block">
              <span className="block text-[var(--text-muted)] mb-1">下一期基准</span>
              <select
                value={item.recurrence.anchor}
                onChange={(e) =>
                  updateWorkItem(item.id, {
                    recurrence: {
                      ...item.recurrence!,
                      anchor: e.target.value as RecurrenceRule['anchor'],
                    },
                  })
                }
                className="workbench-select w-full"
              >
                <option value="dueDate">按原截止日</option>
                <option value="completionDate">按实际完成日</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-[var(--text-muted)] mb-1">停止日期（可选）</span>
              <input
                type="date"
                value={item.recurrence.until ?? ''}
                onChange={(e) =>
                  updateWorkItem(item.id, {
                    recurrence: {
                      ...item.recurrence!,
                      until: e.target.value || undefined,
                    },
                  })
                }
                className="workbench-input font-mono-num"
              />
            </label>
          </div>
        )}
      </section>
    </div>
  );
}
