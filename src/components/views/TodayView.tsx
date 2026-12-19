import { isWaitingForExternalFeedback } from '../../engines/projectSummary';
import { QuickReminderPopover } from '../reminders/QuickReminderPopover';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Bell,
  List,
  ArrowUp,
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
  const [browse, setBrowse] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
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
        data.customConfig,
      ),
    [data.projects, data.vmProjects, data.settings.milestoneWarnDays, data.customConfig],
  );

  const activeItems = useMemo(
    () =>
      data.workItems.filter((w) => !w.archived && w.status !== '已完成' && w.status !== '已关闭'),
    [data.workItems],
  );

  const doneTodayCount = useMemo(
    () =>
      data.workItems.filter(
        (w) =>
          !w.archived &&
          (w.status === '已完成' || w.status === '已关闭') &&
          w.doneDate === todayDate,
      ).length,
    [data.workItems, todayDate],
  );

  const nextReminder = useMemo(
    () =>
      activeItems
        .flatMap((item) =>
          item.reminders
            .filter((r) => r.status === 'scheduled')
            .map((r) => ({ item, time: r.triggerAt })),
        )
        .sort((a, b) => a.time.localeCompare(b.time))[0],
    [activeItems],
  );

  const planned = todayFocusIds.flatMap((id) => activeItems.filter((w) => w.id === id));
  const focusItems = planned.slice(0, 3);
  const heroFocusItem = focusItems[0];
  const secondaryFocusItems = focusItems.slice(1);
  const results = useMemo(() => {
    if (!browse) return [];
    const text = query.toLowerCase().trim();
    return activeItems
      .filter((w) => {
        if (projectFilter !== 'ALL' && w.project !== projectFilter) return false;
        if (
          ![
            w.title,
            w.project,
            w.id,
            w.waitingOn,
            w.resume.firstStepBack,
            w.commitment?.counterparty,
          ].some((v) => v?.toLowerCase().includes(text))
        )
          return false;
        const pending = w.commitment && !w.commitment.fulfilled;
        switch (filter) {
          case 'mine':
            return pending && w.commitment?.owner === 'mine';
          case 'waiting':
            return isWaitingForExternalFeedback(w);
          case 'undated':
            return !w.dueDate;
          case 'reminders':
            return w.reminders.some((r) => r.status === 'scheduled' || r.status === 'fired');
          default:
            return true;
        }
      })
      .map((item) => ({ item, score: scoreWorkItemForToday(item, data.workItems).score }))
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
  }, [browse, activeItems, query, projectFilter, filter, data.workItems]);
  const visibleOrderedIds = (browse ? results : focusItems).map((w) => w.id);

  const makeCurrent = (item: WorkItem) => {
    toggleFocusForDate(todayDate, item.id, 'current');
    setBrowse(false);
    setKbCursorId(item.id);
  };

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
      if (e.defaultPrevented || isEditableEventTarget(e.target)) return;
      if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return;
      if (e.key === 'Escape' && browse && !kbReminderId) {
        setBrowse(false);
        return;
      }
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

      const activeId = kbCursorId && visibleOrderedIds.includes(kbCursorId) ? kbCursorId : null;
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
    browse,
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

  const recommendations = useMemo(() => recommendTodayTop3(data.workItems), [data.workItems]);

  const handleAdoptTop3 = () => {
    const ids = recommendations.map((r) => r.item.id);
    setFocusIdsForDate(todayDate, ids);
    setRecommendOpen(false);
    showNotice('已采纳为今日 Top 3 重点');
  };

  const renderRow = (item: WorkItem, isFocus: boolean) => {
    const activeCursorId =
      kbCursorId && visibleOrderedIds.includes(kbCursorId) ? kbCursorId : visibleOrderedIds[0];
    const pColorKey = getProjectColorKey(item.project, data.projects);
    return (
      <div
        key={item.id}
        className="flex items-center gap-2 border-t border-[var(--border-hairline)]"
      >
        <div className="min-w-0 flex-1">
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
        </div>
        {heroFocusItem?.id !== item.id && (
          <button
            type="button"
            className="flex shrink-0 items-center gap-1 py-2 text-xs text-[var(--accent)]"
            aria-label={'设为当前重点 ' + item.title}
            onClick={() => makeCurrent(item)}
          >
            <ArrowUp size={15} />
            <span className="hidden sm:inline">设为当前</span>
          </button>
        )}
      </div>
    );
  };

  const heroUrgent = heroFocusItem?.reminders.some(
    (r) => r.status === 'fired' && r.level === 'urgent',
  );
  const heroSelected = Boolean(heroFocusItem && selectedItemId === heroFocusItem.id);
  const heroKbFocused = Boolean(heroFocusItem && kbCursorId === heroFocusItem.id);
  const heroDownstream = heroFocusItem
    ? countDownstreamDependents(heroFocusItem.id, data.workItems)
    : 0;

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-8 xl:px-12 pt-7 xl:pt-11 pb-32 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-semibold">{browse ? '全部事项' : '今天'}</h1>
          <span className="text-sm text-[var(--text-secondary)]">
            {todayDate.slice(5).replace('-', ' 月 ')} 日
            {doneTodayCount > 0 && ' · 已完成 ' + doneTodayCount}
          </span>
        </div>
        <button
          className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)]"
          onClick={() => {
            setBrowse(!browse);
            setKbReminderId(null);
            setKbCursorId(null);
          }}
        >
          <List size={17} />
          {browse ? '返回今天' : '全部事项'}
        </button>
      </header>
      <QuickCaptureBar
        projectFilter={browse ? projectFilter : 'ALL'}
        isEveningWindow={isEveningWindow}
      />
      {browse ? (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2 text-sm">
            <input
              className="workbench-input min-w-0 flex-1 basis-48"
              aria-label="搜索事项"
              placeholder="搜索标题、项目、联系人或下一步"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="按项目筛选"
              className="workbench-input !w-auto"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            >
              <option value="ALL">全部项目</option>
              {data.projects.map((p) => (
                <option key={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              aria-label="事项类别"
              className="workbench-input !w-auto"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">全部在办</option>
              <option value="mine">我承诺</option>
              <option value="waiting">等他人</option>
              <option value="undated">未排期</option>
              <option value="reminders">有提醒</option>
            </select>
          </div>
          <p className="text-xs text-[var(--text-muted)]">{results.length} 项 · 按优先级排序</p>
          <div>{results.map((item) => renderRow(item, todayFocusIds.includes(item.id)))}</div>
          {!results.length && <p>没有匹配的在办事项</p>}
        </section>
      ) : (
        <>
          {firedReminders.length > 0 && (
            <TodayRiskBar
              firedReminders={firedReminders}
              milestoneWarnings={milestoneWarnings}
              onOpenFiredModal={() => setReminderModalDismissed(false)}
              onJumpToProject={(project) => {
                setActiveProject(project);
                setActiveTab('project');
              }}
            />
          )}
          <section aria-label="今日重点" className="space-y-4">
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
                  <p className="text-xs text-[var(--text-muted)]">当前没有未完成的待排事项。</p>
                ) : (
                  <div className="space-y-2">
                    {recommendations.map((rec, idx) => (
                      <div
                        key={rec.item.id}
                        className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-surface)] px-3.5 py-2.5 border border-[var(--border-hairline)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                            <span className="font-mono-num text-[var(--accent)]">0{idx + 1}</span>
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
                subtext="可按节点风险推荐，也可以从全部事项中选择。"
                actionLabel="帮我排一下今天"
                onAction={() => setRecommendOpen(true)}
              />
            ) : (
              <div className="space-y-2.5">
                {/* Hero Focus Card for focusItems[0] */}
                {heroFocusItem && (
                  <div
                    className={`relative rounded-xl p-5 sm:p-8 transition-colors ${
                      heroSelected
                        ? 'bg-[var(--bg-active)] border-[var(--accent)]/45'
                        : heroKbFocused
                          ? heroUrgent
                            ? 'bg-[var(--bg-hover)] ring-1 ring-inset ring-[var(--accent)]/50'
                            : 'bg-[var(--bg-hover)] before:absolute before:left-0 before:inset-y-1 before:w-[2px] before:rounded before:bg-[var(--accent)]'
                          : 'bg-[var(--bg-focus-tint)]'
                    } ${
                      heroUrgent
                        ? 'before:absolute before:left-0 before:inset-y-0 before:w-[3px] before:bg-[var(--sem-red)]'
                        : ''
                    }`}
                  >
                    <div className="flex flex-col gap-5">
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
                        className="min-w-0 flex-1 text-left space-y-3"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--focus)]">
                            <Crosshair className="h-3.5 w-3.5" />
                            当前重点
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                            <ProjectMark
                              colorKey={getProjectColorKey(heroFocusItem.project, data.projects)}
                            />
                            <span>{heroFocusItem.project}</span>
                          </span>
                          {nextReminder?.item === heroFocusItem && (
                            <span className="inline-flex items-center gap-1">
                              <Bell size={14} />
                              {formatReminderClock(nextReminder.time)}
                            </span>
                          )}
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

                        <div className="text-xl sm:text-2xl font-semibold break-words leading-snug text-[var(--text-primary)]">
                          {heroFocusItem.title}
                        </div>

                        {heroFocusItem.resume.firstStepBack && (
                          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                            下一步：{heroFocusItem.resume.firstStepBack}
                          </p>
                        )}
                      </button>

                      <div className="flex items-center justify-start gap-2 shrink-0">
                        <div className="relative">
                          <button
                            aria-label="当前重点提醒"
                            onClick={() => setKbReminderId(kbReminderId ? null : heroFocusItem.id)}
                            className="p-2 text-[var(--text-secondary)]"
                          >
                            <Bell size={16} />
                          </button>
                          {kbReminderId === heroFocusItem.id && (
                            <QuickReminderPopover
                              itemId={heroFocusItem.id}
                              dueDate={heroFocusItem.dueDate}
                              onClose={() => setKbReminderId(null)}
                            />
                          )}
                        </div>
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

                {secondaryFocusItems.length > 0 && (
                  <div className="mt-7">
                    <h2 className="mb-3 text-base font-semibold">接下来</h2>
                    {secondaryFocusItems.map((item) => renderRow(item, true))}
                  </div>
                )}
              </div>
            )}
          </section>
          <footer className="border-t border-[var(--border-hairline)] pt-3 space-y-3 text-sm">
            {nextReminder && !focusItems.includes(nextReminder.item) && (
              <button
                className="flex items-center gap-2 text-left text-[var(--sem-amber-text)]"
                onClick={() => selectItem(nextReminder.item.id)}
              >
                <Bell size={15} /> {formatReminderClock(nextReminder.time)} ·{' '}
                {nextReminder.item.title}
              </button>
            )}
            {!firedReminders.length && (
              <TodayRiskBar
                firedReminders={[]}
                milestoneWarnings={milestoneWarnings}
                onOpenFiredModal={() => setReminderModalDismissed(false)}
                onJumpToProject={(project) => {
                  setActiveProject(project);
                  setActiveTab('project');
                }}
              />
            )}
            <div className="flex items-center gap-6 text-[var(--text-secondary)]">
              <button
                className="flex items-center gap-1"
                onClick={() => setRecommendOpen(!recommendOpen)}
              >
                <Sparkles size={15} />
                帮我排一下今天
              </button>
              <button className="flex items-center gap-1" onClick={openMindQuickMode}>
                <Compass size={15} />
                卡住了
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
