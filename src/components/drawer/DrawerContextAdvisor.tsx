import { useOpenLibrary } from '../../navigation/LibraryNavigation';
import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ContextAdviceResult } from '../../engines/contextAdvisor';

interface DrawerContextAdvisorProps {
  advice: ContextAdviceResult | null;
}

export function DrawerContextAdvisor({ advice }: DrawerContextAdvisorProps) {
  const openLibrary = useOpenLibrary();
  const [advisorExpanded, setAdvisorExpanded] = useState(false);
  const [checkedAdvice, setCheckedAdvice] = useState<Record<string, boolean>>({});

  if (!advice || advice.totalHits === 0) return null;

  return (
    <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
      <button
        type="button"
        onClick={() => setAdvisorExpanded((v) => !v)}
        aria-expanded={advisorExpanded}
        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] rounded-xl"
      >
        <span className="font-medium text-[var(--text-secondary)]">相关工程提示</span>
        <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <span>
            {advisorExpanded ? `${advice.checkItems.length} 项检查 · ${advice.matchedContacts.length} 个协作角色 · ${advice.similarCases.length} 条历史经验` : `命中 ${advice.totalHits} 条`}
          </span>
          {advisorExpanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {advisorExpanded && (
        <div className="border-t border-[var(--border-hairline)] px-3.5 py-3 space-y-3 text-xs">
          {advice.checkItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-medium text-[var(--text-primary)]">建议工程检查项</div>
              {advice.checkItems.map((chk) => (
                <label
                  key={chk}
                  className="flex items-start gap-2 text-[var(--text-secondary)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(checkedAdvice[chk])}
                    onChange={(e) =>
                      setCheckedAdvice((prev) => ({
                        ...prev,
                        [chk]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded accent-[var(--accent)]"
                  />
                  <span className={checkedAdvice[chk] ? 'line-through opacity-60' : ''}>
                    {chk}
                  </span>
                </label>
              ))}
            </div>
          )}

          {advice.matchedContacts.length > 0 && (
            <div className="space-y-1">
              <div className="font-medium text-[var(--text-primary)]">关联协作接口人</div>
              {advice.matchedContacts.map((c) => (
                <div key={c.id} className="text-[var(--text-secondary)]">
                  <span className="font-medium">{c.department}</span>
                  {c.primaryPerson?.trim() && (
                    <span> · {c.primaryPerson.trim()}</span>
                  )}
                  <span className="text-[var(--text-muted)]">
                    {' '}
                    （提前 {c.leadTimeDays} 天 · 必备：{c.requiredMaterials.slice(0, 2).join('/')}）
                  </span>
                </div>
              ))}
            </div>
          )}

          {advice.similarCases.length > 0 && (
            <div className="space-y-2">
              <div className="font-medium text-[var(--text-primary)]">
                相似历史经验与决策（带适用边界）
              </div>
              {advice.similarCases.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 space-y-1"
                >
                  <button type="button" className="text-left font-medium text-[var(--accent)] hover:underline"
                    onClick={() => openLibrary({ kind: sc.sourceType === 'issue' ? 'history' : sc.sourceType, id: sc.id })}>
                    {sc.oneLiner}
                  </button>
                  <div className="text-xs text-[var(--text-muted)]">
                    {sc.project} · {sc.title}
                  </div>
                  {sc.applicableCondition && (
                    <div className="text-xs text-[var(--text-secondary)]">
                      适用边界：{sc.applicableCondition}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
