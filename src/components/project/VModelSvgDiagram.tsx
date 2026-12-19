import React, { useMemo } from 'react';
import {
  computeVModelStageStats,
  VMODEL_SHORT_LABELS,
} from '../../engines/workspaceConfigEngine';
import type {
  CustomVModelStageTemplate,
  ProjectMilestone,
  VModelCheckItem,
  WorkItem,
} from '../../types/schema';

interface VModelSvgDiagramProps {
  stages: CustomVModelStageTemplate[];
  vmMap: Record<string, VModelCheckItem[]>;
  selectedStageId: string;
  onSelectStage: (stageId: string) => void;
  milestones: ProjectMilestone[];
  activeWorkItems: WorkItem[];
  todayDate: string;
  milestoneWarnDays: number;
}

interface StageCoord {
  x: number;
  y: number;
  wing: 'left' | 'bottom' | 'right';
}

const STAGE_COORDS: Record<string, StageCoord> = {
  // Left wing: Design & Architecture (Top → Bottom)
  req: { x: 108, y: 54, wing: 'left' },
  arch: { x: 162, y: 116, wing: 'left' },
  detail: { x: 216, y: 178, wing: 'left' },
  analysis: { x: 270, y: 240, wing: 'left' },
  pcb: { x: 324, y: 302, wing: 'left' },
  // Bottom Vertex: Prototype Manufacturing (clear vertical & horizontal gap from PCB / Unit)
  proto: { x: 520, y: 368, wing: 'bottom' },
  // Right wing: Verification & Release (Bottom → Top)
  unit: { x: 716, y: 302, wing: 'right' },
  integration: { x: 770, y: 240, wing: 'right' },
  dv: { x: 824, y: 178, wing: 'right' },
  pv: { x: 878, y: 116, wing: 'right' },
  release: { x: 932, y: 54, wing: 'right' },
};

const TRACE_LINKS: Array<{ from: string; to: string; label: string }> = [
  { from: 'req', to: 'release', label: '需求 ⇄ 量产验收追溯' },
  { from: 'arch', to: 'pv', label: '架构 ⇄ PV 工艺验证' },
  { from: 'detail', to: 'dv', label: '详细设计 ⇄ DV 环境/EMC 验证' },
  { from: 'analysis', to: 'integration', label: '仿真计算 ⇄ 软硬联调校核' },
  { from: 'pcb', to: 'unit', label: 'PCB 版图 ⇄ 板级上电确认' },
];

const STAGE_PHASE_MATCH: Record<string, string[]> = {
  req: ['需求'],
  arch: ['需求', '设计'],
  detail: ['设计'],
  analysis: ['设计', 'A样'],
  pcb: ['设计', 'A样'],
  proto: ['A样', 'B样/DVT'],
  unit: ['A样', 'B样/DVT'],
  integration: ['B样/DVT'],
  dv: ['DV', 'B样/DVT'],
  pv: ['PV'],
  release: ['SOP'],
};

const NODE_W = 160;
const NODE_H = 48;

function daysUntil(targetIso: string, todayIso: string): number {
  const t1 = new Date(`${targetIso}T00:00:00`).getTime();
  const t0 = new Date(`${todayIso}T00:00:00`).getTime();
  if (Number.isNaN(t1) || Number.isNaN(t0)) return 999;
  return Math.round((t1 - t0) / 86400000);
}

