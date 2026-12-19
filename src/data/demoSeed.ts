import type { VModelCheckItem, WorkspaceData } from '../types/schema';
import { MASTER_DEF } from './ecuMatrix';
import { COMM_TEMPLATES_SEED, PRINCIPLES_SEED } from './principlesSeed';
import { COLLAB_CONTACTS_SEED, SCENE_GUIDES_SEED } from './sceneGuidesSeed';

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

export function createDefaultVModelMap(
  completedStages: Record<string, number> = {},
  customStages?: Array<{ id: string; pool: string[] }>
): Record<string, VModelCheckItem[]> {
  const map: Record<string, VModelCheckItem[]> = {};
  const stages = customStages && customStages.length > 0 ? customStages : MASTER_DEF;
  for (const stage of stages) {
    const doneCount = completedStages[stage.id] ?? 0;
    map[stage.id] = stage.pool.map((text, idx) => ({
      id: `vm_${stage.id}_${idx + 1}`,
      text,
      done: idx < doneCount,
      state: idx < doneCount ? 'done' : 'todo',
    }));
  }
  return map;
}

export function createEmptyWorkspace(): WorkspaceData {
  const now = new Date().toISOString();
  return {
    schemaVersion: 26,
    workItems: [],
    dailyPlans: {},
    experiences: [],
    decisions: [],
    sceneGuides: SCENE_GUIDES_SEED,
    contacts: COLLAB_CONTACTS_SEED,
    projects: [
      {
        id: 'proj_e68',
        name: 'E68',
        phase: 'B样/DVT',
        goal: '完成 B 样板级回归与 Pre-EMC 收敛，确保顺利转入 DV 验证',
        milestones: [],
        updatedAt: now,
      },
    ],
    vmProjects: {
      E68: createDefaultVModelMap(),
    },
    notes: [],
    prototypes: [],
    ecrHistory: [],
    ecrChecklistDone: {},
    principles: PRINCIPLES_SEED,
    commTemplates: COMM_TEMPLATES_SEED,
    settings: {
      theme: 'light',
      sidebarCollapsed: false,
      soundEnabled: true,
      browserNotificationsEnabled: false,
      stopLossExperimentThreshold: 3,
      escalationFollowUpThreshold: 2,
      milestoneWarnDays: 7,
      activeProject: 'E68',
    },
  };
}

