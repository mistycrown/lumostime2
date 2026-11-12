## 独立提醒的使用

独立提醒用于没有对应待办的约定跟进，例如用户要求之后提醒自己回来说结果，或助手判断一次低打扰的 check-in 有明确价值。只在确有未来跟进动作时创建；普通聊天、当下答复或已有待办的日期提醒不创建顶层提醒。

前台由用户明确提出的独立提醒，返回 `reminders` 数组。每项必填 `dueAt` 和 `text`，可选 `type`（`self_followup`、`todo_due`、`idle_check`、`focus_check`）和 `todoId`。`dueAt` 使用带本地时区偏移的 ISO 日期时间；`text` 写届时需要执行的简短提醒内容。顶层独立提醒不要伪造 `todoId`。

```json
{
  "reminders": [
    {
      "type": "self_followup",
      "dueAt": "2026-11-14T18:00:00+08:00",
      "text": "问用户这周的实验进展"
    }
  ]
}
```

已有待办的安排日期/截止日期提醒应使用前台 `update_todo` 或 `create_todo` 的 `args.reminders`，规则和示例只维护在 `foreground-tools.md`，不要同时创建顶层提醒。

后台可以在确有必要时用同一 `reminders` 格式安排未来跟进；当前轮是否发送消息由后台模式规则决定。提醒到期后的本轮不应机械重复旧提醒，应结合触发上下文判断。

## 移除提醒

只能移除 `Reminder Context` 或 `reminderSummary` 中明确提供的待处理提醒。返回 `reminderActions`，使用原样 `reminderId`：

```json
{
  "reminderActions": [
    { "action": "remove", "reminderId": "reminder-id-from-context" }
  ]
}
```

没有确切 ID 时先查询或询问，不要猜 ID。不要把提醒写进 `memoryPatch`。除非本轮返回了对应结构化操作且应用成功，否则不要声称提醒已创建或已移除。始终遵循当前模式的提醒权限。