export function VModelSvgDiagram({
  stages,
  vmMap,
  selectedStageId,
  onSelectStage,
  milestones,
  activeWorkItems,
  todayDate,
  milestoneWarnDays,
}: VModelSvgDiagramProps) {
  const stageMeta = useMemo(() => {
    const map = new Map<
      string,
      {
        stats: ReturnType<typeof computeVModelStageStats>;
        linkedActiveCount: number;
        hasRisk: boolean;
        hasMilestone: boolean;
      }
    >();

    for (const stage of stages) {
      const items = vmMap[stage.id] ?? [];
      const stats = computeVModelStageStats(items);
      const phases = STAGE_PHASE_MATCH[stage.id] ?? [];
      const linked = activeWorkItems.filter(
        (w) =>
          (w.projectPhase && phases.includes(w.projectPhase)) ||
          w.title.includes(stage.shortName ?? VMODEL_SHORT_LABELS[stage.id] ?? '')
      );
      const stageMilestones = milestones.filter((m) => m.vmodelStageId === stage.id);
      const msRisk = stageMilestones.some(
        (m) => daysUntil(m.date, todayDate) <= milestoneWarnDays && stats.percent < 100
      );
      const itemRisk = linked.some(
        (w) => w.priority === 'P0' || w.risk === 'Critical'
      );

      map.set(stage.id, {
        stats,
        linkedActiveCount: linked.length,
        hasRisk: msRisk || itemRisk,
        hasMilestone: stageMilestones.length > 0,
      });
    }
    return map;
  }, [stages, vmMap, activeWorkItems, milestones, todayDate, milestoneWarnDays]);

  const overallStats = useMemo(() => {
    const allItems: VModelCheckItem[] = [];
    for (const st of stages) {
      allItems.push(...(vmMap[st.id] ?? []));
    }
    return computeVModelStageStats(allItems);
  }, [stages, vmMap]);

  // Build ordered spine polyline points for standard 11 stages
  const orderedIds = [
    'req',
    'arch',
    'detail',
    'analysis',
    'pcb',
    'proto',
    'unit',
    'integration',
    'dv',
    'pv',
    'release',
  ];
  const spinePoints = orderedIds
    .filter((id) => STAGE_COORDS[id])
    .map((id) => `${STAGE_COORDS[id].x},${STAGE_COORDS[id].y}`)
    .join(' ');

  return (
    <section className="workbench-card p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            车规硬件 V 模型门禁全览（点击节点查看检查清单与关联任务）
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            左翼自上而下定义设计基线，底部完成样机试制，右翼自下而上闭环测试放行；横向虚线表示追溯关系
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2 text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[var(--sem-green)]" />
              已完成 {overallStats.done}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[var(--sem-purple)]" />
              特采 {overallStats.waiver}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[var(--sem-amber)]" />
              进行中 {overallStats.doing}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[var(--border-control)]" />
              未开始 {overallStats.todo}
            </span>
          </div>
          <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 font-mono-num font-semibold text-[var(--accent)]">
            总闭环 {overallStats.percent}%
          </span>
        </div>
      </div>

      {/* Responsive SVG Canvas */}
      <div className="w-full overflow-x-auto pb-1">
        <svg
          viewBox="0 0 1040 422"
          className="w-full min-w-[760px] h-auto select-none"
          role="img"
          aria-label="ECU 硬件开发 V 模型门禁交互图"
        >
          {/* Wing Header Labels */}
          <text
            x="108"
            y="20"
            textAnchor="middle"
            className="fill-[var(--accent)] text-[12px] font-semibold"
          >
            设计定义 ↓
          </text>
          <text
            x="520"
            y="412"
            textAnchor="middle"
            className="fill-[var(--sem-teal-text)] text-[12px] font-semibold"
          >
            样机试制与工艺转折点
          </text>
          <text
            x="932"
            y="20"
            textAnchor="middle"
            className="fill-[var(--sem-green-text)] text-[12px] font-semibold"
          >
            验证放行 ↑
          </text>

          {/* Horizontal Traceability Dashed Lines */}
          {TRACE_LINKS.map((link) => {
            const p1 = STAGE_COORDS[link.from];
            const p2 = STAGE_COORDS[link.to];
            if (!p1 || !p2) return null;
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;
            const isHighlighted =
              selectedStageId === link.from || selectedStageId === link.to;
            return (
              <g key={`${link.from}-${link.to}`}>
                <line
                  x1={p1.x + NODE_W / 2}
                  y1={p1.y}
                  x2={p2.x - NODE_W / 2}
                  y2={p2.y}
                  stroke={isHighlighted ? 'var(--accent)' : 'var(--border-control)'}
                  strokeWidth={isHighlighted ? 1.6 : 1.1}
                  strokeDasharray="4 4"
                  opacity={isHighlighted ? 0.95 : 0.72}
                />
                <rect
                  x={midX - 88}
                  y={midY - 10}
                  width={176}
                  height={20}
                  rx={4}
                  fill="var(--bg-surface)"
                  opacity={0.94}
                />
                <text
                  x={midX}
                  y={midY + 4}
                  textAnchor="middle"
                  className="text-[11.5px]"
                  fill={isHighlighted ? 'var(--accent)' : 'var(--text-muted)'}
                >
                  {link.label}
                </text>
              </g>
            );
          })}

          {/* V-Shape Connecting Spine */}
          <polyline
            points={spinePoints}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.35}
          />

          {/* Interactive Stage Nodes */}
          {stages.map((stage, idx) => {
            const coord = STAGE_COORDS[stage.id] ?? {
              x: 110 + (idx % 5) * 165,
              y: 56 + Math.floor(idx / 5) * 70,
              wing: 'left' as const,
            };
            const meta = stageMeta.get(stage.id);
            const stats = meta?.stats ?? {
              total: 0,
              done: 0,
              waiver: 0,
              doing: 0,
              todo: 0,
              resolved: 0,
              percent: 0,
            };
            const isSelected = selectedStageId === stage.id;
            const shortLabel =
              stage.shortName ?? VMODEL_SHORT_LABELS[stage.id] ?? stage.name;

            const ringRadius = 13;
            const ringCirc = 2 * Math.PI * ringRadius;
            const ringOffset = ringCirc * (1 - stats.percent / 100);
            const ringColor =
              stats.percent === 100
                ? 'var(--sem-green)'
                : stats.waiver > 0 && stats.done === 0
                ? 'var(--sem-purple)'
                : stats.doing > 0
                ? 'var(--sem-amber)'
                : 'var(--accent)';

            const leftX = coord.x - NODE_W / 2;
            const topY = coord.y - NODE_H / 2;

            return (
              <g
                key={stage.id}
                role="button"
                tabIndex={0}
                aria-label={`${shortLabel}，门禁完成率 ${stats.percent}%，已完成 ${stats.resolved}/${stats.total}`}
                aria-pressed={isSelected}
                onClick={() => onSelectStage(stage.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectStage(stage.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {/* Selection Outer Halo */}
                {isSelected && (
                  <rect
                    x={leftX - 3.5}
                    y={topY - 3.5}
                    width={NODE_W + 7}
                    height={NODE_H + 7}
                    rx={12}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    opacity={0.45}
                  />
                )}

                {/* Main Node Card */}
                <rect
                  x={leftX}
                  y={topY}
                  width={NODE_W}
                  height={NODE_H}
                  rx={9}
                  fill={isSelected ? 'var(--bg-focus-tint)' : 'var(--bg-surface)'}
                  stroke={isSelected ? 'var(--accent)' : 'var(--border-control)'}
                  strokeWidth={isSelected ? 1.8 : 1.1}
                />

                {/* Circular Progress Ring */}
                <g transform={`translate(${leftX + 24}, ${coord.y})`}>
                  <circle
                    r={ringRadius}
                    fill="none"
                    stroke="var(--bg-subtle)"
                    strokeWidth={3}
                  />
                  <circle
                    r={ringRadius}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth={3}
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                    transform="rotate(-90)"
                  />
                  <text
                    x={0}
                    y={3.5}
                    textAnchor="middle"
                    className="font-mono-num text-[9.5px] font-semibold"
                    fill="var(--text-primary)"
                  >
                    {stats.percent}%
                  </text>
                </g>

                {/* Stage Title & Counts */}
                <text
                  x={leftX + 46}
                  y={coord.y - 3}
                  className="text-[12.5px] font-semibold"
                  fill="var(--text-primary)"
                >
                  {shortLabel}
                </text>
                <text
                  x={leftX + 46}
                  y={coord.y + 13}
                  className="font-mono-num text-[11px]"
                  fill="var(--text-muted)"
                >
                  {stats.resolved}/{stats.total}项
                  {meta && meta.linkedActiveCount > 0
                    ? ` · ${meta.linkedActiveCount}在办`
                    : ''}
                </text>

                {/* Milestone Marker Dot (Teal) */}
                {meta?.hasMilestone && !meta.hasRisk && (
                  <circle
                    cx={leftX + NODE_W - 8}
                    cy={topY + 8}
                    r={4}
                    fill="var(--sem-teal)"
                  />
                )}

                {/* Risk Alert Dot (Red) */}
                {meta?.hasRisk && (
                  <circle
                    cx={leftX + NODE_W - 8}
                    cy={topY + 8}
                    r={4.5}
                    fill="var(--sem-red)"
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
