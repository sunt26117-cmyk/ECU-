import type { CommTemplate, PrincipleGroup, PrincipleItem } from '../types/schema';

export interface PrincipleSectionMeta {
  id: string;
  label: string;
  groups: PrincipleGroup[];
  subtitle: string;
}

export const PRINCIPLE_SECTIONS: PrincipleSectionMeta[] = [
  { id: 'reset_calm', label: '冷静声明', groups: ['reset_calm'], subtitle: '当我头脑混乱时，读这段话' },
  { id: 'creed', label: '个人信条', groups: ['creed'], subtitle: '保持冷静，尊重事实，独立思考' },
  { id: 'ten_commandments', label: '工作十诫', groups: ['ten_commandments'], subtitle: '十条日常工程工作基石' },
  { id: 'decision', label: '决策原则', groups: ['decision'], subtitle: '果断决策与风险分级判断框架' },
  { id: 'communication', label: '沟通底气与话术', groups: ['communication_affirm'], subtitle: '沟通前底气宣言与 10 大场景话术' },
  { id: 'hw_rules', label: '车载硬件准则', groups: ['hw_design', 'hw_debug', 'hw_change', 'hw_close'], subtitle: '设计 · 排查 · 变更 · 关闭' },
  { id: 'advanced_rules', label: '高级工作规则', groups: ['advanced_rules'], subtitle: '12 条系统化工程方法论' },
  { id: 'trainings', label: '三套思维训练', groups: ['training_judgment', 'training_decisive', 'training_boundary'], subtitle: '独立判断 · 遇事决断 · 工作边界' },
  { id: 'quotes_books', label: '经典书摘与经文', groups: ['quotes_books'], subtitle: '经典摘录与常读经文' },
  { id: 'custom', label: '我的自定义准则', groups: ['custom'], subtitle: '从实战经验中提炼的个人准则' },
];

const SEED_TS = '2026-01-01T00:00:00.000Z';

function makeItems(
  group: PrincipleGroup,
  entries: Array<{ title?: string; content: string; favorite?: boolean }>
): PrincipleItem[] {
  return entries.map((e, idx) => ({
    id: `pr_${group}_${String(idx + 1).padStart(2, '0')}`,
    group,
    title: e.title,
    content: e.content,
    favorite: e.favorite ?? false,
    isBuiltin: true,
    createdAt: SEED_TS,
  }));
}

