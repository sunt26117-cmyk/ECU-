import type {
  ChecklistItem,
  RecurrenceRule,
  WorkItem,
  WorkItemKind,
  WorkItemStatus,
} from '../types/schema';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseYmd(ymd: string): { y: number; m: number; d: number } | null {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return {
    y: parseInt(m[1], 10),
    m: parseInt(m[2], 10),
    d: parseInt(m[3], 10),
  };
}

function formatYmd(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

/**
 * Pure recurrence calculator with explicit anchor mode and month-end clamping.
 * - anchor === 'dueDate': advances from baseDueDate (fallback to completionDate)
 * - anchor === 'completionDate': advances from completionDate
 * - Monthly rule clamps Jan 31 + 1m -> Feb 28/29 while preserving anchorDay when possible.
 * - Returns null if next date exceeds rule.until.
 */
export function computeNextOccurrenceDate(
  rule: RecurrenceRule,
  baseDueDate: string | undefined,
  completionDate: string
): string | null {
  const interval = Math.max(1, Math.floor(rule.interval || 1));
  const seedStr =
    rule.anchor === 'dueDate' && baseDueDate ? baseDueDate : completionDate;
  const seed = parseYmd(seedStr) ?? parseYmd(completionDate);
  if (!seed) return null;

  let nextStr: string;
  if (rule.rule === 'daily') {
    const dt = new Date(Date.UTC(seed.y, seed.m - 1, seed.d));
    dt.setUTCDate(dt.getUTCDate() + interval);
    nextStr = formatYmd(
      dt.getUTCFullYear(),
      dt.getUTCMonth() + 1,
      dt.getUTCDate()
    );
  } else if (rule.rule === 'weekly') {
    const dt = new Date(Date.UTC(seed.y, seed.m - 1, seed.d));
    dt.setUTCDate(dt.getUTCDate() + interval * 7);
    nextStr = formatYmd(
      dt.getUTCFullYear(),
      dt.getUTCMonth() + 1,
      dt.getUTCDate()
    );
  } else {
    // Monthly with strict month-end clamping
    const targetDay = rule.anchorDay ?? seed.d;
    const totalMonths = seed.y * 12 + (seed.m - 1) + interval;
    const ny = Math.floor(totalMonths / 12);
    const nm = (totalMonths % 12) + 1;
    const maxD = daysInMonth(ny, nm);
    const nd = Math.min(targetDay, maxD);
    nextStr = formatYmd(ny, nm, nd);
  }

  if (rule.until && nextStr > rule.until) {
    return null;
  }
  return nextStr;
}

/**
 * Idempotent next-occurrence generator for recurring WorkItems.
 * If `completedItem.generatedNextId` already exists in `existingItems`, returns null.
 * Resets all checklist steps to done=false.
 */
export function buildNextRecurringWorkItem(
  completedItem: WorkItem,
  existingItems: WorkItem[],
  nextId: string,
  completionDate: string,
  nowIso: string = new Date().toISOString()
): WorkItem | null {
  if (!completedItem.recurrence) return null;
  if (
    completedItem.generatedNextId &&
    existingItems.some((it) => it.id === completedItem.generatedNextId)
  ) {
    return null;
  }

  const nextDue = computeNextOccurrenceDate(
    completedItem.recurrence,
    completedItem.dueDate,
    completionDate
  );
  if (!nextDue) return null;

  const anchorDay =
    completedItem.recurrence.rule === 'monthly'
      ? completedItem.recurrence.anchorDay ??
        parseYmd(completedItem.dueDate ?? completionDate)?.d
      : undefined;

  const resetChecklist: ChecklistItem[] | undefined =
    completedItem.checklist && completedItem.checklist.length > 0
      ? completedItem.checklist.map((c, idx) => ({
          id: `chk_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          text: c.text,
          done: false,
        }))
      : undefined;

  return {
    ...completedItem,
    id: nextId,
    status: '未开始',
    prevStatus: undefined,
    dueDate: nextDue,
    doneDate: undefined,
    generatedNextId: undefined,
    recurrence: {
      ...completedItem.recurrence,
      ...(anchorDay ? { anchorDay } : {}),
    },
    checklist: resetChecklist,
    reminders: [],
    logs: [],
    resume: {
      stoppedAt: '',
      ruledOut: '',
      firstStepBack: completedItem.resume.firstStepBack || '',
      updatedAt: nowIso,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Unified store-level Issue verification gate.
 * Prevents any transition of an Issue to 已完成/已关闭 when verificationEvidence is blank.
 */
export function canTransitionWorkItemStatus(
  item: Pick<WorkItem, 'kind' | 'verificationEvidence'>,
  nextStatus: WorkItemStatus,
  patchedEvidence?: string
): { allowed: boolean; reason?: string } {
  const isClosing = nextStatus === '已完成' || nextStatus === '已关闭';
  if (item.kind === 'issue' && isClosing) {
    const effectiveEvidence =
      patchedEvidence !== undefined ? patchedEvidence : item.verificationEvidence;
    if (!effectiveEvidence || !effectiveEvidence.trim()) {
      return {
        allowed: false,
        reason: '问题关闭前请先填写「验证证据」（波形截图、温升/EMC 实测数据或回归结论）',
      };
    }
  }
  return { allowed: true };
}

/**
 * Lossless Task <-> Issue conversion preserving logs, attachments, checklist, reminders, and links.
 */
export function convertWorkItemKindPure(
  item: WorkItem,
  targetKind: Extract<WorkItemKind, 'task' | 'issue'>,
  nowIso: string = new Date().toISOString()
): WorkItem {
  if (item.kind === targetKind) return item;
  const convertedStatus: WorkItemStatus =
    targetKind === 'issue' && item.status === '已完成'
      ? '已关闭'
      : targetKind === 'task' && item.status === '已关闭'
      ? '已完成'
      : item.status;

  if (targetKind === 'issue') {
    return {
      ...item,
      kind: 'issue',
      status: convertedStatus,
      symptom: item.symptom?.trim() ? item.symptom : item.description || '',
      hypotheses: item.hypotheses ?? [],
      experiments: item.experiments ?? [],
      updatedAt: nowIso,
    };
  }

  return {
    ...item,
    kind: 'task',
    status: convertedStatus,
    description: item.description?.trim() ? item.description : item.symptom || '',
    updatedAt: nowIso,
  };
}
