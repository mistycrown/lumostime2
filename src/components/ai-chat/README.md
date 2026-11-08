# AI chat support

2026-11-08：设置助手使用 `settings_assistant` 模板元数据；`AIBackfillChatSettingsAssistantTurn.ts` 复用前台消息生命周期并调用独立只读运行时。`useAIBackfillChatSend.ts` 必须在普通快捷命令前分流此模板，避免记忆、提醒、待办或记录写入。`SettingsAssistantMarkdown.tsx` 仅将白名单帮助链接转换成应用导航按钮，模板身份在 Initialization 中恢复。

运行 `npx vitest run --config vitest.settings-assistant.config.ts` 与 `node scripts/test-settings-assistant-renderer.mjs` 验证。未来增加写入工具时，仍需通过共享业务命令、实际持久化结果和可冲突检测的撤销接口。
