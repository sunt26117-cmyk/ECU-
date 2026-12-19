import type { WorkItem } from '../../types/schema';
import { isWaitingForExternalFeedback } from '../../engines/projectSummary';

export function ProjectHealth({
  items,
  today,
  onSelect,
}: {
  items: WorkItem[];
  today: string;
  onSelect: (id: string) => void;
}) {
  const indicators = [
    { label: '影响节点', matches: new Set(items.filter((item) => item.isMilestoneBlocker)) },
    { label: '已阻塞', matches: new Set(items.filter((item) => item.status === '已阻塞')) },
    { label: '已逾期', matches: new Set(items.filter((item) => item.dueDate && item.dueDate < today)) },
    {
      label: '高风险',
      matches: new Set(items.filter((item) => ['Critical', 'High'].includes(item.risk))),
    },
    { label: '待反馈', matches: new Set(items.filter(isWaitingForExternalFeedback)) },
  ];
  const urgent = indicators.slice(0, 3).some((group) => group.matches.size);
  const reasons = indicators.filter((group) => group.matches.size);
  if (!reasons.length) {
    return (
      <p className="text-sm text-[var(--text-secondary)]">
        项目健康 · {items.length ? '在办事项暂无风险预警' : '暂无在办事项'}
      </p>
    );
  }
  return (
    <details className="text-sm">
      <summary className="cursor-pointer">
        <strong className={urgent ? 'text-[var(--sem-red-text)]' : 'text-[var(--sem-amber-text)]'}>
          项目健康 · {urgent ? '需处理' : '需关注'}
        </strong>
        <span className="ml-3 text-[var(--text-secondary)]">
          {reasons.map((group) => group.label + ' ' + group.matches.size).join(' · ')}
        </span>
      </summary>
      <ul className="mt-2 max-h-48 overflow-auto divide-y divide-[var(--border-hairline)]">
        {items.map((item) => {
          const labels = reasons.filter((group) => group.matches.has(item)).map((group) => group.label);
          return (
            labels.length > 0 && (
              <li key={item.id}>
                <button
                  className="flex flex-wrap gap-x-3 py-2 text-left hover:underline"
                  onClick={() => onSelect(item.id)}
                >
                  <span>{item.title}</span>
                  <span className="text-[var(--text-secondary)]">
                    {labels.join(' · ')} {item.dueDate}
                  </span>
                </button>
              </li>
            )
          );
        })}
      </ul>
    </details>
  );
}
