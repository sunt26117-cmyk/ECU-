import React, { useMemo, useState } from 'react';
import { CheckCircle2, Moon, X } from 'lucide-react';
import { addDays, formatDateISO } from '../../data/demoSeed';
import { computeSnoozeTime } from '../../engines/reminderEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';

export function EveningReviewModal() {
  const {
    data,
    eveningReviewOpen,
    setEveningReviewOpen,
    updateWorkItem,
    addReminder,
    setFocusIdsForDate,
    markEveningChecked,
    showNotice,
  } = useWorkspace();

  const today = formatDateISO(new Date());
  const tomorrow = addDays(new Date(), 1);

  const [tomorrowFocus, setTomorrowFocus] = useState<string[]>(() => {
    return data.dailyPlans[tomorrow]?.focusIds ?? [];
  });

  const activeItems = useMemo(
    () =>
      data.workItems.filter(
        (w) => !w.archived && w.status !== '已完成' && w.status !== '已关闭'
      ),
    [data.workItems]
  );

  // 1. Focus items missing next step
  const todayFocusIds = data.dailyPlans[today]?.focusIds ?? [];
  const missingNextItems = useMemo(
    () =>
      activeItems.filter(
        (w) =>
          (todayFocusIds.includes(w.id) || w.priority === 'P0' || w.risk === 'High') &&
          !w.resume.firstStepBack.trim()
      ),
    [activeItems, todayFocusIds]
  );

  // 2. Today due / overdue commitments & waiting follow-ups
  const dueCommitmentsAndWaiting = useMemo(
    () =>
      activeItems.filter((w) => {
        const commitDue =
          w.commitment && !w.commitment.fulfilled && w.commitment.promisedDate <= today;
        const followDue = w.waitingOn && w.followUpDate && w.followUpDate <= today;
        return Boolean(commitDue || followDue);
      }),
    [activeItems, today]
  );

  if (!eveningReviewOpen) return null;

  const toggleTomorrowPick = (id: string) => {
    setTomorrowFocus((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleFinish = () => {
    if (tomorrowFocus.length > 0) {
      setFocusIdsForDate(tomorrow, tomorrowFocus);
    }
    markEveningChecked(today);
    setEveningReviewOpen(false);
    showNotice('下班核查已完成，明日 Top 3 已锁定，放心收工。');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => setEveningReviewOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="下班核查"
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-modal)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Moon className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              30 秒下班核查
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setEveningReviewOpen(false)}
            aria-label="关闭下班核查"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Step 1: Missing next step */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              1. 补齐明日切回的第一步（仅筛缺下一步的重点/高风险项）
            </h3>
            {missingNextItems.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                所有今日重点与高风险事项均已写清下一步行动。
              </p>
            ) : (
              <div className="space-y-2">
                {missingNextItems.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5"
                  >
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      {it.project} · {it.title}
                    </div>
                    <input
                      type="text"
                      value={it.resume.firstStepBack}
                      onChange={(e) =>
                        updateWorkItem(it.id, {
                          resume: {
                            ...it.resume,
                            firstStepBack: e.target.value,
                            updatedAt: new Date().toISOString(),
                          },
                        })
                      }
                      placeholder="写一句明天早上切回来的第一步动作…"
                      className="w-full rounded border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Step 2: Commitments & Waiting follow-ups */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              2. 今日到期的承诺与等待催办
            </h3>
            {dueCommitmentsAndWaiting.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                今日无遗留未兑现承诺或逾期催办项。
              </p>
            ) : (
              <div className="space-y-2">
                {dueCommitmentsAndWaiting.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {it.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {it.waitingOn ? `等 ${it.waitingOn}` : ''}
                        {it.commitment
                          ? ` · ${
                              it.commitment.owner === 'mine' ? '我承诺给' : '对方承诺'
                            } ${it.commitment.counterparty}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateWorkItem(it.id, {
                            followUpCount: (it.followUpCount ?? 0) + 1,
                            followUpDate: tomorrow,
                          })
                        }
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs hover:bg-[var(--bg-hover)] whitespace-nowrap"
                      >
                        已跟进
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          addReminder(
                            it.id,
                            computeSnoozeTime('tomorrow_0930'),
                            'important',
                            '下班核查顺延跟进'
                          );
                          updateWorkItem(it.id, { followUpDate: tomorrow });
                        }}
                        className="rounded bg-[var(--accent-soft)] px-2 py-1 text-xs font-medium text-[var(--accent)] whitespace-nowrap"
                      >
                        明早提醒
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Step 3: Pick Tomorrow Top 3 */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                3. 选定明日 Top 3（已选 {tomorrowFocus.length}/3）
              </h3>
              <span className="text-xs text-[var(--text-muted)] font-mono-num">
                {tomorrow}
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)]">
              {activeItems.slice(0, 12).map((it) => {
                const picked = tomorrowFocus.includes(it.id);
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => toggleTomorrowPick(it.id)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                      picked
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                        : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="truncate">
                      {it.project} · {it.title}
                    </span>
                    {picked && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] px-5 py-3.5">
          <button
            type="button"
            onClick={() => setEveningReviewOpen(false)}
            className="rounded-lg px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            稍后再看
          </button>
          <button
            type="button"
            onClick={handleFinish}
            className="rounded-lg bg-[var(--accent-solid)] px-4 py-2 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
          >
            收工并保存
          </button>
        </div>
      </div>
    </div>
  );
}
