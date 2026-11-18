/**
 * @file settingsAssistantHelp.ts
 * @updated 2026-11-18: Describes the expanded goal and achievement rule setup in profile v13.
 * @updated 2026-11-18: Lists scene card capabilities and linked-target reads in profile v12.
 * @updated 2026-11-18: Versions the sparse scene edit and reply protocol.
 * @updated 2026-11-18: Uses profile v10 for change-first previews and model-written proposal replies.
 * @updated 2026-11-18: Documents instruction-driven settings and first-request seed cleanup.
 * @updated 2026-11-16: Advertises v8 migration support with manual history acknowledgement.
 * @updated 2026-11-15: Explains omitted seed contexts for program-verified new users.
 * @updated 2026-11-15: Documents default-system detection and explicitly confirmed unused-label removal.
 * @updated 2026-11-11: Documents confirmed goal and achievement rule planning and historical recalculation.
 * @updated 2026-11-09: Describes uiicon-only references; emoji are selected independently by the model.
 * @updated 2026-11-09: Separately bounds strict output-format repairs without consuming context rounds.
 * @updated 2026-11-09: Documents automatic structure pagination and per-kind filtering/counts.
 * @updated 2026-11-10: Advertises goal-series and stage-goal planning with explicit confirmation.
 * @updated 2026-11-08: Advertises guided activity-system proposals and on-demand structure/icon modules.
 * @input Verified application behavior and existing settings/navigation identifiers
 * @output Versioned help topics, context directory and allowed page destinations
 * @pos Constants (AI Settings Assistant)
 * @updated 2026-11-08: Adds a concise first-stage knowledge catalog without personal data.
 */
import type { SettingsAssistantHelpTopic } from '../types/settingsAssistant';

export const SETTINGS_ASSISTANT_PROFILE = {
  id: 'settings_assistant',
  name: '设置助手',
  version: 13,
  confirmationRequired: true,
  maxReadRounds: 4,
  maxRequestsPerRound: 3,
  maxFormatRepairs: 2,
  maxStructurePages: 12,
  maxStructureChars: 96000,
  historyLimit: 12
} as const;

export const SETTINGS_ASSISTANT_STRUCTURE_KINDS = ['category', 'activity', 'scope', 'todoCategory', 'todo', 'autoLink'] as const;

export const SETTINGS_ASSISTANT_PAGES = [
  { id: 'preferences', title: '交互偏好', submenu: 'preferences' },
  { id: 'appearance', title: '外观设置', submenu: 'preferences' },
  { id: 'scene', title: '场景设置', submenu: 'scene' },
  { id: 'goals', title: '领域与目标', view: 'SCOPE' },
  { id: 'guide', title: '使用指南', submenu: 'guide' },
  { id: 'ai', title: 'AI 设置', submenu: 'ai' },
  { id: 'sync', title: '云同步设置', submenu: 'cloud' },
  { id: 'checks', title: '日课设置', submenu: 'check_templates' }
] as const;

export type SettingsAssistantPageId = typeof SETTINGS_ASSISTANT_PAGES[number]['id'];
export type SettingsAssistantPage = typeof SETTINGS_ASSISTANT_PAGES[number];
export const SETTINGS_ASSISTANT_PAGE_PREFIX = '#lumostime-help/';

export const resolveSettingsAssistantPage = (href: string) => (
  href.startsWith(SETTINGS_ASSISTANT_PAGE_PREFIX)
    ? SETTINGS_ASSISTANT_PAGES.find((page) => href === `${SETTINGS_ASSISTANT_PAGE_PREFIX}${page.id}`)
    : undefined
);

