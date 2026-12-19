import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Crosshair,
  PanelRightOpen,
  Sparkles,
  X,
} from 'lucide-react';
import { computeMilestoneWarnings } from '../../engines/contextAdvisor';
import {
  countDownstreamDependents,
  recommendTodayTop3,
  scoreWorkItemForToday,
} from '../../engines/priorityScorer';
import { getProjectColorVar } from '../../engines/workspaceConfigEngine';
import { isEditableEventTarget, useWorkspace } from '../../store/useWorkspaceStore';
import type { WorkItem } from '../../types/schema';
import { WorkItemRow } from '../common/WorkItemRow';
import { QuickCaptureBar } from '../today/QuickCaptureBar';
import { TodayInlineQuickEdit } from '../today/TodayInlineQuickEdit';
import { TodayRiskBar } from '../today/TodayRiskBar';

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
    setActiveProject,
    showNotice,
  } = useWorkspace();

  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [pinnedProject, setPinnedProject] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'reminders' | 'waiting'>('all');
  const [focusOnly, setFocusOnly] = useState(false);
  const [waitingCollapsed, setWaitingCollapsed] = useState(false);
  const [recommendOpen, setRecommendOpen] = useState(false);
  const [kbCursorId, setKbCursorId] = useState<string | null>(null);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineAutoFocus, setInlineAutoFocus] = useState(false);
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

  const sortForToday = (list: typeof activeItems) => {
    return [...list].sort((a, b) => {
      if (pinnedProject) {
        const aPin = a.project === pinnedProject ? 1 : 0;
        const bPin = b.project === pinnedProject ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
      }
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
    [activeItems, todayFocusIds, data.workItems, pinnedProject]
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
  }, [activeItems, todayFocusIds, data.workItems, pinnedProject]);

  const hasFocusDeNoise = focusItems.length > 0;
  const topFocusAnchor = focusItems[0] ?? null;

  const visibleOrderedIds = useMemo(() => {
    const ids = focusItems.map((i) => i.id);
    if (!focusOnly) {
      ids.push(...actionableNow.map((i) => i.id));
      if (!waitingCollapsed) {
        ids.push(...waitingAndCommitments.map((i) => i.id));
      }
    }
    return ids;
  }, [focusItems, actionableNow, waitingAndCommitments, focusOnly, waitingCollapsed]);

  useEffect(() => {
    if (inlineEditId && !visibleOrderedIds.includes(inlineEditId)) {
      setInlineEditId(null);
    }
  }, [inlineEditId, visibleOrderedIds]);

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
        kbCursorId && visibleOrderedIds.includes(kbCursorId)
          ? kbCursorId
          : inlineEditId && visibleOrderedIds.includes(inlineEditId)
          ? inlineEditId
          : null;
      if (!activeId) return;

      if (key === 'e') {
        e.preventDefault();
        setInlineAutoFocus(true);
        setInlineEditId(activeId);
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
        } else if (inlineEditId) {
          e.preventDefault();
          setInlineEditId(null);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    visibleOrderedIds,
    kbCursorId,
    inlineEditId,
    kbReminderId,
    todayDate,
    selectItem,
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

  const handleTogglePinProject = (projName: string) => {
    setPinnedProject((prev) => (prev === projName ? null : projName));
  };

  const renderRowWithInlineEdit = (item: WorkItem, isFocus: boolean, dimmed: boolean) => {
    const isInlineOpen = inlineEditId === item.id;
    const activeCursorId = kbCursorId ?? visibleOrderedIds[0] ?? null;
    const pColor = getProjectColorVar(item.project, data.projects);
    return (
      <div key={item.id}>
        <WorkItemRow
          item={item}
          selected={selectedItemId === item.id || isInlineOpen}
          keyboardFocused={kbCursorId === item.id}
          isFocus={isFocus}
          dimmed={dimmed}
          projectColorVar={pColor}
          rovingTabIndex={activeCursorId === item.id ? 0 : -1}
          forceReminderOpen={kbReminderId === item.id}
          onCloseReminder={() => setKbReminderId(null)}
          rowButtonRef={(el) => {
            rowButtonRefs.current[item.id] = el;
          }}
          downstreamCount={countDownstreamDependents(item.id, data.workItems)}
          onSelect={() => {
            setKbCursorId(item.id);
            setInlineAutoFocus(false);
            setInlineEditId((prev) => (prev === item.id ? null : item.id));
          }}
          onOpenDetail={() => {
            setKbCursorId(item.id);
            selectItem(item.id);
          }}
          onClickProject={handleTogglePinProject}
          onDoubleClick={() => {
            setKbCursorId(item.id);
            selectItem(item.id);
          }}
          onToggleComplete={() => toggleCompleteWorkItem(item.id)}
          onToggleFocus={() => toggleFocusForDate(todayDate, item.id)}
        />
        {isInlineOpen && (
          <TodayInlineQuickEdit
            item={item}
            autoFocusStep={inlineAutoFocus}
            onOpenFullDrawer={() => selectItem(item.id)}
            onClose={() => setInlineEditId(null)}
          />
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[940px] px-4 sm:px-7 py-5 pb-36 md:pb-10 space-y-5">
      {/* 1. Top Quick-Capture & Filter Bar */}
      <header className="space-y-3">
        <QuickCaptureBar
          projectFilter={projectFilter}
          isEveningWindow={isEveningWindow}
        />

        {/* Date Heading + Compact Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              今天
            </h1>
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              {todayDate}
            </span>
            {pinnedProject && (
              <button
                type="button"
                onClick={() => setPinnedProject(null)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent)] hover:opacity-90"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: getProjectColorVar(pinnedProject, data.projects),
                  }}
                />
                <span>已聚拢：{pinnedProject}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <div className="flex items-center rounded-lg bg-[var(--bg-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                  filterMode === 'all'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                全部
              </button>
              <button
                type="button"
                onClick={() =>
                  setFilterMode(filterMode === 'reminders' ? 'all' : 'reminders')
                }
                className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                  filterMode === 'reminders'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                提醒{firedReminders.length > 0 ? ` (${firedReminders.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() =>
                  setFilterMode(filterMode === 'waiting' ? 'all' : 'waiting')
                }
                className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                  filterMode === 'waiting'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                等待与承诺 ({waitingCount})
              </button>
            </div>

            <select
              aria-label="按项目筛选"
              value={projectFilter}
              onChange={(e) => {
                setProjectFilter(e.target.value);
                setPinnedProject(null);
              }}
              className="workbench-select workbench-select-auto py-1"
            >
              <option value="ALL">全部项目</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {/* 2. Top Risk Warning Slot */}
      <TodayRiskBar
        firedReminders={firedReminders}
        milestoneWarnings={milestoneWarnings}
        onOpenFiredModal={() => setReminderModalDismissed(false)}
        onJumpToProject={(project) => {
          setActiveProject(project);
          setActiveTab('project');
        }}
      />

      {/* 2.5 Restrained Current Focus Anchor Bar (calm surface, mobile-friendly 2-row reflow) */}
      {topFocusAnchor && (
        <div className="workbench-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-[var(--accent)]/25 bg-[var(--bg-focus-tint)]/70 px-3.5 py-2.5 text-xs">
          <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] shrink-0 mt-0.5 sm:mt-0">
              <Crosshair className="h-3.5 w-3.5" />
              当前聚焦
            </span>
            <span className="text-[var(--border-strong)] hidden sm:inline">|</span>
            <div className="min-w-0 flex-1">
              <span className="font-medium text-[var(--text-primary)] sm:truncate sm:block">
                {topFocusAnchor.title}
              </span>
              {topFocusAnchor.resume.firstStepBack && (
                <span className="hidden md:block truncate text-[var(--text-secondary)] mt-0.5">
                  下一步：{topFocusAnchor.resume.firstStepBack}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-end gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => selectItem(topFocusAnchor.id)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              详情
            </button>
            <button
              type="button"
              onClick={() => toggleCompleteWorkItem(topFocusAnchor.id)}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-solid)] px-2.5 py-1 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              完成
            </button>
          </div>
        </div>
      )}

      {/* 3. Today Focus Section */}
      <section aria-label="今日重点" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
              今日重点
            </h2>
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              {focusItems.length}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setRecommendOpen((v) => !v)}
              className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:text-[var(--accent-hover)] whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              帮我排一下今天
            </button>

            <label className="inline-flex items-center gap-1.5 text-[var(--text-muted)] cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={focusOnly}
                onChange={(e) => setFocusOnly(e.target.checked)}
                className="rounded accent-[var(--accent)]"
              />
              <span>仅看重点</span>
            </label>
          </div>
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

        {/* Focus List */}
        <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
          {focusItems.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
              今日尚未锁定重点。可点击右上角「帮我排一下今天」，或在下方事项悬停点亮 ★。
            </div>
          ) : (
            focusItems.map((item) => renderRowWithInlineEdit(item, true, false))
          )}
        </div>
      </section>

      {/* 4. Actionable Now & Waiting/Commitments */}
      {!focusOnly && (
        <>
          <section aria-label="现在可做" className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
                  现在可做
                </h2>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  {actionableNow.length}
                </span>
                {hasFocusDeNoise && (
                  <span className="text-xs text-[var(--text-muted)]">
                    · 已自动降噪，悬停或选中恢复
                  </span>
                )}
              </div>
            </div>

            {actionableNow.length === 0 ? (
              <div className="workbench-card px-4 py-5 text-center text-xs text-[var(--text-muted)]">
                其余可立即推进的事项已清空。专注完成今日重点即可。
              </div>
            ) : (
              <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
                {actionableNow.map((item) =>
                  renderRowWithInlineEdit(item, false, hasFocusDeNoise)
                )}
              </div>
            )}
          </section>

          <section aria-label="等待与承诺" className="space-y-2">
            <button
              type="button"
              onClick={() => setWaitingCollapsed((v) => !v)}
              aria-expanded={!waitingCollapsed}
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {waitingCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>等待与承诺</span>
              <span className="font-normal font-mono-num text-[var(--text-muted)]">
                {waitingAndCommitments.length}
              </span>
            </button>

            {!waitingCollapsed && (
              <div className="workbench-card divide-y divide-[var(--border-hairline)] overflow-hidden">
                {waitingAndCommitments.length === 0 ? (
                  <div className="px-4 py-5 text-center text-xs text-[var(--text-muted)]">
                    当前无等待他人反馈或外部承诺项。
                  </div>
                ) : (
                  waitingAndCommitments.map((item) =>
                    renderRowWithInlineEdit(item, false, hasFocusDeNoise)
                  )
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
