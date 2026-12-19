import React from 'react';
import { Lightbulb, X } from 'lucide-react';
import type { WorkItem } from '../../types/schema';

interface PendingKnowledgeInboxProps {
  items: WorkItem[];
  onStartReview: (item: WorkItem) => void;
  onDismiss: (itemId: string) => void;
}

export function PendingKnowledgeInbox({
  items,
  onStartReview,
  onDismiss,
}: PendingKnowledgeInboxProps) {
  if (items.length === 0) return null;

  return (
    <section
      aria-label="待沉淀经验收件箱"
      className="rounded-xl border border-[var(--sem-amber)]/35 bg-[var(--sem-amber-soft)] p-4 space-y-2.5 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
          <Lightbulb className="h-3.5 w-3.5 text-[var(--sem-amber)]" />
          <span>待沉淀收件箱（{items.length}）</span>
        </div>
        <span className="text-[var(--text-muted)]">
          近期闭环的硬件问题与高风险任务，趁记忆清晰提炼四步法经验
        </span>
      </div>

      <div className="space-y-1.5">
        {items.map((it) => (
          <div
            key={it.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-[var(--text-primary)]">
                <span className="font-mono-num text-[var(--text-muted)] mr-1.5">
                  {it.id}
                </span>
                {it.title}
              </div>
              <div className="text-[var(--text-muted)] truncate">
                {it.project} · {it.category}
                {it.verificationEvidence ? ` · ${it.verificationEvidence}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onStartReview(it)}
                className="rounded-md bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
              >
                一键预填四步法复盘
              </button>
              <button
                type="button"
                onClick={() => onDismiss(it.id)}
                aria-label={`忽略待沉淀项 ${it.title}`}
                className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