export const SETTINGS_ASSISTANT_MODULES = [
  { id: 'achievement.rules', description: '成就瓶规则、已配置的属性经验以及日课组和人物属性目录。含真实ID、单位和启用状态，不包含余额、备注或历史快照。支持分页。' },
  { id: 'goals.structure', description: '目标系列及阶段目标的完整设置结构，含指标、单位、时间范围、领域和统计筛选，不包含进度或记录。支持 id、query、offset、limit。' },
  { id: 'scenes.structure', description: '场景结构：分组、时段、七类卡片的真实ID与关联设置。自动续页。支持id、query、offset、limit；id可用分组或时段ID。' },
  { id: 'scenes.cardTargets', description: '配置场景卡片时可选的手动日课、回顾模板问题、原则和随机原则分组的名称与ID。不包含回顾回答或原则正文。支持id、query、offset、limit。' },
  { id: 'setup.structure', description: '活动体系的分类/活动、领域、待办分类/待办、自动关联；setupProfile由程序判定是否仍是默认标签，以及记录/计时数量线索。应用自动续页；countsByKind是全体系各类总数（不受筛选影响），totalCount是所选视图条目总数，retrievedCount是实际读取数。返回readPages/truncated。支持query、id、kinds（category/activity/scope/todoCategory/todo/autoLink）、offset、limit（每页1–40）。' },
  { id: 'icons.catalog', description: '合法uiicon及词语含义；主题解锁时包含当前主题和图片编号。emoji由你自行选择，本目录不提供emoji参考。按需读取。' },
  { id: 'settings.preferences', description: '交互偏好：自动补全、自动聚焦、同时计时、时间线、折叠字数。支持 keys 精确读取。' },
  { id: 'settings.appearance', description: '主题、配色、字体缩放。支持 keys 精确读取。' },
  { id: 'goals.items', description: '目标的领域、指标、目标值、日期、筛选与系列关系。支持 id、query、offset、limit。时长单位为秒。' },
  { id: 'scopes.catalog', description: '领域 ID 和名称。支持 id、query、offset、limit。' },
  { id: 'scenes.groups', description: '场景分组、切换模式、时间段与卡片摘要。支持 id、query、offset、limit。' }
] as const;

