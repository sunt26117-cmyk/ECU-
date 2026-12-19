import React from 'react';

interface WeeklyReportPreviewProps {
  markdown: string;
}

function InlineText({ text }: { text: string }) {
  const parts = text.split(/(\*\*.*?\*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={index} className="font-semibold text-[var(--text-primary)]">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

/** Presents the generator's Markdown as a readable report while retaining its exact source. */
export function WeeklyReportPreview({ markdown }: WeeklyReportPreviewProps) {
  const lines = markdown.split('\n');
  const title = lines.find((line) => line.startsWith('# '))?.slice(2) ?? '工作周报';
  const sections: Array<{ title: string; lines: string[] }> = [];
  let current: (typeof sections)[number] | undefined;

  for (const line of lines) {
    if (line.startsWith('## ')) {
      current = { title: line.slice(3), lines: [] };
      sections.push(current);
    } else if (current && line.trim()) {
      current.lines.push(line);
    }
  }

  return (
    <article className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-5 py-5 sm:px-7">
        <h2 className="mt-1.5 text-xl font-semibold tracking-tight sm:text-2xl">{title}</h2>
      </header>
      <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6">
        {sections.map((section) => (
          <section
            key={section.title}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5"
          >
            <h3 className="border-b border-[var(--border-hairline)] pb-2.5 text-sm font-semibold text-[var(--text-primary)]">
              {section.title}
            </h3>
            <ul className="mt-3 space-y-2.5">
              {section.lines.map((line, index) => {
                const nested = /^\s+- /.test(line);
                const content = line.replace(/^\s*-\s*/, '').replace(/^\*\*(.*?)\*\*$/, '$1');
                return (
                  <li
                    key={`${index}-${line}`}
                    className={`flex gap-2 text-[13px] leading-6 text-[var(--text-secondary)] ${nested ? 'ml-4 text-xs' : ''}`}
                  >
                    <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]/70" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <InlineText text={content} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </article>
  );
}
