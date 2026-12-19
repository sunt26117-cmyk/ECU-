import React from 'react';

interface EmptyStateProps {
  text: string;
  subtext?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  text,
  subtext,
  actionLabel,
  onAction,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/50 px-4 py-7 text-center ${className}`}
    >
      <p className="text-xs font-medium text-[var(--text-secondary)]">{text}</p>
      {subtext && (
        <p className="mt-1 text-xs text-[var(--text-muted)]">{subtext}</p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
