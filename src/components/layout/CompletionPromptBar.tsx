import { useOpenLibrary } from '../../navigation/LibraryNavigation';
import React from 'react';
import { BookMarked, CheckCircle2, Lightbulb, X } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';

export function CompletionPromptBar() {
  const openLibrary = useOpenLibrary();
  const {
    completionPrompt,
    dismissCompletionPrompt,
    upsertDecision,
    startExperienceFromWorkItem,
    showNotice,
  } = useWorkspace();

  if (!completionPrompt) return null;
  const { item } = completionPrompt;

  const handleToEdr = () => {
    const decision = upsertDecision({
      title: `${item.title} — 工程结论`,
      project: item.project,
      domain: item.category,
      finalDecision:
        item.closeConclusion ||
        item.correctiveAction ||
        item.deliverable ||
        item.resume.stoppedAt ||
        item.title,
      alternativesRejected: item.resume.ruledOut || '（可补充已排除方案与舍弃原因）',
      rationaleAndApprovers:
        item.verificationEvidence || '（可补充验证数据、波形与评审确认人）',
      sourceItemId: item.id,
      attachments: item.attachments,
    });
    dismissCompletionPrompt();
    openLibrary({ kind: 'decision', id: decision.id });
    showNotice('已一键生成工程决策记录（EDR），可继续完善细节');
  };

  const handleToExperience = () => {
    dismissCompletionPrompt();
    startExperienceFromWorkItem(item);
    showNotice('已预填四步法经验复盘表单，请核对并保存');
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--sem-green-soft)] px-5 py-2 text-xs text-[var(--text-primary)]">
      <span className="inline-flex items-center gap-1.5">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--sem-green)]" />
        <span>
          <span className="font-semibold text-[var(--sem-green-text)]">已完成</span>
          「<strong className="font-medium">{item.title}</strong>」— 趁热沉淀一条可复用记录？
        </span>
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleToEdr}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
        >
          <BookMarked className="h-3.5 w-3.5 text-[var(--accent)]" />
          顺手记一条工程决策
        </button>
        <button
          type="button"
          onClick={handleToExperience}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
        >
          <Lightbulb className="h-3.5 w-3.5 text-[var(--sem-amber)]" />
          沉淀为工程经验
        </button>
        <button
          type="button"
          onClick={dismissCompletionPrompt}
          aria-label="忽略沉淀提示"
          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
