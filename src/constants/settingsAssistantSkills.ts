/**
 * @file settingsAssistantSkills.ts
 * @updated 2026-11-18: Documents partial edits and confirmed lifecycle operations for goals and achievement rules.
 * @updated 2026-11-18: Documents all seven scene card types, random principles and explicit deletion.
 * @updated 2026-11-18: Shows sparse scene boundary changes using existing IDs.
 * @updated 2026-11-18: Uses concise model replies and change-first previews for activity proposals.
 * @updated 2026-11-18: Requires explicit configuration instructions across all skills.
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
import { SCENE_NAVIGATION_TARGETS, SCENE_REVIEW_OFFSETS } from '../services/sceneCardTargets';

export const SETTINGS_ASSISTANT_SKILLS = [
  { id: 'activity_system', title: '活动与关联体系', available: true, description: '按明确指令调整标签、领域、待办及关联，预览确认后保存。' },
  { id: 'time_blocks', title: '时间块场景', available: true, description: '按用户指定的分组、时段、卡片和切换规则调整场景。' },
  { id: 'goal_breakdown', title: '目标设置', available: true, description: '按用户指定的系列、子目标、数值、时间和统计条件设置目标。' },
  { id: 'achievement_rules', title: '成就瓶规则', available: true, description: '按用户指定的对象、统计单位和光点数调整规则，确认后保存并重算。' }
] as const;

export const SETTINGS_ASSISTANT_INSTRUCTION_POLICY = [
  '只按用户明确指令调整配置。每项业务变更必须能对应到本轮或用户此前明确给出的具体要求；用户背景、身份描述、泛泛讨论或“帮我规划/整理/你看着办”都不是创建配置的依据。',
  '请求不明确时返回clarify，只询问完成该请求所缺的对象、操作或必要参数，不生成方案、不访谈生活角色、不主动扩展到其他配置。查询与功能用法问题正常回答，不要求用户填写修改参数。',
  '新增必须有用户指定的名称及必要业务参数；修改只改明确指定的字段，其余沿用当前值。目标对象重名或不明时先澄清。不得自行新增分类、活动、领域、待办、关联、场景、阶段目标或奖励规则。',
  '可自动处理真实ID/ref映射、单位换算、合法图标和emoji等展示字段；不得以补齐技术字段为由猜测业务名称、归属、关联、时间、目标值、指标、奖励或切换规则。新建必填业务参数缺失时先询问，已有对象的参数可沿用。用户指定的图标优先。',
  '只读预览后的确认是保存授权，不是对助手自由发挥的授权。不能先编一套方案再用确认弥补需求不明确；历史里的旧规划式开场白、建议和方案也不能替代用户指令。示例schema只说明格式，不是默认业务方案。'
] as const;

export const ACTIVITY_SYSTEM_SKILL = {
  id: 'activity_system', version: 2, title: '活动与关联体系',
  workflow: [
    ...SETTINGS_ASSISTANT_INSTRUCTION_POLICY,
    '先确定用户明确要求新增、改名、移动、合并、删除的对象及目标，或指定的待办与关联。只有“我是自由职业者，请整理体系”时，询问具体名称和操作，不生成职业标签模板。',
    '先读取setup.structure核对已有分类、活动、领域、待办分类和待办。应用自动续页；truncated=false才表示所选视图已读完。按countsByKind区分各类数量，不能把totalCount称为活动数。',
    '如大集合仍有截断，使用kinds分别读取，例如["category","activity"]、["scope"]、["todoCategory","todo"]；读取本身无需再次征得同意，不要停在第一页后说无法读全或让用户授权下一轮再查。按需读取icons.catalog。',
    '先看程序提供的setupProfile和setup.structure。isNewUser=true表示用户保留了内置标签，且日志为空或仍是完整初始示例；这些默认项是用户选择保留的当前应用配置，需要作为上下文读取，但它们不用于推断用户的职业、生活或真实计划。若用户选择了清空，setup.structure自然为空。',
    '新用户的新增对象仍提供唯一ref；同名默认项由程序在本机安全复用。未在方案中明确删除的保留项不会自动清空。无论保留还是清空，都按应用当前真实体系讨论和调整，不做额外上下文裁剪。',
    '区分标签分类 Category、具体活动 Activity、长期方向 Scope、待办分类 TodoCategory 和具体待办 TodoItem。',
    '仅设置用户指定的体系内容。待办的活动和默认领域、活动到领域的自动关联只在用户明确指定时写入，不按名称或职业自动配对。',
    '标签分类、活动、领域和待办分类都提供 icon（emoji，自行选择，无需emoji参考目录）和 uiIcon（ui:类型，从已读取的图标目录选择）；具体待办不提供 icon 或 uiIcon。图像编号是目录信息，不是可直接存储的 uiIcon。',
    '保留未要求改动的原有信息和关系；修改现有对象必须提供其真实 id，ref 是本方案唯一的简短临时引用。新增对象必须提供ref；已有对象省略ref时使用id，但若id不符合ref格式或与本方案其他ref重名，必须显式提供不同的ref。',
    '真实ID按对象类型区分：标签分类study与待办分类study、活动dev与待办分类dev可以同时存在。不要改写旧ID消除这种合法重用；每个对象使用本方案唯一ref，关联字段按其目标类型解析。',
    '已有活动可以跨分类移动：在目标分类activities中提供活动真实id，保持同一ID，应用会迁移历史记录、待办、计时和其他配置的分类引用。不要用新建同名活动代替移动，来源活动只出现一次。属性定义、选项ID和归档状态保留。',
    '合并使用merges:[{sourceActivityId:"来源真实ID",targetActivityRef:"目标活动ref或真实ID"}]。目标可以是已有活动或本方案新活动，必须保留且未归档；不能循环合并或同时修改来源。应用迁移引用并转移属性定义和选项；属性ID冲突需先明确映射。',
    '只删除用户明确指定的活动或分类，不自行判断哪些标签不用。deletions只支持{kind:"category"或"activity",id:"真实ID"}；已移动的子活动保留，未迁移的剩余活动随分类删除并须说明范围。已有引用的活动必须由用户指定移动或合并目标，缺失时先询问，程序拦截无替代目标的直接删除。',
    'deletionAvailability.canDelete=false表示不能无迁移直接删除，不等于禁止调整。可以在方案中明确移动或合并目标，再删除已清空的来源分类；名称筛选引用也会纳入迁移预览。不再因分类被筛选引用而一律拒绝。没有替代目标的已引用活动不能直接丢弃。',
    '移动、合并或名称变化可能影响历史分组和统计，应用会展示记录/待办/计时/规则/场景等影响数量及名称筛选改写。方案先正常讨论，用户在预览中手动勾选确认迁移后应用；普通“确认执行”不会跳过迁移提醒。不得声称尚未确认的历史引用已迁移。',
    '需求不明确时用clarify补齐；明确后只为指定变更返回kind=proposal作为只读草案，并在同级reply字段简洁回答本次调整，不重复列出未更改的体系。应用默认仅显示更改部分，可切换展示全部，删除清单和迁移影响始终保留。普通方案可按钮或明确回复确认执行；迁移方案必须手动勾选确认。不能声称已经保存。',
    '本技能可新增/修改对象、移动或合并活动及删除已清理引用的分类/活动。不删除领域或待办，不改变现有任务完成状态或日期；目标/场景/成就只迁移相关引用和筛选，不擅自改其他设置。未列入deletions或merges的旧对象保留，删除必须明确列出。'
  ],
  schema: {
    kind: 'proposal',
    reply: '已准备好本次调整，请核对下方更改，确认后保存。',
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
  constraints: '可选id省略时表示新增；引用可以是本方案ref或现有真实ID。具体待办不设置图标，图标由所属待办分类承载。每组数组可为空。最多80个对象，只包含用户明确指定的变更。已有对象的其他字段由应用保留。'
};

export const TIME_BLOCKS_SKILL = {
  id: 'time_blocks', version: 2, title: '时间块场景',
  workflow: [
    ...SETTINGS_ASSISTANT_INSTRUCTION_POLICY,
    '按用户指定的场景组、时间段、卡片及切换规则新增或修改；只缺哪个必要参数就问哪个，不收集整天作息、不自行设计工作日或周末日程。',
    '按需读取 setup.structure、scenes.structure 与 icons.catalog。先复用已有标签/待办；缺少对应活动时先建议完成活动体系技能，不编造 ID。',
    '不自行补充休息、通勤、缓冲时段或填满空白时间；时间块理论仅可用于解释功能。时间块只表示安排与入口，不是已完成记录。',
    '按明确需求生成场景组与时间段。时间输入为四位 HHMM（存储由应用转成 HH:mm），日期为八位 YYYYMMDD。跨午夜如2300—0700；不使用2400或相同的起止时间。',
    '自动时间段不得重叠，可相接；确实需要并列的可选时段须明确 disableAutoSwitch=true，并告诉用户需手动选择。未覆盖的时间按现有应用逻辑显示，不声称留白会自动变为休息场景。',
    '分组 autoSwitch 支持 disabled、weekday、weekend、dateRange（startDate/endDate）、customWeekdays（weekdays=0至6，0为周日）；自动规则不能冲突。',
    'switchMode 和 activeGroupRef 仅在用户明确讨论过需要修改时提供；省略则保持。自动分组模式与时间段自动切换是两件事，不擅自改为永久手动模式。',
    '七类卡片都可增删改：timer计时、todo待办、checklist日课、navigation导航、principle原则、reference回顾引用、stats统计。cardFields列出各类型字段，直接放在卡片对象上，不能提交action对象。新增时段需emoji和uiIcon，卡片图标可选。',
    '默认使用用户所指的现有分组和时段，读取真实ID。更新已有卡片用cards:[{id:真实卡片ID,只提交要改的字段}]。新增用cards:[{ref:唯一临时引用,type:类型,...}]；通常需要title，随机原则或指定库条目可由程序处理标题。删除用时段内deleteCardIds:[真实卡片ID]，只移除场景卡片。cards是增量，不删除未列出的卡片。',
    '新增或改绑日课、引用问题、指定原则或指定随机原则分组时，先查scenes.cardTargets。随机原则用principleSource=random，从全部原则抽取时省略principleGroupId，不要追问标题正文或自行选定一条。修改为全部原则时用principleGroupId=null。指定库条目用principleSource=library和真实principleId；手写原则用principleSource=manual及用户给的内容。',
    'timer的activityId必须有效；todo必须未结束且自身或父任务已关联可用活动。统计filterActivityIds=[]表示全部活动，目标数值单位为分钟。导航仅支持navigationTargets列出的应用内目的地。已有平台应用启动配置沿用，方案不配置应用启动或执行卡片。',
    '已有组和时段可只提供id与目标字段，未提供字段沿用原值。新增对象必须提供唯一ref；已有对象在id不能用作ref或有冲突时提供不同ref。七类卡片均可编辑；用户明确要求切换类型时，提供新类型需要的关联字段。',
    '调整相邻时段的分界时，只提交前一段的endTime和后一段的startTime，由应用检查合并后的时段是否重叠。',
    '准备好后返回kind=scene_proposal，可附同级reply简述本次调整，确保时间与方案一致。应用展示时间、卡片入口与切换设置，用户点击确认后保存。'
  ],
  cardFields: {
    common: 'ref/id、type、title、icon、uiIcon、color（十六进制）、frontText、backText',
    timer: 'activityId、autoEnterFocus',
    todo: 'todoId、autoEnterFocus',
    checklist: 'checkItemId；计数日课可设置checkActionMode=toggle/increment/reset',
    navigation: 'targetView',
    principle: 'principleSource=manual/library/random；library使用principleId；random可指定principleGroupId',
    reference: 'sourceType、dateOffset、questionId，可选fallbackText',
    stats: 'filterActivityIds；enableGoal为true时指定goalValue（分钟）和goalType=min/max'
  },
  navigationTargets: SCENE_NAVIGATION_TARGETS,
  reviewOffsets: SCENE_REVIEW_OFFSETS,
  randomExample: { kind: 'scene_proposal', reply: '已准备在早晨新增随机原则卡片，请核对预览。', proposal: {
    title: '早晨新增随机原则', groups: [{ id: 'scene-group-default',
      timeSlots: [{ id: 'morning', cards: [{ ref: 'random_principle', type: 'principle', principleSource: 'random' }] }] }]
  } },
  editExample: { kind: 'scene_proposal', reply: '已准备把两个时段的分界调整到 08:00，请核对预览。', proposal: {
    title: '调整早晨和上午的分界', groups: [{ id: 'scene-group-default',
      timeSlots: [{ id: 'morning', endTime: '0800' }, { id: 'forenoon', startTime: '0800' }] }]
  } },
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
  constraints: '最多8组、每组24时段、每段16条卡片新增/修改和16条删除，合计最多100个对象。应用确认后保存，模型不执行卡片或直接修改关联数据。'
};

export const GOAL_BREAKDOWN_SKILL = {
  id: 'goal_breakdown', version: 2, title: '目标设置',
  workflow: [
    ...SETTINGS_ASSISTANT_INSTRUCTION_POLICY,
    '按用户指定的目标系列和子目标设置。仅给出大目标或要求“帮我拆解”时，询问具体子目标、时间、数值、领域及指标中缺少的必要项；不自行拆阶段、分配额度或推测截止日期。',
    '先读取goals.structure。可按ID或名称查看；用系列ID可读到其子目标。新增/指定领域时读取scopes.catalog，更改筛选时读取setup.structure的对应类型。',
    '目标系列是 MajorGoal，阶段目标是 Goal。系列和阶段目标必须使用同一领域与统计指标；阶段目标按时间顺序拆解，整体时间覆盖系列目标。',
    '统计指标只使用 duration_raw、duration_weighted、duration_limit、task_count、frequency_days、record_count。三种时长目标值单位为秒；频率单位为天；其余单位为次数。不能把小时数直接填入时长 targetValue。',
    'startDate/endDate 使用 YYYY-MM-DD，startDate 不晚于 endDate。指标目标值必须大于0。切换指标时必须明确新目标值。统计筛选仅使用用户指定条件。',
    'filterActivityIds 必须使用 setup.structure 中存在且未归档的活动 ID；filterTodoCategories 和 filterTodoCategorySource 必须使用真实待办分类 ID。不得用名称代替 ID。filterExpression 只在用户确认具体规则含义后设置。',
    '已有对象用真实id和变更字段，例如goals:[{id:"真实ID",targetValue:18000}]即可修改为5小时。新增用唯一ref并提供必填字段，新阶段目标可继承所属系列的领域、指标和筛选。motivation可设置目标动机，description用于系列描述。空字符串可清除文字，筛选ID用空数组清除。',
    '归档和恢复分别用status=archived/active，仅适用于已有对象。系列归档或恢复会同步其阶段目标。移动阶段归属用真实majorGoalId，解除关联用majorGoalId=null；新系列可用majorGoalRef。不能设定已完成、未达成或进度。',
    '明确删除某个目标时使用deleteGoalIds。删除系列用deleteMajorGoals:[{id:"真实系列ID",deleteChildren:true或false}]，同时删子目标或将子目标保留为独立目标必须由用户明确决定。助手预览显示受影响对象。',
    '系列筛选或指标变更可能影响所有阶段目标，必须将继承后的结果一并展示。任何不匹配的阶段目标都先询问具体处理方式，不能自行调整或静默覆盖。',
    '新版目标使用 v2Goals 字段：每个目标容器至少包含一个 log_metric、todo_project、habit_rate 或 manual_milestone 推进项，必须保留 schemaVersion=2、scopeId、起止日期、status、adjustments 和元数据。更新已有目标时保留未指定的推进项与调整历史，先生成预览，用户确认后才原子写入并可撤销。'
  ],
  schema: {
    kind: 'goal_proposal',
    proposal: {
      title: '完成博士论文的阶段拆解',
      majorGoals: [{ ref: 'thesis', title: '完成博士论文', scopeId: '从领域目录读取的ID', metric: 'duration_raw', targetValue: 360000, startDate: '2026-11-10', endDate: '2027-06-30' }],
      goals: [{ ref: 'chapter', title: '完成第三章', scopeId: '从领域目录读取的ID', metric: 'duration_raw', targetValue: 72000, startDate: '2026-11-10', endDate: '2026-12-31', majorGoalRef: 'thesis' }],
      v2Goals: [{ id: '新建时生成唯一ID', title: '完成博士论文', scopeId: '从领域目录读取的真实ID', startDate: '2026-11-10', endDate: '2027-06-30', status: 'active', schemaVersion: 2, items: [{ id: 'writing', title: '论文写作投入', kind: 'log_metric', metric: 'duration_raw', targetValue: 360000, weight: 1, order: 0 }], adjustments: [], order: 1, createdAt: 'ISO 时间', updatedAt: 'ISO 时间' }]
    }
  },
  constraints: 'majorGoals 最多12项，goals 最多48项，单方案对象总数最多60。ID/ref 必须符合已读取结构；同一系列的阶段目标需与系列领域和指标一致。'
};

export const ACHIEVEMENT_RULES_SKILL = {
  id: 'achievement_rules', version: 2, title: '成就瓶规则',
  workflow: [
    ...SETTINGS_ASSISTANT_INSTRUCTION_POLICY,
    '仅设置用户明确指定的规则对象、获得/扣除方向、每单位数量及光点数。只说“鼓励阅读”时询问具体计算方式，不自行选30分钟1光点或增加惩罚规则。',
    '先读取achievement.rules，核对规则ID、日课组与现有属性。新增或改规则目标时再读setup.structure。日课组目标 ID 是组名而非模板 ID。',
    'targetType 使用 activity、scope、todoCategory、checkCategory、filterDuration。前三类的 targetIds 是真实 ID；checkCategory 使用日课组名；filterDuration 的 targetIds 必须为空并填写 filterExpression。',
    'activity、scope 和 filterDuration 的 unitAmount 单位是分钟；待办或日课的单位是完成项。deltaPerUnit 是正数，effectType 选择 earn 或 spend。按比例计算，可产生小数光点。',
    'includeSubtasks 仅用于待办分类，useCheckStreakMultiplier 仅用于日课分类。修改规则只提交真实id和改动字段，例如rules:[{id:"真实ID",deltaPerUnit:2}]。新增使用唯一ref。改变目标类型时提供相应目标；按分钟和按项切换时明确新的unitAmount。',
    'enabled可启停规则，deleteRuleIds可删除明确指定的规则，note可改备注。attributeEffects使用[{attributeId:"真实属性ID",expPerUnit:正整数,direction:"gain"或"loss"}]整体替换属性经验；空数组清除。没有明确要求时保留原设置。',
    '规则更改会使当前瓶已有日期的光点及成长快照重新计算，可能影响当前余额。与用户讨论影响后给出预览；归档瓶和兑换记录不通过此技能修改。',
    '返回achievement_proposal生成本机方案，reply简洁说明本次变化和重算影响。应用展示变更预览，用户确认后保存。'
  ],
  schema: { kind: 'achievement_proposal', proposal: { title: '阅读奖励', rules: [{ ref: 'reading', name: '阅读获得光点', effectType: 'earn', targetType: 'activity', targetIds: ['从活动结构读取的真实ID'], unitAmount: 30, deltaPerUnit: 1 }] } },
  constraints: '最多40项新增、修改或删除操作。筛选表达式必须对应用户明确指定的条件。封存、砸碎、兑换和人物属性本身的管理请在成就瓶页面操作。'
};
