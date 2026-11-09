/**
 * @file settingsAssistantSkills.ts
 * @input Approved onboarding workflow and canonical activity-system proposal contract
 * @output Discoverable skill manifest and on-demand guidance
 * @pos Constants (Settings Assistant Skills)
 * @updated 2026-11-08: Implements the first guided activity-system skill with explicit confirmation.
 */
export const SETTINGS_ASSISTANT_SKILLS = [
  { id: 'activity_system', title: '活动与关联体系', available: true, description: '共同梳理分类、活动、领域、待办及关联，双图标方案预览后确认保存。' },
  { id: 'time_blocks', title: '时间块场景', available: false },
  { id: 'goal_breakdown', title: '目标拆解', available: false },
  { id: 'achievement_rules', title: '成就瓶规则', available: false }
] as const;

export const ACTIVITY_SYSTEM_SKILL = {
  id: 'activity_system', version: 1, title: '活动与关联体系',
  workflow: [
    '先了解用户的生活角色、常见活动、长期关注方向、近期项目；每次只问最必要的问题，和用户共同讨论。',
    '按需读取 setup.structure 和 icons.catalog。复用合适的已有对象，不默认清空、重建或重复创建。',
    '区分标签分类 Category、具体活动 Activity、长期方向 Scope、待办分类 TodoCategory 和具体待办 TodoItem。',
    '整理有用、不过度细分的体系，允许用户调整。待办的活动和默认领域、活动到领域的自动关联都要落到真实字段。',
    '每个对象都提供 icon（emoji）和 uiIcon（ui:类型），从已读取的图标目录选择；图像编号是目录信息，不是可直接存储的 uiIcon。',
    '保留未要求改动的原有信息和关系；修改现有对象必须提供其真实 id，ref 是本方案唯一的简短临时引用。',
    '准备好后返回 kind=proposal，应用会生成逐项预览。只有用户点击确认并设置才执行。你不能通过回复、工具调用或推断用户同意而自行保存。',
    '本技能仅新增/修改，不删除对象、不移动现有活动到另一分类、不改目标/场景/成就、也不修改现有任务的完成状态或日期。'
  ],
  schema: {
    kind: 'proposal',
    proposal: {
      title: '方案标题',
      categories: [{ ref: 'cat1', id: '可选，现有分类真实ID', name: '学习', icon: '🎓', uiIcon: 'ui:study', activities: [{ ref: 'act1', name: '阅读', icon: '📖', uiIcon: 'ui:book' }] }],
      scopes: [{ ref: 'scope1', name: '终身学习', icon: '📚', uiIcon: 'ui:wisdom' }],
      todoCategories: [{ ref: 'project1', name: '阅读计划', icon: '📚', uiIcon: 'ui:book' }],
      todos: [{ ref: 'todo1', name: '读完当前书籍', icon: '📖', uiIcon: 'ui:book', categoryRef: 'project1', activityRef: 'act1', scopeRefs: ['scope1'] }],
      links: [{ activityRef: 'act1', scopeRef: 'scope1' }]
    }
  },
  constraints: '可选id省略时表示新增；引用可以是本方案ref或现有真实ID。每组数组可为空。最多80个对象，不提供未经用户讨论的巨大默认模板。已有对象的其他字段由应用保留。'
};
