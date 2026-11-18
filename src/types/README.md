# Assistant type contracts

2026-11-18：活动体系 `proposal` 可带可选 `reply` 字符串，由协议边界校验非空且最多 4000 字符，用于简洁说明本次更改。其他方案形态保持原协议。完整预览快照仍保留全部对象，界面过滤不改动执行或撤销数据。

2026-11-11：`goalSetup.ts` 与 `achievementSetup.ts` 定义增量方案、本机事务记录及不包含私人备注的完整预览；`settingsAssistant.ts` 增加目标系列和成就规则的受限读取与仅生成方案的协议类型。

2026-11-09：`ActivitySetupPlan.preview` 可选保存完整体系的只读展示快照，包含对象、任务层级/关联及实际新增/修改标记；旧版方案保持兼容，读取时补全快照。展示结构不包含私有备注，也不增加执行权限。

2026-11-09：活动体系请求增加仅限 `setup.structure` 的 `kinds`；结果增加全体系 `countsByKind`、集合版本、起始 offset、本次 `retrievedCount`、`readPages` 和分页中止原因。`truncated` 只描述所选视图的剩余数据，不能把混合实体 `totalCount` 当成活动数。

2026-11-09：`sceneSetup.ts` 定义时间块场景的增量提案、变更、预览摘要与跨存储保存意图；`saving`/`reverting` 可在重启后继续。`settingsAssistant.ts` 新增 `time_blocks`、`scenes.structure` 和 `scene_proposal`，没有模型可调用的执行接口。时间输入使用四位数字，保存为既有场景格式。

2026-11-09：`activitySetup.ts` 定义活动体系提案、稳定预览、逐项变更、本机执行状态和撤销结果。`settingsAssistant.ts` 允许按需加载技能及只提交 proposal 的模型输出；确认/执行仍只在业务服务。`TodoItem` 增加可选 `icon`/`uiIcon`，兼容旧数据，不需要迁移。

2026-11-08：`settingsAssistant.ts` 定义设置助手模板、按需读取请求、运行时快照、带来源/版本/分页信息的上下文结果和模型输出联合类型。第一阶段仅允许读取与回答，没有业务修改动作；未来的修改权限不能通过放宽当前输出校验隐式加入。

2026-11-15：`activitySetup.ts` 增加显式分类/活动删除声明、完整预览的移除清单和撤销恢复原排序的位置元数据。`settingsAssistant.ts` 增加程序判定的默认体系、聚合使用数量和只读删除可用性，不将原始历史记录提供给模型。

2026-11-16：快照可提供本机日志分类 `empty/initial/personal`，不提供日志正文。首次使用选择完成后不再存在新用户专用快照投影：保留示例时完整默认体系进入上下文，清空后集合本身为空，活动预览也始终展示当前完整体系。

2026-11-16：`activitySetup.ts` 增加合并声明、活动迁移来源/目标、公开影响摘要和本机事务快照；迁移适配器区分核心数据、本机配置、原生运行态，并提供刷新、应用及原生同步接口。完整迁移快照不属于模型上下文。