export const PRINCIPLES_SEED: PrincipleItem[] = [
  // 1. 当我头脑混乱时，读这段话 (group: reset_calm)
  ...makeItems('reset_calm', [
    { content: '先停下来，不要急着做事。' },
    { content: '我不需要在这一刻解决所有问题。' },
    { content: '把脑子里的事情全部写下来，让大脑恢复思考能力。' },
    { content: '区分事实、猜测和情绪。' },
    { content: '明确现在真正需要解决的问题。' },
    { content: '想清楚最终想要得到什么结果。' },
    { content: '找出当前阻碍我前进的关键因素。' },
    { content: '能自己解决的，立即推进。' },
    { content: '需要别人协助的，明确找谁、要什么、什么时候要。' },
    { content: '暂时无法解决的，记录下来，约定下一次处理时间。' },
    { content: '不必等所有条件都具备才开始行动。' },
    { content: '允许自己暂时不知道答案，但要知道下一步如何获得答案。', favorite: true },
    { content: '现在，选择最重要的一件事，开始做。' },
  ]),

  // 2. 我的个人信条 (group: creed)
  ...makeItems('creed', [
    { content: '保持冷静，尊重事实，独立思考。' },
    { content: '不因事情繁多而慌乱，不因暂时未知而畏惧。' },
    { content: '不在猜测中消耗自己，不在犹豫中浪费时间。' },
    { content: '明确目标，抓住关键，逐项推进。' },
    { content: '遇到困难，主动寻找方法和资源。' },
    { content: '面对分歧，敢于表达自己的判断。' },
    { content: '面对未知，坦然承认，认真求证。' },
    { content: '尊重他人，坚守原则，明确边界。' },
    { content: '对自己的承诺负责，对自己的判断保持审慎。' },
    { content: '重要的事情有计划，进行的事情有跟踪，完成的事情有结果。' },
    { content: '允许自己犯错，但认真总结每一次错误。' },
    { content: '每天解决一点问题，每天积累一点能力。' },
    { content: '心中有数，手中有事，行动有序，遇事有方。', favorite: true },
  ]),

  // 3. 个人工作十诫 (group: ten_commandments)
  ...makeItems('ten_commandments', [
    { title: '01. 永远先明确目的', content: '做任何事情之前，先问自己一句——我做这件事，最终想要得到什么结果？避免忙碌了很久，却没有解决真正的问题。' },
    { title: '02. 永远保持下一步行动清晰', content: '任何一项未完成的任务，都应该有一个明确的下一步行动（联系谁？确认什么？验证什么？输出什么？什么时候完成？）。当你不知道做什么时，就去寻找下一步行动。' },
    { title: '03. 不要把事情留在脑子里', content: '所有承诺、灵感、问题、待确认事项及时记录。大脑有限的精力应该优先用于分析、判断和创造。' },
    { title: '04. 区分事实、推测和结论', content: '我亲自验证了什么？别人告诉了我什么？哪些只是我自己的推测？一个优秀的工程师必须清楚自己的结论建立在什么依据之上。' },
    { title: '05. 遇到问题，先定义问题', content: '不要急着修改设计、寻找方案或者解释原因。先明确：发生了什么？正常情况应该是什么？在什么条件下发生？影响范围有多大？哪些条件下不会发生？' },
    { title: '06. 不要让等待变成遗忘', content: '每一个等待，都应该有明确的等待对象、期望结果和下次跟进时间。事情交出去之后，仍然要关注自己负责的最终结果。' },
    { title: '07. 尽早暴露风险', content: '发现可能影响项目的事情，及时说明。不要因为害怕被质疑、担心麻烦别人，或者期待问题自行消失而拖延。越早发现风险，通常越有选择空间。' },
    { title: '08. 对自己负责的事情保持主动', content: '不清楚就主动确认，缺少资源就主动协调，存在分歧就主动澄清，无法推进就及时升级。不要被动等待别人发现你的困难。' },
    { title: '09. 凡事有结果，重要事项有依据', content: '重要沟通留下记录，重要决定保留依据，重要修改安排验证，重要问题确认关闭。' },
    { title: '10. 每解决一个问题，都让未来的自己轻松一点', content: '留下可复用的结论、检查项、方法或者经验，让今天付出的代价，成为明天处理问题的优势。' },
  ]),

  // 4. 果断决策原则 (group: decision)
  ...makeItems('decision', [
    {
      title: '可逆决策与不可逆决策',
      content: '容易撤销、低风险（如受控条件下临时飞线验证）→ 快速决定，尽快验证；撤销成本较高（PCB 投板、器件定点）→ 充分评估，组织评审；涉及安全、法规、重大质量风险（安全机制变更、量产设计变更）→ 严格遵循正式流程。先判断做错了需要付出多大代价，再决定需要花多少时间思考。',
    },
    {
      title: '第一性原理',
      content: '面对“以前一直是这么做的”，追问最初设计目的、物理条件、技术约束、参数是计算/验证还是沿用、当前条件是否变化。',
    },
    {
      title: '控制圈原则',
      content: '能控制的→立即行动；能影响的→主动沟通和协调；暂时无法改变的→制定应对方案，停止反复消耗精力。',
    },
    {
      title: '逆向思考（事前验尸）',
      content: '假设这件事最终失败了，最可能是因为什么？（如 DV 测试：样机版本错、软件未冻结、设备未预约、标准理解错、样机不足、改件未同步、无备用样机）然后提前消除失败条件。',
    },
    {
      title: '最小验证原则',
      content: '优先选成本低、能最大程度缩小范围的验证。实验前问：如果结果是 A 能得什么结论？结果是 B 能排除什么？',
    },
  ]),

  // 5. 沟通前底气宣言 (group: communication_affirm)
  ...makeItems('communication_affirm', [
    { content: '1. 我的合理工作需求值得被认真对待。' },
    { content: '2. 我有权要求对方提供完成工作所需要的信息。' },
    { content: '3. 我可以明确表达不同意见。' },
    { content: '4. 我可以坦然承认自己暂时不知道。' },
    { content: '5. 我不需要为所有人的情绪负责。' },
    { content: '6. 我不会随意承诺未经评估的事情。' },
    { content: '7. 我尊重别人的职责，也维护自己的职责边界。' },
    { content: '8. 我沟通的目的是推动事情解决，允许过程中存在合理分歧。' },
    { title: '沟通五步公式', content: '事实 → 影响 → 诉求 → 时间 → 确认' },
  ]),

  // 7. 12 条高级工作规则 (group: advanced_rules)
  ...makeItems('advanced_rules', [
    { title: '结果导向', content: '从最终交付结果倒推工作，开始任务前明确验收标准。' },
    { title: '关键路径原则', content: '优先处理决定项目进度的事项，提前安排长周期物料、实验资源。' },
    { title: '约束理论 TOC', content: '找出当前限制整体进度的瓶颈，优先解决阻塞多个任务的问题。' },
    { title: 'WIP 限制', content: '限制同时进行的工作数量，尽量保持同时重点推进的事项不超过三件。' },
    { title: '帕累托原则', content: '寻找影响结果的关键少数因素，优先处理高影响、高风险问题。' },
    { title: 'PDCA', content: '计划、执行、检查、改进，完成整改后验证实际效果。' },
    { title: '5 Why', content: '持续追问原因，从表面故障深入到设计或流程缺陷。' },
    { title: 'RACI', content: '明确责任和协作关系（执行/负责/咨询/告知）。' },
    { title: '事前验尸法', content: '提前假设项目失败并寻找原因，重大节点前组织风险检查。' },
    { title: 'OODA 循环', content: '观察、判断、决定、行动，在信息变化时快速调整排查方案。' },
    { title: '费曼学习法', content: '用简单语言解释复杂问题，检验自己是否真正理解技术原理。' },
    { title: '复利思维', content: '持续积累可复用成果，将经验转化为标准检查项和设计规则。' },
  ]),

  // 8. 车载硬件工程师专属准则 (hw_design / hw_debug / hw_change / hw_close)
  ...makeItems('hw_design', [
    { content: '1) 每一个关键参数都应该知道它为什么是这个值。' },
    { content: '2) 典型值用来理解器件，边界条件用来评估设计。' },
    { content: '3) 关注容差、温度、老化、供电变化和器件离散性。' },
    { content: '4) 设计时考虑异常工况、失效状态和上下电过程。' },
    { content: '5) 提前考虑如何测试、如何生产、如何定位故障。' },
    { content: '6) 对参考设计和历史设计进行适用性确认。' },
    { content: '7) 重要设计决定保留计算或验证依据。' },
  ]),
  ...makeItems('hw_debug', [
    { content: '1) 先保留原始故障现场，再进行修改。' },
    { content: '2) 先确认测试方法、仪器和测试环境是否可信。' },
    { content: '3) 明确正常样机和异常样机之间的差异。' },
    { content: '4) 有意识地控制变量，记录每次修改。' },
    { content: '5) 每次验证都要有明确的假设和预期。' },
    { content: '6) 同时寻找支持自己判断和否定自己判断的证据。' },
    { content: '7) 故障暂时消失，仍需确认根因和整改有效性。' },
    { content: '8) 检查整改是否引入新的风险。' },
  ]),
  ...makeItems('hw_change', [
    { content: '1) 为什么要改？' },
    { content: '2) 改动影响哪些功能和接口？' },
    { content: '3) 哪些文件需要同步更新？' },
    { content: '4) 哪些试验需要重新评估？' },
    { content: '5) 哪些部门和人员需要知道？' },
    { content: '6) 如何证明修改有效且没有引入不可接受的新风险？' },
  ]),
  ...makeItems('hw_close', [
    { content: '1) 故障现象是否记录清楚？' },
    { content: '2) 根因是否有证据支持？' },
    { content: '3) 整改措施是否经过验证？' },
    { content: '4) 是否存在其他项目的同类风险？' },
    { content: '5) 是否需要更新检查表或设计规范？' },
    { content: '6) 下次如何提前发现或避免？' },
  ]),

  // 9. 三套工程师思维训练
  ...makeItems('training_judgment', [
    { content: '这是事实、经验、推测，还是个人意见？' },
    { content: '依据是什么？是否存在反例？' },
    { content: '在当前工况下是否仍然成立？' },
    { content: '如果这个判断错误，后果是什么？' },
    { content: '我需要什么证据才能做出自己的判断？' },
  ]),
  ...makeItems('training_decisive', [
    { content: '现在必须做出的决定是什么？' },
    { content: '最迟什么时候必须决定？' },
    { content: '我还缺少哪些真正会改变决定的信息？' },
    { content: '获得这些信息需要多少成本？' },
    { content: '继续等待的代价是什么？' },
    { content: '做错以后能否恢复？' },
    { content: '我的建议是什么？' },
  ]),
  ...makeItems('training_boundary', [
    { content: '这件事的目标是谁确定的？' },
    { content: '我的职责范围是什么？哪些部分需要其他人负责？' },
    { content: '我是否拥有完成这件事所需要的权限和资源？' },
    { content: '对方提出的时间要求是否合理？' },
    { content: '如果接受这件事，现有工作中哪一项需要调整？' },
    { content: '我希望对方明确答复什么？' },
  ]),

  // 10. 经文摘录。显式固定旧版条目 ID。
  { id: 'pr_quotes_books_03', group: 'quotes_books', title: '《帖撒罗尼迦前书》5:21',
    content: '「凡事察验，善美的要持守。」', favorite: false, isBuiltin: true, createdAt: SEED_TS },
  { id: 'pr_quotes_books_04', group: 'quotes_books', title: '《箴言》21:5',
    content: '「殷勤筹划的，足致丰裕；行事急躁的，都必缺乏。」', favorite: false, isBuiltin: true, createdAt: SEED_TS },
  { id: 'pr_quotes_books_05', group: 'quotes_books', title: '《提摩太后书》1:7',
    content: '「因为神赐给我们，不是胆怯的心，乃是刚强、仁爱、谨守的心。」', favorite: false, isBuiltin: true, createdAt: SEED_TS },
  { id: 'pr_quotes_books_06', group: 'quotes_books', title: '《哥林多前书》14:40',
    content: '「凡事都要规规矩矩地按着次序行。」', favorite: false, isBuiltin: true, createdAt: SEED_TS },
];

