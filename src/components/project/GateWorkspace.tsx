import { useGateNavigation } from '../../navigation/GateNavigation';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Network } from 'lucide-react';
import { computeVModelStageStats, VMODEL_SHORT_LABELS } from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';
import { VModelStageWorkspace, type VModelStageWorkspaceProps } from './VModelStageWorkspace';
import { VModelSvgDiagram } from './VModelSvgDiagram';

interface Props extends VModelStageWorkspaceProps {
  onSelectStage: (id: string) => void;
}

export function GateWorkspace({ onSelectStage, ...props }: Props) {
  const { project, stages, selectedStageId, vmMap, projectActiveItems } = props;
  const { data, todayDate } = useWorkspace();
  const [overview, setOverview] = useState(false);
  const [visited, setVisited] = useState([selectedStageId]);
  const pane = useRef<HTMLDivElement>(null);
  const offsets = useRef(new Map<string, number>());
  const index = stages.findIndex((s) => s.id === selectedStageId);
  const current = stages[index];
  const labels = stages.map((s) => s.shortName || VMODEL_SHORT_LABELS[s.id] || s.name);

  useLayoutEffect(() => {
    const container = pane.current;
    if (!container) return;
    if (overview) return;
    container.scrollTop = offsets.current.get(selectedStageId) ?? 0;
    const parent = container.closest('main');
    if (parent) parent.scrollTop = 0;
    container.parentElement?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest' });
    return () => {
      offsets.current.set(selectedStageId, container.scrollTop);
    };
  }, [selectedStageId, overview]);

  const { pending, consume } = useGateNavigation();
  useLayoutEffect(() => {
    if (!pending || pending.projectName !== project.name || pending.stageId !== selectedStageId) return;
    if (overview) {
      setOverview(false);
      return;
    }
    const container = pane.current;
    if (!container) return;
    setVisited(ids => ids.includes(selectedStageId) ? ids : [...ids, selectedStageId]);
    container.scrollTop = 0;
    container.closest('main')?.scrollTo(0, 0);
    const step = container.parentElement?.querySelector<HTMLButtonElement>('[aria-current="step"]');
    step?.focus({ preventScroll: true });
    step?.scrollIntoView({ block: 'nearest' });
    consume(pending);
  }, [pending, consume, overview, project.name, selectedStageId]);

  function choose(id: string) {
    setVisited((ids) => (ids.includes(id) ? ids : [...ids, id]));
    if (!overview && pane.current) offsets.current.set(selectedStageId, pane.current.scrollTop);
    setOverview(false);
    onSelectStage(id);
  }
  if (!current) return <p>暂无阶段</p>;
  return (
    <section aria-label="V 模型阶段工作台">
      <div className="flex flex-wrap items-center gap-3 pb-3 text-sm">
        <select
          className="lg:hidden workbench-select !w-auto max-w-full"
          aria-label="选择检查阶段"
          value={selectedStageId}
          onChange={(e) => choose(e.target.value)}
        >
          {stages.map((s, i) => (
            <option key={s.id} value={s.id}>
              {labels[i]}
            </option>
          ))}
        </select>
        <h2 className="hidden lg:block text-lg font-semibold">{overview ? 'V 模型全景' : '阶段检查'}</h2>
        <button
          className="ml-auto flex items-center gap-1 text-[var(--accent)]"
          onClick={() => {
            if (!overview && pane.current) offsets.current.set(selectedStageId, pane.current.scrollTop);
            setOverview(!overview);
          }}
        >
          <Network size={16} />
          {overview ? '返回检查' : '查看全景'}
        </button>
        {!overview && (
          <>
            <button
              className="disabled:opacity-40 inline-flex items-center"
              disabled={!index}
              onClick={() => choose(stages[index - 1].id)}
            >
              <ChevronLeft size={16} />
              上一阶段
            </button>
            <button
              className="disabled:opacity-40 inline-flex items-center"
              disabled={index === stages.length - 1}
              onClick={() => choose(stages[index + 1].id)}
            >
              下一阶段
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>
      {overview && (
        <VModelSvgDiagram
          stages={stages}
          vmMap={vmMap}
          selectedStageId={selectedStageId}
          onSelectStage={choose}
          milestones={project.milestones}
          activeWorkItems={projectActiveItems}
          todayDate={todayDate}
          milestoneWarnDays={data.settings.milestoneWarnDays}
        />
      )}
      <div hidden={overview}>
        <div className="grid lg:grid-cols-[210px_minmax(0,1fr)] h-[max(350px,calc(100dvh-250px))] lg:h-[max(330px,calc(100dvh-224px))] border-t border-[var(--border-hairline)]">
          <nav
            aria-label="检查阶段"
            className="hidden lg:block min-h-0 overflow-y-auto border-r border-[var(--border-hairline)] pt-3 pr-3"
          >
            {stages.map((s, i) => {
              const stats = computeVModelStageStats(vmMap[s.id] ?? []);
              const active = s.id === selectedStageId;
              return (
                <button
                  key={s.id}
                  aria-current={active ? 'step' : undefined}
                  onClick={() => choose(s.id)}
                  className={
                    'flex w-full text-left items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm ' +
                    (active
                      ? 'font-semibold bg-[var(--bg-active)] text-[var(--accent)]'
                      : 'hover:bg-[var(--bg-hover)]')
                  }
                >
                  {labels[i]}
                  <span className="text-xs font-mono-num text-[var(--text-muted)]">
                    {stats.total
                      ? stats.total === stats.resolved
                        ? '已闭环'
                        : `待 ${stats.total - stats.resolved}`
                      : '—'}
                  </span>
                </button>
              );
            })}
          </nav>
          <div
            ref={pane}
            onScroll={(event) => {
              if (!overview) offsets.current.set(selectedStageId, event.currentTarget.scrollTop);
            }}
            className="min-h-0 min-w-0 overflow-y-auto overscroll-contain lg:pl-6 pt-4 pr-2"
          >
            {stages
              .filter((stage) => visited.includes(stage.id) || stage.id === selectedStageId)
              .map((stage) => (
                <div
                  key={stage.id}
                  hidden={stage.id !== selectedStageId}
                  className={stage.id === selectedStageId ? 'gate-current' : undefined}
                >
                  <VModelStageWorkspace {...props} selectedStageId={stage.id} />
                </div>
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}
