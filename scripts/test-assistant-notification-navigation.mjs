/**
 * @file test-assistant-notification-navigation.mjs
 * @input Production notification navigation store and in-memory Android API doubles
 * @output Standalone Java regression checks without compiling the Android app
 * @pos Android notification regression runner
 * @updated 2026-11-06: Covers message-only targets, cold-start persistence, one-shot consumption and normal session links.
 */
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-assistant-navigation-'));
const sources = {
  'android/content/SharedPreferences.java': `package android.content;
    public interface SharedPreferences {
      String getString(String key, String fallback);
      Editor edit();
      interface Editor { Editor putString(String key, String value); Editor remove(String key); void apply(); }
    }`,
  'android/content/Context.java': `package android.content;
    import java.util.HashMap;
    import java.util.Map;
    public class Context {
      public static final int MODE_PRIVATE = 0;
      private static final Map<String, MemoryPreferences> stores = new HashMap<>();
      public SharedPreferences getSharedPreferences(String name, int mode) {
        return stores.computeIfAbsent(name, ignored -> new MemoryPreferences());
      }
      private static class MemoryPreferences implements SharedPreferences {
        private final Map<String, String> values = new HashMap<>();
        public String getString(String key, String fallback) { return values.getOrDefault(key, fallback); }
        public Editor edit() { return new Editor() {
          public Editor putString(String key, String value) { values.put(key, value); return this; }
          public Editor remove(String key) { values.remove(key); return this; }
          public void apply() {}
        }; }
      }
    }`,
  'android/content/Intent.java': `package android.content;
    import java.util.HashMap;
    import java.util.Map;
    public class Intent {
      public static final int FLAG_ACTIVITY_SINGLE_TOP = 1, FLAG_ACTIVITY_CLEAR_TOP = 2;
      private final Map<String, String> extras = new HashMap<>();
      public Intent(Context context, Class<?> target) {}
      public Intent addFlags(int flags) { return this; }
      public Intent putExtra(String key, String value) { extras.put(key, value); return this; }
      public String getStringExtra(String key) { return extras.get(key); }
    }`,
  'android/app/PendingIntent.java': `package android.app;
    import android.content.Context;
    import android.content.Intent;
    public class PendingIntent {
      public static final int FLAG_UPDATE_CURRENT = 1, FLAG_IMMUTABLE = 2;
      public final Intent intent;
      private PendingIntent(Intent intent) { this.intent = intent; }
      public static PendingIntent getActivity(Context context, int code, Intent intent, int flags) {
        return new PendingIntent(intent);
      }
    }`,
  'com/mistycrown/lumostime/MainActivity.java': 'package com.mistycrown.lumostime; public class MainActivity {}',
  'com/mistycrown/lumostime/AssistantNotificationNavigationStore.java': await readFile(
    'android/app/src/main/java/com/mistycrown/lumostime/AssistantNotificationNavigationStore.java', 'utf8'
  ),
  'NotificationNavigationHarness.java': `import android.content.Context;
    import android.content.Intent;
    import com.mistycrown.lumostime.AssistantNotificationNavigationStore;
    public class NotificationNavigationHarness {
      static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
      public static void main(String[] args) {
        Context context = new Context();
        check(AssistantNotificationNavigationStore.consumePendingNavigation(context) == null, "Ordinary launch must not navigate");
        Intent nativeClick = AssistantNotificationNavigationStore.buildContentIntent(context, "", "native:checkin-1").intent;
        AssistantNotificationNavigationStore.captureFromIntent(context, nativeClick);
        AssistantNotificationNavigationStore.captureFromIntent(context, new Intent(context, Object.class));
        AssistantNotificationNavigationStore.PendingNavigation pending =
          AssistantNotificationNavigationStore.consumePendingNavigation(new Context());
        check(pending != null && pending.targetSessionId.isEmpty(), "Message-only notification was discarded");
        check("native:checkin-1".equals(pending.targetMessageId), "Stable native trigger reference was lost");
        check(!pending.openedAt.isEmpty(), "Notification timestamp was lost");
        check(AssistantNotificationNavigationStore.consumePendingNavigation(context) == null, "Notification must be consumed once");
        Intent webClick = AssistantNotificationNavigationStore.buildContentIntent(context, "chat-1", "message-1").intent;
        AssistantNotificationNavigationStore.captureFromIntent(context, webClick);
        pending = AssistantNotificationNavigationStore.consumePendingNavigation(context);
        check(pending != null && "chat-1".equals(pending.targetSessionId)
          && "message-1".equals(pending.targetMessageId), "Existing session links regressed");
        Intent sessionClick = AssistantNotificationNavigationStore.buildContentIntent(context, "chat-2", "").intent;
        AssistantNotificationNavigationStore.captureFromIntent(context, sessionClick);
        pending = AssistantNotificationNavigationStore.consumePendingNavigation(context);
        check(pending != null && "chat-2".equals(pending.targetSessionId), "Session-only link regressed");
        System.out.println("Assistant notification navigation checks passed");
      }
    }`
};
const filenames = [];
for (const [relative, source] of Object.entries(sources)) {
  const filename = path.join(directory, relative);
  await mkdir(path.dirname(filename), { recursive: true });
  await writeFile(filename, source, 'utf8');
  filenames.push(filename);
}
execFileSync('javac', ['-encoding', 'UTF-8', '-d', directory, ...filenames], { stdio: 'inherit', windowsHide: true });
execFileSync('java', ['-cp', directory, 'NotificationNavigationHarness'], { stdio: 'inherit', windowsHide: true });
