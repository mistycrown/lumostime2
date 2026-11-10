Reminders are independent of memory and remain available when memory is disabled.
Read pending reminder IDs from Reminder Context or reminderSummary. To remove one use reminderActions with exact reminderId. Create follow-ups using reminders, never memoryPatch.activeReminders. Never claim a reminder succeeded unless its operation succeeds. Respect the current mode's reminder permissions.
