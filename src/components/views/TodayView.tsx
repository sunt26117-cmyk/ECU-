import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Crosshair,
  PanelRightOpen,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { computeMilestoneWarnings } from '../../engines/contextAdvisor';
import {
  countDownstreamDependents,
  recommendTodayTop3,
  scoreWorkItemForToday,
} from '../../engines/priorityScorer';
import { formatReminderClock } from '../../engines/reminderEngine';
import { getProjectColorKey } from '../../engines/workspaceConfigEngine';
import { isEditableEventTarget, useWorkspace } from '../../store/useWorkspaceStore';
import type { WorkItem } from '../../types/schema';
import { EmptyState } from '../common/EmptyState';
import { ProjectMark } from '../common/ProjectMark';
import { WorkItemRow } from '../common/WorkItemRow';
import { QuickCaptureBar } from '../today/QuickCaptureBar';
import { TodayRiskBar } from '../today/TodayRiskBar';

const ACTIONABLE_PREVIEW = 5;

/** Shared predicate so filter count and Waiting & Commitments group always match 100%. */
export function isWaitingOrCommitmentItem(item: WorkItem): boolean {
  return (
    Boolean(item.waitingOn) ||
    item.status === '等待外部' ||
    Boolean(item.commitment && !item.commitment.fulfilled)
  );
}

