import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export function ProjectDisclosure({
  title,
  count,
  defaultOpen = false,
  hint,
  children,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="group/disclosure min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] [&::-webkit-details-marker]:hidden">
        {title}
        {count !== undefined && <span className="font-mono-num text-[var(--accent)]">{count}</span>}
        {hint && <span className="text-xs font-normal text-[var(--text-muted)]">{hint}</span>}
        <ChevronDown
          aria-hidden="true"
          className="ml-auto h-4 w-4 shrink-0 text-[var(--text-muted)] group-open/disclosure:rotate-180"
        />
      </summary>
      <div className="space-y-2 border-t border-[var(--border-hairline)] p-4 text-xs text-[var(--text-secondary)]">
        {children}
      </div>
    </details>
  );
}
