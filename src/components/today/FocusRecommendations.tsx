import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { recommendTodayTop3 } from '../../engines/priorityScorer';
import { useWorkspace } from '../../store/useWorkspaceStore';

export function FocusRecommendations({ onClose }: { onClose: () => void }) {
  const { data, todayDate, selectItem, setFocusIdsForDate, showNotice } = useWorkspace();
  const recommendations = useMemo(() => recommendTodayTop3(data.workItems), [data.workItems]);

  const handleAdoptTop3 = () => {
    const ids = recommendations.map((r) => r.item.id);
    setFocusIdsForDate(todayDate, ids);
    onClose();
    showNotice('已采纳为今日 Top 3 重点');
  };

  return (
    <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            本地优先级推荐（Top 3）
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            依据节点阻塞、下游依赖、风险、死线、承诺与长周期预约本地加权计算，最终决定权归你。
          </p>
        </div>
        <button
          type="button"
          onClick={() => onClose()}
          aria-label="关闭推荐面板"
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {recommendations.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">当前没有未完成的待排事项。</p>
      ) : (
        <div className="space-y-2">
          {recommendations.map((rec, idx) => (
            <div
              key={rec.item.id}
              className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-surface)] px-3.5 py-2.5 border border-[var(--border-hairline)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <span className="font-mono-num text-[var(--accent)]">0{idx + 1}</span>
                  <span className="truncate">{rec.item.title}</span>
                </div>
                <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {rec.item.project} · {rec.reason}
                </div>
              </div>
              <button
                type="button"
                onClick={() => selectItem(rec.item.id)}
                className="shrink-0 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
              >
                查看
              </button>
            </div>
          ))}
        </div>
      )}

      {recommendations.length > 0 && (
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => onClose()}
            className="rounded-md px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            暂不调整
          </button>
          <button
            type="button"
            onClick={handleAdoptTop3}
            className="rounded-md bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
          >
            采纳为今日 Top 3
          </button>
        </div>
      )}
    </div>
  );
}
