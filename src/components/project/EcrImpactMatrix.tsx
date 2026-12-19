import { useRef, useState, type KeyboardEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { CustomEcrConfig } from '../../types/schema';

type Level = 0 | 1 | 2;
type Cell = { row: number; col: number };

interface MatrixProps {
  config: CustomEcrConfig;
  selected?: string[];
  onChange?: (row: number, code: string, level: Level) => void;
  onDelete?: (row: number) => void;
}

const levels = [
  { short: '–', label: '无关', color: 'bg-[var(--bg-canvas)] text-[var(--text-muted)]' },
  {
    short: '评',
    label: '需评估',
    color: 'bg-[var(--sem-amber-soft)] text-[var(--sem-amber-text)]',
  },
  { short: '必', label: '必改', color: 'bg-[var(--sem-red-soft)] text-[var(--sem-red-text)]' },
] as const;

export function EcrImpactMatrix({ config, selected = [], onChange, onDelete }: MatrixProps) {
  const { docs, triggers } = config;
  const table = useRef<HTMLTableElement>(null);
  const [cursor, setCursor] = useState<Cell>({ row: 0, col: 0 });
  const [hover, setHover] = useState<Cell | null>(null);
  const row = Math.min(cursor.row, docs.length - 1);
  const col = Math.min(cursor.col, triggers.length - 1);
  const active = hover ?? { row, col };
  const doc = docs[active.row];
  const trigger = triggers[active.col];

  function navigate(event: KeyboardEvent<HTMLElement>, r: number, c: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (onChange && /^[012]$/.test(event.key)) {
      event.preventDefault();
      onChange(r, triggers[c].code, Number(event.key) as Level);
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [r, c - 1],
      ArrowRight: [r, c + 1],
      ArrowUp: [r - 1, c],
      ArrowDown: [r + 1, c],
      Home: [r, 0],
      End: [r, triggers.length - 1],
    };
    const next = moves[event.key];
    if (!next) return;
    event.preventDefault();
    const cell = table.current?.tBodies[0].rows[next[0]]?.cells[next[1] + 1];
    const element = cell?.querySelector<HTMLElement>('[data-impact]');
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-3 text-[var(--text-secondary)]">
        {levels.map((level, i) => (
          <span key={level.label} className="inline-flex items-center gap-1">
            <b className={`rounded px-2 py-1 ${level.color}`}>{level.short}</b>
            {onChange && `${i} · `}
            {level.label}
          </span>
        ))}
        <span className="ml-auto">
          方向键移动{onChange ? '，点击或按 0 / 1 / 2 选择等级' : '，悬停查看交叉项'}
        </span>
      </div>
      <div className="truncate text-[var(--text-secondary)]">
        {doc && trigger ? (
          <>
            <strong>{doc.name}</strong>（{doc.owner}） × {trigger.code} {trigger.name}
            <strong className="ml-2">
              {levels[Object.hasOwn(doc.m, trigger.code) ? doc.m[trigger.code] : 0].label}
            </strong>
            <span className="ml-3 text-[var(--text-muted)]">{trigger.desc}</span>
          </>
        ) : (
          '暂无交付物或触发事件。'
        )}
      </div>
      <div
        className="min-h-0 overflow-auto overscroll-contain rounded-lg border border-[var(--border-hairline)]"
        style={{ scrollPaddingLeft: '14rem', scrollPaddingTop: '3rem' }}
      >
        <table
          ref={table}
          aria-label="交付物与触发事件影响矩阵"
          onMouseLeave={() => setHover(null)}
          className="w-full border-separate border-spacing-0 text-center"
        >
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-30 w-56 min-w-56 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-left">
                交付物 / 责任方
              </th>
              {triggers.map((tr, c) => (
                <th
                  key={tr.code}
                  scope="col"
                  title={`${tr.code} ${tr.name}`}
                  className={`sticky top-0 z-20 min-w-11 border-b bg-[var(--bg-canvas)] py-2 font-mono-num ${selected.includes(tr.code) ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-[var(--border-hairline)]'}`}
                >
                  <span
                    className={`block rounded py-1 ${active.col === c ? 'bg-[var(--accent-solid)] text-[var(--on-accent)]' : ''}`}
                  >
                    {tr.code}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {docs.map((d, r) => (
              <tr key={d.name}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] text-left font-normal"
                >
                  <div
                    className={`flex w-56 items-center gap-1 px-2 py-1 ${active.row === r ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : ''}`}
                  >
                    <span className="min-w-0 flex-1 break-words">
                      {d.name} <span className="text-[var(--text-muted)]">{d.owner}</span>
                    </span>
                    {onDelete && (
                      <button
                        type="button"
                        aria-label={`删除交付物 ${d.name}`}
                        onClick={() => {
                          setHover(null);
                          onDelete(r);
                        }}
                        className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </th>
                {triggers.map((tr, c) => {
                  const value = Object.hasOwn(d.m, tr.code) ? d.m[tr.code] : 0;
                  const level = levels[value];
                  const crossed = active.row === r || active.col === c;
                  const label = `${d.name} × ${tr.code} ${tr.name} · ${level.label}`;
                  const props = {
                    'data-impact': true,
                    'aria-label': label,
                    tabIndex: row === r && col === c ? 0 : -1,
                    onFocus: () => {
                      setHover(null);
                      setCursor({ row: r, col: c });
                    },
                    onKeyDown: (e: KeyboardEvent<HTMLElement>) => navigate(e, r, c),
                  };
                  return (
                    <td
                      key={tr.code}
                      title={label}
                      className="p-px"
                      onMouseEnter={() => setHover({ row: r, col: c })}
                    >
                      <div
                        className={`relative flex focus-within:outline-2 focus-within:outline-[var(--focus)] focus-within:-outline-offset-2 h-8 items-center justify-center rounded font-medium ${level.color}
                        ${crossed ? 'ring-1 ring-inset ring-[var(--accent)]/55' : ''}
                        ${active.row === r && active.col === c ? 'outline-2 -outline-offset-2 outline-[var(--accent)]' : ''}`}
                      >
                        <span aria-hidden="true">{level.short}</span>
                        {onChange ? (
                          <select
                            {...props}
                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            value={value}
                            onChange={(e) => onChange(r, tr.code, Number(e.target.value) as Level)}
                          >
                            {levels.map((l, i) => (
                              <option key={i} value={i}>
                                {i} · {l.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span {...props} className="absolute inset-0" />
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
