import { useState } from 'react';
import type { SearchHit } from '../../engines/workspaceSearch';
import { useOpenLibrary } from '../../navigation/LibraryNavigation';
import { useWorkspace } from '../../store/useWorkspaceStore';

const labels = {
  item: '事项',
  decision: '决策',
  experience: '经验',
  note: '笔记',
  guide: '流程',
  attachment: '附件',
};

export function SearchResults({ hits }: { hits: SearchHit[] }) {
  const { setCommandPaletteOpen, selectItem, setPreviewAttachment } = useWorkspace();
  const openLibrary = useOpenLibrary();
  const [limit, setLimit] = useState(30);
  function open(target: SearchHit['target']) {
    setCommandPaletteOpen(false);
    if (target.kind === 'attachment') setPreviewAttachment(target.attachment);
    else if (target.kind === 'item') selectItem(target.id);
    else openLibrary({ kind: target.kind, id: target.id });
  }

  return (
    <div className="divide-y divide-[var(--border-hairline)]">
      {hits.slice(0, limit).map(({ target, title, detail }) => (
        <button
          type="button"
          key={target.kind + ':' + (target.kind === 'attachment' ? target.attachment.id : target.id)}
          className="flex w-full items-start gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--bg-hover)]"
          onClick={() => open(target)}
        >
          <span className="shrink-0 text-[var(--accent)]">{labels[target.kind]}</span>
          <span className="min-w-0">
            <span className="line-clamp-2">{title}</span>
            <span className="block truncate text-xs text-[var(--text-muted)]">{detail}</span>
          </span>
        </button>
      ))}
      {hits.length > limit && (
        <button
          type="button"
          className="w-full p-3 text-sm text-[var(--accent)]"
          onClick={() => setLimit((current) => current + 30)}
        >
          加载更多 · 剩余 {hits.length - limit} 条
        </button>
      )}
    </div>
  );
}
