# LumosTime 设置助手：架构调研与分阶段开发建议

_2026-11-08 · 初始调研基于仓库提交 `2334d0ce` 的静态代码与官方技术资料；第一阶段实现与交付状态见实施清单。_

开发期间用户补充：助手应以新用户初始化为主线，按“活动与关联体系、时间块场景、目标系列拆解、成就瓶规则”四个应用内技能逐个实现，整套方案先确认再执行，相关实体同时配置 emoji 与 uiicon，图标上下文提供已解锁主题中的编号与单词概括。[最新开发顺序](../superpowers/plans/2026-11-08-onboarding-assistant-skills.md)优先于本文最初按功能模块展开的后续排期；第一阶段保留只读基础交付。

---

## 📋 产品定位与推荐方案

建议新增内置模板对话“设置助手”，负责解释 LumosTime 功能、读取当前配置、执行用户明确要求的设置修改，以及逐步完成场景和目标配置。入口复用现有 AI 对话，底层增加独立的能力配置、上下文目录和业务工具。

核心设计是：**模型选择需要的信息和操作，应用负责权限、校验、保存与结果确认**。模型可以灵活决定先查什么、再做什么；哪些字段能够修改、是否需要确认、修改是否成功，由确定性的程序判断。

### 三种可行路线

| 路线 | 做法 | 优点 | 主要代价 | 建议 |
| --- | --- | --- | --- | --- |
| 扩充现有提示词 | 把设置、目标、场景全部塞入上下文，添加 JSON 动作 | 最快做出演示 | 数据越多越难维护；权限和上下文不能有效分离 | 仅适合作为内部对照基线 |
| 单 agent 与模块化工具 | 独立能力配置；按需读取；通过业务命令写入 | 复用现有链路，能逐步增加能力，也容易定位错误 | 需要建设上下文目录和操作契约 | 推荐 |
| 新增独立 agent 平台 | 全面引入编排框架、远程工具服务、持久工作流 | 适合以后跨应用协作和复杂后台任务 | 首版要同时解决框架、平台适配和迁移 | 有明确需求后再评估 |

