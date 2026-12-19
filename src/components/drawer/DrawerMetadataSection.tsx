import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Repeat } from 'lucide-react';
import { formatReminderClock } from '../../engines/reminderEngine';
import {
  resolveProjectPhases,
  resolveWorkCategories,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type {
  PriorityLevel,
  ProjectPhase,
  RiskLevel,
  WorkItem,
  WorkItemStatus,
} from '../../types/schema';

interface DrawerMetadataSectionProps {
  item: WorkItem;
}

export function DrawerMetadataSection({ item }: DrawerMetadataSectionProps) {
  const { data, todayDate, updateWorkItem, cancelReminder } = useWorkspace();
  const [moreMetaOpen, setMoreMetaOpen] = useState(false);

  const workCategories = useMemo(
    () => resolveWorkCategories(data.customConfig),
    [data.customConfig]
  );
  const projectPhases = useMemo(
    () => resolveProjectPhases(data.customConfig),
    [data.customConfig]
  );

  const scheduledOnItem = item.reminders.filter((r) => r.status === 'scheduled');

  const matchedContact = useMemo(() => {
    if (item.waitingContactId) {
      return data.contacts.find((c) => c.id === item.waitingContactId) ?? null;
    }
    if (!item.waitingOn) return null;
    const q = item.waitingOn.trim().toLowerCase();
    return (
      data.contacts.find(
        (c) =>
          c.primaryPerson.toLowerCase().includes(q) ||
          q.includes(c.primaryPerson.toLowerCase())
      ) ?? null
    );
  }, [item.waitingContactId, item.waitingOn, data.contacts]);

  return (
    <section className="space-y-3 rounded-xl border border-[var(--border-hairline)] p-3">
      {/* Primary row: Status + Due Date */}
      <div className="grid grid-cols-2 gap-2.5">
        <label className="block">
          <span className="block text-xs text-[var(--text-muted)] mb-1">状态</span>
          <select
            aria-label="事项状态"
            value={item.status}
            onChange={(e) =>
              updateWorkItem(item.id, { status: e.target.value as WorkItemStatus })
            }
            className="workbench-select w-full"
          >
            {(['未开始', '进行中', '等待外部', '已阻塞', '已完成', '已关闭'] as const).map(
              (st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              )
            )}
          </select>
        </label>

        <label className="block">
          <span className="block text-xs text-[var(--text-muted)] mb-1">截止日期</span>
          <input
            type="date"
            value={item.dueDate ?? ''}
            onChange={(e) =>
              updateWorkItem(item.id, { dueDate: e.target.value || undefined })
            }
            className="workbench-input font-mono-num"
          />
        </label>
      </div>

      {/* Segmented Priority Selector (P0–P4) */}
      <div>
        <span className="block text-xs text-[var(--text-muted)] mb-1">优先级</span>
        <div
          role="radiogroup"
          aria-label="优先级"
          className="grid grid-cols-5 gap-1 rounded-lg bg-[var(--bg-subtle)] p-0.5"
        >
          {(['P0', 'P1', 'P2', 'P3', 'P4'] as const).map((p) => {
            const active = item.priority === p;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updateWorkItem(item.id, { priority: p as PriorityLevel })}
                className={`rounded-md py-1 text-xs font-mono-num transition-colors ${
                  active
                    ? p === 'P0'
                      ? 'bg-[var(--sem-red-solid)] text-[var(--on-accent)] hover:brightness-[0.92] font-semibold shadow-xs'
                      : 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Secondary Attributes with Inline Summary */}
      <div className="border-t border-[var(--border-hairline)] pt-2">
        <button
          type="button"
          onClick={() => setMoreMetaOpen((v) => !v)}
          aria-expanded={moreMetaOpen}
          className="flex w-full items-center justify-between gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-1 font-medium shrink-0">
            {moreMetaOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <span>更多属性</span>
          </span>
          {!moreMetaOpen && (
            <span className="truncate text-xs text-[var(--text-muted)]">
              {[
                item.risk !== 'Medium' && item.risk !== 'NA' ? `风险 ${item.risk}` : '',
                item.category,
                item.projectPhase ?? '',
                item.waitingOn ? `等 ${item.waitingOn}` : '',
                item.commitment && !item.commitment.fulfilled
                  ? item.commitment.owner === 'mine'
                    ? '我承诺'
                    : '对方承诺'
                  : '',
                item.isMilestoneBlocker ? '影响节点' : '',
                item.blocksOthers ? '阻塞他人' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </button>

        {moreMetaOpen && (
          <div className="mt-3 space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">风险</span>
                <select
                  value={item.risk}
                  onChange={(e) =>
                    updateWorkItem(item.id, { risk: e.target.value as RiskLevel })
                  }
                  className="workbench-select w-full"
                >
                  {(['Critical', 'High', 'Medium', 'Low', 'NA'] as const).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">领域分类</span>
                <select
                  value={item.category}
                  onChange={(e) => updateWorkItem(item.id, { category: e.target.value })}
                  className="workbench-select w-full"
                >
                  {!workCategories.includes(item.category) && (
                    <option value={item.category}>{item.category}</option>
                  )}
                  {workCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">项目阶段</span>
                <select
                  value={item.projectPhase ?? ''}
                  onChange={(e) =>
                    updateWorkItem(item.id, {
                      projectPhase: (e.target.value || undefined) as ProjectPhase | undefined,
                    })
                  }
                  className="workbench-select w-full"
                >
                  <option value="">未指定</option>
                  {item.projectPhase && !projectPhases.includes(item.projectPhase) && (
                    <option value={item.projectPhase}>{item.projectPhase}</option>
                  )}
                  {projectPhases.map((ph) => (
                    <option key={ph} value={ph}>
                      {ph}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Waiting On & Follow-up Date (linked with Collab Contacts) */}
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">
                  等待对象（协作地图）
                </span>
                <input
                  type="text"
                  list="collab-contacts-list"
                  value={item.waitingOn ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const exact = data.contacts.find((c) => c.primaryPerson === val);
                    updateWorkItem(item.id, {
                      waitingOn: val || undefined,
                      waitingContactId: exact?.id,
                    });
                  }}
                  placeholder="如：李工（EMC）"
                  className="workbench-input"
                />
                <datalist id="collab-contacts-list">
                  {data.contacts.map((c) => (
                    <option key={c.id} value={c.primaryPerson}>
                      {c.department} · {c.scene}
                    </option>
                  ))}
                </datalist>
              </label>

              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">
                  下次跟进日期
                </span>
                <input
                  type="date"
                  value={item.followUpDate ?? ''}
                  onChange={(e) =>
                    updateWorkItem(item.id, { followUpDate: e.target.value || undefined })
                  }
                  className="workbench-input font-mono-num"
                />
              </label>
            </div>

            {matchedContact && (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-secondary)] space-y-0.5">
                <div className="font-medium text-[var(--text-primary)]">
                  协作提示：{matchedContact.department} · {matchedContact.primaryPerson}（通常提前{' '}
                  <span className="font-mono-num">{matchedContact.leadTimeDays}</span> 天）
                </div>
                {matchedContact.requiredMaterials.length > 0 && (
                  <div className="text-[var(--text-muted)]">
                    必备输入：{matchedContact.requiredMaterials.join(' / ')}
                  </div>
                )}
                {matchedContact.tips && (
                  <div className="text-[var(--text-muted)]">
                    升级/注意事项：{matchedContact.tips}
                  </div>
                )}
              </div>
            )}

            {/* Commitment */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-hairline)]">
              <label className="block">
                <span className="block text-xs text-[var(--text-muted)] mb-1">承诺标记</span>
                <select
                  value={item.commitment?.owner ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      updateWorkItem(item.id, { commitment: undefined });
                    } else {
                      updateWorkItem(item.id, {
                        commitment: {
                          owner: val as 'mine' | 'theirs',
                          counterparty: item.commitment?.counterparty || item.waitingOn || '',
                          promisedDate: item.commitment?.promisedDate || item.dueDate || todayDate,
                          summary: item.commitment?.summary || '',
                        },
                      });
                    }
                  }}
                  className="workbench-select w-full"
                >
                  <option value="">无承诺</option>
                  <option value="mine">我承诺给对方</option>
                  <option value="theirs">对方承诺给我</option>
                </select>
              </label>

              {item.commitment && (
                <>
                  <label className="block">
                    <span className="block text-xs text-[var(--text-muted)] mb-1">对方</span>
                    <input
                      type="text"
                      value={item.commitment.counterparty}
                      onChange={(e) =>
                        updateWorkItem(item.id, {
                          commitment: {
                            ...item.commitment!,
                            counterparty: e.target.value,
                          },
                        })
                      }
                      placeholder="如：PM / 测试"
                      className="workbench-input"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs text-[var(--text-muted)] mb-1">约定日期</span>
                    <input
                      type="date"
                      value={item.commitment.promisedDate}
                      onChange={(e) =>
                        updateWorkItem(item.id, {
                          commitment: {
                            ...item.commitment!,
                            promisedDate: e.target.value,
                          },
                        })
                      }
                      className="workbench-input font-mono-num"
                    />
                  </label>
                </>
              )}
            </div>

            {/* Impact checkboxes */}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[var(--text-secondary)]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(item.isMilestoneBlocker)}
                  onChange={(e) =>
                    updateWorkItem(item.id, { isMilestoneBlocker: e.target.checked })
                  }
                  className="rounded accent-[var(--accent)]"
                />
                <span>影响节点</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(item.blocksOthers)}
                  onChange={(e) =>
                    updateWorkItem(item.id, { blocksOthers: e.target.checked })
                  }
                  className="rounded accent-[var(--accent)]"
                />
                <span>阻塞他人</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(item.needsLeadTime)}
                  onChange={(e) =>
                    updateWorkItem(item.id, { needsLeadTime: e.target.checked })
                  }
                  className="rounded accent-[var(--accent)]"
                />
                <span>需提前预约/备料</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Scheduled reminders list */}
      {scheduledOnItem.length > 0 && (
        <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1">
          <div className="text-xs text-[var(--text-muted)]">已设定时提醒</div>
          {scheduledOnItem.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 text-xs py-0.5"
            >
              <span className="inline-flex items-center gap-1 font-mono-num text-[var(--text-secondary)] min-w-0 truncate">
                <span>
                  {formatReminderClock(r.triggerAt)} ·{' '}
                  {r.level === 'urgent' ? '强提醒' : r.level === 'important' ? '重要' : '普通'}
                </span>
                {r.repeat === 'daily_until_done' && (
                  <span
                    title="每日持续催办"
                    className="inline-flex items-center gap-0.5 text-[var(--sem-amber-text)]"
                  >
                    <Repeat className="h-3 w-3" />
                    每日
                  </span>
                )}
                {r.note ? <span className="truncate">· {r.note}</span> : null}
              </span>
              <button
                type="button"
                onClick={() => cancelReminder(item.id, r.id)}
                className="shrink-0 text-xs text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
              >
                取消
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
