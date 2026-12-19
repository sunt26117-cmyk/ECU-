import { useOpenLibrary } from '../../navigation/LibraryNavigation';
import { methodScenes } from '../knowledge/methodScenes';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  HW_GROUP_LABELS,
  isPersonalRecommendation,
  isRetiredRecommendation,
  PRINCIPLE_SECTIONS,
  TRAINING_GROUP_LABELS,
} from '../../data/principlesSeed';
import { useWorkspace } from '../../store/useWorkspaceStore';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';
import { LibraryHeader } from '../layout/LibraryHeader';

type MindMode = 'calm' | 'quick' | 'deep';
type DeepTool = 'wizard7' | 'decision' | 'comm';

const methodActionClass = 'inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] px-2.5 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]';

const WIZARD_7_QUESTIONS = [
  { key: 'problem', label: '1/7 · 现在真正需要解决的核心问题是什么？', placeholder: '用一句事实描述，去掉情绪和猜测…' },
  { key: 'goal', label: '2/7 · 这件事你最终想要得到什么结果？', placeholder: '明确可验收的目标状态…' },
  { key: 'fact', label: '3/7 · 目前已经亲自验证的事实是什么？哪些只是推测？', placeholder: '区分已验证事实 vs 未验证猜测…' },
  { key: 'blocker', label: '4/7 · 当前阻碍推进的关键瓶颈是什么？', placeholder: '缺数据？缺样机？缺人决策？' },
  { key: 'control', label: '5/7 · 哪些是我现在自己就能动手推进的？', placeholder: '回到控制圈内…' },
  { key: 'waiting', label: '6/7 · 需要谁协助？（留空表示无需他人）', placeholder: '如：EMC 工程师 / 软件负责人' },
  { key: 'firstStep', label: '7/7 · 现在就可以立刻做的第一步行动是什么？', placeholder: '具体到 15 分钟内可启动的动作…' },
] as const;

const PREMORTEM_PRESETS = [
  '样机版本错误或改件未同步到位',
  '测试软件未冻结或监测日志不完整',
  '实验室机时 / 特殊夹具未提前预约',
  '客户测试标准或判定边界理解有偏差',
  '无黄金基准板或备用样机（烧板即停工）',
  '器件容差 / -40℃ 与 85℃ 边界条件未核算',
];

