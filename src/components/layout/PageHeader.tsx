import React from 'react';

export interface PageHeaderTab {
  id: string;
  label: string;
  badge?: number;
}

interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  tabs?: PageHeaderTab[];
  activeTab?: string;
  onTab?: (id: string) => void;
  actions?: React.ReactNode;
  width?: 'narrow' | 'wide';
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  tabs,
  activeTab,
  onTab,
  actions,
  width = 'wide',
  className = '',
}: PageHeaderProps) {
  const maxWidthClass = width === 'narrow' ? 'max-w-[1440px]' : 'max-w-[1600px]';

  return (
    <header
      className={`mx-auto w-full ${maxWidthClass} px-4 sm:px-7 xl:px-10 pt-5 pb-3 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="t-page text-[var(--text-primary)]">{title}</h1>
            {subtitle && (
              <div className="text-xs text-[var(--text-muted)]">{subtitle}</div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tabs && tabs.length > 0 && onTab && (
            <div
              role="tablist"
              aria-label={`${title} 视图切换`}
              className="flex items-center gap-0.5 rounded-lg bg-[var(--bg-subtle)] p-0.5 text-xs"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.badge === 'number' && tab.badge > 0 && (
                      <span className="rounded-full bg-[var(--sem-amber-soft)] px-1.5 text-xs font-mono-num font-semibold text-[var(--sem-amber-text)]">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {actions}
        </div>
      </div>
    </header>
  );
}
