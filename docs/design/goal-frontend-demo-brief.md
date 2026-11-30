# LumosTime 前端 demo 交接：应用上下文、数据与目标页面

更新日期：2026-11-24。本文供另一个前端 agent 在不读取用户数据、不连接后端的情况下制作可运行 demo。重点是重新设计目标系统及其相邻的索引、详情和编辑流程。应用其他模块提供导航和数据关系背景，无需在这一轮全部重做。

配套文件：[可直接加载的示例 JSON](./goal-frontend-demo-data.json)。其中包含内置分类、领域、时间记录、父子待办、日课模板、打卡记录、目标及统一引擎计算结果。全部来自代码内置示例和明确标注的合成边界案例，没有读取本机用户存储。

## 1. 给制作 demo 的 agent 的任务

制作一个 React + TypeScript 的响应式前端 demo，覆盖目标总览、目标详情三个 tab、目标编辑、推进项独立编辑，以及索引中的标签和领域两个数据分组。设计需要适合日常长期使用，数据密度足够，手机和桌面均可操作。参考应用现有的标签详情与待办详情结构，重新处理信息层级、留白、数据明细和图表。

这一轮交付设计参考和前端代码。实际产品中的持久化、迁移、同步和进度引擎由后续迁移接回。不要接入真实账号、用户数据库、AI 服务或云端同步。不要以静态帮助文档替代产品页面，不要添加新目标一级导航入口。

交付内容包括：

- 可本地运行的 demo 源码、安装和启动命令。
- 桌面与手机视图，以及各个页面的截图。
- 可操作的新建、编辑、返回、tab 切换、里程碑勾选、子待办勾选、明细展开、删除确认和首页使用说明。
- 复用的数据类型、图表数据格式和组件对应表，方便原项目迁移。
- 说明哪些数据来自 JSON 的统一计算结果，哪些交互使用 demo 内存状态；不要把假数据标成线上统计。

## 2. 最新产品决定

本节优先于早期 PRD 和旧分析文档。

| 事项 | 已确定要求 |
| --- | --- |
| 目标入口 | 复用原“领域”位置，属于索引的子视图；不新增一级导航 |
| 索引子视图 | `Index` 表达数据索引，`Goals` 表达目标 |
| 旧领域入口 | 移到 Index，Index 内有“标签数据”和“领域数据”两个分组 |
| 批量管理 | 两组分别提供一个图标入口，图标有 title、aria-label；不要显示“批量管理”汉字，不放在页面右上角标题栏 |
| 目标总览 | 直接完整按领域展开列表；不加领域分类筛选，不加“按领域分组/全部展开”切换 |
| 目标标题栏 | 与应用其他页面保持统一；手机总览不再出现第二个大标题 |
| 目标详情 | 独立页面，严格沿用标签详情的页宽、标题、tab、内容结构，不是弹窗 |
| 目标标题前缀 | 使用 `◌` |
| 详情 tab | “细节”“推进项”“完成统计曲线” |
| 详情底部导航 | 不显示全局底部导航；顶部有明确返回入口 |
| 推进项操作 | 每一项独立编辑、独立查看来源明细 |
| 里程碑 | 只有单次勾选、多阶段勾选；不提供数值推进 |
| 数值里程碑迁移 | 用户确认不存在此类数据，直接删除功能，不做转换或兼容界面 |
| 数值累加 | 保留记录统计项的 `attribute_sum`，与已删除的数值里程碑是两种机制 |
| 目标时长输入 | 只用小数小时；底层仍存秒，不提供分钟输入切换 |
| 修改历史 | 不提供调整历史、修改记录、调整原因、历史快照界面 |
| 使用说明 | 只在目标首页集中提供，复用 `FeatureHint`；不在每个组件加提示、不新建帮助页 |
| 默认示例 | 应用自带的真实关联数据，应显示已有使用痕迹；不能只给 0% 的空目标 |
| 旧目标 | 自动迁移，不丢数据；不做“合并旧目标”工具，不同时展示新旧两套目标 |

说明文案以配套 JSON 的 `guide` 为准，标题为“新版目标功能使用说明”。用户原文中的“支持三种形态”已按最新功能改成“支持两种形态”。其余按用户给定内容保留。

