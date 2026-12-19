import type { WorkItem } from '../types/schema';

/**
 * RFC 5545 text escaping: backslash, semicolon, comma, and newlines.
 */
export function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * RFC 5545 strict 75-octet UTF-8 line folding (CRLF + single leading space).
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
      limit = 74; // Continuation lines have a leading space (1 octet)
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) chunks.push(current);

  return chunks
    .map((chunk, idx) => (idx === 0 ? chunk : ` ${chunk}`))
    .join('\r\n');
}

function formatUtcStamp(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mi = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${mi}${ss}Z`;
}

function formatYmdCompact(ymd: string): string | null {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return `${m[1]}${m[2]}${m[3]}`;
}

function nextDayCompact(ymd: string): string | null {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(
    Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10))
  );
  d.setUTCDate(d.getUTCDate() + 1);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

function buildVEvent(lines: string[]): string[] {
  return ['BEGIN:VEVENT', ...lines.map(foldIcsLine), 'END:VEVENT'];
}

/**
 * Pure RFC 5545 .ics calendar snapshot generator for active WorkItems:
 * - Deterministic UIDs prevent duplicate calendar entries on re-import
 * - Dates (dueDate / promisedDate / followUpDate) emit all-day VALUE=DATE events
 * - Scheduled reminders emit timed UTC events with VALARM (TRIGGER:PT0M)
 */
export function generateWorkItemsIcs(
  workItems: WorkItem[],
  now: Date = new Date()
): { ics: string; eventCount: number } {
  const dtstamp = formatUtcStamp(now);
  const bodyLines: string[] = [];
  let eventCount = 0;

  const activeItems = workItems.filter(
    (it) => !it.archived && it.status !== '已完成' && it.status !== '已关闭'
  );

  for (const item of activeItems) {
    const descParts = [
      `项目：${item.project}`,
      `状态：${item.status} / 优先级：${item.priority}`,
      item.resume.firstStepBack ? `下一步：${item.resume.firstStepBack}` : '',
      item.waitingOn ? `等待对象：${item.waitingOn}` : '',
    ].filter(Boolean);
    const baseDesc = escapeIcsText(descParts.join('\n'));

    // 1. Due date (all-day)
    if (item.dueDate) {
      const start = formatYmdCompact(item.dueDate);
      const end = nextDayCompact(item.dueDate);
      if (start && end) {
        bodyLines.push(
          ...buildVEvent([
            `UID:ecu-v26-due-${item.id}@local`,
            `DTSTAMP:${dtstamp}`,
            `DTSTART;VALUE=DATE:${start}`,
            `DTEND;VALUE=DATE:${end}`,
            `SUMMARY:${escapeIcsText(`[截止][${item.project}] ${item.title}`)}`,
            `DESCRIPTION:${baseDesc}`,
          ])
        );
        eventCount += 1;
      }
    }

    // 2. Commitment promised date (all-day)
    if (item.commitment?.promisedDate && !item.commitment.fulfilled) {
      const start = formatYmdCompact(item.commitment.promisedDate);
      const end = nextDayCompact(item.commitment.promisedDate);
      if (start && end) {
        const prefix = item.commitment.owner === 'mine' ? '我承诺' : '对方承诺';
        bodyLines.push(
          ...buildVEvent([
            `UID:ecu-v26-commit-${item.id}@local`,
            `DTSTAMP:${dtstamp}`,
            `DTSTART;VALUE=DATE:${start}`,
            `DTEND;VALUE=DATE:${end}`,
            `SUMMARY:${escapeIcsText(`[${prefix}][${item.project}] ${item.title}`)}`,
            `DESCRIPTION:${escapeIcsText(
              `${descParts.join('\n')}\n承诺对象：${item.commitment.counterparty}`
            )}`,
          ])
        );
        eventCount += 1;
      }
    }

    // 3. Follow-up date (all-day)
    if (item.followUpDate) {
      const start = formatYmdCompact(item.followUpDate);
      const end = nextDayCompact(item.followUpDate);
      if (start && end) {
        bodyLines.push(
          ...buildVEvent([
            `UID:ecu-v26-follow-${item.id}@local`,
            `DTSTAMP:${dtstamp}`,
            `DTSTART;VALUE=DATE:${start}`,
            `DTEND;VALUE=DATE:${end}`,
            `SUMMARY:${escapeIcsText(`[跟进][${item.project}] ${item.title}`)}`,
            `DESCRIPTION:${baseDesc}`,
          ])
        );
        eventCount += 1;
      }
    }

    // 4. Scheduled reminders (timed UTC + VALARM)
    for (const rem of item.reminders ?? []) {
      if (rem.status !== 'scheduled') continue;
      const startDate = new Date(rem.triggerAt);
      if (Number.isNaN(startDate.getTime())) continue;
      const endDate = new Date(startDate.getTime() + 30 * 60 * 1000);
      const levelTag =
        rem.level === 'urgent'
          ? '强提醒'
          : rem.level === 'important'
          ? '提醒'
          : '轻提醒';
      const summary = `[${levelTag}][${item.project}] ${item.title}`;
      const remDesc = rem.note
        ? `${rem.note}\n${descParts.join('\n')}`
        : descParts.join('\n');

      const eventLines = [
        `UID:ecu-v26-rem-${rem.id}@local`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART:${formatUtcStamp(startDate)}`,
        `DTEND:${formatUtcStamp(endDate)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(remDesc)}`,
      ];
      bodyLines.push(
        'BEGIN:VEVENT',
        ...eventLines.map(foldIcsLine),
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        foldIcsLine(`DESCRIPTION:${escapeIcsText(summary)}`),
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT'
      );
      eventCount += 1;
    }
  }

  const cal = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ECU Hardware Workbench V26//Offline//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...bodyLines,
    'END:VCALENDAR',
    '',
  ].join('\r\n');

  return { ics: cal, eventCount };
}