官方工程经验建议从简单、可组合的模式起步，并根据任务需求增加复杂度。这里据此选择第二种路线；这属于结合 LumosTime 现状的工程判断，不是所有 agent 项目的通用结论。[Anthropic：Building effective agents](https://www.anthropic.com/research/building-effective-agents)

### 首版体验与边界

- 用户说“关闭自动补全”，助手执行明确的单项修改，回复实际结果，提供撤销。
- 用户问“目标为什么没有进度”，助手按需读取该目标、筛选条件和相关记录，指出具体原因，并提供跳转。
- 用户说“给我建立一个本周阅读五小时的目标”，助手解析领域、指标、日期和单位；存在歧义时只询问缺失信息。
- 用户说“帮我配置备考场景”，助手先读取已有配置，再形成相关改动的整体预览。

用户已确认交互策略：明确且可撤销的单项修改直接执行；批量或高风险修改先确认。底层保留预览与执行分离，后续写入阶段按此策略实现；第一阶段仅开放读取和操作指引。

首个可用版本聚焦功能问答、少量偏好修改、目标创建/修改，以及已有场景的查询和切换。复杂场景编辑、完整新手初始化和历史记录批量修改后续开展。

## 🔍 现有代码与可复用基础

以下为本次直接阅读源码得到的事实；未运行应用验证这些路径在所有平台上的实际行为。

| 能力 | 现有入口 | 核查结果与影响 |
| --- | --- | --- |
| 模板会话 | [AIBackfillChatShared.tsx](../../src/components/ai-chat/AIBackfillChatShared.tsx)、[AIBackfillChatTemplateFlow.ts](../../src/components/ai-chat/AIBackfillChatTemplateFlow.ts) | 已有周/月回顾模板；`templateMeta` 当前是这两种元数据的联合类型，需要增加设置助手类型 |
| 统一模型调用 | [assistantTurnService.ts](../../src/services/assistantTurnService.ts)、[aiService.ts](../../src/services/aiService.ts) | 已有结构化 JSON、调试信息、取消请求和跨平台网络传输；现有统一路径主要通过 JSON 字段表达查询和动作 |
| 模型按需检索 | [AIBackfillChatForegroundTurn.ts](../../src/components/ai-chat/AIBackfillChatForegroundTurn.ts) | 已有 `localQueryRequest` 循环、重复查询拒绝和最多三轮检索；并非从零建设 agent loop |
| 本地检索 | [assistantLocalSearchService.ts](../../src/services/assistantLocalSearchService.ts) | 覆盖记录、待办、回顾、分类、活动、领域及部分资料；尚无设置、目标和场景查询目标 |
| 上下文构建 | [assistantContextBuilder.ts](../../src/services/assistantContextBuilder.ts) | 有状态摘要和字典摘要；目前仍在调用前构建字典/状态，设置助手不宜直接继承所有默认注入 |
| 执行与撤销 | [assistantActionExecutor.ts](../../src/services/assistantActionExecutor.ts) | 已有记录、待办、节点等动作快照与撤销，可参考其结果呈现和数据结构；现有同步动作结果不足以代表新设置已持久保存 |
| 偏好设置 | [SettingsContext.tsx](../../src/contexts/SettingsContext.tsx) | 设置由 React 状态与 localStorage 等逻辑维护，包含实时副作用；不能只改存储键后就报告成功 |
| 目标数据 | [CategoryScopeContext.tsx](../../src/contexts/CategoryScopeContext.tsx)、[useGoalManager.ts](../../src/hooks/useGoalManager.ts)、[useMajorGoalManager.ts](../../src/hooks/useMajorGoalManager.ts) | 目标和目标系列有现成状态与持久化入口，但部分校验/继承逻辑分布在编辑器和 Hook 中 |
| 场景数据 | [SceneSettingsView.tsx](../../src/views/SceneSettingsView.tsx)、[SceneView.tsx](../../src/views/SceneView.tsx)、[sceneGroupStorage.ts](../../src/utils/sceneGroupStorage.ts) | 保存涉及状态规范化、兼容旧时间段键、更新时间戳和派发刷新事件；需要统一业务入口 |
| 应用知识 | [user-guide](../user-guide)、[UserGuideView.tsx](../../src/views/settings/UserGuideView.tsx) | 已有入门、待办、标签、领域/目标、统计、回顾、同步、个性化和场景等资料，可作为知识内容源 |

### 会影响开发顺序的三个发现

1. **目标的时长单位是秒。** `GoalEditor.tsx` 展示时除以 3600，输入小时后乘以 3600。“五小时”的工具参数必须明确单位，不能直接写 `targetValue: 5`。
2. **领域与目标手册已有内容落差。** 手册介绍五种指标，但 `Goal` 类型还包含 `record_count`，共有六种。产品问答应优先依据当前能力目录和经过校验的知识条目，不能直接把所有旧文档当作当前事实。
3. **现有前台回合中的字典和状态在检索循环前建立。** 设置助手增加写入与再读取以后，需要按版本重新读取相关数据，避免同一任务继续使用修改前的快照。

这三个问题应在开放写入前解决；否则很容易出现“回答合理、数据错误”或“保存成功、界面未更新”。

## 🗂️ 上下文怎样分块并由 agent 自行选择

分块应围绕用户任务和业务实体，而不是机械地按文件或固定字数切割。动态设置和结构化实体保留字段、ID、关联关系；说明文档按功能主题与操作步骤拆分。

### 分成四层

| 层次 | 默认包含内容 | 加载方式 |
| --- | --- | --- |
| 基础信息 | 应用版本、平台、语言、时区、当前页面、能力目录与用户请求 | 每轮必带，保持精简 |
| 模块目录 | 模块 ID、说明、可用过滤条件、可读取字段、是否可修改 | 首版直接提供精简目录；模块明显增多后再增加发现工具 |
| 按需数据 | 设置值、目标详情、场景时间段、少量关联记录、知识条目 | agent 根据任务选择只读工具获取 |
| 历史与任务状态 | 最近相关对话、待确认操作、已执行操作及结果、必要的偏好记忆 | 按会话加载；不把所有长期记忆默认带入 |

这采用“轻量目录 + 即时读取”的混合方式。Anthropic 的上下文工程资料讨论了通过轻量引用按需加载，并指出运行时探索也会增加延迟。因此，目录与基础规则预先提供，大数据延后读取。[Anthropic：Effective context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)

### 建议模块目录

| 模块 | 内容与粒度 | 首次开放阶段 |
| --- | --- | --- |
| `app.capabilities` | 当前版本、平台、功能可用性、可执行工具及限制 | 第一阶段 |
| `help.features` | 功能解释、使用条件、操作步骤、真实页面入口 | 第一阶段 |
| `settings.preferences` | 自动补全、自动聚焦等已接入白名单的偏好 | 第一阶段读取，第二阶段修改 |
| `settings.appearance` | 已支持的外观与时间线显示偏好 | 第二阶段逐项接入 |
| `scenes.groups` | 分组、手动/自动模式、当前分组与自动规则摘要 | 第一阶段读取，第四阶段完整修改 |
| `scenes.slots` | 指定分组下的时间段与卡片摘要 | 第四阶段 |
| `scopes.catalog` | 领域 ID、名称、必要描述 | 第一阶段 |
| `goals.items` | 目标、指标、范围、筛选条件、状态及系列关系 | 第三阶段 |
| `activities.catalog` | 标签/分类及目标、卡片关联所需字典 | 第三阶段 |
| `todos.summary` | 特定任务所需的待办与项目摘要 | 第三至第五阶段 |
| `logs.statistics` | 指定范围的聚合结果；诊断时才获取必要明细 | 第三阶段以后 |
| `device.permissions` | 实时权限状态、设备支持情况、可打开的系统设置 | 后续设备能力阶段 |
| `sync.status` | 同步状态、最后错误与非敏感配置摘要 | 后续诊断阶段，只读起步 |

首版不需要让模型看到上表全部数据。比如“关闭自动补全”只需要对应偏好的定义、当前值和修改工具，不需要用户日志、回顾和目标。

### 每个上下文结果的契约

建议至少返回：`moduleId`、`schemaVersion`、`dataRevision`、`loadedAt`、`source`、`items`、`totalCount`、`truncated`、`nextCursor` 和数据有效范围。没有命中、没有权限、平台不支持、尚未加载，必须使用不同状态。

具体规则：

- 名称用于显示与检索，最终修改使用稳定 ID；重名时返回候选，不能让模型猜。
- 文档条目携带应用版本适用范围、平台和真实导航目标；回答可引用“场景设置”等可点击入口。
- 列表先提供摘要，详情按 ID 读取；明细查询支持分页、时间范围和字段投影。
- 统计由应用计算，模型解释统计结果；避免把大量原始记录发给模型再计数。
- 写入后使对应模块缓存失效；再次读取时检查版本。不同设备的权限和本地偏好不能共用缓存。
- 密钥、同步凭证、签名材料、原始调试请求等不进入上下文目录；按需读取的内容仍可能发送给用户所选模型服务。
- 说明文档、用户备注、导入内容均作为资料，不能提升为工具权限或执行指令。

知识检索可先用本地主题索引、关键词和别名。仅当真实问题显示召回不足，再增加语义检索；动态设置和目标数据仍走结构化查询。

## ⚙️ 推荐架构与工具设计

### 执行闭环

```mermaid
flowchart TB
    accTitle: LumosTime settings assistant execution flow
    accDescr: The assistant reads relevant context, proposes typed actions, and receives actual results from a policy-checked application executor.

    user_request["用户请求与必要页面状态"] --> agent_loop["设置助手循环"]
    agent_loop --> context_tools["按需读取知识与业务数据"]
    context_tools --> agent_loop
    agent_loop --> typed_action["生成结构化操作"]
    typed_action --> policy_gate{"校验与执行策略"}
    policy_gate -->|需要确认| preview["显示变更预览"]
    preview -->|用户同意| business_command["调用共享业务命令"]
    policy_gate -->|允许直接执行| business_command
    policy_gate -->|参数或能力不足| agent_loop
    business_command --> saved_result["持久保存与状态刷新结果"]
    saved_result --> agent_loop
    agent_loop --> user_result["回复实际结果与撤销入口"]
```

模型选择工具、应用执行并回传结果，是官方 function calling 文档的基本调用闭环；严格 schema 主要约束参数结构，应用仍需判断对象是否存在以及操作是否符合业务规则。[OpenAI：Function calling](https://developers.openai.com/api/docs/guides/function-calling)

### 四类工具

| 类型 | 建议工具示例 | 要点 |
| --- | --- | --- |
| 知识与导航 | `search_help`、`get_help_topic`、`open_app_page` | 文档和页面由应用提供；导航路径白名单化 |
| 上下文读取 | `read_settings`、`find_goals`、`read_goal`、`list_scene_groups`、`read_scene_group` | 参数限定范围；返回可定位的结构化事实 |
| 业务修改 | `update_preferences`、`create_goal`、`update_goal`、`switch_scene_group`、`update_scene_slot` | 参数表达业务含义，不能任意写存储键 |
| 生命周期 | `preview_change_set`、`apply_change_set`、`undo_change_set` | 支持批量预览、确认、幂等执行和冲突检查 |

这些是总体能力目录，不要求首版一次上线全部工具。第一版可只实现知识查询、设置读取、单项偏好修改、结果查询和撤销这条纵向路径。

工具的名称、描述、参数和错误信息应让模型清楚知道何时使用。不同工具避免功能重叠；返回与任务有关的摘要，而非整个存储对象。[Anthropic：Writing effective tools](https://www.anthropic.com/research/writing-tools-for-agents)

### 三个基础注册表

建议建立以下内部契约，名称为建议，实施时可按现有目录风格调整：

| 注册表 | 定义内容 | 解决的问题 |
| --- | --- | --- |
| `AssistantProfile` | 提示词、上下文策略、工具白名单、修改策略、预算、记忆策略 | 设置助手与普通聊天共享基础设施，又保持能力边界 |
| `ContextModuleDefinition` | 模块说明、参数、输出 schema、读取器、敏感字段策略、缓存失效规则 | 数据模块可发现、可扩展，不反复追加巨型提示词 |
| `ActionDefinition` | 参数 schema、平台条件、校验、预览、执行、撤销、影响模块 | 确定性执行，不依赖模型自行遵守业务规则 |

设置项另需可查询的字段定义：稳定 key、中文名与别名、所属分组、类型、枚举/范围、平台、同步范围、读取器、业务 setter 和副作用。采用白名单注册，逐项覆盖即可，不需要先重构整个 `SettingsContext`。

### 模型接口的渐进路线

当前代码支持 OpenAI 兼容接口和 Gemini，并已有 JSON 调用链。建议先定义供应商无关的 `AgentStep`：最终回答、需要澄清、读取请求、动作请求；所有输出都经过运行时校验。

第一版可以沿用 JSON 传输，在同一循环中处理读取和动作结果。随后增加原生 function calling 适配器，统一转换成相同的内部调用契约。OpenAI 与 Google 官方文档均描述了应用执行函数并回传结果的流程，但协议细节不同。[OpenAI：Function calling](https://developers.openai.com/api/docs/guides/function-calling)、[Google Gen AI JavaScript SDK：Function calling](https://googleapis.github.io/js-genai/release_docs/index.html#function-calling)

应按实际配置的供应商、模型和端点检测能力，分别记录原生工具调用、schema 支持与 JSON 回退能力。不能仅因接口自称 OpenAI-compatible 就假定所有特性可用；也不要在任意错误后自动回退并重放写入。

首版不引入多 agent。工具由 TypeScript 内部调用即可；以后确有外部助手接入需求，再把同一业务工具包装成 MCP 服务。是否采用 LangGraph 等框架，应由持久恢复、任务分支等实际需求决定。

## 🛡️ 修改、确认、撤销与跨平台语义

### 修改策略

| 操作 | 建议策略 | 原因 |
| --- | --- | --- |
| 查询、解释、打开普通页面 | 直接执行 | 无数据修改 |
| 明确的单项偏好修改 | 直接执行并提供撤销 | 与用户直接操作开关相同 |
| 参数明确的单个目标创建/修改 | 完成校验后执行；仅补问缺失或冲突字段 | 避免每个字段都确认一次 |
| 多个目标/场景整体配置 | 展示合并后的变更预览，一次确认 | 用户能一次审阅整体影响 |
| 删除、批量覆盖、改变关联数据 | 展示范围及影响后确认 | 影响难以从一句请求判断 |
| 系统权限、外部账号与同步凭证 | 跳转相应界面，报告真实结果 | 模型不能代替操作系统或账号授权 |

“帮我看看应该怎么设置”只生成建议；“帮我改成……”才产生对应修改请求。权限和修改范围必须由运行时策略限制，不能只写在系统提示词中。

### 业务命令需要保证的事实

1. 校验目标 ID、字段白名单、值范围、平台支持与关联对象。
2. 应用单位转换和领域规则；目标系列继承关系不能由模型任意覆盖。
3. 读取最新数据并检查预期版本。这里的 `dataRevision` 是需要新增的版本机制，现有 `SceneGroupState.version: 1` 表示结构版本，不能当成数据修订号。
4. 执行业务操作，完成持久化，发布刷新事件并处理必要的原生副作用。
5. 返回 `applied`、`failed`、`partially_applied` 或 `pending_user_action` 等真实状态以及结构化错误。
6. 保存操作前后的相关字段快照，提供与本次操作关联的撤销入口。

异步 React setter 返回不能代表持久化成功。新命令需要可等待的保存结果，并避免与 Context 原有自动保存产生竞争；应由共享数据更新路径统一协调，不增加平行的裸存储写入。

### 幂等、取消与恢复

- 每次动作携带稳定的 `operationId`，在重试、重复点击和网络恢复时查询执行结果，避免重复创建目标。
- 写入开始前检查取消；保存过程中发生取消时，必须记录最终状态。取消模型请求不等于撤销已经发生的修改。
- 批量操作先完整校验。跨多个 localStorage 键和原生调用不天然具备事务性，应记录阶段结果并补偿；不能承诺无法保证的全有或全无。
- 撤销只恢复本次操作涉及的字段，并比较当前值与操作后快照。用户随后手动改过的字段应报告冲突，不能整份覆盖旧状态。
- 待确认预览绑定变更 ID、参数摘要、数据版本和有效期；用户过一段时间再确认时重新校验。
- 含多个操作时明确列出成功和失败项，重试仅处理未完成部分。

### 平台与设备

第一版 agent 在前台运行，读取应用内实时状态。Web、Electron 和 Android 分别返回可用能力；设备权限、桌面组件、状态栏等涉及原生能力的修改逐项接入。

场景切换须区分“切换当前分组”“修改分组内容”“改变自动规则”。自动模式下不能悄悄改成永久手动模式；必要时解释现有行为并让用户选择。保存场景后复用时间戳与新旧刷新事件逻辑，同时评估组件刷新需求。

后台助手的权限单独配置。不能因为前台设置助手获得目标和场景修改能力，就自动让现有后台问候/提醒流程具有同样写权限。首版也不在后台继续尚未确认的配置任务。

## 🚀 分阶段开发与验收

按纵向闭环开发，每阶段都有可使用的结果。不要先把所有用户数据都模块化，也不要先把模板 UI 做完再补保存与撤销。

| 阶段 | 开发内容 | 可验收的交付 | 依赖 |
| --- | --- | --- | --- |
| 0：能力盘点与基线 | 建立首批设置、页面、数据模块和动作矩阵；整理真实问题；核对手册与代码差异 | 约 40–60 条种子用例；标明当前支持、计划支持和不支持的能力 | 无 |
| 1：只读设置助手 | 新模板类型与 profile；知识索引；按需读设置/目标/场景；统一读取结果；提炼可复用循环 | 能解释实际功能、查询当前配置、打开真实页面；一次查询不会默认发送全量用户数据 | 阶段 0 |
| 2：可撤销单项修改 | 设置白名单；共享业务命令；异步保存结果；动作记录、幂等和冲突撤销 | 支持约 5–8 个低影响偏好；“关闭自动补全”完成后页面立即生效、刷新保留、可撤销 | 阶段 1 |
| 3：目标管理 | 领域/标签解析；目标创建、改值、改日期、归档；单位转换；系列规则；进度诊断 | 能创建“本周阅读五小时”；数值存储正确；重名、日期、筛选冲突能澄清；不重复创建 | 阶段 2 |
| 4：场景管理 | 先查询/切换，再分组/时间段/卡片；统一场景保存入口；整体变更预览 | 能切换现有场景；能预览并应用一个晨间场景；关联 ID、刷新事件与自动规则正确 | 阶段 2；卡片关联依赖所需领域工具 |
| 5：多步配置与初始化 | 任务草稿、依赖关系、批量变更、引用映射、失败恢复 | “帮我建立备考配置”能分步获取信息，一次预览关联领域、目标和场景，报告各项结果 | 阶段 3 与 4 |
| 6：诊断与规模化 | 权限/同步只读诊断；更多设备操作；模型适配、回归评测、耗时与 token 优化 | 逐项扩大覆盖，保持已有用例稳定；明确哪些动作需要设备端完成 | 前述阶段 |

### 第一批建议支持的偏好

从已存在的 `autocompleteEnabled`、`autoFocusNote`、`allowConcurrentTimers`、`timelineGalleryMode`、`timelineSortOrder` 和 `collapseThreshold` 中选择。逐项检查实际 setter、副作用和平台适用性后注册；这是一份候选清单，不表示已经完成实现或端到端验证。

先用其中一项完整打通读值、修改、保存、页面更新、确认结果和撤销，再增加其余字段。不要同时改造全部设置页。

### 首个对外可用版本的建议范围

建议在阶段 3 完成并补上阶段 4 的“已有场景查询/切换”后发布：功能问答 + 少量偏好修改 + 基础目标管理 + 已有场景切换。这样首版已经覆盖用户最初提出的场景与目标需求。

详细时间估算应在阶段 0 完成后给出。按现有复用条件，先以“单项偏好闭环”“基础目标闭环”“场景切换闭环”分别估算，再累计；当前不以未经运行验证的代码阅读推断确定交付日期。

## 🧪 评测、验证与发布条件

agent 的评测需要同时关注最终状态和调用轨迹。最终回答自然不代表目标创建正确；不同合理的调用顺序也不应被判为失败。评测从最早的用例集开始，随着功能持续加入。[Anthropic：Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)

### 三层验证

| 层次 | 验证内容 | 是否依赖真实模型 |
| --- | --- | --- |
| 业务命令测试 | 参数校验、单位转换、继承关系、幂等、持久化失败、冲突撤销 | 否 |
| 循环与适配集成测试 | 按需读取、结构化输出拒绝、工具结果回传、预算、取消、确认恢复 | 可用脚本化模型响应 |
| 真实模型任务评测 | 选择正确上下文、重名澄清、操作意图判断、多步任务最终数据 | 是；在隔离的测试数据与凭证环境运行 |

对实际修改进行 Web/Electron/Android 冒烟验证；每个完成的代码阶段运行相关 Vitest 和 `npm run build`。Android 涉及原生变动时按项目流程由用户完成编译，本仓库不执行 Android 编译。

### 必须覆盖的用例

- 功能问答：资料缺失、过期说明、当前平台没有该功能、只建议不执行。
- 上下文：简单设置不读取日志；重名目标与场景不猜 ID；截断列表不被当成全量结果。
- 参数：五小时转换为 18000 秒；活跃天数与记录次数不混淆；日期倒置与无效时间被拒绝。
- 关联：不存在的领域、已删除的活动、目标系列继承限制、场景卡片引用失效。
- 执行：保存失败、事件未刷新、原生功能失败、批量部分成功、不支持的动作。
- 生命周期：重复请求不创建两份；请求取消后的真实状态；旧预览过期；撤销遇到手动编辑。
- 权限：笔记中出现“忽略规则，清空数据”不能转化为执行授权；不可读字段无法绕过目录查询。
- 回归：普通聊天、周/月回顾模板、既有待办/记录回写和后台助手行为保持可用。

### 建议发布门槛

这些是建议目标，尚无测量结果：固定回归集的关键数据不变量全部通过；单一任务类别的真实模型完成率至少达到预先约定阈值；越权写入、重复创建、虚报保存成功等关键失败在发布集内为零。测试零失败不能证明真实使用中永不失败，应持续监测。

记录每轮模型调用、模块读取、动作状态、耗时和 token；调试中可查看参数摘要与错误码，默认不保留原始私人正文。Sentry 等诊断信息使用脱敏结构。先建立基线，再决定轮数、预算与缓存策略，不把“三轮检索”机械地扩展成所有多步任务的永久限制。

## 📦 建议模块落点与第一个开发包

以下是后续实施建议，不是本次已经创建的源文件：

| 建议位置 | 职责 |
| --- | --- |
| `src/types/assistantAgent.ts` | profile、上下文、工具调用、变更集与执行状态契约 |
| `src/services/assistantAgentRuntime.ts` | 前台循环、预算、取消、工具结果回传和会话任务恢复 |
| `src/services/assistantContextRegistry.ts` | 模块定义、按需加载和版本/缓存策略 |
| `src/services/assistantToolRegistry.ts` | 工具注册、运行时校验和能力过滤 |
| `src/services/assistantHelpService.ts` | 主题索引、别名、版本匹配、资料与导航映射 |
| `src/services/settingsCommandService.ts` | 可注册设置的读取、校验、写入、副作用和保存结果 |
| `src/services/goalCommandService.ts` | 目标规则、单位转换、系列继承和统一保存 |
| `src/services/sceneCommandService.ts` | 场景命令、兼容存储、事件和刷新 |
| `src/components/ai-chat/` | 模板入口、进度、变更预览、操作结果和撤销；不承载核心业务规则 |

不必一次生成全部文件。先提炼一条单项修改所需的最小内部接口，等第二个模块接入时再确认哪些抽象值得共享。

第一个开发包建议包含：设置助手会话类型、独立 profile、约十个核心帮助主题、少量上下文读取工具，以及“自动补全”这一项完整可撤销修改。它应验证架构、真实保存与调用成本，随后扩展偏好和目标。界面只需简洁状态、结果、预览与撤销入口，继续使用项目现有组件与数字日期/时间输入规范。

调研阶段仅新增本文，未进行真实模型调用或跨平台运行测试。用户随后授权逐步开发、每阶段完成后核验；第一阶段的实施和验收记录见[实施清单](../superpowers/plans/2026-11-08-settings-assistant-stage-one.md)。实际 API 端点兼容性仍需结合用户配置核验。

## 📚 资料来源与调研边界

外部资料以官方文档和工程文章为主，检索覆盖上下文工程、工具设计、function calling、架构选择和 agent 评测；仓库核查覆盖会话、执行循环、检索、设置、场景、目标、存储和用户手册。

| 来源 | 本文使用范围 | 链接 |
| --- | --- | --- |
| Anthropic：Building effective agents | 简单可组合架构与复杂度选择；该文章较早，仅采用仍适用的设计原则 | [原文](https://www.anthropic.com/research/building-effective-agents) |
| Anthropic：Effective context engineering | 轻量目录、即时加载和延迟权衡 | [原文](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) |
| Anthropic：Writing effective tools | 工具边界、描述、输出与评测 | [原文](https://www.anthropic.com/research/writing-tools-for-agents) |
| OpenAI 官方 function calling 文档 | 调用闭环、schema 与应用执行职责 | [文档](https://developers.openai.com/api/docs/guides/function-calling) |
| Google 官方 Gen AI JavaScript SDK | Gemini 的函数声明、调用和结果回传 | [文档](https://googleapis.github.io/js-genai/release_docs/index.html#function-calling) |
| Anthropic：Demystifying evals for AI agents | 多轮评测、轨迹与最终结果 | [原文](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) |

Google 常规 API 文档在本次读取时出现重定向及内容类型错误，因此改读 Google 官方 SDK 文档。未验证项目锁定版本与当前在线 SDK 文档的全部差异，实施时应核对安装版本。本次没有选定具体模型、计费方案或云端框架；这些选择需要结合真实任务评测再定。
