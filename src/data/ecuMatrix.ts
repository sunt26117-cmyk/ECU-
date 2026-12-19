import type { EcrStageCode, ProjectPhase } from '../types/schema';

export interface MasterStageDef {
  id: string;
  name: string;
  group: string;
  color: string;
  pool: string[];
}

export interface EcrStageDef {
  code: EcrStageCode;
  legacyCode: string;
  name: string;
  cost: number;
  costText: string;
  mandatory: string[];
}

export interface EcrTriggerDef {
  code: string;
  name: string;
  desc: string;
}

export interface EcrDocDef {
  name: string;
  owner: string;
  m: Record<string, number>; // 0=none, 1=evaluate, 2=mandatory
}

export interface EcrPersonnelDef {
  role: string;
  acts: Record<string, string>;
}

export const MASTER_DEF: MasterStageDef[] = [
  { id: 'req', name: '项目输入与需求分析', group: '需求定义', color: 'purple', pool: ['客户技术规范接收', '系统需求澄清', '硬件需求分析', '接口需求分析', '功耗与低功耗需求', 'EMC/EMI要求确认', '环境可靠性要求', '功能安全需求', '需求评审', '需求基线冻结'] },
  { id: 'arch', name: '系统方案与硬件架构', group: '需求定义', color: 'purple', pool: ['ECU硬件框图', '电源架构设计', 'MCU/SBC方案选择', '通信接口方案', '输入输出接口方案', '驱动方案', '休眠唤醒架构', '接插件与Pin定义', '接地屏蔽方案', '硬件架构评审'] },
  { id: 'detail', name: '硬件详细设计', group: '设计开发', color: 'blue', pool: ['原理图设计', '电源输入保护', 'DCDC/LDO设计', 'MCU最小系统', 'SBC及看门狗', 'CAN/LIN电路', '输入采样电路', '驱动电路', '电机驱动', '休眠唤醒设计', '原理图评审'] },
  { id: 'analysis', name: '分析仿真与设计验证', group: '设计开发', color: 'blue', pool: ['功耗预算', '休眠电流预算', '降额分析', 'WCCA', '热分析', 'MOSFET功耗', 'DCDC环路分析', 'LTspice仿真', '浪涌分析', '保护分析', 'EMC风险分析', 'DFMEA'] },
  { id: 'pcb', name: 'PCB设计与发布', group: '设计开发', color: 'blue', pool: ['PCB叠层定义', '器件布局', '电源回路布局', '地平面规划', '通信布线', '大电流路径检查', 'EMC布局检查', 'Layout评审', 'Gerber检查', 'EBOM发布'] },
  { id: 'proto', name: '样机制造与硬件实现', group: '样机实现', color: 'orange', pool: ['PCB制板', '物料齐套', '样机贴片', '样机改件', '首件检查', '分步上电', '电源轨确认', 'MCU烧录', '基础通信建立', '样机版本确认'] },
  { id: 'unit', name: '板级调试与单元验证', group: '集成验证', color: 'teal', pool: ['输入电源验证', 'DCDC/LDO验证', '时钟复位验证', 'SBC看门狗验证', 'CAN/LIN验证', '输入采样验证', '驱动输出验证', '电机驱动验证', '保护功能验证', '休眠唤醒验证', '上下电时序验证'] },
  { id: 'integration', name: '软件联调与系统集成', group: '集成验证', color: 'teal', pool: ['底层驱动联调', 'SBC联调', 'CAN/LIN联调', '诊断联调', '网络管理联调', '休眠唤醒联调', '电机控制联调', '故障诊断联调', 'Bootloader验证', 'EOL功能验证'] },
  { id: 'dv', name: 'DV设计验证', group: '设计验证', color: 'green', pool: ['电性能测试', '静态功耗测试', '电源瞬态测试', '反接与Jump Start', 'Load Dump', '短路过流测试', 'BCI/DBCI', 'ESD', '辐射发射', '传导发射', 'MFE', '高低温', '温度循环', '振动冲击', '耐久'] },
  { id: 'pv', name: 'PV与生产验证', group: '设计验证', color: 'green', pool: ['量产工艺验证', 'EOL测试验证', '烧录流程验证', 'ICT/FCT验证', '产线限值确认', '工装夹具验证', '追溯信息确认', 'PV样件测试', '量产BOM确认', '制造问题关闭'] },
  { id: 'release', name: '客户确认与量产放行', group: '客户放行', color: 'darkgreen', pool: ['客户样件提交', '客户问题跟踪', '客户偏差认可', 'PPAP资料', '设计问题关闭', '测试问题关闭', 'BOM冻结', '图纸冻结', '软硬件版本冻结', '量产放行评审', 'Lessons Learned', '项目归档'] },
];