## 3. 应用是什么

LumosTime 是个人时间管理与生活记录应用。用户从活动标签或待办开始计时，将实际时间记录关联到一个或多个生活领域。用户还可以安排待办、每日打卡、写日周月回顾，并在时间线、统计和年度导出里查看这些数据。

应用提供 Web、Electron 桌面端和 Capacitor Android 端，共用 React 页面。手机主要是底部导航，桌面是左侧固定导航。当前桌面样式在约 1200px 以上切换为侧栏工作区。demo 至少检查 390px、768px 和 1440px 宽度。

当前技术栈为 React 19、TypeScript 5.8、Vite 6、Tailwind CSS 3、lucide-react，项目已有 Recharts 与 ECharts。数据由 React Context 传入页面，本地核心集合通过 `dataRepository` 存入 IndexedDB，部分偏好和提醒保存在 localStorage。demo 建议沿用 React + TypeScript 和现有组件习惯，以便随后迁移源码。

一级导航维持五项：

| 中文入口 | 英文语义 | 作用 |
| --- | --- | --- |
| 记录 | Record | 活动计时、进行中的计时器、场景与 Routine |
| 待办 | Todos | 待办分类、项目与子任务、排期、循环任务 |
| 脉络 | Timeline | 实际记录、计划块、日课、回顾和到期目标的时间呈现 |
| 档案 | Archive | Chronicle/Memoir、日周月回顾、历史记录 |
| 索引 | Index | 内含 Index 数据视图与 Goals 目标视图 |

桌面还有可配置的快捷入口：AI 助手、统计、成就瓶、日课总览、回顾总览、搜索、筛选器、画廊、原则库、节点、收藏夹、设置和云端同步。demo 可以仅保留导航外观或轻量占位，不必实现服务功能。

## 4. 应用有哪些数据

### 4.1 用户行为与组织数据

| 数据 | 主要字段 | 关系及页面用途 |
| --- | --- | --- |
| `Category` 活动分类 | id、name、icon、uiIcon、themeColor、activities、isArchived | 内嵌活动标签；例如学习、生活、休闲。分类不是领域 |
| `Activity` 活动标签 | id、name、icon、uiIcon、color、attributes、keywords、noteTemplates、statisticCards、isArchived | 时间记录必须关联活动标签；例如论文写作、阅读、跑步 |
| `Scope` 领域 | id、name、description、icon、themeColor、order、isArchived | description 在 UI 中称“生活愿景”；领域不设目标截止日期、没有目标式总进度 |
| `Log` 时间记录 | id、activityId、categoryId、startTime、endTime、duration、scopeIds、linkedTodoId、focusScore、moodScore、attributeValues、note | 一条记录可属于多个领域，并可关联一个待办；是自动统计的重要来源 |
| `ActiveSession` 运行中计时 | id、activityId、categoryId、startTime、scopeIds、linkedTodoId | 正在进行的计时，不直接当作已完成 Log 统计 |
| `Routine` 流程 | id、name、categoryId、steps、createdAt、updatedAt | 步骤关联活动、领域、待办及检查清单 |
| `TodoCategory` 待办分类 | id、name、icon、color、isArchived | 与活动分类独立，例如论文、开发、生活事务 |
| `TodoItem` 待办 | id、title、categoryId、parentTodoId、isCompleted、completedAt、abandonedAt、defaultScopeIds | 支持项目层级，目标可以绑定父待办 |
| `CheckTemplate` 日课组 | id、title、items、enabled、order、isDaily | `items[].id` 是目标绑定的日课 ID，不是组 ID |
| `DailyReview` 日回顾 | id、date、answers、checkItems、summary、moodEmoji、narrative | 每日 checkItems 保存实际日课完成状态 |
| `WeeklyReview` / `MonthlyReview` | 起止日期、answers、summary、narrative、aiNewspaper | 周月回顾已有“目标推进速览”入口 |
| `GoalV2` 目标容器 | id、title、scopeId、startDate、endDate、status、items | 本次设计核心，详细字段见后文 |
| `GoalAlertRecord` 目标提醒 | goalId、alertType、triggerKey、dismissedAt | 关闭提醒后刷新不重复出现；延期或阶段变化可重新触发 |

