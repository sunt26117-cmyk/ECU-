import { useEffect, useRef, useState } from 'react';
import { Columns2, Maximize, Minus, Plus, RotateCw } from 'lucide-react';
import type { AttachmentMeta } from '../../../types/schema';
import { useOfflineFile } from './useOfflineFile';

interface View {
  scale: number | null;
  x: number;
  y: number;
  rotation: number;
}
const centered = { x: 0, y: 0 };
const initial: View = { ...centered, scale: null, rotation: 0 };
const button = 'inline-flex items-center justify-center gap-1 rounded-md px-2 h-7 hover:bg-[var(--bg-hover)] disabled:opacity-40';

interface ImageViewerProps {
  file: AttachmentMeta;
  source: string;
  alternatives: AttachmentMeta[];
}

export function ImageViewer({ file, source, alternatives }: ImageViewerProps) {
  const [otherId, setOtherId] = useState('');
  const other = alternatives.find(item => item.id === otherId);
  const [view, setView] = useState(initial);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [comparisonSize, setComparisonSize] = useState({ width: 0, height: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect));
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  const rotated = view.rotation % 180 !== 0;
  const maxWidth = Math.max(natural.width, other ? comparisonSize.width : 0);
  const maxHeight = Math.max(natural.height, other ? comparisonSize.height : 0);
  const width = rotated ? maxHeight : maxWidth;
  const height = rotated ? maxWidth : maxHeight;
  const cellWidth = size.width / (other ? 2 : 1);
  const fit = width && height && cellWidth && size.height
    ? Math.min(cellWidth / width, size.height / height, 1)
    : 1;
  const scale = view.scale ?? fit;

  // Anchor the same source pixel to the cursor, in the hovered pane's coordinates.
  function zoom(factor: number, x = 0, y = 0) {
    setView(previous => {
      const current = previous.scale ?? fit;
      const next = Math.min(32, Math.max(Math.min(fit, 0.05), current * factor));
      return {
        ...previous, scale: next,
        x: x - (x - previous.x) * next / current,
        y: y - (y - previous.y) * next / current,
      };
    });
  }

  useEffect(() => {
    const element = stage.current!;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const cell = (event.target as Element).closest('[data-image-cell]');
      if (!cell) return;
      const rect = cell.getBoundingClientRect();
      const delta = event.deltaY * (event.deltaMode === 0 ? 1 : 16);
      zoom(Math.exp(-Math.max(-240, Math.min(240, delta)) / 500),
        event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [fit]);

  function compare(id: string) {
    setComparisonSize({ width: 0, height: 0 });
    setOtherId(id);
    setView(initial);
  }

  const transform = `translate(${view.x}px, ${view.y}px) rotate(${view.rotation}deg) scale(${scale})`;
  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-1 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5">
        <button type="button" className={button} aria-label="缩小" onClick={() => zoom(0.8)}><Minus size={15} /></button>
        <span className="w-12 text-center tabular-nums">{+(scale * 100).toFixed(1)}%</span>
        <button type="button" className={button} aria-label="放大" onClick={() => zoom(1.25)}><Plus size={15} /></button>
        <button type="button" className={button} onClick={() => setView({ ...view, ...centered, scale: 0.5 })}>50%</button>
        <button type="button" className={button} onClick={() => setView({ ...view, ...centered, scale: 1 })}>原尺寸</button>
        <button type="button" className={button} onClick={() => setView({ ...view, ...centered, scale: null })}><Maximize size={14} />适应</button>
        <button type="button" className={button} onClick={() => setView({ ...view, ...centered, rotation: (view.rotation + 90) % 360 })}><RotateCw size={14} />旋转</button>
        <button type="button" className={button} disabled={!alternatives.length} aria-pressed={!!other}
          title={alternatives.length ? '左右两图同步缩放、平移和旋转' : '暂无其他图片'}
          onClick={() => compare(other ? '' : alternatives[0].id)}>
          <Columns2 size={14} />{other ? '退出对比' : '双图对比'}
        </button>
      </div>
      {other && (
        <div className="grid grid-cols-2 items-center gap-3 border-b border-[var(--border-hairline)] px-3 py-1.5">
          <span className="truncate text-[var(--accent)]">同步缩放与平移 · {file.name}</span>
          <select className="min-w-0 rounded border border-[var(--border-control)] bg-[var(--bg-surface)] p-1"
            aria-label="对比图片" value={other.id} onChange={e => compare(e.target.value)}>
            {alternatives.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
      )}
      <div ref={stage} className="flex min-h-0 flex-1 touch-none cursor-grab select-none active:cursor-grabbing"
        onPointerDown={e => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX - view.x, y: e.clientY - view.y };
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (!start || e.pointerId !== start.id) return;
          const x = e.clientX - start.x;
          const y = e.clientY - start.y;
          setView(previous => ({ ...previous, x, y }));
        }}
        onLostPointerCapture={() => { drag.current = null; }}
      >
        <ImageCell source={source} name={file.name} transform={transform} measure={setNatural} />
        {other && <Comparison key={other.id} file={other} transform={transform} measure={setComparisonSize} />}
      </div>
    </>
  );
}

function Comparison({ file, transform, measure }: { file: AttachmentMeta; transform: string; measure: (size: { width: number; height: number }) => void }) {
  const preview = useOfflineFile(file);
  return <ImageCell measure={measure} source={preview?.image} name={file.name} transform={transform}
    message={!preview ? '读取中…' : '本地未找到对比图片'} />;
}

function ImageCell({ source, name, transform, measure, message }: {
  source?: string;
  name: string;
  transform: string;
  measure?: (size: { width: number; height: number }) => void;
  message?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div data-image-cell className="flex min-w-0 flex-1 items-center justify-center overflow-hidden border-[var(--border-hairline)] even:border-l">
      {failed ? '图片无法解码，请检查原件。' : !source ? message : (
        <img src={source} alt={name} draggable={false}
          className="pointer-events-none h-auto max-h-none w-auto max-w-none shrink-0"
          style={{ transform }} onError={() => setFailed(true)}
          onLoad={event => measure?.({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
      )}
    </div>
  );
}
