import { ProjectHealth } from './ProjectHealth';
import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  getExternalFollowUp,
  isWaitingForExternalFeedback,
  type ProjectOnePagerSummary,
} from '../../engines/projectSummary';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { EngineeringDecision, WorkItem } from '../../types/schema';

interface ProjectOverviewProps {
  summary: ProjectOnePagerSummary;
  activeItems: WorkItem[];
  today: string;
  visible: boolean;
  onOpenMilestone: (stageId?: string) => void;
  onSetMilestone: () => void;
  getSourceAction: (item: WorkItem) => { label: string; open: () => void } | undefined;
}

const linkClass = 'font-medium text-[var(--accent)] hover:underline';
const mutedClass = 'text-sm text-[var(--text-secondary)]';
const primaryClass =
  'inline-flex items-center gap-2 rounded-md bg-[var(--accent-solid)] px-4 py-2 text-sm font-medium text-[var(--on-accent)] hover:brightness-95';

function FollowUpDetails({ item, today }: { item: WorkItem; today: string }) {
  const { data } = useWorkspace();
  const followUp = getExternalFollowUp(item);
  const contact = data.contacts.find((candidate) => candidate.id === item.waitingContactId);
  const counterparty = followUp.counterparty || contact?.primaryPerson || contact?.department || '待补充';
  return (
    <>
      <p className={mutedClass}>
        等待 {counterparty}
        {followUp.requested !== item.title && ` · ${followUp.requested}`}
      </p>
      <p
        className={
          followUp.followUpDate && followUp.followUpDate <= today
            ? 'text-[var(--sem-amber-text)]'
            : mutedClass
        }
      >
        {followUp.followUpDate === today ? '今天跟进' : `跟进日 · ${followUp.followUpDate || '待设置'}`}
        {followUp.promisedDate && ` · 对方承诺 ${followUp.promisedDate}`}
      </p>
    </>
  );
}

function DecisionDetails({
  decision,
  onOpenWorkItem,
}: {
  decision: EngineeringDecision;
  onOpenWorkItem: (id: string) => void;
}) {
  const { data, setPreviewAttachment } = useWorkspace();
  const source = data.workItems.find(
    (item) => item.id === decision.sourceItemId && item.project === decision.project,
  );

  return (
    <details className="mt-3">
      <summary className={`cursor-pointer text-sm ${linkClass}`}>查看验证依据</summary>
      <div className={`mt-2 space-y-2 whitespace-pre-wrap ${mutedClass}`}>
        {decision.rationaleAndApprovers && <p>{decision.rationaleAndApprovers}</p>}
        {source?.verificationEvidence && <p>{source.verificationEvidence}</p>}
        {!decision.rationaleAndApprovers && !source?.verificationEvidence && <p>暂无验证依据。</p>}
        {decision.alternativesRejected && <p>排除方案 · {decision.alternativesRejected}</p>}
        {source && (
          <button type="button" className={linkClass} onClick={() => onOpenWorkItem(source.id)}>
            打开来源任务
          </button>
        )}
        {decision.attachments.map((attachment) => (
          <button
            key={attachment.id}
            type="button"
            className={`block ${linkClass}`}
            onClick={() => setPreviewAttachment(attachment)}
          >
            {attachment.name}
          </button>
        ))}
      </div>
    </details>
  );
}

