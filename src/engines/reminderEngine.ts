import type {
  ReminderItem,
  ReminderLevel,
  WorkItem,
} from '../types/schema';

export interface FiredReminderEntry {
  workItemId: string;
  workItemTitle: string;
  workItemProject: string;
  waitingOn?: string;
  hasCommitment: boolean;
  reminder: ReminderItem;
}

export interface ScanRemindersResult {
  workItems: WorkItem[];
  newlyFired: FiredReminderEntry[];
  allFired: FiredReminderEntry[];
}

const LEVEL_RANK: Record<ReminderLevel, number> = {
  urgent: 3,
  important: 2,
  normal: 1,
};

export function sortRemindersByUrgency<T extends { reminder: ReminderItem }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const rankDiff = LEVEL_RANK[b.reminder.level] - LEVEL_RANK[a.reminder.level];
    if (rankDiff !== 0) return rankDiff;
    return new Date(a.reminder.triggerAt).getTime() - new Date(b.reminder.triggerAt).getTime();
  });
}

/**
 * Pure scanner: transitions any `scheduled` reminder whose triggerAt <= nowMs into `fired`.
 * Never marks any WorkItem as completed.
 */
export function scanDueReminders(
  workItems: WorkItem[],
  nowMs: number = Date.now()
): ScanRemindersResult {
  const newlyFired: FiredReminderEntry[] = [];
  const allFired: FiredReminderEntry[] = [];
  let changed = false;
  const nowIso = new Date(nowMs).toISOString();

  const updated = workItems.map((item) => {
    if (item.archived || item.status === '已完成' || item.status === '已关闭') {
      return item;
    }
    if (!item.reminders || item.reminders.length === 0) return item;

    let itemChanged = false;
    const nextReminders = item.reminders.map((rem) => {
      if (rem.status === 'scheduled') {
        const triggerMs = new Date(rem.triggerAt).getTime();
        if (!Number.isNaN(triggerMs) && triggerMs <= nowMs) {
          itemChanged = true;
          changed = true;
          const firedRem: ReminderItem = {
            ...rem,
            status: 'fired',
            firedAt: nowIso,
          };
          const entry: FiredReminderEntry = {
            workItemId: item.id,
            workItemTitle: item.title,
            workItemProject: item.project,
            waitingOn: item.waitingOn,
            hasCommitment: Boolean(item.commitment),
            reminder: firedRem,
          };
          newlyFired.push(entry);
          allFired.push(entry);
          return firedRem;
        }
      } else if (rem.status === 'fired') {
        allFired.push({
          workItemId: item.id,
          workItemTitle: item.title,
          workItemProject: item.project,
          waitingOn: item.waitingOn,
          hasCommitment: Boolean(item.commitment),
          reminder: rem,
        });
      }
      return rem;
    });

    return itemChanged ? { ...item, reminders: nextReminders } : item;
  });

  return {
    workItems: changed ? updated : workItems,
    newlyFired: sortRemindersByUrgency(newlyFired),
    allFired: sortRemindersByUrgency(allFired),
  };
}

/**
 * Acknowledge a fired reminder (without completing the WorkItem).
 * Optionally append a follow-up reminder and increment followUpCount.
 */
export function acknowledgeReminderOnItem(
  item: WorkItem,
  reminderId: string,
  options?: {
    nowMs?: number;
    nextFollowUpAt?: string;
    followUpNote?: string;
  }
): WorkItem {
  const nowMs = options?.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const nextReminders: ReminderItem[] = item.reminders.map((r) =>
    r.id === reminderId
      ? { ...r, status: 'acknowledged' as const, acknowledgedAt: nowIso }
      : r
  );

  const targetRem = item.reminders.find((r) => r.id === reminderId);
  let followUpCount = item.followUpCount ?? 0;
  let followUpDate = item.followUpDate;

  if (options?.nextFollowUpAt) {
    nextReminders.push({
      id: `rem_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      triggerAt: options.nextFollowUpAt,
      level: targetRem?.level ?? 'important',
      note: options.followUpNote ?? '跟进提醒',
      repeat: targetRem?.repeat,
      status: 'scheduled',
      createdAt: nowIso,
    });
    followUpCount += 1;
    followUpDate = options.nextFollowUpAt.slice(0, 10);
  } else if (
    targetRem?.repeat === 'daily_until_done' &&
    item.status !== '已完成' &&
    item.status !== '已关闭'
  ) {
    // Daily persistent nudge: acknowledging ends today's reminder and rolls to tomorrow at same clock time
    const orig = new Date(targetRem.triggerAt);
    const next = new Date(nowMs);
    next.setDate(next.getDate() + 1);
    if (!Number.isNaN(orig.getTime())) {
      next.setHours(orig.getHours(), orig.getMinutes(), 0, 0);
    } else {
      next.setHours(9, 0, 0, 0);
    }
    nextReminders.push({
      id: `rem_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      triggerAt: next.toISOString(),
      level: targetRem.level,
      note: targetRem.note ?? '每日持续催办',
      repeat: 'daily_until_done',
      status: 'scheduled',
      createdAt: nowIso,
    });
    followUpCount += 1;
    followUpDate = next.toISOString().slice(0, 10);
  }

  return {
    ...item,
    reminders: nextReminders,
    followUpCount,
    followUpDate,
    updatedAt: nowIso,
  };
}

