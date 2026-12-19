import React, { useMemo } from 'react';
import { ChevronDown, ChevronRight, Repeat } from 'lucide-react';
import { formatReminderClock } from '../../engines/reminderEngine';
import {
  resolveProjectPhases,
  resolveWorkCategories,
} from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { ProjectPhase, WorkItem } from '../../types/schema';

interface DrawerMetadataSectionProps {
  item: WorkItem;
  open: boolean;
  onToggleOpen: () => void;
}

export function DrawerMetadataSection({
  item,
  open,
  onToggleOpen,
}: DrawerMetadataSectionProps) {
  const { data, todayDate, updateWorkItem, cancelReminder } = useWorkspace();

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

  const candidateDependencies = useMemo(
    () =>
      data.workItems.filter(
        (w) =>
          w.id !== item.id &&
          w.project === item.project &&
          w.status !== '已完成' &&
          w.status !== '已关闭'
      ),
    [data.workItems, item.id, item.project]
  );

  const summaryBits = [
    item.category,
    item.projectPhase ?? '',
    item.waitingOn ? `等 ${item.waitingOn}` : '',
    item.commitment && !item.commitment.fulfilled
      ? item.commitment.owner === 'mine'
        ? '我承诺'
        : '对方承诺'
      : '',
    (item.blockedByIds?.length ?? 0) > 0 ? `依赖 ${item.blockedByIds!.length} 项` : '',
    item.isMilestoneBlocker ? '影响节点' : '',
    item.blocksOthers ? '阻塞他人' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="space-y-2.5 rounded-xl border border-[var(--border-hairline)] p-3">
      {/* Collapsible Secondary Attributes ("更多属性", collapsed by default) */}
      <div>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-1 font-medium shrink-0">
            {open ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <span>更多属性</span>
          </span>
          {!open && (
            <span className="truncate text-xs text-[var(--text-muted)]">
              {summaryBits || '领域、阶段、承诺、等待、依赖'}
            </span>
          )}
        </button>

        {open && (
          <div className="mt-3 space-y-3">
            {/* Domain & Phase */}
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="block t-label mb-1">领域分类</span>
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
                <span className="block t-label mb-1">项目阶段</span>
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
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="block t-label mb-1">等待对象（协作地图）</span>
                <input
                  type="text"
                  list="collab-contacts-list"
                  value={item.waitingOn ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const exact = data.contacts.find(
                      (c) => (c.primaryPerson.trim() || c.department) === val
                    );
                    updateWorkItem(item.id, {
                      waitingOn: val || undefined,
                      waitingContactId: exact?.id,
                    });
                  }}
                  placeholder="如：EMC 实验室 / 采购 / 软件负责人"
                  className="workbench-field-inline w-full py-1 text-xs"
                />
                <datalist id="collab-contacts-list">
                  {data.contacts.map((c) => {
                    const optionVal = c.primaryPerson.trim() || c.department;
                    return (
                      <option key={c.id} value={optionVal}>
                        {c.department} · {c.scene}
                      </option>
                    );
                  })}
                </datalist>
              </label>

              <label className="block">
                <span className="block t-label mb-1">下次跟进日期</span>
                <input
                  type="date"
                  value={item.followUpDate ?? ''}
                  onChange={(e) =>
                    updateWorkItem(item.id, { followUpDate: e.target.value || undefined })
                  }
                  className="workbench-field-inline w-full py-1 text-xs font-mono-num"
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
                <span className="block t-label mb-1">承诺标记</span>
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
                    <span className="block t-label mb-1">对方</span>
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
                      className="workbench-field-inline w-full py-1 text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="block t-label mb-1">约定日期</span>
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
                      className="workbench-field-inline w-full py-1 text-xs font-mono-num"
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

            {/* Upstream dependency selector (moved into collapsible More Attributes per spec 3.2) */}
            {candidateDependencies.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-hairline)]">
                <span className="block t-label mb-1.5">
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
      </div>

      {/* Scheduled reminders list */}
      {scheduledOnItem.length > 0 && (
        <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1">
          <div className="t-label">已设定时提醒</div>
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