时间字段有三种，不要混用：Log 时间为毫秒时间戳，Log.duration 与目标时长为秒，目标日历日期为 `YYYY-MM-DD`。目标 createdAt、updatedAt、阶段 completedAt 为 ISO 字符串。界面日期输入使用 8 位纯数字 `YYYYMMDD`，时间输入使用 4 位 `HHMM`。

### 4.2 关联功能的数据

这些对象说明应用背景，不是本轮目标 demo 必须编辑的内容。

| 数据 | 内容 | 与目标的关系 |
| --- | --- | --- |
| 活动属性 | 文本、数值、单选、多选；选项、单位、显隐条件、关键词来源 | `attribute_sum` 只累加指定活动下指定数值属性 |
| 属性统计卡 | 来源、图表类型、统计周期、统计口径、配色 | 标签详情已有统计和图表体系，可借用视觉语言 |
| 备注与媒体 | Log.note、images、comments、reactions；Todo.note、coverImage | 明细可展示备注，不必把每条记录变成完整卡片 |
| 场景和时段 | SceneGroup、TimeSlot、SceneCardData | 记录页按时段提供计时、待办、日课、导航等卡片 |
| 回顾模板 | 问题、文本/选择/评分答案、生成时的模板快照 | 目标速览是回顾辅助信息，不替代用户写回顾 |
| AI 提案 | 本机方案、预览、确认状态、撤销状态 | `goal_breakdown` 允许生成多源目标，确认前不得写正式数据 |
| 成就瓶 | 规则、每日光点、属性经验、奖励、兑换、归档瓶 | 独立激励系统，不是目标进度和权重 |
| 收藏 | DataCollection 与 DataCollectionEntry | 引用日志或待办，不是目标子层级 |
| 节点与原则 | 知识节点、节点分类、原则、自我信念及分组 | 为记录、回顾和场景提供背景，不新增目标实体层级 |
| 搜索与筛选 | Filter、filterExpression、SearchType | 搜索返回目标；表达式限定自动统计来源 |
| 外观设置 | 主题、图标、字体、背景、贴纸、导航可见性、图表色序 | 真实应用可自定义，demo 先给出中性默认主题 |
| 同步与备份 | 本地仓储、云端同步、导入导出、版本标记 | 属于后续迁移接入点，不在纯前端 demo 中模拟成功上传 |

待办自身仍可能有 totalAmount、completedUnits 等数量字段。这是原有待办功能，本次删除的是目标里的手动数值里程碑，不是整个应用的数值能力。日课计数模式、数值属性、统计图表也保留。

## 5. 目标的三层结构

```text
领域 Scope，长期生活愿景
  目标 GoalV2，一个有周期的结果
    推进项 GoalItem，一种衡量方式
      checkpoints 或 stages 是推进项内部数据，不是第四层独立目标
```

一个目标只属于一个领域。一个目标可以同时有四种来源的推进项。每项有独立权重；权重表达该项对目标总进度的影响，不是优先级或预估时长。

### 5.1 目标容器字段

| 字段 | 类型 | 界面含义 |
| --- | --- | --- |
| id | string | 稳定标识，列表/详情/编辑均保留 |
| title | string | 阶段性结果名称，显示在 `◌` 后 |
| scopeId | string | 单选领域，必填 |
| motivation | string，可选 | 目标动机与成功标准，允许多行 |
| startDate / endDate | YYYY-MM-DD | 合法日历日，结束不早于开始 |
| status | active/completed/failed/paused/archived | 持久化状态 |
| completedAt / failedAt / archivedAt | ISO，可选 | 达成、到期结算、归档时间 |
| outcomeBeforeArchive | completed/failed/abandoned | 归档前真实结局，归档统计直接读取 |
| items | GoalItem[] | 至少一项，内嵌在容器里 |
| order | number | 排序 |
| createdAt / updatedAt | ISO | 创建与修改时间，用于同步，不是修改历史 |
| deletedAt | ISO，可选 | 软删除，不显示在正常列表 |
| schemaVersion | 2 | 数据版本，不在普通 UI 展示 |