/**
 * Snooze a reminder: acknowledges the current fired reminder (preserving history)
 * and creates a brand-new `scheduled` reminder at `newTriggerAt` so the scanner always catches it.
 */
export function snoozeReminderOnItem(
  item: WorkItem,
  reminderId: string,
  newTriggerAt: string,
  nowMs: number = Date.now()
): WorkItem {
  const nowIso = new Date(nowMs).toISOString();
  const original = item.reminders.find((r) => r.id === reminderId);
  const nextReminders: ReminderItem[] = item.reminders.map((r) =>
    r.id === reminderId
      ? { ...r, status: 'acknowledged' as const, acknowledgedAt: nowIso }
      : r
  );

  nextReminders.push({
    id: `rem_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    triggerAt: newTriggerAt,
    level: original?.level ?? 'important',
    note: original?.note,
    status: 'scheduled',
    createdAt: nowIso,
  });

  return {
    ...item,
    reminders: nextReminders,
    updatedAt: nowIso,
  };
}

export function cancelReminderOnItem(
  item: WorkItem,
  reminderId: string,
  nowMs: number = Date.now()
): WorkItem {
  const nowIso = new Date(nowMs).toISOString();
  return {
    ...item,
    reminders: item.reminders.map((r) =>
      r.id === reminderId ? { ...r, status: 'cancelled' as const } : r
    ),
    updatedAt: nowIso,
  };
}

export function computeSnoozeTime(
  preset:
    | '15m'
    | '30m'
    | '1h'
    | 'today_1730'
    | 'tomorrow_0930'
    | 'tomorrow_1000'
    | 'in_3d',
  baseDate: Date = new Date()
): string {
  const d = new Date(baseDate);
  switch (preset) {
    case '15m':
      d.setMinutes(d.getMinutes() + 15);
      return d.toISOString();
    case '30m':
      d.setMinutes(d.getMinutes() + 30);
      return d.toISOString();
    case '1h':
      d.setHours(d.getHours() + 1);
      return d.toISOString();
    case 'today_1730': {
      d.setHours(17, 30, 0, 0);
      if (d.getTime() <= baseDate.getTime()) {
        d.setDate(d.getDate() + 1);
      }
      return d.toISOString();
    }
    case 'tomorrow_0930':
      d.setDate(d.getDate() + 1);
      d.setHours(9, 30, 0, 0);
      return d.toISOString();
    case 'tomorrow_1000':
      d.setDate(d.getDate() + 1);
      d.setHours(10, 0, 0, 0);
      return d.toISOString();
    case 'in_3d':
      d.setDate(d.getDate() + 3);
      d.setHours(10, 0, 0, 0);
      return d.toISOString();
  }
}

/**
 * Computes a relative reminder before a WorkItem's dueDate (e.g., 1 day or 3 days before at 09:30).
 */
export function computeRelativeDueReminderTime(
  dueDateYmd: string,
  daysBefore: number,
  hour = 9,
  minute = 30
): string | null {
  const m = dueDateYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(
    parseInt(m[1], 10),
    parseInt(m[2], 10) - 1,
    parseInt(m[3], 10),
    hour,
    minute,
    0,
    0
  );
  d.setDate(d.getDate() - Math.max(0, daysBefore));
  return d.toISOString();
}

/**
 * Identifies reminders that became due while the page was closed or asleep.
 */
export function detectMissedWhileAway(
  fired: FiredReminderEntry[],
  lastActiveAtIso: string | null,
  nowMs: number = Date.now()
): FiredReminderEntry[] {
  const lastActiveMs = lastActiveAtIso ? new Date(lastActiveAtIso).getTime() : NaN;
  return fired.filter((entry) => {
    const trigMs = new Date(entry.reminder.triggerAt).getTime();
    if (Number.isNaN(trigMs)) return false;
    if (!Number.isNaN(lastActiveMs) && nowMs - lastActiveMs >= 60_000) {
      return trigMs <= nowMs && trigMs >= lastActiveMs - 15_000;
    }
    return nowMs - trigMs >= 120_000;
  });
}

export interface ParsedQuickCapture {
  title: string;
  reminderAt?: string;
  reminderLevel?: ReminderLevel;
  timeLabel?: string;
}

/**
 * Parses natural-language Chinese/numeric quick capture time expressions:
 * - "16:00 催测试反馈BCI排期"
 * - "今天15:30 发邮件给采购"
 * - "明天9:30 实验室复测"
 * - "下午4点 复测波形" / "上午10点半 开会"
 * - "催样品 17:00"
 */
export function parseQuickCaptureInput(
  raw: string,
  baseDate: Date = new Date()
): ParsedQuickCapture {
  const text = raw.trim();
  if (!text) return { title: '' };

  let dayOffset = 0;
  let hour: number | null = null;
  let minute = 0;
  let matchedStr = '';

  // Pattern 1: [今天|明天|后天]? [上午|下午|晚上]? HH:mm (at start or end)
  const colonRegex = /(今天|今日|明天|明日|后天)?\s*(上午|早上|中午|下午|晚上)?\s*(\d{1,2})[:：](\d{2})/;
  const mColon = text.match(colonRegex);

  // Pattern 2: [今天|明天]? [上午|下午|晚上]? H点(半|MM分?)?
  const cnHourRegex = /(今天|今日|明天|明日|后天)?\s*(上午|早上|中午|下午|晚上)?\s*(\d{1,2})\s*点\s*(半|(\d{1,2})\s*分?)?/;
  const mCn = !mColon ? text.match(cnHourRegex) : null;

  if (mColon) {
    matchedStr = mColon[0];
    const dayWord = mColon[1] ?? '';
    const period = mColon[2] ?? '';
    hour = parseInt(mColon[3], 10);
    minute = parseInt(mColon[4], 10);
    if (dayWord === '明天' || dayWord === '明日') dayOffset = 1;
    else if (dayWord === '后天') dayOffset = 2;
    if ((period === '下午' || period === '晚上') && hour < 12) hour += 12;
  } else if (mCn) {
    matchedStr = mCn[0];
    const dayWord = mCn[1] ?? '';
    const period = mCn[2] ?? '';
    hour = parseInt(mCn[3], 10);
    if (mCn[4] === '半') minute = 30;
    else if (mCn[5]) minute = parseInt(mCn[5], 10);
    if (dayWord === '明天' || dayWord === '明日') dayOffset = 1;
    else if (dayWord === '后天') dayOffset = 2;
    if ((period === '下午' || period === '晚上') && hour < 12) hour += 12;
  }

  if (hour === null || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return { title: text };
  }

  const target = new Date(baseDate);
  target.setDate(target.getDate() + dayOffset);
  target.setHours(hour, minute, 0, 0);

  const cleanedTitle = text.replace(matchedStr, '').replace(/\s+/g, ' ').trim();
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const dayPrefix = dayOffset === 1 ? '明天 ' : dayOffset === 2 ? '后天 ' : '';

  return {
    title: cleanedTitle || text,
    reminderAt: target.toISOString(),
    reminderLevel: 'important',
    timeLabel: `${dayPrefix}${hh}:${mm}`,
  };
}

/**
 * Pure offline Web Audio dual-tone synthesizer (880Hz 120ms -> 60ms gap -> 1174.66Hz 180ms).
 * Zero external audio files.
 */
export function playOfflineAlertChime(urgent = false): void {
  try {
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        : undefined;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tones = urgent
      ? [
          { freq: 880, start: 0, dur: 0.12 },
          { freq: 1174.66, start: 0.18, dur: 0.18 },
          { freq: 1174.66, start: 0.42, dur: 0.2 },
        ]
      : [
          { freq: 880, start: 0, dur: 0.12 },
          { freq: 1174.66, start: 0.18, dur: 0.18 },
        ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.freq, now + t.start);
      gain.gain.setValueAtTime(0.001, now + t.start);
      gain.gain.exponentialRampToValueAtTime(0.16, now + t.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t.start + t.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t.start);
      osc.stop(now + t.start + t.dur + 0.02);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // AudioContext may be blocked prior to user gesture; fail silently
  }
}

export function formatReminderClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return `${hh}:${mm}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    d.getFullYear() === tomorrow.getFullYear() &&
    d.getMonth() === tomorrow.getMonth() &&
    d.getDate() === tomorrow.getDate();
  if (isTomorrow) return `明天 ${hh}:${mm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}
