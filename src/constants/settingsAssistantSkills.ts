/**
 * @file settingsAssistantSkills.ts
 * @updated 2026-11-16: Keeps concrete todos iconless while requiring icons for todo categories.
 * @updated 2026-11-16: Explains cross-category moves, merges and mandatory manual migration review.
 * @updated 2026-11-16: Uses retained defaults as current context after the user's keep/clear choice.
 * @updated 2026-11-15: Allows reviewed unused-label deletions and program-guided default-system redesign.
 * @updated 2026-11-15: Explains id-only updates and explicit refs for colliding existing IDs.
 * @updated 2026-11-11: Adds guided goal-series and achievement-bottle rule skills.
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
  { id: 'activity_system', title: '活动与关联体系', available: true, description: '共同讨论完整体系，按程序判定重拟默认标签；明确列出删除，用户确认后设置。' },
  { id: 'time_blocks', title: '时间块场景', available: true, description: '讨论作息、时间块和休息，预览确认场景分组、时间段、卡片与切换规则。' },
  { id: 'goal_breakdown', title: '目标拆解', available: true, description: '共同拆解目标系列和阶段目标，预览指标、时间范围、领域和筛选后确认保存。' },
  { id: 'achievement_rules', title: '成就瓶规则', available: true, description: '讨论光点规则，预览后确认；应用按规则重新计算当前瓶快照。' }
] as const;

export const ACTIVITY_SYSTEM_SKILL = {
  id: 'activity_system', version: 1, title: '活动与关联体系',
  workflow: [
    '先了解用户的生活角色、常见活动、长期关注方向、近期项目；每次只问最必要的问题，和用户共同讨论。',
    '先读取setup.structure核对已有分类、活动、领域、待办分类和待办。应用自动续页；truncated=false才表示所选视图已读完。按countsByKind区分各类数量，不能把totalCount称为活动数。',
    '如大集合仍有截断，使用kinds分别读取，例如["category","activity"]、["scope"]、["todoCategory","todo"]；读取本身无需再次征得同意，不要停在第一页后说无法读全或让用户授权下一轮再查。按需读取icons.catalog。',
    '先看程序提供的setupProfile和setup.structure。isNewUser=true表示用户保留了内置标签，且日志为空或仍是完整初始示例；这些默认项是用户选择保留的当前应用配置，需要作为上下文读取，但它们不用于推断用户的职业、生活或真实计划。若用户选择了清空，setup.structure自然为空。',
    '新用户的新增对象仍提供唯一ref；同名默认项由程序在本机安全复用。未在方案中明确删除的保留项不会自动清空。无论保留还是清空，都按应用当前真实体系讨论和调整，不做额外上下文裁剪。',
    '区分标签分类 Category、具体活动 Activity、长期方向 Scope、待办分类 TodoCategory 和具体待办 TodoItem。',
    '整理有用、不过度细分的体系，允许用户调整。待办的活动和默认领域、活动到领域的自动关联都要落到真实字段。',
    '标签分类、活动、领域和待办分类都提供 icon（emoji，自行选择，无需emoji参考目录）和 uiIcon（ui:类型，从已读取的图标目录选择）；具体待办不提供 icon 或 uiIcon。图像编号是目录信息，不是可直接存储的 uiIcon。',
    '保留未要求改动的原有信息和关系；修改现有对象必须提供其真实 id，ref 是本方案唯一的简短临时引用。新增对象必须提供ref；已有对象省略ref时使用id，但若id不符合ref格式或与本方案其他ref重名，必须显式提供不同的ref。',
    '真实ID按对象类型区分：标签分类study与待办分类study、活动dev与待办分类dev可以同时存在。不要改写旧ID消除这种合法重用；每个对象使用本方案唯一ref，关联字段按其目标类型解析。',
    '已有活动可以跨分类移动：在目标分类activities中提供活动真实id，保持同一ID，应用会迁移历史记录、待办、计时和其他配置的分类引用。不要用新建同名活动代替移动，来源活动只出现一次。属性定义、选项ID和归档状态保留。',
    '合并使用merges:[{sourceActivityId:"来源真实ID",targetActivityRef:"目标活动ref或真实ID"}]。目标可以是已有活动或本方案新活动，必须保留且未归档；不能循环合并或同时修改来源。应用迁移引用并转移属性定义和选项；属性ID冲突需先明确映射。',
    '可以建议删除不用的活动或分类，但必须先询问并明确列在完整方案的拟删除清单。deletions只支持{kind:"category"或"activity",id:"真实ID"}；已移动的子活动保留，未迁移的剩余活动随分类删除。已有引用的活动必须提供移动或合并目标，程序拦截无替代目标的直接删除；不要为了绕过保护另建同名标签。',
    'deletionAvailability.canDelete=false表示不能无迁移直接删除，不等于禁止调整。可以在方案中明确移动或合并目标，再删除已清空的来源分类；名称筛选引用也会纳入迁移预览。不再因分类被筛选引用而一律拒绝。没有替代目标的已引用活动不能直接丢弃。',
    '移动、合并或名称变化可能影响历史分组和统计，应用会展示记录/待办/计时/规则/场景等影响数量及名称筛选改写。方案先正常讨论，用户在预览中手动勾选确认迁移后应用；普通“确认执行”不会跳过迁移提醒。不得声称尚未确认的历史引用已迁移。',
    '讨论阶段正常用reply/clarify回答，不要在用户需求尚不明确时直接生成大模板；不能编造用户已有的客户项目、交期或任务。准备好后返回kind=proposal作为只读草案，应用用普通语言完整列出四部分、删除清单和迁移影响。普通方案可按钮或明确回复确认执行；迁移方案必须在预览中手动勾选确认后应用。模型没有执行工具，也不能推断用户同意。',
    '本技能可新增/修改对象、移动或合并活动及删除已清理引用的分类/活动。不删除领域或待办，不改变现有任务完成状态或日期；目标/场景/成就只迁移相关引用和筛选，不擅自改其他设置。未列入deletions或merges的旧对象保留，删除必须明确列出。'
  ],
  schema: {
    kind: 'proposal',
    proposal: {
      title: '方案标题',
      categories: [{ ref: 'cat1', id: '可选，现有分类真实ID', name: '学习', icon: '🎓', uiIcon: 'ui:study', activities: [{ ref: 'act1', name: '阅读', icon: '📖', uiIcon: 'ui:book' }] }],
      scopes: [{ ref: 'scope1', name: '终身学习', icon: '📚', uiIcon: 'ui:wisdom' }],
      todoCategories: [{ ref: 'project1', name: '阅读计划', icon: '📚', uiIcon: 'ui:book' }],
      todos: [{ ref: 'todo1', name: '读完当前书籍', categoryRef: 'project1', activityRef: 'act1', scopeRefs: ['scope1'] }],
      links: [{ activityRef: 'act1', scopeRef: 'scope1' }],
      deletions: [], merges: []
    }
  },
  constraints: '可选id省略时表示新增；引用可以是本方案ref或现有真实ID。具体待办不设置图标，图标由所属待办分类承载。每组数组可为空。最多80个对象，不提供未经用户讨论的巨大默认模板。已有对象的其他字段由应用保留。'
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

export const GOAL_BREAKDOWN_SKILL = {
  id: 'goal_breakdown', version: 1, title: '目标拆解',
  workflow: [
    '先询问用户想达成的结果、可投入周期和可验证的阶段成果；一次只问必要问题，不替用户设定生活价值排序。',
    '先读取 goals.structure、scopes.catalog；当指标涉及活动或待办时，再读取 setup.structure 中相应类型。读取完整后再判断缺口。',
    '目标系列是 MajorGoal，阶段目标是 Goal。系列和阶段目标必须使用同一领域与统计指标；阶段目标按时间顺序拆解，整体时间覆盖系列目标。',
    '统计指标只使用 duration_raw、duration_weighted、duration_limit、task_count、frequency_days、record_count。三种时长目标值单位为秒；频率单位为天；其余单位为次数。不能把小时数直接填入时长 targetValue。',
    'startDate/endDate 使用 YYYY-MM-DD，startDate 不晚于 endDate。指标目标值必须是有限非负数。根据目标含义选择少而明确的统计筛选。',
    'filterActivityIds 必须使用 setup.structure 中存在且未归档的活动 ID；filterTodoCategories 和 filterTodoCategorySource 必须使用真实待办分类 ID。不得用名称代替 ID。filterExpression 只在用户确认具体规则含义后设置。',
    '提案按增量新增或更新，不删除/归档目标、不改变系列归属、不改目标状态，不伪造完成进度。更新必须提供真实 id；省略未讨论字段以保留现值。',
    '系列筛选或指标变更可能影响所有阶段目标，必须将继承后的结果一并展示。任何不匹配的阶段目标都先讨论并调整，不能静默覆盖。',
    '不要声称已读取实际进度；当前技能只配置目标。准备好后返回 kind=goal_proposal。应用展示完整目标树，用户点击确认后才保存；你不能执行、确认或撤销。'
  ],
  schema: {
    kind: 'goal_proposal',
    proposal: {
      title: '完成博士论文的阶段拆解',
      majorGoals: [{ ref: 'thesis', title: '完成博士论文', scopeId: '从领域目录读取的ID', metric: 'duration_raw', targetValue: 360000, startDate: '2026-11-10', endDate: '2027-06-30' }],
      goals: [{ ref: 'chapter', title: '完成第三章', scopeId: '从领域目录读取的ID', metric: 'duration_raw', targetValue: 72000, startDate: '2026-11-10', endDate: '2026-12-31', majorGoalRef: 'thesis' }]
    }
  },
  constraints: 'majorGoals 最多12项，goals 最多48项，单方案对象总数最多60。ID/ref 必须符合已读取结构；同一系列的阶段目标需与系列领域和指标一致。'
};

export const ACHIEVEMENT_RULES_SKILL = {
  id: 'achievement_rules', version: 1, title: '成就瓶规则',
  workflow: [
    '询问用户希望鼓励哪些活动、完成哪些待办或日课，讨论每个统计单位产生或扣除多少光点。避免默认生成过度惩罚的规则。',
    '先读取 achievement.rules 和 setup.structure，核对已有规则及活动、领域、待办分类、日课组；日课组目标 ID 是组名而非模板 ID。',
    'targetType 使用 activity、scope、todoCategory、checkCategory、filterDuration。前三类的 targetIds 是真实 ID；checkCategory 使用日课组名；filterDuration 的 targetIds 必须为空并填写 filterExpression。',
    'activity、scope 和 filterDuration 的 unitAmount 单位是分钟；待办或日课的单位是完成项。deltaPerUnit 是正数，effectType 选择 earn 或 spend。按比例计算，可产生小数光点。',
    'includeSubtasks 仅用于待办分类，useCheckStreakMultiplier 仅用于日课分类。修改规则使用真实 id，省略 id 表示新增，不删除或调整启用状态。',
    '规则更改会使当前瓶已有日期的光点及成长快照重新计算，可能影响当前余额。与用户讨论影响后给出预览；归档瓶和兑换记录不通过此技能修改。',
    '返回 achievement_proposal 仅生成本机方案，用户确认后保存；你不能执行、确认或直接修改规则。'
  ],
  schema: { kind: 'achievement_proposal', proposal: { title: '阅读奖励', rules: [{ ref: 'reading', name: '阅读获得光点', effectType: 'earn', targetType: 'activity', targetIds: ['从活动结构读取的真实ID'], unitAmount: 30, deltaPerUnit: 1 }] } },
  constraints: '最多40条规则。修改时保留现有规则的启用状态、备注与属性经验配置。筛选表达式必须经过讨论。'
};
