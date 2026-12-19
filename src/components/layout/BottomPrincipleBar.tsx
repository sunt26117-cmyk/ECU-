import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { isPersonalRecommendation, isRetiredRecommendation } from '../../data/principlesSeed';
import { useWorkspace } from '../../store/useWorkspaceStore';

export function BottomPrincipleBar() {
  const { data, setActiveTab } = useWorkspace();

  const pool = useMemo(() => {
    const favs = data.principles.filter((p) => p.favorite && !isRetiredRecommendation(p) && !isPersonalRecommendation(p));
    if (favs.length > 0) return favs;
    return data.principles.filter(
      (p) => p.group === 'reset_calm' || p.group === 'creed'
    );
  }, [data.principles]);

  const [index, setIndex] = useState(0);

  if (data.settings.showPrincipleBar === false) {
    return null;
  }

  const current = pool[index % Math.max(1, pool.length)];

  return (
    <footer className="hidden md:flex h-8 shrink-0 items-center justify-between gap-4 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 text-xs text-[var(--text-muted)]">
      <button
        type="button"
        onClick={() => setIndex((i) => (i + 1) % Math.max(1, pool.length))}
        title="点击切换下一句收藏准则"
        className="truncate text-left hover:text-[var(--text-secondary)] transition-colors"
      >
        {current?.content || '允许自己暂时不知道答案，但要知道下一步如何获得答案。'}
      </button>

      <button
        type="button"
        onClick={() => setActiveTab('mind')}
        className="inline-flex shrink-0 items-center gap-0.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
      >
        <span>工作方法</span>
        <ChevronRight className="h-3 w-3" />
      </button>
    </footer>
  );
}