export const ECR_STAGES: EcrStageDef[] = [
  { code: 'S0', legacyCode: 'P0', name: '需求分析', cost: 0, costText: '变更代价：低', mandatory: ['开ECR变更单', '更新HW需求规格书', '同步项目经理'] },
  { code: 'S1', legacyCode: 'P1', name: '系统/架构设计', cost: 0, costText: '变更代价：低', mandatory: ['开ECR变更单', '更新硬件架构图', '评估接口影响', '同步软件团队'] },
  { code: 'S2', legacyCode: 'P2', name: '原理图设计', cost: 1, costText: '变更代价：中', mandatory: ['开ECR变更单', '更新SCH & BOM', '更新WCCA', '组织设计评审'] },
  { code: 'S3', legacyCode: 'P3', name: 'PCB Layout', cost: 1, costText: '变更代价：中', mandatory: ['开ECR变更单', '更新Gerber & 装配图', 'DFM重审', '确认打样计划'] },
  { code: 'S4', legacyCode: 'P4', name: 'A样制作与验证', cost: 2, costText: '变更代价：高', mandatory: ['开ECR变更单', '样品版本升级（如A1→A2）', '评估回归测试范围', '更新DFMEA', '同步备料变更'] },
  { code: 'S5', legacyCode: 'P5', name: 'B样 / DVT', cost: 2, costText: '变更代价：很高', mandatory: ['开ECR变更单', '客户偏差申请（如影响交付）', 'DFMEA全量更新', '回归测试+EMC重测评估', '更新PPAP文件影响评估'] },
  { code: 'S6', legacyCode: 'P6', name: 'DV验证', cost: 3, costText: '变更代价：极高', mandatory: ['开ECR+客户书面确认', 'PPAP影响全面评估', '客户正式通知', 'DV回归测试计划', '可靠性测试影响评估'] },
  { code: 'S7', legacyCode: 'P7', name: 'PV验证', cost: 3, costText: '原则上禁止变更', mandatory: ['需获得客户总监级书面批准', 'PPAP全量重做评估', 'ECR+紧急变更流程', '产线影响评估'] },
  { code: 'S8', legacyCode: 'P8', name: 'SOP量产', cost: 3, costText: 'BOM已冻结，需走ECN', mandatory: ['走ECN（工程变更通知）流程', '客户VAVE/ECN批准', '产线、供应商全同步', 'PPAP重新提交'] },
];

export const ECR_TRIGGERS: EcrTriggerDef[] = [
  { code: 'T01', name: '元器件替换 / EOL', desc: '芯片停产、替代料引入、成本优化换料' },
  { code: 'T02', name: '原理图设计变更', desc: '拓扑修改、新增保护电路、Pin脚重分配' },
  { code: 'T03', name: 'PCB Layout变更', desc: '走线修改、器件搬移、层叠调整' },
  { code: 'T04', name: 'Pre-EMC测试失效', desc: 'LISN超标、辐射超标、BCI/DBCI失效' },
  { code: 'T05', name: '正式EMC测试失效', desc: 'ISO 11452 / CISPR 25失效' },
  { code: 'T06', name: '功能测试失效', desc: '硬件功能不满足需求、信号异常' },
  { code: 'T07', name: '可靠性测试失效', desc: '高低温、振动、寿命测试失效' },
  { code: 'T08', name: '客户需求变更', desc: '接口电压变更、新增功能需求' },
  { code: 'T09', name: '供应商工艺变更', desc: 'PCB板材变更、表面处理变更' },
  { code: 'T10', name: 'DFMEA/FMEA更新', desc: '新增失效模式、风险重评估' },
  { code: 'T11', name: 'WCCA超限', desc: '最坏情况分析不通过，需调整参数' },
  { code: 'T12', name: '散热/热设计问题', desc: '热仿真超温、实测温升超标' },
  { code: 'T13', name: 'ESD/浪涌防护不足', desc: 'ESD测试失效、过压损坏器件' },
  { code: 'T14', name: '软硬件接口变更', desc: 'IO电平、时序、协议参数变化' },
  { code: 'T15', name: 'PPAP/APQP文件不符', desc: '客户审核发现文件缺失/不一致' },
];

