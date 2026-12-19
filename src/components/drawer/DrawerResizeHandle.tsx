import React, { useRef } from 'react';
import { clampWidth, DRAWER_WIDTH, type DrawerLayout } from '../../hooks/useDrawerLayout';

export function DrawerResizeHandle({ width, resize }: Pick<DrawerLayout, 'width' | 'resize'>) {
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);

  function move(event: React.PointerEvent<HTMLDivElement>, commit: boolean) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const next = clampWidth(start.width + start.x - event.clientX);
    resize(next, commit);
    event.currentTarget.setAttribute('aria-valuenow', String(next));
    if (commit) drag.current = null;
  }

  return (
    <div
      className="drawer-resizer"
      role="separator"
      tabIndex={0}
      aria-label="调整详情抽屉宽度"
      aria-orientation="vertical"
      aria-controls="work-item-drawer"
      aria-valuemin={DRAWER_WIDTH.min}
      aria-valuemax={DRAWER_WIDTH.max}
      aria-valuenow={width}
      title="拖动或按左右方向键调宽，双击恢复默认宽度"
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, width };
      }}
      onPointerMove={event => move(event, false)}
      onPointerUp={event => move(event, true)}
      onLostPointerCapture={event => {
        if (drag.current?.id !== event.pointerId) return;
        drag.current = null;
        resize(width, false);
        event.currentTarget.setAttribute('aria-valuenow', String(width));
      }}
      onDoubleClick={() => resize(DRAWER_WIDTH.initial, true)}
      onKeyDown={event => {
        const step = event.shiftKey ? 40 : 10;
        switch (event.key) {
          case 'ArrowLeft': resize(width + step, true); break;
          case 'ArrowRight': resize(width - step, true); break;
          case 'Home': resize(DRAWER_WIDTH.min, true); break;
          case 'End': resize(DRAWER_WIDTH.max, true); break;
          default: return;
        }
        event.preventDefault();
        event.stopPropagation();
      }}
    />
  );
}
