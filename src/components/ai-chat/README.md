# AI chat support

2026-11-11：`GoalSetupPlanCard` 展示目标系列、阶段目标、领域、指标、日期与筛选，标记新增/修改及系列筛选继承；`AchievementSetupPlanCard` 展示完整规则与当前瓶历史快照重算提示。两者通过本机方案 ID 恢复状态，仅由确认按钮执行。关闭或撤销时由对应命令检查冲突。

2026-11-09：`ActivitySetupSystemPreview` 按活动标签、领域、待办和自动关联四部分展示方案后的完整体系，包含未修改内容。分类/活动、待办分类/任务/子任务显示层级，只有实际新增或修改显示标记；每项并列显示 emoji、可选 uiicon 和名称，不显示图标名称。导航和确认控件在滚动内容外，支持键盘切换。`ActivitySetupPlanCard` 在旧方案的确认/撤销/取消结果中保留只读补全的预览快照。

2026-11-09：设置助手调试信息保留格式校验失败那次模型调用的原始输出，并显示校验路径、要求、纠正次数与是否继续。自动纠正保留当前上下文，不生成额外用户消息；连续失败仍保留诊断和原有重试入口，仅在用户开启调试时保存诊断。

2026-11-09：活动体系操作在本机核验名称筛选与对象引用；`useActivitySetupCommands` 只读场景、日课、TimePal、待办月视图和当前/旧版小组件配置，不触发迁移。预览、保存与撤销均会拦截影响现有名称规则的修改；需要删除、合并、移动标签时走原有标签管理流程。

2026-11-09：设置助手的可选上下文诊断显示实际读取条目数、分页次数、各类型总数和中止原因。活动体系续页在同一读取请求中完成，不增加用户交互轮次；保留原有前台取消与确认保存边界。

2026-11-09：`SceneSetupPlanCard` 展示时间块、跨夜标记、规则、真实卡片入口及切换设置；按钮调用 `useSceneSetupCommands`，模型只准备方案。`sceneSetupPlanId` 通过前台适配器、实际消息替换和会话恢复保留；最近两份本机场景方案的摘要/状态支持后续讨论。预览、确认、取消、保存恢复和撤销使用本地操作记录；桌面 AI 小组件仅查阅。

2026-11-15：活动体系先显示完整自然语言草案及拟删除清单，`ActivitySetupSystemPreview` 将 emoji 放在名称前，uiicon 对齐行末。`ActivitySetupPlanCard` 按本机方案 ID 恢复状态；用户按钮或对最新方案独立回复“确认执行”等明确指令后，前台调用 `useActivitySetupCommands` 保存。带调整意见的确认继续讨论，不执行。所有已显示的同一方案卡片随状态刷新。后续讨论提供最近方案摘要及最新完整只读预览，模型仍无执行接口。方案与撤销记录只在当前设备，跨设备只有聊天记录时需重新生成。

2026-11-08：设置助手使用 `settings_assistant` 模板元数据；`AIBackfillChatSettingsAssistantTurn.ts` 复用前台消息生命周期并调用独立只读运行时。`useAIBackfillChatSend.ts` 必须在普通快捷命令前分流此模板，避免记忆、提醒、待办或记录写入。`SettingsAssistantMarkdown.tsx` 仅将白名单帮助链接转换成应用导航按钮，模板身份在 Initialization 中恢复。

运行 `npx vitest run --config vitest.settings-assistant.config.ts` 与 `node scripts/test-settings-assistant-renderer.mjs` 验证。未来增加写入工具时，仍需通过共享业务命令、实际持久化结果和可冲突检测的撤销接口。