不包含 adjustments、beforeSnapshot、afterSnapshot，不提供修改历史 tab。

### 5.2 推进项共用字段

每项都有 id、title、kind、weight、order。weight 必须为有限正数，默认 1。推进项的进度与底层明细是计算结果，不在 GoalItem 中保存独立百分比。

记录、日课、筛选待办可以设 startDate / endDate；为空时继承目标周期。独立窗口可用于保留迁移前的统计区间。绑定父待办按项目清单完成度计算，不受目标日期截断。

## 6. 四类推进项及其显示数据

### 6.1 记录统计 log_metric

| 字段 | 含义 |
| --- | --- |
| metric | duration_raw、duration_weighted、frequency_days、record_count、attribute_sum、duration_limit |
| targetValue | 正数，时长以秒存储，其他按天/条/属性单位 |
| startDate / endDate | 可选独立统计起止日 |
| requireGoalScope | 默认要求记录关联目标所属领域。设为 false 时允许跨领域统计，筛选表达式中的领域条件照常生效 |
| filterExpression | 可选筛选表达式，不与旧 filterActivityIds 双轨读取 |
| attributeConfig | 仅数值累加必填：activityId、attributeId、unit |
| checkpoints | 内部分段：id、title、startDate、endDate、targetValue、可选 weight、motivation |

显示与计算：

| 指标 | 主数值 | 进度与明细 |
| --- | --- | --- |
| 投入时长 | 8.5 / 20.0h | 符合条件记录的重叠秒数 / 目标秒数 |
| 有效时长 | 6.2 / 10.0h | 重叠秒数 × focusScore/5；缺少专注度按 0，并在明细标注 |
| 活跃天数 | 8 / 15 天 | 覆盖的去重本地日历日数 |
| 记录条数 | 12 / 20 条 | 开始时间落入窗口的记录条数 |
| 数值累加 | 75 / 300 页 | 指定活动的指定属性值求和，非法或空值按 0 并标注 |
| 时长上限 | 守约 57.5%，本周 2.5 / 5.0h | 守约分与消耗水位是两种信息，必须同时可见 |

日志过滤先排除 isPlanned=true，再检查 scopeIds 包含目标领域，再匹配表达式。不要把同标签但其他领域的日志算进来。属性值在实际数据中是数组，例如 `[{ attributeId: 'reading-pages', value: 45 }]`，不是以 attributeId 为键的 map。

统计窗口按本地时区左闭右开：起始日 00:00 到结束日次日 00:00。跨天时长按实际重叠算；频次覆盖到哪几个日历日就计哪些日；条数和数值属性按记录开始时间归属。

正向检查点用于看阶段节奏，整个推进项总进度按全窗口查询一次，不能把重叠分段相加。

时长上限单阶段得分：未开始为 0；进行中取已过精确时间比例 r × max(0, 2-U/L) × 100%，其中 U≤L 时扣分系数为 1；结束后取 max(0, 2-U/L) × 100%。各阶段按阶段 weight 汇总，未指定时按日历天数计权。水位 U/L 小于 80% 正常、80% 至 100% 预警、大于 100% 超标。

记录明细应能区分命中记录与按 0 计入的缺失记录，并展示记录日期、标签、重叠时长/属性值、专注度。限制项还需展示阶段上限、实际消耗、得分和当前阶段。

### 6.2 任务项目 todo_project

| 字段 | 含义 |
| --- | --- |
| mode | bound_parent_todo 或 filter_count |
| parentTodoId | 绑定父待办时必填 |
| targetValue | filter_count 的正数目标 |
| startDate / endDate / filterExpression | filter_count 统计窗口与筛选条件 |
| checkpoints | 旧系列迁入的分段，可供筛选模式展示 |

绑定项目按未放弃的末端叶任务计数，多级父子结构不重复计父节点。无子待办时按父待办自身 0/1 或 1/1。全部相关日志的投入小时是辅助数字，不影响完成百分比。