const RETIRED_RECOMMENDATIONS = {
  pr_quotes_books_01: { title: '推荐核心三书',
    content: '《搞定》（清空大脑与下一步行动）、《原则》（建立决策与工作原则）、《清单革命》（复杂工作防遗漏）。' },
  pr_quotes_books_02: { title: '延伸书目',
    content: '《沉思录》《金字塔原理》《关键对话》《丰田套路》《穷查理宝典》《高效能人士的七个习惯》。' },
} satisfies Record<string, Pick<PrincipleItem, 'title' | 'content'>>;

function originalRecommendation(item: PrincipleItem) {
  return Object.prototype.hasOwnProperty.call(RETIRED_RECOMMENDATIONS, item.id)
    ? RETIRED_RECOMMENDATIONS[item.id as keyof typeof RETIRED_RECOMMENDATIONS]
    : undefined;
}

export function isRetiredRecommendation(item: PrincipleItem) {
  const original = originalRecommendation(item);
  return item.isBuiltin === true && item.group === 'quotes_books' &&
    original?.title === item.title && original?.content === item.content;
}

export function isPersonalRecommendation(item: PrincipleItem) {
  return item.group === 'quotes_books' && Boolean(originalRecommendation(item)) &&
    (Boolean(item.favorite) || !isRetiredRecommendation(item));
}

