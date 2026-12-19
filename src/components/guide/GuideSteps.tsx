import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { GuideRun, SceneGuide } from '../../types/schema';
import { getGuideStepDetails } from './stepDetails';

interface GuideStepsProps {
  guide: SceneGuide;
  run?: GuideRun;
  onBrowseStep: (index: number) => void;
  onCheckStep: (id: string, checked: boolean) => void;
  onOpenContacts: (role: string) => void;
}

const heading = 'text-sm font-semibold text-[var(--text-primary)]';
const moveButton = 'inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-control)] px-3 py-1.5 text-sm hover:bg-[var(--bg-hover)]';

export function GuideSteps({ guide, run, onBrowseStep, onCheckStep, onOpenContacts }: GuideStepsProps) {
  const { steps, generalRisks } = getGuideStepDetails(guide);
  const activeIndex = run ? Math.max(0, Math.min(run.activeIndex, run.steps.length - 1)) : 0;
  const activeStep = run?.steps[activeIndex];
  const activeDetail = activeStep?.text === guide.steps[activeIndex] ? steps[activeIndex] : undefined;
  const risks = run ? generalRisks : guide.commonPitfalls;

  return (
    <div className="max-w-[48rem] space-y-5 text-[15px] leading-relaxed text-[var(--text-secondary)]">
      {!run && guide.purpose && (
        <section>
          <h3 className={heading}>目的</h3>
          <p className="whitespace-pre-line">{guide.purpose}</p>
        </section>
      )}

      {run && activeStep ? (
        <div className="grid gap-4 @min-[38rem]:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
          <nav aria-label="执行步骤目录" className="space-y-1">
            {run.steps.map((entry, index) => (
              <button
                key={entry.id}
                type="button"
                aria-current={index === activeIndex ? 'step' : undefined}
                aria-label={`第 ${index + 1} 步，${entry.done ? '已完成' : '待完成'}：${steps[index]?.title ?? entry.text}`}
                onClick={() => onBrowseStep(index)}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${index === activeIndex ? 'bg-[var(--bg-active)] font-semibold text-[var(--accent)]' : 'hover:bg-[var(--bg-hover)]'}`}
              >
                <span className="w-5 shrink-0 text-center font-mono-num">
                  {entry.done ? <Check className="mx-auto h-4 w-4 text-[var(--sem-green-text)]" /> : index + 1}
                </span>
                <span className="truncate">{steps[index]?.title ?? entry.text}</span>
              </button>
            ))}
          </nav>
          <section className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] p-4">
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)]">第 {activeIndex + 1} 步，共 {run.steps.length} 步</p>
              <h3 className="text-lg font-semibold text-[var(--text-primary)]">{activeDetail?.title ?? '当前步骤'}</h3>
            </div>
            {activeDetail && (
              <div>
                <h4 className={heading}>所需输入</h4>
                <p>{activeDetail.input}</p>
              </div>
            )}
            <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-[var(--bg-subtle)] p-3 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={activeStep.done}
                onChange={(event) => onCheckStep(activeStep.id, event.currentTarget.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-solid)]"
              />
              <span>{activeStep.text}</span>
            </label>
            {activeDetail && (
              <div className="rounded-lg bg-[var(--bg-active)] px-3 py-2">
                <h4 className={heading}>应留存</h4>
                <p>{activeDetail.evidence}</p>
              </div>
            )}
            {Boolean(activeDetail?.risks.length) && (
              <div>
                <h4 className="text-sm font-semibold text-[var(--sem-amber-text)]">本步注意事项</h4>
                <ul className="list-disc pl-5">
                  {activeDetail?.risks.map((risk, index) => <li key={index}>{risk}</li>)}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap justify-between gap-2">
              {activeIndex > 0 && (
                <button type="button" className={moveButton} onClick={() => onBrowseStep(activeIndex - 1)}>
                  <ArrowLeft className="h-4 w-4" />
                  上一步
                </button>
              )}
              {activeIndex < run.steps.length - 1 && (
                <button type="button" className={`ml-auto ${moveButton}`} onClick={() => onBrowseStep(activeIndex + 1)}>
                  下一步
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </section>
        </div>
      ) : !run && guide.steps.length > 0 && (
        <section>
          <h3 className={heading}>关键执行步骤</h3>
          <ol className="mt-1 list-decimal space-y-1.5 pl-6">
            {guide.steps.map((text, index) => <li key={index}>{text}</li>)}
          </ol>
        </section>
      )}

      {!run && (
        <section className="rounded-lg bg-[var(--bg-active)] px-3 py-2">
          <h3 className={heading}>交付标准</h3>
          <p className="whitespace-pre-line">{guide.outputsExpected || '按项目检查表关闭'}</p>
        </section>
      )}

      {run ? (
        <details className="rounded-lg border border-[var(--border-hairline)] px-3 py-2">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--text-primary)]">流程目的、输入与交付标准</summary>
          <div className="mt-2 space-y-2">
            {guide.purpose && <p className="whitespace-pre-line">{guide.purpose}</p>}
            {guide.inputsNeeded && <p className="whitespace-pre-line">必备输入 · {guide.inputsNeeded}</p>}
            <p className="whitespace-pre-line">交付标准 · {guide.outputsExpected || '按项目检查表关闭'}</p>
          </div>
        </details>
      ) : guide.inputsNeeded && (
        <section>
          <h3 className={heading}>必备输入</h3>
          <p className="whitespace-pre-line">{guide.inputsNeeded}</p>
        </section>
      )}

      <section>
        <h3 className={heading}>协同角色</h3>
        {guide.whoToInvolve.length ? (
          <div className="mt-1 flex flex-wrap gap-2">
            {guide.whoToInvolve.map((role, index) => (
              <button
                key={index}
                type="button"
                title="在协作地图查找"
                className="rounded-lg border border-[var(--border-control)] px-2 py-0.5 text-sm text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                onClick={() => onOpenContacts(role)}
              >
                {role}
              </button>
            ))}
          </div>
        ) : <p>HW 独立完成</p>}
      </section>

      {risks.length > 0 && (
        <section className="rounded-lg bg-[var(--sem-amber-soft)] px-3 py-2">
          <h3 className="text-sm font-semibold text-[var(--sem-amber-text)]">{run ? '通用注意事项' : '注意事项'}</h3>
          <ul className="list-disc space-y-1 pl-5">
            {risks.map((risk, index) => <li key={index}>{risk}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