例如 1 已完成、1 未完成、1 已放弃，显示 1/2，50%。已放弃可在明细中折叠显示为排除项。父待办被删除时整项正常显示“关联父待办已删除”，给重新绑定入口，不让页面报错。

filter_count 按待办 defaultScopeIds、completedAt 和表达式查询已完成数。例如“本月完成 15 条论文分类待办”。这不是逐个勾选整个分类下所有待办的模式。

### 6.3 日课达成 habit_rate

字段为 habitId、targetRate、可选 startDate / endDate。targetRate 存 0.01 至 1；UI 显示为百分数。

日课不是独立 `Habit[]` 集合。定义来自 `checkTemplates[].items[]`，打卡来自 `dailyReviews[].checkItems[]`，两者用日课项 id 对齐。重复规则来自模板项 repeatRule，支持每日与每周的间隔/星期配置。

整个周期应打卡 N 次，目标次数 T=max(1,ceil(N×targetRate))。周期累计进度为已打卡/T；截至今日保持率为截至今日已打卡/应打卡。30 天每日打卡、目标 80%，需 24 次；第一天打一次显示 1/24、约 4.2%，保持率为 100%。

明细适合小日历格，区分应打卡日、已完成日、非计划日和未开始。日历用于统计展示，不用作日期选择器。

### 6.4 里程碑 manual_milestone

| 形态 | 字段 | 进度 |
| --- | --- | --- |
| boolean 单次勾选 | isCompleted | 未勾选 0%，勾选 100% |
| stages 多阶段勾选 | stages[] | 已完成阶段权重 / 全部阶段权重 |

阶段字段为 id、title、isCompleted、weight、可选 completedAt、dueDate、note。weight 是正数；dueDate 只作预期提醒，不自动勾选或扣分。高层节点留在目标模块，不生成日常待办。

例如阶段权重 1、1、2，前两项完成为 50%，只完成最后一项也为 50%。

没有 numeric 形态，没有 startValue/currentValue/数值目标/数值单位编辑。数值统计请使用 Log 数值属性累加。现有源码仍有供周回顾使用的勾选时间信息与里程碑 logs；它们不是向用户提供的“修改历史”功能，demo 不新增留痕列表。

## 7. 总进度、状态和提醒

正式产品所有页面都调用 `evaluateGoal(goal, context, now)`。context 包含 logs、todos、categories、scopes、todoCategories、dailyReviews、checkTemplates。返回 goalId、progress、status、items，item 返回 itemId、kind、progress、current、target、details。

总进度是每项先封顶 100% 再按 weight 加权平均。两项等权，一项超额 200%、另一项 0%，总进度仍为 50%。每项贡献百分点可取 clamp(item.progress,0,100)×weight/总权重，贡献合计应等于总进度。

| 状态 | 含义 |
| --- | --- |
| active | 正在推进 |
| completed | 所有加权进度已到 100%，或用户手动提前完成 |
| failed | 周期结束时不足 100%，UI 文案为“未完全达成” |
| paused | 暂停，不收到期提醒 |
| archived | 已收纳，真实结局读取 outcomeBeforeArchive |

归档结局有“已达成”“未完全达成”“主动放弃”。从 active/paused 直接归档记主动放弃。归档统计不按后来变化的日志重算结局。

提醒类型为 expiring_soon、completed、failed、limit_exceeded。提醒有独立关闭按钮，关闭不代表归档或改状态。triggerKey 随截止日、阶段等条件变化，避免刷新反复出现。

demo 可以使用配套 evaluations 渲染初始结果；勾选阶段或子待办后，须同步改变本项与总进度。不要让详情、列表、图表显示三种不一致的数字。

## 8. 页面及交互合同

### 8.1 Goals 总览

共享标题栏只有一个页面标题，集中使用说明和新建按钮占用紧凑的操作区域。正文按领域顺序完整展开，领域名称是分组标题。每个目标显示 `◌ 名称`、周期/结局、总进度与推进项摘要。推进项多时可折叠剩余项，不能折叠掉整个领域造成入口难找。

