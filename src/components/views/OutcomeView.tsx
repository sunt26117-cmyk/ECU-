import React, { useMemo, useState } from 'react';
import { Check, Copy, FileText } from 'lucide-react';
import {
  computeRetrospectiveStats,
  generateWeeklyReportMarkdown,
  getRangeForPreset,
  type ReportRangePreset,
  type ReportTemplateStyle,
} from '../../engines/reportGenerator';
import { getProjectColorVar } from '../../engines/workspaceConfigEngine';
import { useWorkspace } from '../../store/useWorkspaceStore';

type OutcomeTab = 'report' | 'completed' | 'stats';

export function OutcomeView() {
  const { data, selectItem, showNotice } = useWorkspace();

  const [tab, setTab] = useState<OutcomeTab>('report');
  const [preset, setPreset] = useState<ReportRangePreset>('this_week');
  const [customStart, setCustomStart] = useState(() => getRangeForPreset('this_week').start);
  const [customEnd, setCustomEnd] = useState(() => getRangeForPreset('this_week').end);
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [style, setStyle] = useState<ReportTemplateStyle>('concise');
  const [copied, setCopied] = useState(false);

  const range = useMemo(() => {
    if (preset === 'custom') return { start: customStart, end: customEnd };
    return getRangeForPreset(preset);
  }, [preset, customStart, customEnd]);

  const reportMarkdown = useMemo(
    () =>
      generateWeeklyReportMarkdown({
        workItems: data.workItems,
        decisions: data.decisions,
        experiences: data.experiences,
        range,
        projectFilter,
        style,
      }),
    [data.workItems, data.decisions, data.experiences, range, projectFilter, style]
  );

  const completedItems = useMemo(
    () =>
      data.workItems
        .filter((w) => w.status === '已完成' || w.status === '已关闭')
        .sort((a, b) => (b.doneDate ?? b.updatedAt).localeCompare(a.doneDate ?? a.updatedAt)),
    [data.workItems]
  );

  const stats = useMemo(
    () => computeRetrospectiveStats(data.workItems, data.experiences),
    [data.workItems, data.experiences]
  );

  const projectBreakdown = useMemo(() => {
    return data.projects.map((p) => {
      const items = data.workItems.filter((w) => w.project === p.name && !w.archived);
      const done = items.filter((w) => w.status === '已完成' || w.status === '已关闭').length;
      const openIssues = items.filter(
        (w) => w.kind === 'issue' && w.status !== '已完成' && w.status !== '已关闭'
      ).length;
      const decisions = data.decisions.filter((d) => d.project === p.name).length;
      const total = items.length;
      const donePct = total > 0 ? Math.round((done / total) * 100) : 0;
      return {
        id: p.id,
        name: p.name,
        phase: p.phase,
        colorVar: getProjectColorVar(p.name, data.projects),
        total,
        done,
        openIssues,
        decisions,
        donePct,
      };
    });
  }, [data.projects, data.workItems, data.decisions]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportMarkdown);
      setCopied(true);
      showNotice('已复制周报 Markdown 到剪贴板');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotice('浏览器未授予剪贴板权限，请手动全选复制', 'warning');
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1040px] px-4 sm:px-7 py-5 pb-28 md:pb-10 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            工作成果与复盘
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            日常录入一次，自动汇成周报、述职素材与个人工程复盘统计。
          </p>
        </div>

        <div
          role="tablist"
          className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1"
        >
          {(
            [
              { id: 'report', label: '一键周报 / 述职' },
              { id: 'completed', label: `已完成成果库 (${completedItems.length})` },
              { id: 'stats', label: '个人复盘统计' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* TAB 1: Weekly / Performance Report Generator */}
      {tab === 'report' && (
        <div className="workbench-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center rounded-lg bg-[var(--bg-subtle)] p-0.5">
                {(
                  [
                    { id: 'this_week', label: '本周' },
                    { id: 'last_week', label: '上周' },
                    { id: 'this_month', label: '本月' },
                    { id: 'custom', label: '自定义' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    className={`rounded-md px-2.5 py-1 whitespace-nowrap ${
                      preset === p.id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {preset === 'custom' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    aria-label="开始日期"
                    className="workbench-input !w-auto font-mono-num"
                  />
                  <span>至</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    aria-label="结束日期"
                    className="workbench-input !w-auto font-mono-num"
                  />
                </div>
              )}

              <select
                aria-label="周报项目范围"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="workbench-select workbench-select-auto"
              >
                <option value="ALL">全部项目</option>
                {data.projects.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center rounded-lg bg-[var(--bg-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => setStyle('concise')}
                  className={`rounded-md px-2.5 py-1 whitespace-nowrap ${
                    style === 'concise'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  周报精简版
                </button>
                <button
                  type="button"
                  onClick={() => setStyle('detailed')}
                  className={`rounded-md px-2.5 py-1 whitespace-nowrap ${
                    style === 'detailed'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  绩效详版
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? '已复制 Markdown' : '一键复制 Markdown'}
            </button>
          </div>

          <textarea
            readOnly
            rows={18}
            value={reportMarkdown}
            aria-label="生成的周报 Markdown"
            className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none"
          />
        </div>
      )}

      {/* TAB 2: Completed Archive */}
      {tab === 'completed' && (
        <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
          {completedItems.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--text-muted)]">
              暂无已完成或已关闭的工作项。
            </p>
          ) : (
            completedItems.map((it) => {
              const pColor = getProjectColorVar(it.project, data.projects);
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => selectItem(it.id)}
                  className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {it.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)] truncate">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: pColor }}
                      />
                      <span>{it.project}</span>
                      <span>·</span>
                      <span>{it.category}</span>
                      {it.deliverable && (
                        <>
                          <span>·</span>
                          <span className="truncate">交付：{it.deliverable}</span>
                        </>
                      )}
                      {it.attachments.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-mono-num">{it.attachments.length} 个附件</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs font-mono-num text-[var(--text-muted)]">
                    {it.attachments.length > 0 && <FileText className="h-3.5 w-3.5" />}
                    <span>{it.doneDate ?? it.updatedAt.slice(0, 10)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: Personal Retrospective Stats (Pure CSS/SVG, calibrated scale) */}
      {tab === 'stats' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="workbench-card p-4">
              <div className="text-xs text-[var(--text-muted)]">累计完成交付项</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold font-mono-num text-[var(--text-primary)]">
                  {stats.totalCompleted}
                </span>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  / 共 {data.workItems.filter((w) => !w.archived).length} 项
                </span>
              </div>
            </div>
            <div className="workbench-card p-4">
              <div className="text-xs text-[var(--text-muted)]">已闭环工程问题</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold font-mono-num text-[var(--sem-green-text)]">
                  {stats.closedIssuesCount}
                </span>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  项验证闭环
                </span>
              </div>
            </div>
            <div className="workbench-card p-4">
              <div className="text-xs text-[var(--text-muted)]">问题 → 经验沉淀转化率</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold font-mono-num text-[var(--accent)]">
                  {stats.conversionRatePct}%
                </span>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  ({data.experiences.length} 条复盘)
                </span>
              </div>
            </div>
          </div>

          {/* Per-Project Progress & Health Matrix */}
          <section className="workbench-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                各项目交付闭环与问题分布
              </h2>
              <span className="text-xs font-mono-num text-[var(--text-muted)]">
                共 {projectBreakdown.length} 个项目
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {projectBreakdown.map((proj) => (
                <div
                  key={proj.id}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: proj.colorVar }}
                      />
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {proj.name}
                      </span>
                      <span className="text-[var(--text-muted)]">· {proj.phase}</span>
                    </div>
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      {proj.donePct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${proj.donePct}%`,
                        backgroundColor: proj.colorVar,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-muted)] font-mono-num">
                    <span>已完成 {proj.done}/{proj.total}</span>
                    <span>
                      在办问题 {proj.openIssues} · 决策 {proj.decisions}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="workbench-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                高频问题领域 Top 5
              </h2>
              {stats.topCategories.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">暂无问题单记录。</p>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const totalCat = stats.topCategories.reduce((s, r) => s + r.count, 0) || 1;
                    return stats.topCategories.map((row) => {
                      const sharePct = Math.round((row.count / totalCat) * 100);
                      return (
                        <div key={row.category} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-[var(--text-secondary)]">{row.category}</span>
                            <span className="font-mono-num text-[var(--text-muted)]">
                              {row.count} 项 ({sharePct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--accent)]"
                              style={{ width: `${sharePct}%` }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </section>

            <section className="workbench-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                V 模型阶段问题分布（返工洞察）
              </h2>
              {stats.phaseRework.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">暂无问题阶段数据。</p>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const totalRework = stats.phaseRework.reduce((s, r) => s + r.issueCount, 0) || 1;
                    return stats.phaseRework.map((row) => {
                      const sharePct = Math.round((row.issueCount / totalRework) * 100);
                      return (
                        <div key={row.phase} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-[var(--text-secondary)]">{row.phase}</span>
                            <span className="font-mono-num text-[var(--text-muted)]">
                              {row.issueCount} 项 ({sharePct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--sem-amber)]"
                              style={{ width: `${sharePct}%` }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
