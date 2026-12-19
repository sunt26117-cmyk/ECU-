import React from 'react';

export function ReaderEmpty({ text }: { text: string }) {
  return <p className="workbench-card py-10 text-center text-sm text-[var(--text-muted)]">{text}</p>;
}

interface ReaderResult {
  id: string;
  title: string;
  scope: string;
  summary?: string;
}

export function ReaderLayout({
  label,
  results,
  activeId,
  onSelect,
  children,
}: {
  label: string;
  results: ReaderResult[];
  activeId: string;
  onSelect: (id: string) => void;
  children: React.ReactNode;
}) {
  const list = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const nav = list.current;
    const row = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !row) return;
    const offset = row.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (offset < 0 || offset + row.offsetHeight > nav.clientHeight) nav.scrollTop += offset - 6;
  }, [activeId, results.length]);
  return (
    <div className="[overflow-wrap:anywhere] grid items-start gap-4 md:grid-cols-[minmax(14rem,32%)_minmax(0,1fr)]">
      <nav
        ref={list}
        aria-label={label}
        className="workbench-card md:sticky md:top-3 max-h-56 overflow-y-auto p-1.5 md:max-h-[65vh]"
      >
        {results.map((result) => (
          <button
            title={result.title}
            key={result.id}
            type="button"
            aria-current={result.id === activeId}
            onClick={() => {
              onSelect(result.id);
              const layout = list.current?.parentElement;
              if (layout && layout.getBoundingClientRect().top < 0) {
                layout.scrollIntoView({ block: 'start' });
              }
            }}
            className={`block w-full rounded-md px-3 py-2.5 text-left ${result.id === activeId ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'}`}
          >
            <span className="line-clamp-2 text-sm font-medium text-[var(--text-primary)]">
              {result.summary?.trim().split(/(?<=[。！？])|\n/)[0] || result.title}
            </span>
            <span className="block text-xs text-[var(--text-muted)]">{result.scope}</span>
          </button>
        ))}
      </nav>
      {children}
    </div>
  );
}