当前实现所有非删除目标都参与分组。不要擅自加领域选择器或新一级导航。若设计状态收纳，必须保留全部目标的可达性，并说明 active、paused、failed、archived 如何被看见；不要默认只显示 active 导致旧目标“消失”。

### 8.2 目标详情

独立页，与 TagDetailView 和 TodoDetailModal 的页面式详情风格一致。顶部共享返回栏，内容区名称前 `◌`。下方横向 tab，不在移动端底部放全局导航。

- 细节：目标名称、领域、起止日期、动机/成功标准、状态、总进度，编辑/归档/删除入口。
- 推进项：每项展示自己的主数值、类型、权重、进度与操作，独立编辑和查看来源明细。不要进一页后立即展开几百条日志。
- 完成统计曲线：展示总体进度及各项对总体进度的贡献，允许在图例或悬停/点按中看清数值。

自动记录项的“查看明细”应展开该项自己的数据，不跳到另一项；任务勾选回写原待办；里程碑勾选只改变该里程碑。点击“编辑此推进项”只显示该项配置并保存到原目标，不能要求重填其他项。

### 8.3 新建和编辑

先填目标名称、领域、周期与动机，再添加推进项。创建目标可一次配置多项，编辑单项不展示无关目标字段。时长值支持 1.5 小时，不转换为整数。权重和目标值必须为有限正数。

记录项选择指标后展示对应目标值、筛选表达式、实时命中数和最近三条样例。可展开独立周期，配置分段。属性累加联动选择活动与数值属性。新建限制分段不允许日期重叠。

任务项目默认选父待办，支持搜索及分类辅助，选择后预览完成数/叶任务数。日课选择已有活跃日课，配置达成率。里程碑只选单次或多阶段，阶段可编辑名称、预期日和权重。

日期与时间输入必须是纯数字文本，不能用原生日期控件或自制日期选择日历。下拉使用既有 `CustomSelect` 的中性风格，焦点边框不使用橙色。

删除目标先确认，文案包含“删除目标不会删除关联的时间记录、父待办和日课原数据”。取消不改变数据。

### 8.4 Index 数据页

保留标签数据与领域数据两个分组。两组标题旁各有一个管理图标。领域使用与标签相近的平铺背景布局，通过行、缩进、字号与细分割线组织，避免每个领域一个大圆角卡片。

领域详情继续承担领域计时统计入口，领域 description 呈现为生活愿景。标签详情继续提供细节、时间线、统计和关联内容，目标详情需借用同样的页边距和 tab 样式。

## 9. 图表数据的真实边界

当前版本的“完成统计曲线”只根据当前 evaluation 画起点到终点的线，并不具有真实历史采样。它不适合作为新 demo 的最终图表依据。不能把一根斜线标成每天真实进度，也不能凭空平滑出曲线。

已经具备的数据：

- 当前各项 progress、weight、current/target，可绘制准确的贡献条、堆叠贡献图或比较图。
- Log.startTime/endTime/属性，可按日期重算记录项累计量。
- Todo.completedAt、阶段 completedAt、日课逐日记录，可表示已知完成事件。
- 负向项阶段区间、消耗与公式，可重算指定时间点的守约进度。

缺少的数据包括被撤销的历史完成状态、未留时间的旧勾选、曾经修改过的目标值。用户已删除修改历史功能，所以不要引入调整历史系统来补图。demo 可采用“当前贡献”为主图，时间曲线仅在有真实来源时显示；无法还原的历史标为无数据。设计同时说明日期粒度、单位与累计/当期口径。

## 10. 与其他模块怎么联动

| 模块 | 目标系统关联 |
| --- | --- |
| 领域详情 | 只展示该 scopeId 的新版目标，点击进入目标详情 |
| 待办页 | 被活跃目标绑定的父待办及后代可显示目标关联角标，点击跳目标 |
| 时间线 | 截止日显示 Goal 节点，数字与详情使用同一引擎 |
| 日课 | 原页面打卡改变 DailyReview，目标保持率自动变化 |
| 周月回顾 | 只读“目标推进速览”，包括本期记录、任务/阶段完成和日课保持率 |
| 全局搜索 | 标题、动机、推进项名称、里程碑阶段名可以命中目标 |
| AI 设置助手 | 预览完整 v2Goals，用户确认才原子写入，并提供条件撤销 |
| 年度 PDF | 输出目标容器及各项，归档结果直接用 outcomeBeforeArchive |

