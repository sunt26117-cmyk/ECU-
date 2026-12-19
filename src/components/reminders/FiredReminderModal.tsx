import React, { useState } from 'react';
import { BellRing, Clock, ExternalLink, MessageSquarePlus, Repeat } from 'lucide-react';
import {
  computeSnoozeTime,
  formatReminderClock,
} from '../../engines/reminderEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import { Dialog } from '../common/Dialog';

export function UrgentReminderBar() {
  const { firedReminders, setReminderCenterOpen } = useWorkspace();
  const urgent = firedReminders.filter(f => f.reminder.level === 'urgent');
  if (!urgent.length) return null;
  const first = urgent[0];

  return (
    <div role="alert" className="flex shrink-0 items-center gap-2 border-b border-[var(--sem-red)]/30 bg-[var(--sem-red-soft)] px-4 py-2 text-sm text-[var(--sem-red-text)]">
      <BellRing className="h-4 w-4 shrink-0" />
      <strong className="shrink-0">{urgent.length} 条强提醒到期</strong>
      <span className="truncate">{first.workItemProject} · {first.workItemTitle}</span>
      <button
        type="button"
        onClick={() => setReminderCenterOpen(true)}
        aria-haspopup="dialog"
        className="ml-auto shrink-0 rounded-md bg-[var(--sem-red-solid)] px-3 py-1 text-xs font-medium text-[var(--on-accent)]"
      >
        去处置
      </button>
    </div>
  );
}

export function FiredReminderModal() {
  const { reminderCenterOpen } = useWorkspace();
  return reminderCenterOpen ? <ReminderCenter /> : null;
}

function ReminderCenter() {
  const {
    firedReminders,
    missedWhileAwayCount,
    isReadOnlyTab,
    setReminderCenterOpen,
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

  const hasUrgent = firedReminders.some((f) => f.reminder.level === 'urgent');

  const handleAcknowledge = (entry: (typeof firedReminders)[number]) => {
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

  const handleSaveQuickReply = (entry: (typeof firedReminders)[number]) => {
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
    for (const entry of firedReminders) {
      snoozeReminder(entry.workItemId, entry.reminder.id, nextAt);
    }
    showNotice(`已将 ${firedReminders.length} 条提醒统一延后 15 分钟`);
  };

  const subtitle = [
    missedWhileAwayCount > 0 && `离开期间有 ${missedWhileAwayCount} 条提醒到期。`,
    isReadOnlyTab ? '当前窗口只读，请接管编辑权后再处理。' : '处理提醒不会完成所属事项。',
  ].filter(Boolean).join(' ');
  const handleDismiss = () => setReminderCenterOpen(false);

  return (
    <Dialog
      open={true}
      onClose={handleDismiss}
      title={`提醒中心 · ${firedReminders.length} 条待处理`}
      subtitle={subtitle}
      size="md"
      dismissOnScrim={false}
      panelClassName={hasUrgent ? 'border-t-2 border-t-[var(--sem-red)]' : ''}
      headerClassName={hasUrgent ? 'bg-[var(--sem-red-soft)]' : 'bg-[var(--bg-surface)]'}
      headerIcon={
        <BellRing
          className={`h-5 w-5 ${
            hasUrgent ? 'text-[var(--sem-red)]' : 'text-[var(--sem-amber)]'
          }`}
        />
      }
      closeLabel="关闭提醒中心"
      closeText={firedReminders.length ? '稍后处理' : '关闭'}
    >
      <div className="overflow-y-auto p-5">
          {!firedReminders.length && !followUpOffer && (
            <p role="status" className="py-5 text-center text-sm text-[var(--text-muted)]">暂无待处理的提醒</p>
          )}
          {followUpOffer && !isReadOnlyTab && (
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
            {firedReminders.map((entry) => {
              const isUrgent = entry.reminder.level === 'urgent';
              const isDaily = entry.reminder.repeat === 'daily_until_done';
              const entryKey = JSON.stringify([entry.workItemId, entry.reminder.id]);
              const replyOpen = replyOpenId === entryKey;
              return (
                <div
                  key={entryKey}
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
                          : entry.reminder.level === 'important'
                          ? 'bg-[var(--sem-amber-soft)] text-[var(--sem-amber-text)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {isUrgent ? '强提醒' : entry.reminder.level === 'important' ? '重要' : '普通'} · {formatReminderClock(entry.reminder.triggerAt)}
                    </span>
                  </div>

                  {/* Quick reply log input */}
                  {replyOpen && !isReadOnlyTab && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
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
                    {!isReadOnlyTab && <>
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
                        onClick={() => {
                          setReplyText('');
                          setReplyOpenId(replyOpen ? null : entryKey);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
                      >
                        <MessageSquarePlus className="h-3 w-3" />
                        记回复
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          cancelReminder(entry.workItemId, entry.reminder.id)
                        }
                        className="px-1.5 py-1 text-[var(--text-muted)] hover:text-[var(--sem-red-text)] whitespace-nowrap"
                      >
                        {isDaily ? '停止催办' : '取消'}
                      </button>
                    </>}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('today');
                        selectItem(entry.workItemId);
                        handleDismiss();
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      <ExternalLink className="h-3 w-3" />
                      打开
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {!isReadOnlyTab && firedReminders.length > 1 && (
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
    </Dialog>
  );
}
