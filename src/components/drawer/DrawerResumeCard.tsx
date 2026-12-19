import React from 'react';
import { Check } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { WorkItem } from '../../types/schema';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';

interface DrawerResumeCardProps {
  item: WorkItem;
}

const RESUME_STALE_MS = 4 * 60 * 60 * 1000;

export function DrawerResumeCard({ item }: DrawerResumeCardProps) {
  const { updateWorkItem, lastSavedAt, isReadOnlyTab } = useWorkspace();

  const hasFirstStep = Boolean(item.resume.firstStepBack?.trim());
  const updatedMs = item.updatedAt ? Date.parse(item.updatedAt) : NaN;
  const isStale =
    Number.isFinite(updatedMs) && Date.now() - updatedMs > RESUME_STALE_MS;

  if (!hasFirstStep && !isStale) {
    return null;
  }

  const savedLabel = lastSavedAt
    ? `已自动保存 ${new Date(lastSavedAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })}`
    : '已自动保存';

  return (
    <section
      aria-label="3 行思路恢复卡"
      className="rounded-xl bg-[var(--accent-soft)] p-3.5 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
          3 行思路恢复卡
        </h3>
        <span
          className={`inline-flex items-center gap-1 text-xs font-mono-num ${
            isReadOnlyTab
              ? 'text-[var(--sem-amber-text)]'
              : 'text-[var(--sem-green-text)]'
          }`}
        >
          {!isReadOnlyTab && <Check className="h-3 w-3 text-[var(--sem-green)]" />}
          <span>{isReadOnlyTab ? '只读保护中' : savedLabel}</span>
        </span>
      </div>

      <label className="block">
        <span className="block text-xs text-[var(--text-secondary)] mb-1">
          当前停在哪
        </span>
        <AutoResizeTextarea
          rows={1}
          value={item.resume.stoppedAt}
          onChange={(e) =>
            updateWorkItem(item.id, {
              resume: {
                ...item.resume,
                stoppedAt: e.target.value,
                updatedAt: new Date().toISOString(),
              },
            })
          }
          placeholder="刚测到哪一步、刚问了谁…"
          className="workbench-input"
        />
      </label>

      <label className="block">
        <span className="block text-xs text-[var(--text-secondary)] mb-1">
          已排除方向
        </span>
        <AutoResizeTextarea
          rows={1}
          value={item.resume.ruledOut}
          onChange={(e) =>
            updateWorkItem(item.id, {
              resume: {
                ...item.resume,
                ruledOut: e.target.value,
                updatedAt: new Date().toISOString(),
              },
            })
          }
          placeholder="已经验证不是原因的方向，避免重复踩坑…"
          className="workbench-input"
        />
      </label>

      <label className="block">
        <span className="block text-xs font-medium text-[var(--accent)] mb-1">
          切回第一步（下一步行动）
        </span>
        <AutoResizeTextarea
          rows={1}
          value={item.resume.firstStepBack}
          onChange={(e) =>
            updateWorkItem(item.id, {
              resume: {
                ...item.resume,
                firstStepBack: e.target.value,
                updatedAt: new Date().toISOString(),
              },
            })
          }
          placeholder="切回后第一件具体可执行的动作…"
          className="workbench-input font-medium"
        />
      </label>
    </section>
  );
}
