import React, { useState } from 'react';
import { BellRing, Clock, ExternalLink, MessageSquarePlus, Repeat, X } from 'lucide-react';
import {
  computeSnoozeTime,
  formatReminderClock,
} from '../../engines/reminderEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';

export function FiredReminderModal() {
  const {
    firedReminders,
    missedWhileAwayCount,
    reminderModalDismissed,
    setReminderModalDismissed,
    acknowledgeReminder,
    snoozeReminder,
    cancelReminder,
    addWorkItemLog,
    selectItem,
    setActiveTab,
    showNotice,
  } = useWorkspace();

  const [followUpOffer, setFollowUpOffer] = useState<{
    workItemId: string;
    reminderId: string;
    title: string;
  } | null>(null);

  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const popupItems = firedReminders.filter(
    (f) => f.reminder.level === 'urgent' || f.reminder.level === 'important'
  );

  if (reminderModalDismissed || (popupItems.length === 0 && !followUpOffer)) {
    return null;
  }

  const hasUrgent = popupItems.some((f) => f.reminder.level === 'urgent');

  const handleAcknowledge = (entry: (typeof popupItems)[number]) => {
    const isDaily = entry.reminder.repeat === 'daily_until_done';
    if (!isDaily && (entry.waitingOn || entry.hasCommitment)) {
      acknowledgeReminder(entry.workItemId, entry.reminder.id);
      setFollowUpOffer({
        workItemId: entry.workItemId,
        reminderId: entry.reminder.id,
        title: entry.workItemTitle,
      });
    } else {
      acknowledgeReminder(entry.workItemId, entry.reminder.id);
      if (isDaily) {
        showNotice('今日催办已确认，已自动顺延至明天同一时间');
      }
    }
  };

  const handleSaveQuickReply = (entry: (typeof popupItems)[number]) => {
    const clean = replyText.trim();
    if (!clean) return;
    addWorkItemLog(entry.workItemId, `[提醒跟进回复] ${clean}`);
    setReplyText('');
    setReplyOpenId(null);
    showNotice('已记录对方回复至事项进度日志');
  };

  const handleChainFollowUp = (preset: 'tomorrow_1000' | 'in_3d') => {
    if (!followUpOffer) return;
    acknowledgeReminder(
      followUpOffer.workItemId,
      followUpOffer.reminderId,
      computeSnoozeTime(preset)
    );
    showNotice('已顺手设置下一次跟进提醒');
    setFollowUpOffer(null);
  };

  const handleSnoozeAll15 = () => {
    const nextAt = computeSnoozeTime('15m');
    for (const entry of popupItems) {
      snoozeReminder(entry.workItemId, entry.reminder.id, nextAt);
    }
    showNotice(`已将 ${popupItems.length} 条提醒统一延后 15 分钟`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="到期定时提醒"
        className={`w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-modal)] ${
          hasUrgent ? 'border-t-2 border-t-[var(--sem-red)]' : ''
        }`}
      >
        <div
          className={`flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-hairline)] ${
            hasUrgent ? 'bg-[var(--sem-red-soft)]' : 'bg-[var(--bg-surface)]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <BellRing
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                hasUrgent ? 'text-[var(--sem-red)]' : 'text-[var(--sem-amber)]'
              }`}
            />
            <div>
              <h2
                className={`text-base font-semibold ${
                  hasUrgent
                    ? 'text-[var(--sem-red-text)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {missedWhileAwayCount > 0
                  ? `离开期间有 ${popupItems.length} 条提醒到期（待处置）`
                  : hasUrgent
                  ? '强提醒到期（待处置）'
                  : '定时提醒到期'}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                处置提醒不会自动完成所属工作项；可点右上角「稍后处理」暂时收起。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setFollowUpOffer(null);
              setReminderModalDismissed(true);
            }}
            aria-label="稍后处理并暂时收起提醒弹窗"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <span>稍后处理</span>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {/* Inline follow-up chaining offer */}
          {followUpOffer && (
            <div className="mb-3 rounded-lg bg-[var(--sem-amber-soft)] p-3 text-xs text-[var(--text-primary)]">
              <p className="font-medium mb-2">
                已处理「{followUpOffer.title}」本次提醒，是否顺手设下一次跟进？
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleChainFollowUp('tomorrow_1000')}
                  className="rounded-md bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                >
                  明天 10:00
                </button>
                <button
                  type="button"
                  onClick={() => handleChainFollowUp('in_3d')}
                  className="rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  3 天后 10:00
                </button>
                <button
                  type="button"
                  onClick={() => setFollowUpOffer(null)}
                  className="px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  跳过
                </button>
              </div>
            </div>
          )}

          <div className="max-h-80 space-y-3 overflow-y-auto">
            {popupItems.map((entry) => {
              const isUrgent = entry.reminder.level === 'urgent';
              const isDaily = entry.reminder.repeat === 'daily_until_done';
              const replyOpen = replyOpenId === entry.reminder.id;
              return (
                <div
                  key={entry.reminder.id}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold leading-snug text-[var(--text-primary)]">
                        {entry.workItemTitle}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span>{entry.workItemProject}</span>
                        {entry.reminder.note && <span>· {entry.reminder.note}</span>}
                        {isDaily && (
                          <span className="inline-flex items-center gap-0.5 font-medium text-[var(--sem-amber-text)]">
                            · <Repeat className="h-3 w-3 text-[var(--sem-amber)]" /> 每日持续催办
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-xs font-mono-num font-semibold ${
                        isUrgent
                          ? 'bg-[var(--sem-red-solid)] text-[var(--on-accent)]'
                          : 'bg-[var(--sem-amber-soft)] text-[var(--sem-amber-text)]'
                      }`}
                    >
                      {formatReminderClock(entry.reminder.triggerAt)}
                    </span>
                  </div>

                  {/* Quick reply log input */}
                  {replyOpen && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveQuickReply(entry);
                          }
                        }}
                        placeholder="记录对方回复，回车直接写入进度日志…"
                        className="workbench-input flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveQuickReply(entry)}
                        className="rounded-md bg-[var(--accent-solid)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
                      >
                        写入日志
                      </button>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(entry)}
                      className={`rounded-md px-3 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap ${
                        isUrgent
                          ? 'bg-[var(--sem-red-solid)]'
                          : 'bg-[var(--accent-solid)]'
                      }`}
                    >
                      {isDaily ? '今日已处理' : '已处理'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        snoozeReminder(
                          entry.workItemId,
                          entry.reminder.id,
                          computeSnoozeTime('15m')
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      <Clock className="h-3 w-3" />
                      +15分
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        snoozeReminder(
                          entry.workItemId,
                          entry.reminder.id,
                          computeSnoozeTime('today_1730')
                        )
                      }
                      className="rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      下班前17:30
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        snoozeReminder(
                          entry.workItemId,
                          entry.reminder.id,
                          computeSnoozeTime('tomorrow_0930')
                        )
                      }
                      className="rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      明早09:30
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReplyOpenId(replyOpen ? null : entry.reminder.id)
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      <MessageSquarePlus className="h-3 w-3" />
                      记回复
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('today');
                        selectItem(entry.workItemId);
                        setReminderModalDismissed(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      <ExternalLink className="h-3 w-3" />
                      打开
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        cancelReminder(entry.workItemId, entry.reminder.id)
                      }
                      className="ml-auto px-1.5 py-1 text-[var(--text-muted)] hover:text-[var(--sem-red-text)] whitespace-nowrap"
                    >
                      {isDaily ? '停止催办' : '取消'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {popupItems.length > 1 && (
            <div className="mt-4 flex justify-end border-t border-[var(--border-hairline)] pt-3">
              <button
                type="button"
                onClick={handleSnoozeAll15}
                className="rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                全部延后 15 分钟
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