export function TodayView() {
  const {
    data,
    todayDate,
    selectedItemId,
    selectItem,
    requestFocusField,
    toggleCompleteWorkItem,
    toggleFocusForDate,
    setFocusIdsForDate,
    commandPaletteOpen,
    shortcutHelpOpen,
    eveningReviewOpen,
    meetingModalOpen,
    settingsModalOpen,
    guideQuickDrawerOpen,
    firedReminders,
    setReminderModalDismissed,
    setActiveTab,
    openMindQuickMode,
    setActiveProject,
    showNotice,
  } = useWorkspace();

  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [filterMode, setFilterMode] = useState<'all' | 'focus' | 'reminders' | 'waiting'>(
    'all'
  );
  const [showAllActionable, setShowAllActionable] = useState(false);
  const [waitingCollapsed, setWaitingCollapsed] = useState(false);
  const [recommendOpen, setRecommendOpen] = useState(false);
  const [kbCursorId, setKbCursorId] = useState<string | null>(null);
  const [kbReminderId, setKbReminderId] = useState<string | null>(null);

  const rowButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const nowDate = new Date();
  const isEveningWindow =
    nowDate.getHours() > 17 || (nowDate.getHours() === 17 && nowDate.getMinutes() >= 30);

  const todayFocusIds = data.dailyPlans[todayDate]?.focusIds ?? [];

  const milestoneWarnings = useMemo(
    () =>
      computeMilestoneWarnings(
        data.projects,
        data.vmProjects,
        data.settings.milestoneWarnDays,
        new Date(),
        data.customConfig
      ),
    [data.projects, data.vmProjects, data.settings.milestoneWarnDays, data.customConfig]
  );

  const activeItems = useMemo(() => {
    return data.workItems.filter((w) => {
      if (w.archived || w.status === '已完成' || w.status === '已关闭') return false;
      if (projectFilter !== 'ALL' && w.project !== projectFilter) return false;
      if (filterMode === 'reminders') {
        return w.reminders.some((r) => r.status === 'scheduled' || r.status === 'fired');
      }
      if (filterMode === 'waiting') {
        return isWaitingOrCommitmentItem(w);
      }
      return true;
    });
  }, [data.workItems, projectFilter, filterMode]);

  const doneTodayCount = useMemo(
    () =>
      data.workItems.filter(
        (w) =>
          !w.archived &&
          (w.status === '已完成' || w.status === '已关闭') &&
          w.doneDate === todayDate &&
          (projectFilter === 'ALL' || w.project === projectFilter)
      ).length,
    [data.workItems, todayDate, projectFilter]
  );

  const nextReminderClock = useMemo(() => {
    let earliest: string | null = null;
    for (const item of activeItems) {
      for (const r of item.reminders) {
        if (r.status === 'scheduled') {
          if (!earliest || r.triggerAt < earliest) {
            earliest = r.triggerAt;
          }
        }
      }
    }
    return earliest ? formatReminderClock(earliest) : null;
  }, [activeItems]);

  const sortForToday = (list: typeof activeItems) => {
    return [...list].sort((a, b) => {
      const aUrg = a.reminders.some((r) => r.status === 'fired' && r.level === 'urgent') ? 1 : 0;
      const bUrg = b.reminders.some((r) => r.status === 'fired' && r.level === 'urgent') ? 1 : 0;
      if (aUrg !== bUrg) return bUrg - aUrg;
      const aScore = scoreWorkItemForToday(a, data.workItems).score;
      const bScore = scoreWorkItemForToday(b, data.workItems).score;
      return bScore - aScore;
    });
  };

  const focusItems = useMemo(
    () => sortForToday(activeItems.filter((w) => todayFocusIds.includes(w.id))),
    [activeItems, todayFocusIds, data.workItems]
  );

  const { actionableNow, waitingAndCommitments } = useMemo(() => {
    const rest = activeItems.filter((w) => !todayFocusIds.includes(w.id));
    const actionable: typeof rest = [];
    const waiting: typeof rest = [];

    for (const item of rest) {
      if (isWaitingOrCommitmentItem(item)) {
        waiting.push(item);
      } else {
        actionable.push(item);
      }
    }

    return {
      actionableNow: sortForToday(actionable),
      waitingAndCommitments: sortForToday(waiting),
    };
  }, [activeItems, todayFocusIds, data.workItems]);

  const shouldFoldActionable =
    filterMode === 'all' &&
    projectFilter === 'ALL' &&
    !showAllActionable &&
    actionableNow.length > ACTIONABLE_PREVIEW;

  const visibleActionable = shouldFoldActionable
    ? actionableNow.slice(0, ACTIONABLE_PREVIEW)
    : actionableNow;

  const hiddenActionableCount = actionableNow.length - visibleActionable.length;

  const heroFocusItem = focusItems[0] ?? null;
  const secondaryFocusItems = focusItems.slice(1);

  const visibleOrderedIds = useMemo(() => {
    const ids = focusItems.map((i) => i.id);
    if (filterMode !== 'focus') {
      ids.push(...visibleActionable.map((i) => i.id));
      if (!waitingCollapsed) {
        ids.push(...waitingAndCommitments.map((i) => i.id));
      }
    }
    return ids;
  }, [focusItems, visibleActionable, waitingAndCommitments, filterMode, waitingCollapsed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        commandPaletteOpen ||
        shortcutHelpOpen ||
        eveningReviewOpen ||
        meetingModalOpen ||
        settingsModalOpen ||
        guideQuickDrawerOpen ||
        selectedItemId
      ) {
        return;
      }
      if (isEditableEventTarget(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (visibleOrderedIds.length === 0) return;

      const key = e.key.toLowerCase();
      if (key === 'j' || key === 'k') {
        e.preventDefault();
        const currIdx = kbCursorId ? visibleOrderedIds.indexOf(kbCursorId) : -1;
        const nextIdx =
          key === 'j'
            ? currIdx === -1
              ? 0
              : Math.min(visibleOrderedIds.length - 1, currIdx + 1)
            : currIdx <= 0
            ? 0
            : currIdx - 1;
        const nextId = visibleOrderedIds[nextIdx];
        setKbCursorId(nextId);
        rowButtonRefs.current[nextId]?.focus({ preventScroll: false });
        return;
      }

      const activeId =
        kbCursorId && visibleOrderedIds.includes(kbCursorId) ? kbCursorId : null;
      if (!activeId) return;

      if (key === 'e') {
        e.preventDefault();
        selectItem(activeId);
        requestFocusField(activeId, 'title');
      } else if (key === 'enter') {
        e.preventDefault();
        selectItem(activeId);
      } else if (key === 'x') {
        e.preventDefault();
        toggleCompleteWorkItem(activeId);
      } else if (key === 's') {
        e.preventDefault();
        toggleFocusForDate(todayDate, activeId);
      } else if (key === 'r') {
        e.preventDefault();
        setKbReminderId((prev) => (prev === activeId ? null : activeId));
      } else if (key === 'escape') {
        if (kbReminderId) {
          e.preventDefault();
          setKbReminderId(null);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    visibleOrderedIds,
    kbCursorId,
    kbReminderId,
    todayDate,
    selectItem,
    requestFocusField,
    toggleCompleteWorkItem,
    toggleFocusForDate,
    commandPaletteOpen,
    shortcutHelpOpen,
    eveningReviewOpen,
    meetingModalOpen,
    settingsModalOpen,
    guideQuickDrawerOpen,
    selectedItemId,
  ]);

  const recommendations = useMemo(
    () => recommendTodayTop3(data.workItems),
    [data.workItems]
  );

  const handleAdoptTop3 = () => {
    const ids = recommendations.map((r) => r.item.id);
    setFocusIdsForDate(todayDate, ids);
    setRecommendOpen(false);
    showNotice('已采纳为今日 Top 3 重点');
  };

  const waitingCount = useMemo(
    () =>
      data.workItems.filter(
        (w) =>
          !w.archived &&
          w.status !== '已完成' &&
          w.status !== '已关闭' &&
          (projectFilter === 'ALL' || w.project === projectFilter) &&
          isWaitingOrCommitmentItem(w)
      ).length,
    [data.workItems, projectFilter]
  );

  const renderRow = (item: WorkItem, isFocus: boolean) => {
    const activeCursorId = kbCursorId ?? visibleOrderedIds[0] ?? null;
    const pColorKey = getProjectColorKey(item.project, data.projects);
    return (
      <WorkItemRow
        key={item.id}
        item={item}
        selected={selectedItemId === item.id}
        keyboardFocused={kbCursorId === item.id}
        isFocus={isFocus}
        projectColorKey={pColorKey}
        rovingTabIndex={activeCursorId === item.id ? 0 : -1}
        forceReminderOpen={kbReminderId === item.id}
        onCloseReminder={() => setKbReminderId(null)}
        rowButtonRef={(el) => {
          rowButtonRefs.current[item.id] = el;
        }}
        downstreamCount={countDownstreamDependents(item.id, data.workItems)}
        onSelect={() => {
          setKbCursorId(item.id);
          selectItem(item.id);
        }}
        onOpenDetail={() => {
          setKbCursorId(item.id);
          selectItem(item.id);
        }}
        onToggleComplete={() => toggleCompleteWorkItem(item.id)}
        onToggleFocus={() => toggleFocusForDate(todayDate, item.id)}
      />
    );
  };

  const heroUrgent = heroFocusItem?.reminders.some(
    (r) => r.status === 'fired' && r.level === 'urgent'
  );
  const heroSelected = Boolean(heroFocusItem && selectedItemId === heroFocusItem.id);
  const heroKbFocused = Boolean(heroFocusItem && kbCursorId === heroFocusItem.id);
  const heroDownstream = heroFocusItem
    ? countDownstreamDependents(heroFocusItem.id, data.workItems)
    : 0;

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 xl:px-10 py-5 pb-36 md:pb-10 space-y-5">
      {/* 1. Top Quick-Capture & Filter Bar */}
      <header className="space-y-3">
        <QuickCaptureBar
          projectFilter={projectFilter}
          isEveningWindow={isEveningWindow}
        />

        {/* Date Heading + Compact Summary + Merged 4-Way Filter Strip + 卡住了 Entry */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="t-page text-[var(--text-primary)]">今天</h1>
              <span className="text-xs font-mono-num text-[var(--text-muted)]">
                {todayDate}
              </span>
            </div>
            <p className="text-xs font-mono-num text-[var(--text-muted)]">
              剩 {activeItems.length} 项 · 今日已完成 {doneTodayCount} 项
              {nextReminderClock ? ` · 下次提醒 ${nextReminderClock}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <div
              role="tablist"
              aria-label="今日视图筛选"
              className="flex items-center rounded-lg bg-[var(--bg-subtle)] p-0.5"
            >
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'focus', label: `重点 (${focusItems.length})` },
                  {
                    id: 'reminders',
                    label:
                      firedReminders.length > 0
                        ? `提醒 (${firedReminders.length})`
                        : '提醒',
                  },
                  { id: 'waiting', label: `等待 (${waitingCount})` },
                ] as const
              ).map((seg) => (
                <button
                  key={seg.id}
                  role="tab"
                  type="button"
                  aria-selected={filterMode === seg.id}
                  onClick={() => setFilterMode(seg.id)}
                  className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                    filterMode === seg.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            <select
              aria-label="按项目筛选"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="workbench-select workbench-select-auto py-1"
            >
              <option value="ALL">全部项目</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={openMindQuickMode}
              title="30 秒快速理清当前卡点并转成下一步行动"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
            >
              <Compass className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              卡住了
            </button>
          </div>
        </div>
      </header>

      {/* 2. Merged Single Risk Warning Bar */}
      <TodayRiskBar
        firedReminders={firedReminders}
        milestoneWarnings={milestoneWarnings}
        onOpenFiredModal={() => setReminderModalDismissed(false)}
        onJumpToProject={(project) => {
          setActiveProject(project);
          setActiveTab('project');
        }}
      />

      {/* 3. Today Focus Section (Hero Card for #1 + Rows for rest) */}
      <section aria-label="今日重点" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="t-section">今日重点</h2>
            <span className="rounded-full bg-[var(--bg-subtle)] px-1.5 text-xs font-mono-num text-[var(--text-muted)]">
              {focusItems.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setRecommendOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:text-[var(--accent-hover)] whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            帮我排一下今天
          </button>
        </div>

        {/* Deterministic Local Priority Recommender Panel */}
        {recommendOpen && (
          <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  本地优先级推荐（Top 3）
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  依据节点阻塞、下游依赖、风险、死线、承诺与长周期预约本地加权计算，最终决定权归你。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecommendOpen(false)}
                aria-label="关闭推荐面板"
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {recommendations.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                当前没有未完成的待排事项。
              </p>
            ) : (
              <div className="space-y-2">
                {recommendations.map((rec, idx) => (
                  <div
                    key={rec.item.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-surface)] px-3.5 py-2.5 border border-[var(--border-hairline)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                        <span className="font-mono-num text-[var(--accent)]">
                          0{idx + 1}
                        </span>
                        <span className="truncate">{rec.item.title}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {rec.item.project} · {rec.reason}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectItem(rec.item.id)}
                      className="shrink-0 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      查看
                    </button>
                  </div>
                ))}
              </div>
            )}

            {recommendations.length > 0 && (
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRecommendOpen(false)}
                  className="rounded-md px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  暂不调整
                </button>
                <button
                  type="button"
                  onClick={handleAdoptTop3}
                  className="rounded-md bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                >
                  采纳为今日 Top 3
                </button>
              </div>
            )}
          </div>
        )}

        {/* Focus Empty State with Action */}
        {focusItems.length === 0 ? (
          <EmptyState
            text="今日尚未锁定重点"
            subtext="可让工作台按节点风险排出建议，或在下方事项点亮 ★。"
            actionLabel="帮我排一下今天"
            onAction={() => setRecommendOpen(true)}
          />
        ) : (
          <div className="space-y-2.5">
            {/* Hero Focus Card for focusItems[0] */}
            {heroFocusItem && (
              <div
                className={`workbench-card relative overflow-hidden p-4 transition-colors ${
                  heroSelected
                    ? 'bg-[var(--bg-active)] border-[var(--accent)]/45'
                    : heroKbFocused
                    ? heroUrgent
                      ? 'bg-[var(--bg-hover)] ring-1 ring-inset ring-[var(--accent)]/50'
                      : 'bg-[var(--bg-hover)] before:absolute before:left-0 before:inset-y-1 before:w-[2px] before:rounded before:bg-[var(--accent)]'
                    : 'bg-[var(--bg-surface)]'
                } ${
                  heroUrgent
                    ? 'before:absolute before:left-0 before:inset-y-0 before:w-[3px] before:bg-[var(--sem-red)]'
                    : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <button
                    ref={(el) => {
                      rowButtonRefs.current[heroFocusItem.id] = el;
                    }}
                    type="button"
                    tabIndex={
                      (kbCursorId ?? visibleOrderedIds[0]) === heroFocusItem.id ? 0 : -1
                    }
                    onClick={() => {
                      setKbCursorId(heroFocusItem.id);
                      selectItem(heroFocusItem.id);
                    }}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--focus)]">
                        <Crosshair className="h-3.5 w-3.5" />
                        当前聚焦
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <ProjectMark
                          colorKey={getProjectColorKey(
                            heroFocusItem.project,
                            data.projects
                          )}
                        />
                        <span>{heroFocusItem.project}</span>
                      </span>
                      {(heroFocusItem.priority === 'P0' ||
                        heroFocusItem.risk === 'Critical') && (
                        <span className="font-mono-num font-semibold text-[var(--sem-red-text)]">
                          {heroFocusItem.priority === 'P0' ? 'P0' : '高危'}
                        </span>
                      )}
                      {heroFocusItem.isMilestoneBlocker && (
                        <span className="text-[var(--text-muted)]">
                          · 影响关键节点
                          {heroDownstream > 0 ? `（阻塞 ${heroDownstream} 项）` : ''}
                        </span>
                      )}
                    </div>

                    <div className="text-[16px] font-semibold leading-snug text-[var(--text-primary)]">
                      {heroFocusItem.title}
                    </div>

                    {heroFocusItem.resume.firstStepBack && (
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        下一步：{heroFocusItem.resume.firstStepBack}
                      </p>
                    )}
                  </button>

                  <div className="flex items-center justify-end gap-1.5 shrink-0 sm:pt-1">
                    <button
                      type="button"
                      onClick={() => toggleFocusForDate(todayDate, heroFocusItem.id)}
                      aria-label={`从今日重点移除「${heroFocusItem.title}」`}
                      title="取消今日重点 (S)"
                      className="rounded-md p-1.5 text-[var(--focus)] hover:bg-[var(--bg-hover)]"
                    >
                      <Star className="h-4 w-4 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setKbCursorId(heroFocusItem.id);
                        selectItem(heroFocusItem.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
                    >
                      <PanelRightOpen className="h-3.5 w-3.5" />
                      详情
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCompleteWorkItem(heroFocusItem.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--done-solid)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
                    >
                      <Check className="h-3.5 w-3.5" />
                      完成
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Remaining Focus Items */}
            {secondaryFocusItems.length > 0 && (
              <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
                {secondaryFocusItems.map((item) => renderRow(item, true))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Actionable Now (with 5-item fold) & Waiting/Commitments */}
      {filterMode !== 'focus' && (
        <>
          <section aria-label="现在可做" className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="t-section">现在可做</h2>
                <span className="rounded-full bg-[var(--bg-subtle)] px-1.5 text-xs font-mono-num text-[var(--text-muted)]">
                  {actionableNow.length}
                </span>
              </div>
              {filterMode === 'all' &&
                projectFilter === 'ALL' &&
                showAllActionable &&
                actionableNow.length > ACTIONABLE_PREVIEW && (
                  <button
                    type="button"
                    onClick={() => setShowAllActionable(false)}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    收起列表
                  </button>
                )}
            </div>

            {actionableNow.length === 0 ? (
              <EmptyState text="其余可立即推进的事项已清空，专注完成今日重点即可。" />
            ) : (
              <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
                {visibleActionable.map((item) => renderRow(item, false))}
                {hiddenActionableCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllActionable(true)}
                    className="flex w-full items-center justify-center gap-1 py-2.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                    展开其余 {hiddenActionableCount} 项
                  </button>
                )}
              </div>
            )}
          </section>

          <section aria-label="等待与承诺" className="space-y-2">
            <button
              type="button"
              onClick={() => setWaitingCollapsed((v) => !v)}
              aria-expanded={!waitingCollapsed}
              className="flex items-center gap-1.5 t-section hover:text-[var(--accent)] transition-colors"
            >
              {waitingCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>等待与承诺</span>
              <span className="rounded-full bg-[var(--bg-subtle)] px-1.5 text-xs font-normal font-mono-num text-[var(--text-muted)]">
                {waitingAndCommitments.length}
              </span>
            </button>

            {!waitingCollapsed &&
              (waitingAndCommitments.length === 0 ? (
                <EmptyState text="当前无等待他人反馈或外部承诺项。" />
              ) : (
                <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
                  {waitingAndCommitments.map((item) => renderRow(item, false))}
                </div>
              ))}
          </section>
        </>
      )}
    </div>
  );
}
