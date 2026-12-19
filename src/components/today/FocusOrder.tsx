import React, { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';

const dragType = 'application/x-ecu-focus';

export function FocusOrder({
  ids,
  id,
  children,
}: {
  ids: string[];
  id: string;
  children: React.ReactNode;
}) {
  const { data, todayDate, setFocusIdsForDate } = useWorkspace();
  const [over, setOver] = useState(false);
  const index = ids.indexOf(id);
  const move = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    const order = [...ids];
    order.splice(to, 0, ...order.splice(from, 1));
    // Preserve completed items in their slots so undo restores their position.
    let cursor = 0;
    const plan = data.dailyPlans[todayDate].focusIds;
    setFocusIdsForDate(
      todayDate,
      plan.map((key) => (ids.includes(key) ? order[cursor++] : key)),
    );
  };

  return (
    <div
      className={over ? 'relative ring-2 ring-[var(--accent)] rounded-lg' : 'relative'}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(dragType)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        setOver(false);
        const source = event.dataTransfer.getData(dragType);
        if (!source) return;
        event.preventDefault();
        move(ids.indexOf(source), index);
      }}
    >
      {ids.length > 1 && (
        <div
          className={`flex items-center gap-1 text-[var(--text-secondary)] ${index === 0 ? 'absolute right-3 top-3 z-10' : 'absolute left-0 top-1/2 -translate-y-1/2'}`}
        >
          <span
            draggable
            title="拖动调整今日重点顺序"
            className="hidden cursor-grab p-1 active:cursor-grabbing sm:block"
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData(dragType, id);
            }}
          >
            <GripVertical size={16} />
          </span>
          <button
            type="button"
            className="rounded p-1.5 hover:bg-[var(--bg-hover)]"
            title={index === 0 ? '下移当前重点' : '上移一位'}
            aria-label={index === 0 ? '下移当前重点' : '上移第' + (index + 1) + '项'}
            onClick={() => move(index, index === 0 ? 1 : index - 1)}
          >
            {index === 0 ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
          </button>
        </div>
      )}
      <div className={index > 0 ? 'pl-7 sm:pl-14' : ''}>{children}</div>
    </div>
  );
}
