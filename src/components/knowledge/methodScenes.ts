const actions: Record<string, string> = {
  ct_01: '列出所需数据，写明最晚反馈时间和受影响的评审。',
  ct_02: '说明受阻的安排，请对方给出预计完成时间。',
  ct_03: '估算最早可交付时间，列出提前交付需要的资源。',
  ct_04: '列出手头任务，请安排人确认优先顺序。',
  ct_05: '摆出设计依据，请对方指出担心的具体工况。',
  ct_06: '标记尚未核实的信息，约定回复时间。',
  ct_07: '按专业拆分排查任务，约定各自的输出。',
  ct_08: '写下异议依据，提出一个可验证的方案。',
  ct_09: '把分歧整理成待决定事项，逐项确认缺失信息。',
  ct_10: '分开写出已验证事实和待验证假设。',
};

export function methodScenes(templates: {id: string; scene: string; template: string}[]) {
  return [
    {
      id: 'urgent_request',
      label: '被临时插单',
      subtitle: '先确认交期和会被挤掉的任务',
      script: '如果今天先完成这项，E68 复测将顺延到明天，请确认优先顺序。',
      scope: '新任务会影响已有交付时适用。涉及送样等固定节点时，记录确认人和调整后的日期。',
    },
    ...templates.map(item => ({
      id: 'scene_' + item.id,
      label: item.scene,
      subtitle: actions[item.id] || '确认当前事实，提出具体请求并约定反馈时间。',
      script: item.template,
      scope: '',
    })),
  ];
}
