# Plugins Layer

Update 2026-11-04: `FocusNotificationPlugin.setFloatingQuickMenuConfig` mirrors menu actions, icon keys and optional bounded theme PNGs into Android preferences independently of mode and visibility. Native fallback icons are generated from the installed lucide-react library by `scripts/generate-floating-menu-icons.mjs`.

Update 2026-11-03: `FocusNotificationPlugin` adds `setFloatingQuickMenuEnabled` with a web no-op. Android persists the mode separately from side-bubble visibility and dismisses any open menu when it changes, without starting or stopping the shared app-awareness service.

Update 2026-10-18: `TodoReminderPlugin` exposes optional calendar capability/permission/error status and explicit authorization. Native calendar coordination owns only marked events in an independent local calendar; notification scheduling remains independent when calendar operations fail.

Update 2026-10-17: `TodoReminderPlugin.ts` defines the Android reminder snapshot, permissions/settings and one-shot navigation bridge. The native implementation uses durable snapshots and AlarmManager without an assistant or foreground service. See `docs/todo-local-reminders.md` for platform behavior and device verification.

The `plugins/` directory contains definitions and implementations for Capacitor plugins used to access native device features.

## Architecture

LumosTime uses Capacitor to bridge the web application with native Android APIs.
*   **Interfaces**: Typed interfaces (e.g., `AppUsagePlugin.ts`, `FocusNotificationPlugin.ts`) define the contract for native calls.
*   **Web Fallbacks**: `web.ts` provides mock implementations to prevent the app from crashing when running in a browser environment (simulating native features with console logs).
*   **Native Implementation**: The actual Java/Kotlin code resides in the `android/` directory (not shown here).

## Key Plugins

*   **WidgetBridgePlugin**: Syncs Android widget templates, runtime state, TODAY + PIN mirrored source payloads, and now the `maybeDates` / recurrence `skipDates` metadata needed for native widget date-rollover rebuilds to stay aligned with the app's today schedule visibility.
*   **AppUsagePlugin**: Monitors app usage stats and manages accessibility permissions for auto-tracking. (Updated 2026-06-13: Supported updating the floating window icon when switching back to the host app (LumosTime) while ignoring prompt triggers).
*   **FocusNotificationPlugin**: Controls the floating window overlay (Xiaomi Super Island style), related Android permission handoff, resume-safe pending stop recovery, and app-session syncing for the shared Android runtime notification title, while the persistent runtime status notification is shared with the assistant agent service on native Android. (Updated 2026-06-13: Prefer direct memory state updates inside the running FloatingWindowService instance, preventing update failures caused by Android 12+ background startForegroundService limitations).
*   **AssistantAgentPlugin**: Starts and stops the Android-first background AI agent service, updates lightweight polling config, emits native assistant system-trigger events back to the web layer, exposes native diagnostic list/clear hooks plus live diagnostic update events for poll tracing, surfaces AI active-message system notifications, and exposes one-shot notification-navigation payloads so taps can reopen the shared AI chat at the exact background reply.
