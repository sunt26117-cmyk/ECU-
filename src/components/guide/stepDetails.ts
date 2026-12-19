import { SCENE_GUIDES_SEED } from '../../data/sceneGuidesSeed';
import type { SceneGuide } from '../../types/schema';

interface StepDetail {
  title: string;
  input: string;
  evidence: string;
  riskIndices: number[];
}

const step = (title: string, input: string, evidence: string, ...riskIndices: number[]): StepDetail =>
  ({ title, input, evidence, riskIndices });

// Entries follow the order of the original seeded steps and risks.
const builtInDetails: Record<string, StepDetail[]> = {
  sg_kickoff: [
    step('提取关键指标', '客户 SOR、EMC 与环境测试标准', '硬件关键指标表', 0, 2),
    step('关闭需求疑问', '模糊项、冲突项及客户接口信息', '需求澄清清单及书面确认'),
    step('拟定硬件架构', '负载清单、接插件定义、目标成本', '架构框图、电源树、Pin 分配与成本初稿', 1, 3),
    step('冻结需求基线', '架构初稿与澄清记录', '签字的 HW 需求规格、ICD 初版与评审记录'),
  ],
  sg_component: [
    step('核对车规与降额', 'AEC-Q 等级、温度和负载边界', '认证及结温降额核对记录'),
    step('比较候选方案', '候选料规格书、极限值和封装资料', '选型参数与封装对比表', 0, 1, 2),
    step('核实供货', '候选料编号、数量和采购渠道', '生命周期、MOQ 与交期确认', 3),
    step('留档选型依据', '参数对比、认证和供货记录', '选型对比表、WCCA 依据和优选库申请'),
  ],
  sg_schematic: [
    step('绘制各功能回路', '已冻结架构、ICD/SWR、规格书和勘误表', '包含保护、供电、接口和采样的原理图', 1, 2, 3),
    step('完成极限计算', '原理图、器件极限参数和功耗目标', 'WCCA 计算书与功耗预算'),
    step('检查电气与时序', '原理图、引脚定义和时序要求', 'ERC 结果、未连接脚与时序核对记录', 0),
    step('评审并释放网表', '原理图、WCCA 和 ERC 记录', '评审关闭记录、网表、EBOM 与 DFMEA 初稿'),
  ],
  sg_pcb: [
    step('核查板框与结构', '结构 3D、安装孔图和 PCB 布局', '结构干涉检查记录'),
    step('审查高频回路', '叠层阻抗、原理图和走线约束', '开关环路、回流路径与阻抗检查记录', 2),
    step('确认载流与保护', '铜厚、过孔、保护器件与热设计资料', '载流、散热和 ESD 路径核对记录', 1),
    step('签发投板', 'Gerber、钻孔、丝印、装配图和板厂能力', '签核的投板包、DFM 报告和交期', 0, 3),
  ],
  sg_proto: [
    step('确认物料齐套', '发布 BOM、替代料清单、装配图和坐标文件', '齐套清单、替代料与 DNI 核对记录', 1),
    step('检验 SMT 首件', 'SMT 首件、装配图和器件极性资料', 'FAI 检查记录'),
    step('登记样机版本', '合格样机与数量分配计划', '唯一编号标签、版本与台账记录'),
    step('跟踪改件', '改件方案和受影响样机清单', '含位号与样机编号的改件履历', 0),
  ],
  sg_bringup: [
    step('测量电源轨阻值', '未上电样机、电源树和万用表', '各电源轨对地阻值记录'),
    step('限流首次上电', '通过断电检查的样机、限流电源与热像仪', '输入电流、温升与异常记录', 0),
    step('核对电源与时序', '示波器、电源树和复位条件', '电压、纹波、时序及复位波形', 1, 2),
    step('验证最小程序', '烧录器、最小测试程序和通信条件', '基本功能、休眠唤醒电流与问题清单'),
  ],
  sg_emc: [
    step('确认排期', 'EMC 规范、线束、负载箱与判定要求', '实验室排期、接线图和判定标准'),
    step('板级摸底', '工作样机、近场探头与监测软件', '热点频段、基准波形和通信及负载日志', 0),
    step('定位失效', '超标或失效工况、原始曲线和整改器件包', '单变量对比曲线及器件精确参数', 2, 3),
    step('复测归档', '已验证的整改方案和受影响项目清单', '复测报告、温升和瞬态压降记录、BOM/Layout 变更清单', 1),
  ],
  sg_customer_issue: [
    step('保全故障现场', '未拆改故障样机、车辆日志和版本信息', '现场照片、无损检查数据与触发工况', 0),
    step('设计排除实验', '正常与故障样机、复现工况和假设清单', '最小实验方案及排查记录'),
    step('验证根因', '候选根因、注入条件和整改措施', '可复现与可消除的双验证证据', 1),
    step('关闭并横展', '根因证据、整改和验证结果', '8D 闭环、横展排查清单与经验记录', 2),
  ],
  sg_alt_part: [
    step('对比关键参数', '原料与替代料规格书、认证和可靠性报告', '核心参数差异与初步风险表', 0, 1),
    step('核对封装工艺', '封装和 PCB 焊盘图、替代料实物', '封装、热阻与 SMT 兼容性核对'),
    step('完成差异验证', '风险表、替代料样品与验证边界', '电性能、高低温及必要的 EMC 回归报告'),
    step('办理变更切换', '参数差异表、回归报告及当前阶段', 'ECR 审批、更新后 BOM 及客户通知记录（如需）', 2),
  ],
  sg_ecr: [
    step('界定变更影响', '变更原因、技术方案与现有接口', '变更六问记录和初步影响范围'),
    step('查影响矩阵', '项目阶段、触发事件和变更方案', '文件更新与角色知会清单', 0),
    step('核对客户审批', '阶段、变更影响和客户审批要求', '客户通知、偏差或 PPAP 策略确认', 1),
    step('同步文件并关闭', '关联文件版本、审批与回归数据', 'ECR/ECN、同步文件和回归报告', 2),
  ],
  sg_mass_prod: [
    step('隔离并检查工装', '条码批次、产线不良统计、测试程序及限值', '批次隔离记录和工装核对结果', 0, 2),
    step('交叉定位问题域', '良品、不良品、不同工装及可替换器件', 'AB 交叉定位报告与来料批次记录', 1),
    step('制定围堵与整改', '交叉试验结果、全容差数据与受影响批次', '临时围堵与永久 ECN 方案'),
    step('验证并签核放行', '纠正方案、试产或回归数据与 QA 标准', 'QA 签核、良率跟踪和 DFMEA 更新'),
  ],
};

export function getGuideStepDetails(guide: SceneGuide) {
  const seed = guide.isBuiltin && SCENE_GUIDES_SEED.find((entry) => entry.id === guide.id);
  const linkedRisks = new Set<string>();
  const steps = guide.steps.map((text) => {
    if (!seed) return undefined;
    const detail = builtInDetails[seed.id]?.[seed.steps.indexOf(text)];
    if (!detail) return undefined;
    const risks = detail.riskIndices
      .map((index) => seed.commonPitfalls[index])
      .filter((risk) => guide.commonPitfalls.includes(risk));
    risks.forEach((risk) => linkedRisks.add(risk));
    return { ...detail, risks };
  });

  return { steps, generalRisks: guide.commonPitfalls.filter((risk) => !linkedRisks.has(risk)) };
}