export function ProjectOverview({
  summary,
  activeItems,
  today,
  visible,
  onOpenMilestone,
  onSetMilestone,
  getSourceAction,
}: ProjectOverviewProps) {
  const { selectedItemId, selectItem, updateProject, showNotice } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');
  const [priorityDraft, setPriorityDraft] = useState('');
  const root = useRef<HTMLElement>(null);
  const returnPosition = useRef<{ top: number; control: HTMLElement | null }>(null);
  const {
    project,
    effectiveGoal,
    manualGoal,
    manualPriority,
    nextMilestone,
    pastMilestones,
    topPriorityItem,
    highRiskItems,
    waitingItems,
    recentDecisions,
    urgentNextStep,
  } = summary;
  const [latestDecision, ...olderDecisions] = recentDecisions;
  const sourceAction = topPriorityItem && getSourceAction(topPriorityItem);

  useLayoutEffect(() => {
    const position = returnPosition.current;
    if (!visible || selectedItemId || !position) return;
    const viewport = root.current?.closest('main');
    if (viewport) viewport.scrollTop = position.top;
    position.control?.focus({ preventScroll: true });
    returnPosition.current = null;
  }, [visible, selectedItemId]);

  function openAndReturn(open: () => void) {
    const viewport = root.current?.closest('main');
    if (viewport && !returnPosition.current) {
      returnPosition.current = {
        top: viewport.scrollTop,
        control: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      };
    }
    open();
  }

  function openWorkItem(id: string) {
    openAndReturn(() => selectItem(id));
  }

  function saveSummary(goal: string, priority: string) {
    updateProject(project.name, {
      manualGoalOverride: goal.trim() || undefined,
      manualTopPriorityOverride: priority.trim() || undefined,
    });
    setEditing(false);
    showNotice(goal.trim() || priority.trim() ? '已更新手工摘要' : '已恢复自动摘要');
  }

  return (
    <section
      ref={root}
      hidden={!visible}
      aria-label="项目一页纸"
      className="space-y-5 [overflow-wrap:anywhere]"
    >
      <ProjectHealth items={activeItems} today={today} onSelect={openWorkItem} />
      <div className="border-y border-[var(--border-hairline)] py-5">
        <div className="flex flex-wrap items-baseline gap-3 text-sm">
          {nextMilestone ? (
            <>
              <p className="font-semibold text-[var(--text-primary)]">
                {nextMilestone.daysLeft === 0
                  ? `今天是「${nextMilestone.milestone.name}」节点`
                  : `距${nextMilestone.milestone.name}还有 ${nextMilestone.daysLeft} 天`}
              </p>
              <button
                type="button"
                className={linkClass}
                onClick={() => openAndReturn(() => onOpenMilestone(nextMilestone.milestone.vmodelStageId))}
              >
                <time dateTime={nextMilestone.milestone.date}>{nextMilestone.milestone.date}</time> · 查看节点
              </button>
            </>
          ) : (
            <>
              <p className="font-semibold text-[var(--text-primary)]">暂无即将到来的节点</p>
              <button type="button" className={linkClass} onClick={() => openAndReturn(onSetMilestone)}>
                设置节点
              </button>
            </>
          )}
        </div>
        <p className="mt-4 text-xs font-medium text-[var(--accent)]">
          当前优先工作{topPriorityItem && ` · ${topPriorityItem.priority} · ${topPriorityItem.status}`}
          {topPriorityItem?.dueDate && ` · ${topPriorityItem.dueDate} 截止`}
        </p>
        <h2 className="mt-1 text-xl sm:text-2xl font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">
          {manualPriority || topPriorityItem?.title || '当前无进行中重点事项'}
        </h2>
        {manualPriority && <p className={`mt-2 ${mutedClass}`}>来源 · 手工摘要</p>}
        {topPriorityItem && urgentNextStep && (
          <p className={`mt-2 whitespace-pre-wrap ${mutedClass}`}>下一步 · {urgentNextStep}</p>
        )}
        {topPriorityItem?.deliverable?.trim() && (
          <p className={`mt-1 whitespace-pre-wrap ${mutedClass}`}>交付物 · {topPriorityItem.deliverable}</p>
        )}
        {topPriorityItem && isWaitingForExternalFeedback(topPriorityItem) && (
          <div className="mt-2 space-y-1 text-sm">
            <FollowUpDetails item={topPriorityItem} today={today} />
          </div>
        )}
        {topPriorityItem && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={primaryClass}
              onClick={() =>
                openAndReturn(
                  urgentNextStep && sourceAction ? sourceAction.open : () => selectItem(topPriorityItem.id),
                )
              }
            >
              {urgentNextStep ? sourceAction?.label || '打开任务' : '补充下一步'}
              <ArrowRight aria-hidden="true" size={16} />
            </button>
            {sourceAction && (
              <button
                type="button"
                className={`text-sm ${linkClass}`}
                onClick={() =>
                  openAndReturn(urgentNextStep ? () => selectItem(topPriorityItem.id) : sourceAction.open)
                }
              >
                {urgentNextStep ? '打开任务' : sourceAction.label}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="overview-columns">
      <section>
        <h3 className="mb-2 font-semibold">风险与待反馈</h3>
        {!highRiskItems.length && !waitingItems.length && (
          <p className={mutedClass}>暂无其他风险或待反馈事项。</p>
        )}
        <div className="divide-y divide-[var(--border-hairline)]">
          {[...highRiskItems, ...waitingItems].map((item) => {
            const followUp = getExternalFollowUp(item);
            const waiting = waitingItems.includes(item);
            const date = waiting ? followUp.followUpDate : item.dueDate;
            const risk = item.risk === 'Critical' ? '严重风险' : item.risk === 'High' ? '高风险' : '';
            return (
              <div key={item.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-sm">
                <span className="text-[var(--sem-amber-text)]">
                  {item.isMilestoneBlocker ? '影响节点' : risk || (waiting ? '待反馈' : item.priority)}
                </span>
                <button
                  type="button"
                  className="text-left hover:underline"
                  onClick={() => openWorkItem(item.id)}
                >
                  {item.title}
                </button>
                <span className={mutedClass}>
                  {item.status}
                  {waiting && followUp.counterparty && ` · ${followUp.counterparty}`}
                  {date && ` · ${date} ${waiting ? '跟进' : '截止'}`}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="border-t border-[var(--border-hairline)] pt-4">
        <h3 className="mb-2 font-semibold text-[var(--text-primary)]">最近决策</h3>
        {latestDecision ? (
          <>
            <p className={`whitespace-pre-wrap ${mutedClass}`}>
              {latestDecision.finalDecision || latestDecision.title}
            </p>
            <DecisionDetails decision={latestDecision} onOpenWorkItem={openWorkItem} />
          </>
        ) : (
          <p className={mutedClass}>暂无工程决策记录。</p>
        )}
        {olderDecisions.length > 0 && (
          <details className="mt-4 border-t border-[var(--border-hairline)] pt-3 text-sm">
            <summary className={`cursor-pointer ${linkClass}`}>其他决策（{olderDecisions.length}）</summary>
            {olderDecisions.map((decision) => (
              <div key={decision.id} className="mt-3 border-t border-[var(--border-hairline)] pt-3">
                <h4 className="font-medium text-[var(--text-primary)]">{decision.title}</h4>
                <p className={`mt-1 whitespace-pre-wrap ${mutedClass}`}>{decision.finalDecision}</p>
                <DecisionDetails decision={decision} onOpenWorkItem={openWorkItem} />
              </div>
            ))}
          </details>
        )}
      </section>

      </div>

      {pastMilestones.length > 0 && (
        <details className="border-t border-[var(--border-hairline)] pt-4 text-sm">
          <summary className="cursor-pointer font-medium text-[var(--text-primary)]">
            日期已过的节点（{pastMilestones.length}）
          </summary>
          {pastMilestones.map(({ milestone }) => (
            <div key={milestone.id} className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <button
                type="button"
                className={`text-left ${linkClass}`}
                onClick={() => openAndReturn(() => onOpenMilestone(milestone.vmodelStageId))}
              >
                {milestone.name}
              </button>
              <span className={mutedClass}>{milestone.date} · 日期已过，待确认</span>
            </div>
          ))}
        </details>
      )}

      <div className="border-t border-[var(--border-hairline)] pt-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className={mutedClass}>
            <span className="font-medium text-[var(--text-primary)]">阶段目标</span>
            {' · '}
            {effectiveGoal}
            {manualGoal && <span>（手工摘要）</span>}
          </p>
          <div className="flex items-center gap-3 text-sm">
            {!editing && (
              <button
                type="button"
                className={linkClass}
                onClick={() => {
                  setGoalDraft(manualGoal);
                  setPriorityDraft(manualPriority);
                  setEditing(true);
                }}
              >
                编辑手工摘要
              </button>
            )}
            {(manualGoal || manualPriority) && (
              <button type="button" className={linkClass} onClick={() => saveSummary('', '')}>
                恢复自动摘要
              </button>
            )}
          </div>
        </div>
        {editing && (
          <form
            className="mt-3 space-y-3 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              saveSummary(goalDraft, priorityDraft);
            }}
          >
            <label className="block">
              手工阶段目标
              <input
                className="workbench-input mt-1"
                value={goalDraft}
                placeholder={project.goal || '留空采用项目阶段目标'}
                onChange={(event) => setGoalDraft(event.target.value)}
              />
            </label>
            <label className="block">
              手工重点摘要
              <input
                className="workbench-input mt-1"
                value={priorityDraft}
                placeholder="留空采用自动摘要"
                onChange={(event) => setPriorityDraft(event.target.value)}
              />
            </label>
            <div className="flex items-center gap-3">
              <button type="submit" className={primaryClass}>
                保存摘要
              </button>
              <button type="button" className={linkClass} onClick={() => setEditing(false)}>
                取消
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
