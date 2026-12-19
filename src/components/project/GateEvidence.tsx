import type { VModelCheckItem, WorkItem } from '../../types/schema';
import { useWorkspace } from '../../store/useWorkspaceStore';

interface Props {
  item: VModelCheckItem;
  task?: WorkItem;
  onNote: (text: string) => void;
  onConvert: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function GateEvidence({ item, task, onNote, onConvert, onDelete, onClose }: Props) {
  const { setPreviewAttachment, selectItem } = useWorkspace();
  return (
    <section className="space-y-2 rounded-lg bg-[var(--bg-subtle)] p-3 text-sm [overflow-wrap:anywhere]">
      <label className="block font-medium">
        工程证据与备注
        <textarea
          className="workbench-input mt-2"
          rows={3}
          value={item.note ?? ''}
          onChange={(event) => onNote(event.target.value)}
          placeholder="记录验证条件、实测结果、结论或报告编号…"
        />
      </label>
      {task?.verificationEvidence && (
        <p className="whitespace-pre-wrap">任务验证记录 · {task.verificationEvidence}</p>
      )}
      {task?.attachments?.map((file) => (
        <button
          key={file.id}
          className="block text-left text-[var(--accent)] hover:underline"
          onClick={() => setPreviewAttachment(file)}
        >
          查看附件 · {file.name}
        </button>
      ))}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        {task ? (
          <button className="text-[var(--accent)]" onClick={() => selectItem(task.id)}>
            打开关联任务 · 添加附件
          </button>
        ) : (
          <button className="text-[var(--accent)]" onClick={onConvert}>
            转待办后可添加附件
          </button>
        )}
        <button
          className="ml-auto text-[var(--sem-red-text)]"
          aria-label={`删除检查项 ${item.text}`}
          onClick={onDelete}
        >
          删除检查项
        </button>
        <button className="rounded border border-[var(--border-control)] px-3 py-1" onClick={onClose}>
          收起
        </button>
      </div>
    </section>
  );
}