export const ECR_DOCS: EcrDocDef[] = [
  { name: 'HW需求规格书', owner: 'HW工程师', m: { T01: 0, T02: 1, T03: 0, T04: 0, T05: 0, T06: 2, T07: 1, T08: 2, T09: 0, T10: 1, T11: 0, T12: 1, T13: 1, T14: 2, T15: 1 } },
  { name: '硬件架构图', owner: 'HW工程师', m: { T01: 0, T02: 1, T03: 0, T04: 1, T05: 1, T06: 1, T07: 0, T08: 2, T09: 0, T10: 1, T11: 0, T12: 0, T13: 1, T14: 2, T15: 0 } },
  { name: '原理图 SCH', owner: 'HW工程师', m: { T01: 2, T02: 2, T03: 0, T04: 2, T05: 2, T06: 2, T07: 1, T08: 2, T09: 1, T10: 1, T11: 2, T12: 1, T13: 2, T14: 2, T15: 1 } },
  { name: 'BOM', owner: 'HW工程师', m: { T01: 2, T02: 2, T03: 1, T04: 2, T05: 2, T06: 2, T07: 1, T08: 2, T09: 1, T10: 0, T11: 1, T12: 1, T13: 2, T14: 1, T15: 2 } },
  { name: 'PCB Gerber', owner: 'PCB工程师', m: { T01: 1, T02: 1, T03: 2, T04: 2, T05: 2, T06: 1, T07: 1, T08: 1, T09: 2, T10: 0, T11: 1, T12: 2, T13: 1, T14: 0, T15: 0 } },
  { name: 'PCB装配图 / 丝印', owner: 'PCB工程师', m: { T01: 1, T02: 0, T03: 2, T04: 1, T05: 1, T06: 0, T07: 0, T08: 0, T09: 1, T10: 0, T11: 0, T12: 1, T13: 0, T14: 0, T15: 0 } },
  { name: 'WCCA最坏情况分析', owner: 'HW工程师', m: { T01: 2, T02: 2, T03: 0, T04: 1, T05: 1, T06: 2, T07: 0, T08: 2, T09: 0, T10: 1, T11: 2, T12: 0, T13: 2, T14: 1, T15: 0 } },
  { name: 'DFMEA', owner: 'HW工程师/DRE', m: { T01: 2, T02: 2, T03: 1, T04: 2, T05: 2, T06: 2, T07: 2, T08: 2, T09: 1, T10: 2, T11: 2, T12: 2, T13: 2, T14: 2, T15: 1 } },
  { name: 'DVP测试计划', owner: '测试工程师', m: { T01: 1, T02: 1, T03: 0, T04: 2, T05: 2, T06: 2, T07: 2, T08: 2, T09: 0, T10: 1, T11: 1, T12: 2, T13: 2, T14: 2, T15: 1 } },
  { name: '硬件测试规范/用例', owner: '测试工程师', m: { T01: 1, T02: 1, T03: 0, T04: 2, T05: 2, T06: 2, T07: 2, T08: 2, T09: 0, T10: 1, T11: 1, T12: 2, T13: 2, T14: 2, T15: 2 } },
  { name: '硬件测试报告', owner: '测试工程师', m: { T01: 2, T02: 2, T03: 2, T04: 2, T05: 2, T06: 2, T07: 2, T08: 2, T09: 2, T10: 2, T11: 2, T12: 2, T13: 2, T14: 2, T15: 2 } },
  { name: 'EMC测试报告', owner: 'EMC工程师', m: { T01: 1, T02: 1, T03: 1, T04: 2, T05: 2, T06: 0, T07: 0, T08: 1, T09: 1, T10: 0, T11: 0, T12: 0, T13: 1, T14: 1, T15: 1 } },
  { name: '热仿真/热分析报告', owner: 'HW/可靠性工程师', m: { T01: 1, T02: 1, T03: 1, T04: 0, T05: 0, T06: 0, T07: 1, T08: 0, T09: 1, T10: 0, T11: 0, T12: 2, T13: 0, T14: 0, T15: 0 } },
  { name: 'ECR / ECN 变更单', owner: 'HW工程师', m: { T01: 2, T02: 2, T03: 2, T04: 2, T05: 2, T06: 2, T07: 2, T08: 2, T09: 2, T10: 2, T11: 2, T12: 2, T13: 2, T14: 2, T15: 2 } },
  { name: '样品版本记录', owner: 'HW工程师/QA', m: { T01: 2, T02: 2, T03: 2, T04: 2, T05: 2, T06: 2, T07: 2, T08: 2, T09: 2, T10: 1, T11: 2, T12: 2, T13: 2, T14: 2, T15: 1 } },
  { name: 'PPAP文件包', owner: 'QA/DRE', m: { T01: 1, T02: 1, T03: 1, T04: 1, T05: 1, T06: 1, T07: 1, T08: 1, T09: 2, T10: 1, T11: 1, T12: 1, T13: 1, T14: 1, T15: 2 } },
  { name: '接口控制文档 ICD', owner: 'HW工程师', m: { T01: 0, T02: 1, T03: 0, T04: 0, T05: 0, T06: 1, T07: 0, T08: 2, T09: 0, T10: 0, T11: 0, T12: 0, T13: 0, T14: 2, T15: 0 } },
  { name: '软件接口需求 SWR', owner: 'HW/SW工程师', m: { T01: 1, T02: 1, T03: 0, T04: 0, T05: 0, T06: 2, T07: 0, T08: 2, T09: 0, T10: 0, T11: 0, T12: 0, T13: 0, T14: 2, T15: 0 } },
  { name: '备料/采购BOM', owner: '采购/PM', m: { T01: 2, T02: 2, T03: 1, T04: 2, T05: 2, T06: 2, T07: 1, T08: 2, T09: 1, T10: 0, T11: 1, T12: 1, T13: 2, T14: 1, T15: 2 } },
  { name: '项目进度计划', owner: '项目经理PM', m: { T01: 1, T02: 1, T03: 1, T04: 2, T05: 2, T06: 2, T07: 2, T08: 2, T09: 1, T10: 1, T11: 1, T12: 1, T13: 1, T14: 1, T15: 1 } },
];