// 6. 10 大沟通场景话术模板 (commTemplates)
export const COMM_TEMPLATES_SEED: CommTemplate[] = [
  { id: 'ct_01', scene: '需要别人协助', template: '这项验证需要你这边提供测试数据，请在周三前反馈，这会影响周五的设计评审。' },
  { id: 'ct_02', scene: '对方一直没有回复', template: '这件事目前已经影响后续安排，请今天确认一下预计完成时间。' },
  { id: 'ct_03', scene: '对方提出不合理时间要求', template: '按照目前的工作量，周三无法完成。如果必须提前，需要协调资源或调整其他任务的优先级。' },
  { id: 'ct_04', scene: '被临时安排新任务', template: '可以，我目前正在处理 A 和 B，请确认这三项工作的优先顺序。' },
  { id: 'ct_05', scene: '对方质疑你的设计', template: '目前的设计依据是这些要求和验证结果，你具体担心的是哪个工况？' },
  { id: 'ct_06', scene: '遇到自己不懂的问题', template: '这个问题我目前还没有充分依据，需要进一步确认，我会在明天下午反馈。' },
  { id: 'ct_07', scene: '对方试图将责任全部推给你', template: '我可以负责硬件侧的排查，软件日志分析需要软件团队同步完成。我们先明确双方的输出。' },
  { id: 'ct_08', scene: '对方案存在不同意见', template: '我对这个方案存在一个风险判断，主要依据是以下两点，建议先完成验证再做决定。' },
  { id: 'ct_09', scene: '会议讨论没有结果', template: '我们先明确一下本次会议需要决定什么，以及还有哪些信息不足。' },
  { id: 'ct_10', scene: '对方要求未经验证就下结论', template: '现有数据还不足以支持这个结论，目前可以确认的范围是这些。' },
];

export const HW_GROUP_LABELS: Record<'hw_design' | 'hw_debug' | 'hw_change' | 'hw_close', string> = {
  hw_design: '设计时',
  hw_debug: '排查问题时',
  hw_change: '设计变更时 6 问',
  hw_close: '问题关闭时核查',
};

export const TRAINING_GROUP_LABELS: Record<'training_judgment' | 'training_decisive' | 'training_boundary', string> = {
  training_judgment: '独立判断训练',
  training_decisive: '遇事决断训练',
  training_boundary: '工作边界与沟通训练',
};