## 11. 示例 JSON 如何使用

加载 `goal-frontend-demo-data.json`，固定设计时钟为 `meta.now`，时区为 `meta.timeZone`。设计不要使用实际系统日期，否则固定示例会不断过期。

JSON 顶层字段：

| 字段 | 内容 |
| --- | --- |
| meta | 固定时间、时区、示例说明、建议首页的三个 goal id |
| guide | 用户指定的完整首页说明 |
| categories / scopes | 内置活动分类、活动和生活领域 |
| logs / todos / todoCategories | 内置关联时间记录及父子待办 |
| checkTemplates / dailyReviews | 内置日课规则及实际打卡 |
| goals | 三个正常示例和暂停、已达成、未达成、三种归档结局、父待办失效案例 |
| evaluations | 正式引擎按同一时点算出的对应结果，可按 goalId 关联 |
| emptyState | 空页面用的空集合，不替代其他页面的数据 |

三个正常示例是“完成论文初稿”“建立阅读积累”“留出专注生活的空间”。合计覆盖六种记录指标、父待办与筛选两种任务模式、日课和两种里程碑。阅读例有页数属性，休闲例有守约上限和超标阶段，论文例有未完成与已放弃任务。

JSON 中的边界案例前缀为 `demo-`，是视觉演示用的数据，不是新增的产品默认目标。首页可以先展示 recommendedInitialGoalIds，再通过演示状态入口切换边界案例。不要把这些演示按钮迁回产品。

数据可在仓库中重新生成：

```powershell
node scripts/export-goal-demo-data.mjs
```

该脚本固定 2026-11-24 中午的时间，从源码内置数据导出，不读 localStorage、IndexedDB、云端和私人文件。

## 12. 视觉约束与当前待改问题

应用偏极简、纸张/编辑排版风格，默认背景接近 `#faf9f6`，文字用 stone/中性灰，主要内容有清楚的字号层级和细线。图标采用现有 lucide 与 IconRenderer 体系。中文字体需能正确显示，控制界面正文与统计数字的字体层级。

尽量用空白、对齐和分割线表达结构。避免卡片套卡片、每层加边框、大片彩色 KPI 卡、厚阴影、顶部巨大英文眉题、反复的说明小字。状态和风险颜色应少量使用，不能把整个目标区刷成警告色。

当前 UI 待解决的问题：

- 总览操作行占用空间但层级弱，与共享标题栏衔接生硬。
- 详情字段、数值和操作密度分配不均，移动端可读性不足。
- 各推进项的底层日志全部铺开时页面过长，缺少有效折叠与定位。
- 当前图表没有真实历史依据，贡献数字也缺乏明确单位。
- 生命周期操作曾在删除历史功能时被缩减；数据仍有 paused/completed/failed 状态，demo 应明确这些状态的呈现，不把当前按钮缺失当成业务定义。
- 编辑器阶段输入多列堆积，手机布局容易拥挤，需要重新安排字段顺序和响应式布局。

这些是本轮 demo 需要解决的问题，不能照搬现有目标页然后只换颜色。约束来自产品已定结构，具体视觉排版由制作 demo 的 agent 完成。

## 13. 源码位置与迁移接点

以下路径相对于仓库根目录 `D:\26ai_project\lumostime`。有源码访问权限时按表核对；没有权限时配套 JSON 和本文足以制作 demo。