export function createDemoSeedData(nowDate: Date = new Date()): WorkspaceData {
  const today = formatDateISO(nowDate);
  const tomorrow = addDays(nowDate, 1);
  const in3Days = addDays(nowDate, 3);
  const in5Days = addDays(nowDate, 5);
  const yesterday = addDays(nowDate, -1);
  const daysAgo3 = addDays(nowDate, -3);
  const daysAgo6 = addDays(nowDate, -6);
  const nowIso = nowDate.toISOString();

  // Schedule a reminder later today (e.g., +2 hours, clamped within today)
  const laterToday = new Date(nowDate.getTime() + 2 * 60 * 60 * 1000);
  const laterTodayIso = laterToday.toISOString();

  return {
    schemaVersion: 26,
    workItems: [
      {
        id: 'ISS-001',
        kind: 'issue',
        title: '下桥 MOSFET VGS 关断过冲波形复测',
        project: 'E68',
        category: '驱动/功率',
        status: '进行中',
        priority: 'P0',
        risk: 'High',
        projectPhase: 'B样/DVT',
        ecrStage: 'S5',
        triggers: ['T02', 'T04'],
        dueDate: tomorrow,
        isMilestoneBlocker: true,
        blocksOthers: true,
        resume: {
          stoppedAt: '已测完原 47R 驱动电阻在 -40℃ / 16V 满载波形，下桥 VGS 峰值达 18.6V（逼近 20V 上限）',
          ruledOut: '已排除探头地线环路误差（改用弹簧地针复测结论一致）',
          firstStepBack: '对比 68R 与 100R 两组驱动电阻在满载关断时的 VGS 峰值及温升波形',
          updatedAt: nowIso,
        },
        symptom: '满载 18A 关断瞬间，下桥 MOSFET 栅源极出现 18.6V 振铃尖峰，存在击穿裕量不足风险。',
        rootCause: '初步怀疑开关速率过快叠加功率回路寄生电感引发米勒耦合。',
        correctiveAction: '评估将驱动电阻从 47R 调整至 68R/100R，并验证栅源并联 1nF 吸收电容效果。',
        verificationEvidence: '',
        hypotheses: [
          {
            id: 'hyp_1',
            statement: '示波器长地线引入共模测量伪影',
            state: 'ruled_out',
            evidence: '改用弹簧地针紧贴 MOSFET 管脚复测，峰值仍为 18.4V',
            updatedAt: nowIso,
          },
          {
            id: 'hyp_2',
            statement: '驱动电阻 47R 偏小导致 dv/dt 过高、米勒耦合抬升下桥 VGS',
            state: 'supported',
            evidence: '68R 初步单点测试峰值已回落至 15.2V，待补齐高低温与温升边界',
            updatedAt: nowIso,
          },
          {
            id: 'hyp_3',
            statement: '自举回路走线电感过大引起驱动电源反弹',
            state: 'untested',
            evidence: '',
            updatedAt: nowIso,
          },
        ],
        experiments: [
          {
            id: 'exp_1',
            planCode: 'EXP-01',
            protoVersion: 'B1-#03',
            variableChanged: '基准对照（Rg=47R，弹簧地针）',
            testCondition: '16V 供电 / 18A 感性负载 / 常温 25℃',
            result: '下桥 VGS 峰值 18.4V，振铃频率 42MHz',
            conclusion: '确认问题真实存在，裕量仅 1.6V',
            attachmentIds: [],
            createdAt: daysAgo3 + 'T09:30:00.000Z',
          },
          {
            id: 'exp_2',
            planCode: 'EXP-02',
            protoVersion: 'B1-#03',
            variableChanged: 'Rg 改为 68R',
            testCondition: '16V 供电 / 18A 感性负载 / 常温 25℃',
            result: '下桥 VGS 峰值降至 15.2V，关断损耗增幅约 0.18W',
            conclusion: '方向有效，需对比 100R 并复测 85℃ 温升',
            attachmentIds: [],
            createdAt: yesterday + 'T15:10:00.000Z',
          },
        ],
        reminders: [
          {
            id: 'rem_demo_1',
            triggerAt: laterTodayIso,
            level: 'important',
            note: '实验室温箱空窗，复测 68R / 100R 波形',
            status: 'scheduled',
            createdAt: nowIso,
          },
        ],
        attachments: [],
        logs: [
          { id: 'log_1', text: '完成弹簧地针复测，排除测量误差，锁定 68R 改善方向。', createdAt: yesterday + 'T16:20:00.000Z' },
        ],
        createdAt: daysAgo6 + 'T02:00:00.000Z',
        updatedAt: yesterday + 'T16:20:00.000Z',
      },
      {
        id: 'HW-021',
        kind: 'task',
        title: '预约 E68 B样 Pre-EMC BCI 摸底实验室机时',
        project: 'E68',
        category: 'EMC/ESD',
        status: '进行中',
        priority: 'P1',
        risk: 'High',
        projectPhase: 'B样/DVT',
        ecrStage: 'S5',
        triggers: ['T04'],
        dueDate: in3Days,
        needsLeadTime: true,
        isMilestoneBlocker: true,
        blockedByIds: ['ISS-001'],
        resume: {
          stoppedAt: '已整理线束清单和监测软件版本，待确认下周二/三实验室空档',
          ruledOut: '',
          firstStepBack: '联系 EMC 实验室锁定下周三 BCI 机时并提交申请单',
          updatedAt: nowIso,
        },
        description: '确保下周完成 B 样 BCI 200mA 摸底，给 DV 前留出 1 周整改缓冲。',
        deliverable: '已审批的 EMC 实验室预约单与监测上位机核对表',
        reminders: [],
        attachments: [],
        logs: [],
        createdAt: daysAgo3 + 'T03:00:00.000Z',
        updatedAt: yesterday + 'T10:00:00.000Z',
      },
      {
        id: 'HW-022',
        kind: 'task',
        title: '输出 X6U 休眠电流 WCCA 预算表并发送 PM',
        project: 'X6U',
        category: '电源/功耗',
        status: '进行中',
        priority: 'P1',
        risk: 'Medium',
        projectPhase: '设计',
        ecrStage: 'S2',
        dueDate: today,
        commitment: {
          owner: 'mine',
          counterparty: '项目经理（PM）',
          promisedDate: today,
          summary: '今日下班前发出休眠功耗最坏情况评估结论',
        },
        resume: {
          stoppedAt: '已完成 SBC 与 MCU 漏电流核算，仅剩高边采样分压电阻漏电项未补全',
          ruledOut: '',
          firstStepBack: '补全 85℃ 下 TVS 与采样分压漏电流并汇总发邮件',
          updatedAt: nowIso,
        },
        description: '客户要求整板静态休眠电流 ≤100uA（常温）/ ≤250uA（85℃）。',
        deliverable: 'X6U_休眠电流_WCCA_V1.xlsx 结论摘要',
        reminders: [],
        attachments: [],
        logs: [],
        createdAt: daysAgo3 + 'T04:00:00.000Z',
        updatedAt: yesterday + 'T14:00:00.000Z',
      },
      {
        id: 'HW-023',
        kind: 'task',
        title: '跟进 CAN 收发器二供替代料 AEC-Q100 资料与交期',
        project: 'E68',
        category: '元器件/替代料',
        status: '等待外部',
        priority: 'P2',
        risk: 'Medium',
        projectPhase: 'B样/DVT',
        ecrStage: 'S5',
        triggers: ['T01'],
        dueDate: in5Days,
        waitingOn: '采购 / SCM',
        followUpDate: today,
        followUpCount: 2,
        commitment: {
          owner: 'theirs',
          counterparty: '采购 / SCM',
          promisedDate: yesterday,
          summary: '提供 TJA1043 替代料 PPAP 证书与 50 片工程样片交期',
        },
        resume: {
          stoppedAt: '上周五已发替代料参数需求表给采购，尚未收到原厂 AEC-Q100 报告',
          ruledOut: '',
          firstStepBack: '今天催采购反馈样品到达日期，确认是否影响下周贴片',
          updatedAt: nowIso,
        },
        description: '原厂交期拉长至 18 周，需导入车规二供降低断供风险。',
        deliverable: '替代料认证包与 50 片样品入库单',
        reminders: [],
        attachments: [],
        logs: [
          { id: 'log_2', text: '第 1 次跟进：采购回复已催代理商。', createdAt: daysAgo3 + 'T08:00:00.000Z' },
          { id: 'log_3', text: '第 2 次跟进：暂未收到报告，约定昨日回复。', createdAt: yesterday + 'T09:00:00.000Z' },
        ],
        createdAt: daysAgo6 + 'T05:00:00.000Z',
        updatedAt: yesterday + 'T09:00:00.000Z',
      },
      {
        id: 'MEMO-001',
        kind: 'quickMemo',
        title: '核对 X6U 原理图评审中软件提出的唤醒脚默认电平',
        project: 'X6U',
        category: '原理图/PCB',
        status: '未开始',
        priority: 'P2',
        risk: 'Low',
        projectPhase: '设计',
        dueDate: in3Days,
        resume: {
          stoppedAt: '',
          ruledOut: '',
          firstStepBack: '找软件工程师（SW）确认 WAKE_IN 下拉阻值取 100k 还是 47k',
          updatedAt: nowIso,
        },
        reminders: [],
        attachments: [],
        logs: [],
        createdAt: yesterday + 'T11:00:00.000Z',
        updatedAt: yesterday + 'T11:00:00.000Z',
      },
      {
        id: 'HW-018',
        kind: 'task',
        title: '完成 E68 A2 版电源输入防反接与 TVS 钳位浪涌验证',
        project: 'E68',
        category: '电源/功耗',
        status: '已完成',
        priority: 'P1',
        risk: 'High',
        projectPhase: 'A样',
        ecrStage: 'S4',
        dueDate: daysAgo3,
        doneDate: daysAgo3,
        resume: {
          stoppedAt: 'Load Dump 5b 35V 钳位与反接 -14V 10min 测试全部通过',
          ruledOut: '',
          firstStepBack: '已归档波形至测试报告',
          updatedAt: daysAgo3 + 'T17:00:00.000Z',
        },
        description: '验证 SMBJ24CA + PMOS 防反接方案在 ISO 7637-2 与 Load Dump 下的安全裕量。',
        deliverable: 'E68_电源瞬态测试报告_V1.pdf',
        reminders: [],
        attachments: [],
        logs: [],
        createdAt: daysAgo6 + 'T01:00:00.000Z',
        updatedAt: daysAgo3 + 'T17:00:00.000Z',
      },
      {
        id: 'ISS-000',
        kind: 'issue',
        title: 'E68 A1 样机低温 -40℃ 上电偶发 SBC 看门狗复位',
        project: 'E68',
        category: '电源/功耗',
        status: '已关闭',
        priority: 'P0',
        risk: 'Critical',
        projectPhase: 'A样',
        ecrStage: 'S4',
        dueDate: daysAgo6,
        doneDate: daysAgo3,
        resume: {
          stoppedAt: '已闭环，原因系 LDO 输出钽电容低温 ESR 升高触发微跌落',
          ruledOut: '已排除软件喂狗窗口配置错误',
          firstStepBack: '已沉淀至工程经验与 EDR',
          updatedAt: daysAgo3 + 'T15:00:00.000Z',
        },
        symptom: '-40℃ 浸泡 2 小时冷启动，约 15% 概率出现 SBC RSTN 拉低复位。',
        rootCause: '5V LDO 输出端原选用单颗普通电解电容，-40℃ 下 ESR 激增至 8Ω 以上，负载阶跃时电压跌破 4.65V 复位阈值。',
        correctiveAction: '并联 10uF/25V X7R 车规 MLCC 并缩短输出地回路，低温复测 50 次冷启动 0 复位。',
        verificationEvidence: '-40℃ 温箱 50 次冷启动示波器触发记录，5V 轨最低跌落 4.89V，裕量 240mV。',
        closeConclusion: '已合入 B1 原理图与 BOM，同步更新电源设计检查表。',
        hypotheses: [
          { id: 'h_old_1', statement: '软件初始化耗时超看门狗首周期', state: 'ruled_out', evidence: '常温与高温 100% 正常，低温下供电先跌落', updatedAt: daysAgo3 + 'T15:00:00.000Z' },
          { id: 'h_old_2', statement: '低温下输出电容 ESR 飙升导致 5V 轨跌落触发欠压复位', state: 'confirmed', evidence: '并联低 ESR X7R MLCC 后跌落由 4.58V 改善至 4.89V', updatedAt: daysAgo3 + 'T15:00:00.000Z' },
        ],
        experiments: [],
        reminders: [],
        attachments: [],
        logs: [],
        createdAt: daysAgo6 + 'T01:00:00.000Z',
        updatedAt: daysAgo3 + 'T15:00:00.000Z',
      },
    ],
    dailyPlans: {
      [today]: {
        date: today,
        focusIds: ['ISS-001', 'HW-022', 'HW-021'],
      },
    },
    experiences: [
      {
        id: 'exp_rec_01',
        title: '低温冷启动 LDO 输出电容 ESR 飙升引发 SBC 复位',
        project: 'E68',
        category: '电源/功耗',
        oneLiner: '车规 LDO/DCDC 输出端必须并联低温低 ESR 车规 MLCC，不能单靠电解/钽电容承担瞬态电流。',
        fact: 'E68 A1 样机在 -40℃ 冷启动时 15% 概率触发 SBC 欠压复位，5V 轨瞬间跌至 4.58V。',
        action: '在 5V LDO 输出紧贴管脚并联 10uF X7R 车规 MLCC，并验证 -40℃/85℃ 负载阶跃波形。',
        result: '50 次低温冷启动 0 复位，5V 轨最低跌落稳定在 4.89V 以上。',
        lesson: '常温下表现正常的电容在 -40℃ 可能 ESR 升高 5~10 倍，选型必须查低温 ESR 曲线并核算负载阶跃压降。',
        applicableCondition: '12V 车载供电系统下带 MCU/SBC 欠压监控的 LDO 与 DCDC 电源轨，工作温度含 -40℃。',
        sideEffects: '部分老款 LDO 对极低 ESR（<10mΩ）敏感，可能降低相位裕度引发振荡。',
        notApplicableWhen: '明确要求输出电容 ESR 处于特定窗口（如 0.1Ω~2Ω）的传统非陶瓷稳定型 LDO，需串联小阻值阻尼电阻或查环路曲线。',
        sourceItemId: 'ISS-000',
        createdAt: daysAgo3 + 'T16:00:00.000Z',
        updatedAt: daysAgo3 + 'T16:00:00.000Z',
      },
      {
        id: 'exp_rec_02',
        title: 'H 桥 MOSFET 栅极驱动电阻与 VGS 过冲/温升折中',
        project: 'E68',
        category: '驱动/功率',
        oneLiner: '增大 Rg 可抑制下桥米勒耦合过冲与 RE 辐射，但必须同步复测满载最高环温下的开关损耗温升。',
        fact: '驱动电阻 47R 时开关前沿极陡，下桥 VGS 振铃逼近 19V。',
        action: '对比 47R / 68R / 100R 并使用弹簧地针近端测 VGS，同时评估死区时间余量。',
        result: '68R 在过冲与开关损耗间取得较好平衡，峰值降至 15.2V。',
        lesson: '调整功率管驱动电阻不能只看单点示波器波形，必须同时校验过冲裕量、死区防直通与高温损耗。',
        applicableCondition: '12V/24V 车用电机或感性负载半桥/H 桥 MOSFET 驱动电路（PWM 频率 10kHz~25kHz）。',
        sideEffects: 'Rg 过大将显著增加开关损耗并拉长关断延时，可能压缩有效死区时间。',
        notApplicableWhen: '集成恒流栅极驱动（可编程 Idrive）的智能驱动芯片，应通过寄存器调节驱动电流而非单纯改外置电阻。',
        createdAt: yesterday + 'T17:00:00.000Z',
        updatedAt: yesterday + 'T17:00:00.000Z',
      },
    ],
    decisions: [
      {
        id: 'edr_01',
        title: 'E68 5V 电源轨采用“10uF X7R MLCC + 47uF 固态铝电解”组合',
        project: 'E68',
        domain: '电源/功耗',
        finalDecision: 'B1 版起在 5V SBC 电源轨保留 47uF 车规固态电容的同时，紧贴输出脚并联 10uF/25V X7R 车规 MLCC。',
        alternativesRejected: '方案 B（仅换大容值液态电解）：-40℃ ESR 仍偏高且寿命受高温制约，已舍弃。',
        rationaleAndApprovers: '依据：-40℃ 冷启动 50 次验证最低电压 4.89V（裕量 240mV），环路相位裕度 62°。确认人：HW主导、可靠性工程师、质量 QA。',
        sourceItemId: 'ISS-000',
        attachments: [],
        createdAt: daysAgo3 + 'T16:30:00.000Z',
        updatedAt: daysAgo3 + 'T16:30:00.000Z',
      },
      {
        id: 'edr_02',
        title: 'X6U 输入采样口统一增加 100nF + 10kΩ RC 滤波与 ESD 防护',
        project: 'X6U',
        domain: 'EMC/ESD',
        finalDecision: '所有外接硬线数字输入口统一在接插件 15mm 内布置 ESD 管与 10kΩ/100nF 滤波，时间常数 1ms。',
        alternativesRejected: '方案 B（仅靠软件滤波消抖）：BCI 200mA 注入时容易引发 MCU 保护二极管闩锁，已舍弃。',
        rationaleAndApprovers: '依据：参考 E68 Pre-EMC 经验并与软件工程师（SW）确认 1ms 硬件延时满足响应需求。确认人：HW主导、软件工程师 SW、EMC工程师。',
        attachments: [],
        createdAt: daysAgo6 + 'T10:00:00.000Z',
        updatedAt: daysAgo6 + 'T10:00:00.000Z',
      },
    ],
    sceneGuides: SCENE_GUIDES_SEED,
    contacts: COLLAB_CONTACTS_SEED,
    projects: [
      {
        id: 'proj_e68',
        name: 'E68',
        phase: 'B样/DVT',
        color: 'indigo',
        isSample: true,
        goal: '收敛 B 样下桥 VGS 过冲与 Pre-EMC 摸底，按期冻结 DV 送样状态',
        milestones: [
          { id: 'ms_e68_1', name: 'B样 Pre-EMC 摸底与冻结', date: in5Days, vmodelStageId: 'unit' },
          { id: 'ms_e68_2', name: 'DV 正式送样', date: addDays(nowDate, 24), vmodelStageId: 'dv' },
        ],
        updatedAt: nowIso,
      },
      {
        id: 'proj_x6u',
        name: 'X6U',
        phase: '设计',
        color: 'teal',
        isSample: true,
        goal: '完成原理图评审与休眠功耗 WCCA 闭环，按期进入 PCB Layout',
        milestones: [
          { id: 'ms_x6u_1', name: '原理图设计评审冻结', date: addDays(nowDate, 6), vmodelStageId: 'detail' },
          { id: 'ms_x6u_2', name: 'A样 PCB 投板', date: addDays(nowDate, 19), vmodelStageId: 'pcb' },
        ],
        updatedAt: nowIso,
      },
    ],
    vmProjects: {
      E68: createDefaultVModelMap({
        req: 10,
        arch: 10,
        detail: 11,
        analysis: 12,
        pcb: 10,
        proto: 10,
        unit: 8,
        integration: 4,
      }),
      X6U: createDefaultVModelMap({
        req: 10,
        arch: 10,
        detail: 7,
        analysis: 5,
      }),
    },
    notes: [
      {
        id: 'note_01',
        title: 'E68 B样周会纪要（下桥驱动与 BCI 排期）',
        project: 'E68',
        category: '会议结论',
        content: '1. 确认下桥 VGS 过冲需在本周内对比 68R/100R 并输出温升数据。\n2. EMC 实验室确认下周三有 BCI 窗口，需提前提交线束清单。\n3. 采购尽快推进 CAN 收发器二供样品到货，避免影响后续贴片。',
        pinned: true,
        collapsed: false,
        createdAt: yesterday + 'T18:00:00.000Z',
        updatedAt: yesterday + 'T18:00:00.000Z',
      },
    ],
    prototypes: [
      {
        id: 'proto_01',
        project: 'E68',
        version: 'B1',
        serialNo: 'E68-B1-#03',
        status: '在手调试',
        modifications: 'R21/R22 暂改 68R（测试 VGS 过冲中）',
        location: '工位示波器台',
        updatedAt: yesterday + 'T16:00:00.000Z',
      },
      {
        id: 'proto_02',
        project: 'E68',
        version: 'B1',
        serialNo: 'E68-B1-#01',
        status: '黄金基准板',
        modifications: '原始出厂状态（无改件）',
        location: '防静电柜 A-02',
        updatedAt: daysAgo3 + 'T12:00:00.000Z',
      },
    ],
    ecrHistory: [
      {
        id: 'ecrh_01',
        project: 'E68',
        stageCode: 'S4',
        triggers: ['T07', 'T02'],
        summary: '5V LDO 输出端增补 10uF X7R MLCC 解决低温复位，同步更新 SCH/BOM/WCCA/DFMEA。',
        createdAt: daysAgo3 + 'T16:10:00.000Z',
      },
    ],
    ecrChecklistDone: {},
    principles: PRINCIPLES_SEED,
    commTemplates: COMM_TEMPLATES_SEED,
    settings: {
      theme: 'light',
      sidebarCollapsed: false,
      soundEnabled: true,
      browserNotificationsEnabled: false,
      stopLossExperimentThreshold: 3,
      escalationFollowUpThreshold: 2,
      milestoneWarnDays: 7,
      lastBackupAt: daysAgo3 + 'T18:00:00.000Z',
      activeProject: 'E68',
      showPrincipleBar: false,
    },
  };
}
