import React, { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { WorkItem } from '../../types/schema';
import { useWorkspace } from '../../store/useWorkspaceStore';

export function FocusPause({
  item,
  choices,
  onSwitch,
}: {
  item: WorkItem;
  choices: WorkItem[];
  onSwitch: (next?: WorkItem) => void;
}) {
  const { updateWorkItem, isReadOnlyTab } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [scene, setScene] = useState('');
  const [step, setStep] = useState('');
  const [target, setTarget] = useState('');
  const next = choices.find((choice) => choice.id === target);
  if (!open)
    return (
      <button
        className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-xs hover:bg-[var(--bg-hover)]"
        onClick={() => {
          setScene(item.resume.stoppedAt);
          setStep(item.resume.firstStepBack);
          setTarget(choices[0]?.id ?? '');
          setOpen(true);
        }}
      >
        <Pause size={14} />
        暂停并切换
      </button>
    );
  return (
    <form
      className="order-last basis-full space-y-3 border-t border-[var(--border-hairline)] pt-3 text-sm"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          setOpen(false);
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (isReadOnlyTab || !scene.trim() || !step.trim() || (target && !next)) return;
        const resume = {
          ...item.resume,
          stoppedAt: scene.trim(),
          firstStepBack: step.trim(),
          updatedAt: new Date().toISOString(),
        };
        if (updateWorkItem(item.id, { resume })) {
          setOpen(false);
          onSwitch(next);
        }
      }}
    >
      <label className="block">
        当前现场
        <textarea
          autoFocus
          required
          rows={2}
          className="workbench-input mt-1 w-full"
          placeholder="做到哪里了？"
          value={scene}
          onChange={(e) => setScene(e.target.value)}
        />
      </label>
      <label className="block">
        回来第一步
        <input
          required
          className="workbench-input mt-1 w-full"
          value={step}
          onChange={(e) => setStep(e.target.value)}
        />
      </label>
      <label className="block">
        切换到
        <select
          className="workbench-input mt-1 w-full"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        >
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.project} · {choice.title}
            </option>
          ))}
          {!choices.length && <option value="">暂停后再安排</option>}
        </select>
      </label>
      <div className="flex justify-end gap-4">
        <button type="button" onClick={() => setOpen(false)}>
          取消
        </button>
        <button
          disabled={isReadOnlyTab || !scene.trim() || !step.trim() || Boolean(target && !next)}
          className="rounded-md bg-[var(--accent-solid)] px-3 py-2 text-[var(--on-accent)] disabled:opacity-50"
        >
          {isReadOnlyTab ? '只读保护中' : next ? '保存并切换' : '保存并暂停'}
        </button>
      </div>
    </form>
  );
}

export function ResumeList({
  items,
  open,
  onToggle,
  onResume,
}: {
  items: WorkItem[];
  open: boolean;
  onToggle: (open: boolean) => void;
  onResume: (item: WorkItem) => void;
}) {
  const records = items
    .filter((item) => item.resume.stoppedAt?.trim() && item.resume.firstStepBack?.trim())
    .sort((a, b) => (b.resume.updatedAt || '').localeCompare(a.resume.updatedAt || ''));
  if (!records.length) return null;
  return (
    <details
      open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}
      className="text-sm text-[var(--text-secondary)]"
    >
      <summary className="cursor-pointer py-1">恢复工作 · {records.length}</summary>
      {records.map((item) => (
        <div
          className="flex items-center gap-3 border-t border-[var(--border-hairline)] py-3"
          key={item.id}
        >
          <div className="min-w-0 flex-1 break-words">
            <strong>
              {item.project} · {item.title}
            </strong>
            <p>现场：{item.resume.stoppedAt}</p>
            <p>回来第一步：{item.resume.firstStepBack}</p>
          </div>
          <button
            className="flex shrink-0 items-center gap-1 text-[var(--accent)]"
            onClick={() => onResume(item)}
          >
            <Play size={14} />
            恢复工作
          </button>
        </div>
      ))}
    </details>
  );
}