export function MindActionView() {
  const openLibrary = useOpenLibrary();
  const {
    data,
    togglePrincipleFavorite,
    addCustomPrinciple,
    deletePrinciple,
    createWorkItem,
    upsertDecision,
    selectItem,
    setActiveTab,
    mindModeRequest,
    clearMindModeRequest,
    showNotice,
  } = useWorkspace();

  const [mode, setMode] = useState<MindMode>(() => mindModeRequest?.mode ?? 'calm');
  const [activeSectionId, setActiveSectionId] = useState<string>('urgent_request');
  const [methodSearch, setMethodSearch] = useState('');
  const [commitmentOpen, setCommitmentOpen] = useState(false);
  const [commitmentParty, setCommitmentParty] = useState('');
  const [commitmentDate, setCommitmentDate] = useState('');

  useEffect(() => {
    if (!mindModeRequest) return;
    setMode(mindModeRequest.mode);
    clearMindModeRequest();
  }, [mindModeRequest, clearMindModeRequest]);

  // Custom principle add
  const [newPrTitle, setNewPrTitle] = useState('');
  const [newPrContent, setNewPrContent] = useState('');

  // Mode 2: 30s Quick Clarify
  const [qBother, setQBother] = useState('');
  const [qOutcome, setQOutcome] = useState('');
  const [qFirstStep, setQFirstStep] = useState('');

  // Mode 3: Deep Thinking
  const [deepTool, setDeepTool] = useState<DeepTool>('wizard7');
  const [wizStep, setWizStep] = useState(0);
  const [wizAnswers, setWizAnswers] = useState<Record<string, string>>({});

  // Decision Bench
  const [decTopic, setDecTopic] = useState('');
  const [decReversibility, setDecReversibility] = useState<'reversible' | 'costly' | 'safety'>('reversible');
  const [decFirstPrinciple, setDecFirstPrinciple] = useState('');
  const [decPremortem, setDecPremortem] = useState<Record<string, boolean>>({});
  const [decConclusion, setDecConclusion] = useState('');

  // Communication 5-step Builder
  const [commFact, setCommFact] = useState('');
  const [commImpact, setCommImpact] = useState('');
  const [commAsk, setCommAsk] = useState('');
  const [commTime, setCommTime] = useState('');
  const [commConfirm, setCommConfirm] = useState('麻烦今天确认一下是否可行？');
  const [copiedComm, setCopiedComm] = useState(false);

  const scenes = methodScenes(data.commTemplates);
  const sectionCatalog = [...scenes, ...PRINCIPLE_SECTIONS];
  const methodQuery = methodSearch.trim().toLowerCase();
  const matchesMethod = (...fields: Array<string | undefined>) =>
    !methodQuery || fields.some((field) => field?.toLowerCase().includes(methodQuery));
  const principlesFor = (sectionId: string) => {
    const section = PRINCIPLE_SECTIONS.find((item) => item.id === sectionId);
    return data.principles.filter((principle) => {
      if (isPersonalRecommendation(principle)) return sectionId === 'custom';
      return !isRetiredRecommendation(principle) && section?.groups.includes(principle.group);
    });
  };
  const matchingSections = sectionCatalog.filter((section) =>
    matchesMethod(section.label) ||
    ('script' in section && matchesMethod(section.subtitle, section.script, section.scope)) ||
    principlesFor(section.id).some((principle) => matchesMethod(principle.title, principle.content)) ||
    (section.id === 'communication' &&
      data.commTemplates.some((template) => matchesMethod(template.scene, template.template)))
  );
  const selectedSection = matchingSections.find((section) => section.id === activeSectionId) ?? matchingSections[0];
  const scene = scenes.find(item => item.id === selectedSection?.id);
  const currentSection = PRINCIPLE_SECTIONS.find((section) => section.id === selectedSection?.id);
  const sectionPrinciples = currentSection
    ? principlesFor(currentSection.id).filter((principle) => matchesMethod(currentSection.label, principle.title, principle.content))
    : [];

  const commAffirmations = useMemo(
    () => data.principles.filter((p) => p.group === 'communication_affirm'),
    [data.principles]
  );

  const assembledComm = useMemo(() => {
    return [commFact, commImpact, commAsk, commTime, commConfirm]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' ');
  }, [commFact, commImpact, commAsk, commTime, commConfirm]);

  const handleQuickToAction = (e: React.FormEvent) => {
    e.preventDefault();
    const title = qBother.trim() || qFirstStep.trim();
    if (!title) return;
    const item = createWorkItem({
      kind: 'task',
      title,
      project: data.settings.activeProject || data.projects[0]?.name || 'E68',
      deliverable: qOutcome.trim() || undefined,
      resume: {
        stoppedAt: qBother.trim() ? `困扰点：${qBother.trim()}` : '',
        ruledOut: '',
        firstStepBack: qFirstStep.trim() || title,
      },
    });
    setQBother('');
    setQOutcome('');
    setQFirstStep('');
    setActiveTab('today');
    selectItem(item.id);
    showNotice('已转为下一步行动并写入思路恢复卡');
  };

  const handleWizardFinish = () => {
    const title = (wizAnswers.problem || wizAnswers.firstStep || '思考梳理待办').trim();
    const waiting = wizAnswers.waiting?.trim();
    const item = createWorkItem({
      kind: 'task',
      title,
      project: data.settings.activeProject || data.projects[0]?.name || 'E68',
      status: waiting ? '等待外部' : '进行中',
      waitingOn: waiting || undefined,
      deliverable: wizAnswers.goal?.trim() || undefined,
      description: [
        wizAnswers.fact ? `事实与推测：${wizAnswers.fact}` : '',
        wizAnswers.blocker ? `关键瓶颈：${wizAnswers.blocker}` : '',
        wizAnswers.control ? `控制圈内：${wizAnswers.control}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      resume: {
        stoppedAt: wizAnswers.blocker?.trim() || wizAnswers.fact?.trim() || '',
        ruledOut: '',
        firstStepBack: wizAnswers.firstStep?.trim() || title,
      },
    });
    setWizAnswers({});
    setWizStep(0);
    setActiveTab('today');
    selectItem(item.id);
    showNotice('已根据 7 问梳理生成工作项并自动填充思路恢复卡');
  };

  const handleDecisionToEdr = () => {
    if (!decTopic.trim() && !decConclusion.trim()) return;
    const checkedRisks = Object.entries(decPremortem)
      .filter(([, v]) => v)
      .map(([k]) => k);
    const decision = upsertDecision({
      title: decTopic.trim() || '决策工作台结论',
      project: data.settings.activeProject || data.projects[0]?.name || 'E68',
      domain: '需求/评审',
      finalDecision: decConclusion.trim() || decTopic.trim(),
      alternativesRejected:
        decReversibility === 'reversible'
          ? '可逆低风险决策：优先最小验证快速推进'
          : decReversibility === 'costly'
          ? '高撤销成本决策：需评审后执行'
          : '安全/法规/量产级不可逆决策：严格走正式流程',
      rationaleAndApprovers: [
        decFirstPrinciple ? `第一性原理依据：${decFirstPrinciple}` : '',
        checkedRisks.length > 0 ? `事前验尸已排查：${checkedRisks.join('；')}` : '',
      ]
        .filter(Boolean)
        .join(' ｜ '),
      attachments: [],
    });
    setDecTopic('');
    setDecFirstPrinciple('');
    setDecConclusion('');
    setDecPremortem({});
    openLibrary({ kind: 'decision', id: decision.id });
    showNotice('已将决策工作台结论保存为工程决策记录（EDR）');
  };

  const handleCopyText = async (text: string) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedComm(true);
      showNotice('已复制话术到剪贴板');
      setTimeout(() => setCopiedComm(false), 1800);
    } catch {
      showNotice('无法访问剪贴板，请手动复制', 'warning');
    }
  };

  const saveSceneAction = (asCommitment = false) => {
    if (!scene) return;
    if (asCommitment && (!commitmentParty.trim() || !commitmentDate)) return;
    const task = createWorkItem({
      kind: 'task',
      title: scene.label,
      project: data.settings.activeProject || data.projects[0]?.name || 'E68',
      description: scene.script,
      deliverable: scene.subtitle,
      dueDate: asCommitment ? commitmentDate : undefined,
      commitment: asCommitment ? {
        owner: 'mine',
        counterparty: commitmentParty.trim(),
        promisedDate: commitmentDate,
        summary: scene.subtitle,
      } : undefined,
      resume: { stoppedAt: '', ruledOut: '', firstStepBack: scene.subtitle },
    });
    setCommitmentOpen(false);
    setCommitmentParty('');
    setCommitmentDate('');
    setActiveTab('today');
    selectItem(task.id);
    showNotice(asCommitment ? '已记录承诺' : '已转为任务');
  };

  const handleAddPrinciple = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrContent.trim()) return;
    addCustomPrinciple(newPrTitle, newPrContent, true);
    setNewPrTitle('');
    setNewPrContent('');
    showNotice('已加入我的自定义准则');
  };

  return (
    <div className="mx-auto w-full max-w-[1480px] px-4 sm:px-7 xl:px-10 py-5 pb-24 md:pb-14 space-y-5">
      <LibraryHeader />

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="思考与行动模式"
          className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1"
        >
          {(
            [
              { id: 'calm', label: '工作方法' },
              { id: 'quick', label: '快速理清' },
              { id: 'deep', label: '深入思考' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              role="tab"
              type="button"
              aria-selected={mode === m.id}
              onClick={() => setMode(m.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === m.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        {mode === 'calm' && (
          <input type="search" value={methodSearch} onChange={(event) => setMethodSearch(event.target.value)}
            aria-label="搜索工作方法" placeholder="搜索场景、话术或准则" className="workbench-input !w-56" />
        )}
      </div>

      {/* MODE 1: Calm Reading (10s pure reading, full verbatim principles) */}
      {mode === 'calm' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Left Minimal Directory */}
          <nav
            aria-label="工作准则目录"
            className="md:col-span-3 workbench-card max-h-56 overflow-y-auto p-1.5 md:max-h-[65vh]"
          >
            {matchingSections.filter(section => 'script' in section).map(section => (
              <button type="button" key={section.id} aria-current={section.id === selectedSection?.id}
                onClick={() => { setActiveSectionId(section.id); setCommitmentOpen(false); }}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--bg-hover)] aria-current:bg-[var(--bg-active)] aria-current:text-[var(--accent)]">
                {section.label}
              </button>
            ))}
            <details key={methodQuery} open={Boolean(methodQuery || currentSection)}
              className="border-t border-[var(--border-hairline)] text-sm">
              <summary className="cursor-pointer px-3 py-2 font-medium">准则、训练与摘录</summary>
            {matchingSections.filter(section => !("script" in section)).map((sec) => {
              const active = sec.id === selectedSection?.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSectionId(sec.id)}
                  aria-current={active}
                  className={`block w-full rounded-lg px-3 py-2 text-left text-[13px] transition-colors ${
                    active
                      ? 'bg-[var(--bg-active)] text-[var(--accent)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="block">{sec.label}</span>
                </button>
              );
            })}
            </details>
          </nav>

          {/* Right High-Whitespace Reading Canvas */}
          {!selectedSection ? (
            <p className="md:col-span-9 workbench-card px-6 py-7 text-sm text-[var(--text-muted)]">暂无匹配的工作方法。</p>
          ) : scene ? (
            <article className="md:col-span-9 workbench-card space-y-5 p-5 sm:p-7">
              <header>
                <p className="text-xs text-[var(--text-muted)]">协作场景</p>
                <h2 className="mt-1 text-lg font-semibold text-[var(--text-primary)]">{scene.label}</h2>
              </header>
              <p className="rounded-lg bg-[var(--accent-soft)] p-4 text-base font-semibold text-[var(--text-primary)]">{scene.subtitle}</p>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">沟通话术</h3>
                <blockquote className="text-sm leading-relaxed text-[var(--text-secondary)]">{scene.script}</blockquote>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button type="button" onClick={() => handleCopyText(scene.script)} className={methodActionClass}>
                    <Copy className="h-3.5 w-3.5" /> {copiedComm ? '已复制' : '复制话术'}
                  </button>
                  <button type="button" onClick={() => saveSceneAction()} className={methodActionClass}>转为任务</button>
                  <button type="button" onClick={() => setCommitmentOpen((open) => !open)} aria-expanded={commitmentOpen} className={methodActionClass}>记录承诺</button>
                </div>
              </div>
              {commitmentOpen && (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  saveSceneAction(true);
                }} className="flex flex-wrap items-end gap-3 rounded-lg border border-[var(--border-hairline)] p-3 text-xs">
                  <label className="space-y-1">确认人
                    <input required value={commitmentParty} onChange={(event) => setCommitmentParty(event.target.value)} className="workbench-input block" />
                  </label>
                  <label className="space-y-1">承诺日期
                    <input required type="date" value={commitmentDate} onChange={(event) => setCommitmentDate(event.target.value)} className="workbench-input block" />
                  </label>
                  <button type="submit" className={methodActionClass}>保存承诺</button>
                </form>
              )}
              {scene.scope && <details className="border-t border-[var(--border-hairline)] pt-3 text-sm">
                <summary className="cursor-pointer font-medium">适用边界</summary>
                <p className="mt-2 text-[var(--text-secondary)]">{scene.scope}</p>
              </details>}
            </article>
          ) : currentSection && (
          <article className="md:col-span-9 workbench-card px-6 sm:px-9 py-7 space-y-6">
            <div className="border-b border-[var(--border-hairline)] pb-4">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                {currentSection.label}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {currentSection.subtitle}
              </p>
            </div>

            {/* Special grouped rendering for HW rules and 3 Trainings */}
            {currentSection.id === 'hw_rules' ? (
              <div className="space-y-6">
                {(['hw_design', 'hw_debug', 'hw_change', 'hw_close'] as const).map(
                  (grp) => {
                    const list = sectionPrinciples.filter((p) => p.group === grp);
                    return (
                      <section key={grp} className="space-y-2.5">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {HW_GROUP_LABELS[grp]}
                        </h3>
                        <div className="space-y-2">
                          {list.map((p) => (
                            <div
                              key={p.id}
                              className="group flex items-start justify-between gap-3 py-1"
                            >
                              <p className="text-[14px] leading-7 text-[var(--text-secondary)]">
                                {p.content}
                              </p>
                              <button
                                type="button"
                                onClick={() => togglePrincipleFavorite(p.id)}
                                aria-label={p.favorite ? '取消收藏准则' : '收藏此准则'}
                                className={`mt-1.5 shrink-0 transition-opacity ${
                                  p.favorite
                                    ? 'text-[var(--focus)] opacity-100'
                                    : 'text-[var(--text-muted)] hover:text-[var(--accent)]'
                                }`}
                              >
                                <Star
                                  className={`h-3.5 w-3.5 ${
                                    p.favorite ? 'fill-current' : ''
                                  }`}
                                />
                              </button>
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  }
                )}
              </div>
            ) : currentSection.id === 'trainings' ? (
              <div className="space-y-6">
                {(
                  [
                    'training_judgment',
                    'training_decisive',
                    'training_boundary',
                  ] as const
                ).map((grp) => {
                  const list = sectionPrinciples.filter((p) => p.group === grp);
                  return (
                    <section key={grp} className="space-y-2.5">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {TRAINING_GROUP_LABELS[grp]}
                      </h3>
                      <div className="space-y-2">
                        {list.map((p) => (
                          <div
                            key={p.id}
                            className="group flex items-start justify-between gap-3 py-1"
                          >
                            <p className="text-[14px] leading-7 text-[var(--text-secondary)]">
                              · {p.content}
                            </p>
                            <button
                              type="button"
                              onClick={() => togglePrincipleFavorite(p.id)}
                              aria-label={p.favorite ? '取消收藏' : '收藏'}
                              className={`mt-1.5 shrink-0 transition-opacity ${
                                p.favorite
                                  ? 'text-[var(--focus)] opacity-100'
                                  : 'text-[var(--text-muted)] hover:text-[var(--accent)]'
                              }`}
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  p.favorite ? 'fill-current' : ''
                                }`}
                              />
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3.5">
                {sectionPrinciples.map((p) => (
                  <div
                    key={p.id}
                    className="group flex items-start justify-between gap-4 py-1"
                  >
                    <div className="space-y-0.5 max-w-[68ch]">
                      {p.title && (
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          {p.title}
                        </div>
                      )}
                      <p className="text-[15px] leading-[1.8] text-[var(--text-secondary)]">
                        {p.content}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePrincipleFavorite(p.id)}
                        aria-label={p.favorite ? '取消收藏准则' : '收藏此准则'}
                        className={`transition-opacity ${
                          p.favorite
                            ? 'text-[var(--focus)] opacity-100'
                            : 'text-[var(--text-muted)] hover:text-[var(--accent)]'
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${p.favorite ? 'fill-current' : ''}`}
                        />
                      </button>
                      {!p.isBuiltin && (
                        <button
                          type="button"
                          onClick={() => deletePrinciple(p.id)}
                          aria-label="删除自定义准则"
                          className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {/* Communication templates shown inside the communication section too */}
                {currentSection.id === 'communication' && (
                  <div className="pt-5 border-t border-[var(--border-hairline)] space-y-3">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      沟通场景话术
                    </h3>
                    <div className="space-y-2.5">
                      {data.commTemplates.filter((ct) => matchesMethod(currentSection.label, ct.scene, ct.template)).map((ct) => (
                        <div
                          key={ct.id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-medium text-[var(--text-primary)] mb-0.5">
                              {ct.scene}
                            </div>
                            <p className="text-[var(--text-secondary)] leading-relaxed">
                              {ct.template}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyText(ct.template)}
                            aria-label={`复制「${ct.scene}」话术`}
                            className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                          >
                            复制
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Custom principle form */}
                {currentSection.id === 'custom' && (
                  <form
                    onSubmit={handleAddPrinciple}
                    className="pt-4 border-t border-[var(--border-hairline)] space-y-2.5 text-xs"
                  >
                    {sectionPrinciples.length === 0 && (
                      <p className="text-[var(--text-muted)] mb-2">
                        暂无自定义准则。你可以直接在此新增，或在「知识 → 工程经验」一键提炼。
                      </p>
                    )}
                    <input
                      type="text"
                      value={newPrTitle}
                      onChange={(e) => setNewPrTitle(e.target.value)}
                      placeholder="准则标题（可选）"
                      className="w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2"
                    />
                    <AutoResizeTextarea
                      rows={2}
                      value={newPrContent}
                      onChange={(e) => setNewPrContent(e.target.value)}
                      placeholder="写下一条从实战中提炼的个人准则…"
                      required
                      className="w-full rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      存入我的准则
                    </button>
                  </form>
                )}
              </div>
            )}
          </article>
          )}
        </div>
      )}

      {/* MODE 2: 30-Second Quick Clarify */}
      {mode === 'quick' && (
        <form
          onSubmit={handleQuickToAction}
          className="mx-auto max-w-xl workbench-card p-7 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              30 秒快速理清
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              把脑子里缠在一起的线头抽出来，落地成一个清晰的下一步动作。
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-primary)]">
              1. 现在困扰你的是什么？
            </span>
            <AutoResizeTextarea
              rows={2}
              value={qBother}
              onChange={(e) => setQBother(e.target.value)}
              placeholder="用客观事实写下来…"
              className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-primary)]">
              2. 你希望得到什么结果？
            </span>
            <AutoResizeTextarea
              rows={2}
              value={qOutcome}
              onChange={(e) => setQOutcome(e.target.value)}
              placeholder="做成什么样才算真正解决？"
              className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--accent)]">
              3. 现在能做的第一步是什么？
            </span>
            <AutoResizeTextarea
              rows={1}
              value={qFirstStep}
              onChange={(e) => setQFirstStep(e.target.value)}
              placeholder="例如：把异常波形截出来发给软件负责人对齐触发条件"
              className="w-full rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-canvas)] px-3 py-2.5 text-sm leading-relaxed focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setMode('deep')}
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <span>还理不清？进入深入思考</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-solid)] px-4 py-2 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
            >
              转为下一步行动
            </button>
          </div>
        </form>
      )}

      {/* MODE 3: 3-5 Minute Deep Thinking & Scenario Tools */}
      {mode === 'deep' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'wizard7', label: '理清思路 7 问单步向导' },
                { id: 'decision', label: '决策工作台（可逆/第一性/事前验尸）' },
                { id: 'comm', label: '沟通底气与 5 步公式拼装器' },
              ] as const
            ).map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => setDeepTool(tool.id)}
                className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  deepTool === tool.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {tool.label}
              </button>
            ))}
          </div>

          {/* Tool A: 7-Question Single-Step Wizard */}
          {deepTool === 'wizard7' && (
            <div className="mx-auto max-w-xl workbench-card p-7 space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  步骤 {wizStep + 1} / {WIZARD_7_QUESTIONS.length}
                </span>
                <div className="flex gap-1">
                  {WIZARD_7_QUESTIONS.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 w-5 rounded-full ${
                        idx <= wizStep ? 'bg-[var(--accent)]' : 'bg-[var(--bg-subtle)]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  {WIZARD_7_QUESTIONS[wizStep].label}
                </h3>
                <AutoResizeTextarea
                  rows={4}
                  value={wizAnswers[WIZARD_7_QUESTIONS[wizStep].key] ?? ''}
                  onChange={(e) =>
                    setWizAnswers((prev) => ({
                      ...prev,
                      [WIZARD_7_QUESTIONS[wizStep].key]: e.target.value,
                    }))
                  }
                  placeholder={WIZARD_7_QUESTIONS[wizStep].placeholder}
                  className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={wizStep === 0}
                  onClick={() => setWizStep((s) => Math.max(0, s - 1))}
                  className="rounded-lg border border-[var(--border-hairline)] px-3.5 py-2 text-xs text-[var(--text-secondary)] disabled:opacity-40"
                >
                  上一问
                </button>
                {wizStep < WIZARD_7_QUESTIONS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setWizStep((s) => s + 1)}
                    className="rounded-lg bg-[var(--accent-solid)] px-4 py-2 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                  >
                    下一问
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleWizardFinish}
                    className="rounded-lg bg-[var(--accent-solid)] px-4 py-2 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                  >
                    一键生成工作项并填充思路恢复卡
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Tool B: Decision Workbench */}
          {deepTool === 'decision' && (
            <div className="workbench-card p-6 space-y-5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    需要拍板的事项
                  </span>
                  <input
                    type="text"
                    value={decTopic}
                    onChange={(e) => setDecTopic(e.target.value)}
                    placeholder="例如：B1 样机是否改为 68R 驱动电阻直接投板？"
                    className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    可逆性分级（先判断做错的代价）
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'reversible', label: '可逆低成本（快试）' },
                        { id: 'costly', label: '高撤销成本（评审）' },
                        { id: 'safety', label: '安全/量产（严流程）' },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setDecReversibility(r.id)}
                        className={`rounded-lg border px-2 py-2 text-xs text-center ${
                          decReversibility === r.id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="font-semibold text-[var(--text-primary)]">
                  第一性原理核查（物理约束 / 最初设计目的 / 参数是否计算过）
                </span>
                <AutoResizeTextarea
                  rows={2}
                  value={decFirstPrinciple}
                  onChange={(e) => setDecFirstPrinciple(e.target.value)}
                  placeholder="为什么以前是 47R？当前负载电流、MOS Qg 和温升边界是否已变化？"
                  className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5"
                />
              </label>

              <div className="space-y-2">
                <span className="font-semibold text-[var(--text-primary)]">
                  逆向事前验尸检查表（假设最终失败了，最可能是哪几条？）
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PREMORTEM_PRESETS.map((pm) => (
                    <label
                      key={pm}
                      className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(decPremortem[pm])}
                        onChange={(e) =>
                          setDecPremortem((prev) => ({
                            ...prev,
                            [pm]: e.target.checked,
                          }))
                        }
                        className="rounded accent-[var(--accent)]"
                      />
                      <span className="text-[var(--text-secondary)]">{pm}</span>
                    </label>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="font-semibold text-[var(--text-primary)]">
                  最终决定与下一步验证条件
                </span>
                <AutoResizeTextarea
                  rows={2}
                  value={decConclusion}
                  onChange={(e) => setDecConclusion(e.target.value)}
                  placeholder="写下你的最终决定与依据…"
                  className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] p-2.5"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleDecisionToEdr}
                  className="rounded-lg bg-[var(--accent-solid)] px-4 py-2 font-medium text-[var(--on-accent)] hover:brightness-[0.92]"
                >
                  一键转存为工程决策（EDR）
                </button>
              </div>
            </div>
          )}

          {/* Tool C: Communication Affirmations & 5-Step Formula Builder */}
          {deepTool === 'comm' && (
            <div className="space-y-4">
              {/* 8 Affirmations */}
              <div className="workbench-card p-5 space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  沟通前底气宣言（8 句）
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {commAffirmations
                    .filter((a) => !a.title)
                    .map((a) => (
                      <div key={a.id}>{a.content}</div>
                    ))}
                </div>
              </div>

              {/* 10 Clickable Scenario Templates */}
              <div className="workbench-card p-5 space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  10 大高频场景话术（点选填充到下方或直接复制）
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {data.commTemplates.map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => {
                        setCommFact(ct.template);
                        setCommImpact('');
                        setCommAsk('');
                        setCommTime('');
                        setCommConfirm('');
                      }}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap"
                    >
                      {ct.scene}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5-Step Formula Builder */}
              <div className="workbench-card p-5 space-y-3 text-xs">
                <h3 className="font-semibold text-[var(--text-primary)]">
                  5 步沟通公式拼装器（事实 → 影响 → 诉求 → 时间 → 确认）
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  <input
                    type="text"
                    value={commFact}
                    onChange={(e) => setCommFact(e.target.value)}
                    placeholder="1. 事实（目前进展/数据）"
                    className="rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-2"
                  />
                  <input
                    type="text"
                    value={commImpact}
                    onChange={(e) => setCommImpact(e.target.value)}
                    placeholder="2. 影响（会影响哪节点）"
                    className="rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-2"
                  />
                  <input
                    type="text"
                    value={commAsk}
                    onChange={(e) => setCommAsk(e.target.value)}
                    placeholder="3. 诉求（需要对方做什么）"
                    className="rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-2"
                  />
                  <input
                    type="text"
                    value={commTime}
                    onChange={(e) => setCommTime(e.target.value)}
                    placeholder="4. 时间（最迟何时反馈）"
                    className="rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-2"
                  />
                  <input
                    type="text"
                    value={commConfirm}
                    onChange={(e) => setCommConfirm(e.target.value)}
                    placeholder="5. 确认（请对方确认）"
                    className="rounded-md border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-2"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-3.5">
                  <p className="flex-1 text-sm text-[var(--text-primary)] leading-relaxed">
                    {assembledComm || '填写上方 5 格或点选场景模板，实时拼装完整沟通话术…'}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyText(assembledComm)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-medium text-[var(--on-accent)] hover:brightness-[0.92] whitespace-nowrap"
                  >
                    {copiedComm ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedComm ? '已复制' : '一键复制'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
