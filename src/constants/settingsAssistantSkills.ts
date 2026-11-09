/**
 * @file settingsAssistantSkills.ts
 * @updated 2026-11-09: Lets the model select emoji independently of the uiicon reference catalog.
 * @updated 2026-11-09: Explains typed existing IDs versus globally unique proposal refs.
 * @updated 2026-11-09: Explicitly routes history-changing migrations outside the activity onboarding skill.
 * @updated 2026-11-09: Requires real structure coverage and independent task reads before diagnosing gaps.
 * @updated 2026-11-09: Enables the confirmed time-block scene planning skill.
 * @input Approved onboarding workflow and canonical activity-system proposal contract
 * @output Discoverable skill manifest and on-demand guidance
 * @pos Constants (Settings Assistant Skills)
 * @updated 2026-11-08: Implements the first guided activity-system skill with explicit confirmation.
 */
export const SETTINGS_ASSISTANT_SKILLS = [
  { id: 'activity_system', title: '活动与关联体系', available: true, description: '共同梳理分类、活动、领域、待办及关联，双图标方案预览后确认保存。' },
  { id: 'time_blocks', title: '时间块场景', available: true, description: '讨论作息、时间块和休息，预览确认场景分组、时间段、卡片与切换规则。' },
  { id: 'goal_breakdown', title: '目标拆解', available: false },
  { id: 'achievement_rules', title: '成就瓶规则', available: false }
] as const;

export const ACTIVITY_SYSTEM_SKILL = {
  id: 'activity_system', version: 1, title: '活动与关联体系',
  workflow: [
    '先了解用户的生活角色、常见活动、长期关注方向、近期项目；每次只问最必要的问题，和用户共同讨论。',
    '先读取setup.structure核对已有分类、活动、领域、待办分类和待办。应用自动续页；truncated=false才表示所选视图已读完。按countsByKind区分各类数量，不能把totalCount称为活动数。',
    '如大集合仍有截断，使用kinds分别读取，例如["category","activity"]、["scope"]、["todoCategory","todo"]；读取本身无需再次征得同意，不要停在第一页后说无法读全或让用户授权下一轮再查。按需读取icons.catalog。复用已有对象，不默认清空、重建或重复创建。',
    '区分标签分类 Category、具体活动 Activity、长期方向 Scope、待办分类 TodoCategory 和具体待办 TodoItem。',
    '整理有用、不过度细分的体系，允许用户调整。待办的活动和默认领域、活动到领域的自动关联都要落到真实字段。',
    '每个对象都提供 icon（emoji，自行选择，无需emoji参考目录）和 uiIcon（ui:类型，从已读取的图标目录选择）；图像编号是目录信息，不是可直接存储的 uiIcon。',
    '保留未要求改动的原有信息和关系；修改现有对象必须提供其真实 id，ref 是本方案唯一的简短临时引用。',
    '真实ID按对象类型区分：标签分类study与待办分类study、活动dev与待办分类dev可以同时存在。不要改写旧ID消除这种合法重用；每个对象使用本方案唯一ref，关联字段按其目标类型解析。',
    '现有活动必须保留ID和所属分类，保留活动属性定义、选项ID、归档状态等历史依赖。不能用新建同名标签替代旧标签，也不能通过改名实现合并。删除、合并、跨分类移动涉及迁移，告知用户到标签管理中操作。',
    '分类/活动/领域/待办改名可能影响按名称筛选的统计、目标、成就和自动打卡。应用会在预览、保存和撤销时核验；若因现有筛选引用被拒绝，说明需先处理对应规则，不要绕过检查或声称历史数据已迁移。',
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

export const TIME_BLOCKS_SKILL = {
  id: 'time_blocks', version: 1, title: '时间块场景',
  workflow: [
    '先询问起床/睡觉、固定工作学习时段、通勤、吃饭、休息及弹性时间，区分工作日、周末和特殊日期；每轮只问必要问题。',
    '按需读取 setup.structure、scenes.structure 与 icons.catalog。先复用已有标签/待办；缺少对应活动时先建议完成活动体系技能，不编造 ID。',
    '按时间块理论把一天分成用途清楚的连续时段，保留休息/转换缓冲，不强行塞满每天。时间块只表示安排与入口，不是已完成记录。',
    '和用户共同讨论后生成场景组与时间段。时间输入为四位 HHMM（存储由应用转成 HH:mm），日期为八位 YYYYMMDD。跨午夜如2300—0700；不使用2400或相同的起止时间。',
    '自动时间段不得重叠，可相接；确实需要并列的可选时段须明确 disableAutoSwitch=true，并告诉用户需手动选择。未覆盖的时间按现有应用逻辑显示，不声称留白会自动变为休息场景。',
    '分组 autoSwitch 支持 disabled、weekday、weekend、dateRange（startDate/endDate）、customWeekdays（weekdays=0至6，0为周日）；自动规则不能冲突。',
    'switchMode 和 activeGroupRef 仅在用户明确讨论过需要修改时提供；省略则保持。自动分组模式与时间段自动切换是两件事，不擅自改为永久手动模式。',
    'timer卡片提供真实activityId；todo卡片提供真实todoId，任务必须未结束且自身/父任务已关联可用活动；principle为无动作手写提示/休息说明。所有时间段和卡片均同时提供emoji和合法uiIcon。',
    '领域沿用已有活动到领域的自动关联和待办默认领域；场景卡片没有独立scope字段，不能伪造字段。不要创建无法操作的虚构日课/任务、应用启动、跳转或日志动作。',
    '现有组/时间段/卡片更新需真实id，不提供id则新增。数组为增量新增/修改，不删除未列出的既有对象；不改变既有卡片类型。如要全新日程，可新增一个命名清楚的分组。',
    '准备好后返回kind=scene_proposal。应用展示逐项时间、卡片入口和切换设置，只有用户点击确认才保存；你不启动卡片、计时、勾选、专注或补记。'
  ],
  schema: { kind: 'scene_proposal', proposal: {
    title: '工作日时间块', switchMode: 'auto', activeGroupRef: 'day',
    groups: [{ ref: 'day', name: '工作日', autoSwitch: { mode: 'weekday' }, timeSlots: [
      { ref: 'am', name: '上午专注', icon: '📖', uiIcon: 'ui:book', startTime: '0900', endTime: '1130', cards: [
        { ref: 'read', type: 'timer', title: '阅读', icon: '📖', uiIcon: 'ui:book', activityId: '从结构读取的真实活动ID', frontText: '从最重要的一件事开始' }
      ] },
      { ref: 'rest', name: '休息缓冲', icon: '☕', uiIcon: 'ui:coffee', startTime: '1130', endTime: '1200', cards: [
        { ref: 'pause', type: 'principle', title: '起身休息', icon: '☕', uiIcon: 'ui:coffee', frontText: '走动、喝水，留一点余量' }
      ] }
    ] }]
  } },
  constraints: '最多8组、每组24时间段、每段16卡片、总计100对象。模型不调用确认或执行工具。已有复杂日课/统计/应用卡片仍由场景编辑器管理并保留。'
};