export const SETTINGS_ASSISTANT_HELP: SettingsAssistantHelpTopic[] = [
  {
    id: 'overview', title: 'LumosTime 的基本结构', keywords: ['入门', '开始', '功能', 'lumostime', '使用'],
    content: 'LumosTime 用时间记录描述做了什么，标签归类活动，领域表示为了什么，目标衡量投入或完成情况。待办组织任务，场景把计时、待办、日课和统计等快捷卡片按时间段组合。详细步骤可在使用指南查看。', pageIds: ['guide']
  },
  {
    id: 'assistant', title: '设置助手的当前能力', keywords: ['助手', '修改', '更改', '设置', '删除', '创建'],
    content: '直接说明要新增或修改的对象及具体内容。助手可回答用法、查询当前配置，并按明确指令调整标签、领域、待办及关联、场景、目标系列/子目标和成就规则；缺少必要信息会先询问，不根据身份或生活讨论自行设计体系、日程、目标拆分或奖励规则。方案预览确认后保存，支持冲突检查后的撤销。首次发送时，若系统检测到默认标签与初始/空记录，会先提示保留或清空示例，选择后才调用AI。活动跨分类移动、合并涉及历史引用时必须查看影响并手动勾选确认。修改成就规则会重算当前瓶历史快照。偏好和提醒写入尚未开放。', pageIds: ['preferences', 'scene', 'goals']
  },
  {
    id: 'preferences', title: '交互偏好与自动补全', keywords: ['自动补全', '自动聚焦', '备注', '同时计时', '并行计时', '交互', '开关'],
    content: '交互偏好中可以设置自动补全、备注自动聚焦、是否允许同时计时等行为。询问当前是否开启时，需要读取对应设置值，不能根据默认值猜测。设置助手当前只读，可以打开交互偏好后手动修改。', pageIds: ['preferences']
  },
  {
    id: 'appearance', title: '主题与外观', keywords: ['主题', '深色', '浅色', '配色', '字体', '字号', '外观'],
    content: '设置中的偏好设置页面提供主题与字体配置。主题模式、配色方案和字体缩放属于不同设置，改变其中一项不代表其他项同步改变。具体当前值应读取 settings.appearance。自定义资源名称不能从内部 ID 推测。', pageIds: ['appearance']
  },
  {
    id: 'timeline', title: '时间线显示偏好', keywords: ['时间线', '排序', '画廊', '折叠', '显示', '布局'],
    content: '时间线显示相关偏好包括画廊模式、排序方向、布局和文本折叠阈值。查询当前配置时读取 settings.preferences 中的相应字段；显示方式不会改变已保存的时间记录。', pageIds: ['preferences']
  },
  {
    id: 'scopes', title: '领域、标签与目标的关系', keywords: ['领域', 'scope', '标签', '分类', '关联'],
    content: '标签表示做了什么，领域表示为了什么。目标属于一个领域，并可用活动、待办分类或筛选表达式进一步限定统计范围。仅创建目标不会自动给已有记录增加领域关联。', pageIds: ['goals', 'guide']
  },
  {
    id: 'goals', title: '目标指标和数值', keywords: ['目标', '小时', '时长', '活跃天数', '任务数量', '记录次数', '进度'],
    content: '当前目标指标有投入时长 duration_raw、有效时长 duration_weighted、任务数量 task_count、活跃天数 frequency_days、时长上限 duration_limit、记录次数 record_count。三种时长指标的 targetValue 存储单位为秒：5 小时等于 18000 秒。日期限定统计区间；进度由匹配的实际数据决定。当前助手不读取原始记录，因此不能凭目标配置断言具体进度值或确定未达成原因。', pageIds: ['goals']
  },
  {
    id: 'goal-series', title: '目标系列与阶段目标', keywords: ['目标系列', '大目标', '阶段目标', '继承', '筛选'],
    content: '目标系列可以组织阶段目标，阶段目标的领域、指标及部分筛选条件受系列约束。读取 goals.structure 可核对系列与阶段目标的配置；当前上下文不包含计算后的进度，不能据此断言实际完成情况。', pageIds: ['goals']
  },
  {
    id: 'scenes', title: '场景分组、时间段和卡片', keywords: ['场景', '晨间', '早晨', '卡片', '时间段', '分组'],
    content: '场景分组包含多个时间段，每个时间段可以放置计时、待办、日课、导航、原则、参考与统计卡片。修改时间段内容与切换当前分组是不同操作。场景设置中可编辑分组及时间段；当前助手可以查询分组和时间段摘要。', pageIds: ['scene']
  },
  {
    id: 'scene-switch', title: '场景的自动与手动切换', keywords: ['自动切换', '手动切换', '工作日', '周末', '切换场景'],
    content: '场景分组可使用手动或自动切换模式；自动规则可按工作日、周末、日期范围或指定星期生效。分组内时间段还有独立的自动切换行为。activeGroupId 是保存的分组选择，不应直接当作自动规则匹配后的实时显示结果。', pageIds: ['scene']
  },
  {
    id: 'checks', title: '日课与场景打卡', keywords: ['日课', '打卡', '习惯', '清单'],
    content: '日课用于重复的每日打卡或计数，可在日课设置中配置模板。场景中的日课卡片是快捷入口，场景本身不代替日课模板。当前助手不读取日课完成明细。', pageIds: ['checks', 'guide']
  },
  {
    id: 'ai-and-sync', title: 'AI 与同步设置', keywords: ['模型', 'api', '密钥', 'ai', '同步', '备份', '云端'],
    content: 'AI 设置支持 OpenAI 兼容接口和 Gemini，需要配置模型与相应服务。助手复用当前 AI 配置，但不会读取或展示密钥。云同步和备份在相应设置页管理；当前助手不读取同步凭证或同步状态，不能声称同步正常或已完成。', pageIds: ['ai', 'sync']
  }
];