export const ECR_PERSONNEL: EcrPersonnelDef[] = [
  { role: 'HW工程师（主导）', acts: { T01: '主导替代料评估、更新SCH/BOM/WCCA', T02: '主导原理图修改、触发相关评审', T03: '确认封装/焊盘与Layout一致', T04: '分析EMC根因、制定整改方案', T05: '主导EMC整改、协调重测', T06: '分析功能失效根因、制定整改方案', T07: '分析失效模式、协调可靠性评估', T08: '评估需求可行性、更新设计文件', T09: '评估工艺变更对设计的影响', T10: '更新DFMEA、识别新风险', T11: '重新计算WCCA、调整元件参数', T12: '分析热问题、优化热设计', T13: '增加ESD/TVS保护、更新原理图', T14: '与SW确认接口参数、更新ICD', T15: '补全PPAP缺失文件' } },
  { role: 'PCB Layout工程师', acts: { T01: '确认替代料封装一致性', T02: '根据SCH变更更新Layout', T03: '主导PCB变更、组织DFM重审', T04: '调整滤波器布局/地平面/走线', T05: '按整改方案修改PCB布局', T06: '确认走线对信号完整性影响', T07: '评估PCB层叠/板材对可靠性影响', T09: '评估板材变更影响、更新Gerber', T12: '优化散热区域、热敏器件布局', T13: '优化ESD器件布局、缩短防护走线' } },
  { role: '项目经理 PM', acts: { T01: '同步备料变更、评估采购周期影响', T02: '评估进度影响、调整计划', T03: '评估打样周期、调整节点', T04: '同步EMC进展给客户', T05: '协调EMC实验室重测资源', T06: '评估进度影响', T07: '评估对DV/PV节点的影响', T08: '确认需求变更的工期影响', T10: '更新项目风险登记册', T11: '评估WCCA整改进度影响', T14: '协调SW/HW联调时间', T15: '推动PPAP文件齐套' } },
  { role: '采购 / SCM', acts: { T01: '替代料询价、交期确认、样品申请', T02: '新增物料备料询价', T04: '新增EMC滤波器件采购', T05: '新增整改元件采购', T12: '散热材料采购确认', T13: 'ESD/TVS器件采购' } },
  { role: '软件工程师 SW', acts: { T01: '评估替代芯片驱动兼容性', T02: '确认接口变化对驱动的影响', T06: '联合调试、确认功能边界', T08: '同步新需求、评估SW工作量', T14: '更新驱动及协议参数、重新联调' } },
  { role: 'EMC工程师', acts: { T01: '评估替代料对EMC的影响，确认是否需重测', T02: '评估原理图变更的EMC影响', T03: '评估走线变更EMC影响', T04: '主导Pre-EMC根因分析、整改方案', T05: '主导正式EMC整改、协调实验室', T08: '评估新功能/接口的EMC风险', T09: '评估板材变更对EMC的影响', T13: 'ESD整改后复测', T14: '评估新接口EMC风险' } },
  { role: '质量 QA / DRE', acts: { T01: '开特采单或偏差申请、版本控制', T02: 'ECR审批、版本管控', T03: 'ECR审批、Gerber版本控制', T04: '整改过程记录、测试报告归档', T05: 'EMC整改报告归档、客户提交', T06: '记录失效现象、开问题报告', T07: '开8D报告、可靠性测试归档', T08: '需求变更签署单归档', T09: '评估工艺变更对PPAP的影响', T10: '组织DFMEA评审会', T11: 'WCCA复审记录归档', T12: '热测试报告归档', T13: 'ESD测试报告归档', T14: '接口变更ECR归档', T15: '推动PPAP齐套并提交客户' } },
  { role: '可靠性工程师', acts: { T01: '评估替代料可靠性数据/AECQ认证', T07: '主导失效分析(FA)、可靠性建模', T09: '评估新工艺可靠性影响', T12: '主导热仿真分析、制定散热方案' } },
  { role: '测试/验证工程师', acts: { T01: '执行替代料回归测试', T02: '制定新测试用例、执行回归', T03: '执行板级功能/信号测试', T04: 'Pre-EMC整改验证、复测', T05: 'EMC整改后正式复测', T06: '分析失效用例、执行回归测试', T07: '制定可靠性补充测试方案', T08: '新增测试用例、执行验证', T09: '板材变更后可靠性测试', T10: '更新测试用例覆盖新失效模式', T11: 'WCCA修改后回归测试', T12: '热测试执行（红外+热电偶）', T13: 'ESD/浪涌重测', T14: '接口协议测试、联调测试', T15: '补充测试报告支撑PPAP' } },
  { role: '客户 / SQE', acts: { T01: '重大替代料变更需知会客户', T04: '同步EMC进展，必要时客户见证', T05: '正式EMC结果提交客户', T08: '需求变更确认签字', T15: 'PPAP文件审核批准' } },
];

