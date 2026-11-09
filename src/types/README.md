# Assistant type contracts

2026-11-09：`activitySetup.ts` 定义活动体系提案、稳定预览、逐项变更、本机执行状态和撤销结果。`settingsAssistant.ts` 允许按需加载技能及只提交 proposal 的模型输出；确认/执行仍只在业务服务。`TodoItem` 增加可选 `icon`/`uiIcon`，兼容旧数据，不需要迁移。

2026-11-08：`settingsAssistant.ts` 定义设置助手模板、按需读取请求、运行时快照、带来源/版本/分页信息的上下文结果和模型输出联合类型。第一阶段仅允许读取与回答，没有业务修改动作；未来的修改权限不能通过放宽当前输出校验隐式加入。