| 文件/目录 | 用途 |
| --- | --- |
| src/types.ts | 核心实体类型，GoalV2、GoalItem、Log、Todo、日课与回顾 |
| src/views/GoalOverviewView.tsx | 领域分组列表、提醒、详情导航、编辑和保存 |
| src/views/GoalDetailView.tsx | 三 tab、来源明细、勾选和当前图表 |
| src/components/GoalV2Editor.tsx | 整体与单项编辑，日期、筛选命中、分段 |
| src/components/FeatureHint.tsx | 首页说明触发器与可滚动提示弹窗 |
| src/constants/goalHints.ts | 用户批准的说明正文 |
| src/constants/goalExamples.ts | 产品内置目标例子 |
| src/constants.ts | 默认标签、领域、日志、待办、日课模板 |
| src/constants/goalExampleReviews.ts | 从示例日志生成日课打卡样例 |
| src/views/TagDetailView.tsx | 详情布局参照，desktop-reading-page 与顶部 tab |
| src/components/TodoDetailModal.tsx | 待办独立详情样式参照；文件名仍有 Modal |
| src/views/TagsView.tsx / ScopeView.tsx | Index 两组及领域平铺数据 |
| src/components/AppRoutes.tsx | SCOPE 路由目标；TAGS 路由标签/领域数据 |
| src/contexts/NavigationContext.tsx | currentView 与 goalV2DetailId 等页面状态 |
| src/components/MainLayout.tsx / src/App.tsx | 共享标题、返回、侧栏、目标详情隐藏底部导航 |
| src/components/DesktopNavigation.tsx / BottomNavigation.tsx | 桌面和手机导航 |
| src/utils/goalEvaluation.ts | 纯计算入口，不在组件重写公式 |
| src/utils/goalValidation.ts | 日期、权重、目标值、两种手动形态校验 |
| src/utils/goalMigration.ts / goalSyncMerge.ts | 旧目标迁移与条目级同步 |
| src/repositories/dataRepository.ts | IndexedDB 仓储与 goals_v2 集合 |
| src/components/GoalReviewOverview.tsx | 周月回顾目标速览 |
| src/services/goalSetupProposal.ts / goalSetupPreview.ts / goalSetupCommands.ts | AI 方案校验、预览与原子确认/撤销 |
| src/utils/journalExport.ts / src/services/journalPdfBook.ts | 年度导出 |

后续迁移时组件接受 goal/evaluation/sourceData 和回调，不直接读写数据库。导航使用现有 context，编辑调用现有保存边界。不要另建一套目标模型、LocalStorage 目标集合或进度引擎。

旧 `Goal`、`MajorGoal` 集合仍在代码中作回滚兼容。它们不是新界面的第二套数据源。旧系列迁移为一个目标容器中的一条统计推进项，原子目标为其 checkpoints。阶段不能拆成并列推进项平均计算。

## 14. Demo 验收场景

1. 390px 总览只有一个页面标题，无领域筛选和分组模式切换，列表按领域完整呈现。
2. Index 标签/领域两组都能看到，分别有图标式管理入口，目标没有新一级导航。
3. 打开“完成论文初稿”，进入独立详情，有 `◌` 与三个 tab，无手机底部导航，返回列表有效。
4. 只编辑一个推进项时不出现其他项；保存后详情与列表显示同一个值。
5. 多阶段权重 1/1/2，勾选前两项显示 50%，全部勾选 100%。单次勾选显示 0%/100%。没有数值里程碑选项。
6. 阅读属性累计来自真实 Log.attributeValues；缺失属性与专注度记录有明确状态。
7. 父待办已完成 1、未完成 1、已放弃 1 时显示 1/2；失效绑定不崩溃。
8. 日课累计与截至今日保持率同时出现，不能因为今天完成就把整个周期进度显示 100%。
9. 限制项同时显示守约进度和当前阶段水位，超标阶段能看懂扣分。
10. 贡献图所有推进项贡献之和等于目标总进度，图例显示百分点和单项进度的区别。
11. 归档三种结局独立显示；后来修改日志不改变归档结局。
12. 首页说明展示完整用户文案，可以滚动阅读和关闭；详情与编辑器不重复出现使用提示。
13. 新建目标时使用 YYYYMMDD 文本日期，小数小时有效；取消、删除确认、空状态、长标题与大量明细都可操作。

代码集成后现有验证命令：`npx vitest run --config vitest.goals.config.ts`、`npx vitest run --config vitest.settings-assistant.config.ts`、`npm run build`、`node scripts/test-goal-cutover-renderer.mjs`。Android 只同步 Web 资源，不在此仓库编译 Android 安装包。