export const STAGE_TRIGS: string[][] = [
  ['T08'],
  ['T08', 'T10', 'T14'],
  ['T01', 'T02', 'T08', 'T10', 'T11', 'T14'],
  ['T01', 'T02', 'T03', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14'],
  ['T01', 'T02', 'T03', 'T04', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15'],
  ['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15'],
  ['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15'],
  ['T01', 'T05', 'T06', 'T07', 'T08', 'T09', 'T15'],
  ['T01', 'T07', 'T09', 'T15'],
];

export const STAGE_DOC_NAMES: Array<string[] | null> = [
  ['HW需求规格书', 'ECR / ECN 变更单', '项目进度计划'],
  ['HW需求规格书', '硬件架构图', 'DFMEA', '接口控制文档 ICD', '软件接口需求 SWR', 'ECR / ECN 变更单', '项目进度计划'],
  ['HW需求规格书', '硬件架构图', '原理图 SCH', 'BOM', 'WCCA最坏情况分析', 'DFMEA', '接口控制文档 ICD', '软件接口需求 SWR', '备料/采购BOM', 'ECR / ECN 变更单', '项目进度计划'],
  ['HW需求规格书', '硬件架构图', '原理图 SCH', 'BOM', 'PCB Gerber', 'PCB装配图 / 丝印', 'WCCA最坏情况分析', 'DFMEA', '热仿真/热分析报告', '接口控制文档 ICD', '软件接口需求 SWR', '备料/采购BOM', 'ECR / ECN 变更单', '项目进度计划'],
  ['HW需求规格书', '硬件架构图', '原理图 SCH', 'BOM', 'PCB Gerber', 'PCB装配图 / 丝印', 'WCCA最坏情况分析', 'DFMEA', 'DVP测试计划', '硬件测试规范/用例', '硬件测试报告', 'EMC测试报告', '热仿真/热分析报告', '接口控制文档 ICD', '软件接口需求 SWR', '备料/采购BOM', 'ECR / ECN 变更单', '样品版本记录', '项目进度计划'],
  null,
  null,
  null,
  null,
];

export const STAGE_PERS_ROLES: Array<string[] | null> = [
  ['HW工程师（主导）', '项目经理 PM', '客户 / SQE'],
  ['HW工程师（主导）', '软件工程师 SW', '项目经理 PM', '质量 QA / DRE', '客户 / SQE'],
  ['HW工程师（主导）', '软件工程师 SW', '项目经理 PM', '采购 / SCM', '质量 QA / DRE', '可靠性工程师', '客户 / SQE'],
  ['HW工程师（主导）', 'PCB Layout工程师', '软件工程师 SW', '项目经理 PM', '采购 / SCM', 'EMC工程师', '质量 QA / DRE', '可靠性工程师', '测试/验证工程师', '客户 / SQE'],
  null,
  null,
  null,
  null,
  null,
];

export const TRIGGER_ACTIONS: Record<string, string[]> = {
  T01: ['完成替代料参数、封装及车规等级对比', '确认BOM、原理图和WCCA更新', '安排替代料样品验证及备料切换'],
  T02: ['完成原理图修改与ERC检查', '复核接口、保护、电源及时序影响', '组织原理图设计评审并确定回归测试范围'],
  T03: ['完成PCB布局布线及设计规则检查', '更新Gerber、装配图和钢网资料', '执行DFM复核并评估EMC/SI/PI影响'],
  T04: ['定位Pre-EMC失效频段、路径及工作模式', '实施整改并记录前后对比', '安排Pre-EMC复测并更新风险结论'],
  T05: ['建立正式EMC失效问题单及根因分析', '评估整改对硬件、软件和结构的影响', '安排正式复测并同步项目状态'],
  T06: ['复现功能失效并锁定边界条件', '完成根因分析和设计整改', '更新测试用例并执行回归验证'],
  T07: ['隔离可靠性失效样品并完成失效分析', '评估批次、寿命及设计裕量影响', '实施整改并制定可靠性复验计划'],
  T08: ['澄清客户需求、验收准则和适用版本', '完成需求到设计及验证的影响评估', '更新计划、交付物并完成变更评审'],
  T09: ['获取供应商工艺变更资料及差异清单', '评估材料、可靠性、制造和PPAP影响', '完成样件验证及供应商变更批准'],
  T10: ['更新失效模式、原因、控制措施和风险等级', '确认高风险项措施责任人与完成时间', '完成DFMEA评审和闭环记录'],
  T11: ['确认WCCA超限工况、容差和边界条件', '调整设计参数并重新计算裕量', '通过实测验证并更新WCCA报告'],
  T12: ['确认热点、工况和环境温度边界', '完成热设计整改与仿真/计算', '执行温升复测并确认降额裕量'],
  T13: ['定位ESD/浪涌耦合路径和薄弱器件', '优化保护、接地或滤波设计', '安排专项复测并更新保护设计结论'],
  T14: ['确认软硬件接口、电平、时序和协议差异', '同步软件并更新接口文件', '执行联合调试和接口回归测试'],
  T15: ['建立PPAP/APQP缺口清单', '补齐文件并核对版本一致性', '完成内部审核及客户重新提交'],
};

export const PROJECT_PHASES: ProjectPhase[] = [
  '需求',
  '设计',
  'A样',
  'B样/DVT',
  'DV',
  'PV',
  'SOP',
];

export const WORK_CATEGORIES = [
  '电源/功耗',
  'EMC/ESD',
  '驱动/功率',
  '通信接口',
  '原理图/PCB',
  '元器件/替代料',
  '样机/调试',
  'DV/PV测试',
  '需求/评审',
  '变更/ECR',
  '客户/量产',
  '综合事务',
];

export function ecrStageToProjectPhase(stage: EcrStageCode): ProjectPhase {
  switch (stage) {
    case 'S0':
    case 'S1':
      return '需求';
    case 'S2':
    case 'S3':
      return '设计';
    case 'S4':
      return 'A样';
    case 'S5':
      return 'B样/DVT';
    case 'S6':
      return 'DV';
    case 'S7':
      return 'PV';
    case 'S8':
      return 'SOP';
    default:
      return 'B样/DVT';
  }
}

export function projectPhaseToEcrStage(phase: ProjectPhase): EcrStageCode {
  switch (phase) {
    case '需求':
      return 'S0';
    case '设计':
      return 'S2';
    case 'A样':
      return 'S4';
    case 'B样/DVT':
      return 'S5';
    case 'DV':
      return 'S6';
    case 'PV':
      return 'S7';
    case 'SOP':
      return 'S8';
    default:
      return 'S5';
  }
}
