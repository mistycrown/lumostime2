/**
 * @file test-native-bridge-events.mjs
 * @input Production LumosWebView, minimal platform doubles, and a JavaScript VM
 * @output Native retry/cancellation checks and actual event-script execution checks
 * @pos Android bridge regression runner (no Android build or SDK required)
 * @updated 2026-11-03: Covers cold-start bridge readiness, callbacks, timeout, and destruction.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-native-events-'));
const nativeSource = 'android/app/src/main/java/com/mistycrown/lumostime/LumosWebView.java';
const sources = {
  'android/content/Context.java': 'package android.content; public class Context {}',
  'android/util/AttributeSet.java': 'package android.util; public interface AttributeSet {}',
  'android/util/Log.java': `package android.util;
    public class Log { public static int warnings; public static int w(String tag, String text) { warnings++; return 0; } }`,
  'android/webkit/ValueCallback.java': 'package android.webkit; public interface ValueCallback<T> { void onReceiveValue(T value); }',
  'android/os/Looper.java': 'package android.os; public class Looper { public static Looper getMainLooper() { return new Looper(); } }',
  'android/os/Handler.java': `package android.os;
    import java.util.ArrayDeque;
    public class Handler {
      public static final ArrayDeque<Runnable> pending = new ArrayDeque<>();
      public Handler(Looper looper) {}
      public boolean postDelayed(Runnable action, long delay) {
        if (delay != 50) throw new AssertionError("Unexpected retry delay");
        pending.add(action); return true;
      }
      public void removeCallbacksAndMessages(Object token) { pending.clear(); }
    }`,
  'com/getcapacitor/CapacitorWebView.java': `package com.getcapacitor;
    import android.content.Context;
    import android.util.AttributeSet;
    import android.webkit.ValueCallback;
    public class CapacitorWebView {
      public String lastScript;
      public int evaluations;
      public String result = "\\\"lumos:bridge-pending\\\"";
      public ValueCallback<String> delayedCallback;
      public boolean holdCallback;
      public CapacitorWebView(Context context, AttributeSet attrs) {}
      public void evaluateJavascript(String script, ValueCallback<String> callback) {
        evaluations++; lastScript = script;
        if (holdCallback) { delayedCallback = callback; return; }
        if (callback != null) callback.onReceiveValue(result);
      }
      public void destroy() {}
    }`,
  'com/mistycrown/lumostime/LumosWebView.java': await readFile(nativeSource, 'utf8'),
  'BridgeEventHarness.java': `import android.os.Handler;
    import android.util.Log;
    import com.mistycrown.lumostime.LumosWebView;
    import java.nio.charset.StandardCharsets;
    import java.util.Base64;
    public class BridgeEventHarness {
      static void check(boolean result, String message) { if (!result) throw new AssertionError(message); }
      public static void main(String[] args) {
        LumosWebView view = new LumosWebView(null, null);
        String[] received = { null };
        view.evaluateJavascript("window.Capacitor.triggerEvent('resume', 'document');", result -> received[0] = result);
        check(received[0] == null && Handler.pending.size() == 1, "Startup event must wait");
        System.out.println("SCRIPT=" + Base64.getEncoder().encodeToString(view.lastScript.getBytes(StandardCharsets.UTF_8)));
        Handler.pending.remove().run();
        check(received[0] == null && Handler.pending.size() == 1, "Missing bridge must retry");
        view.result = "false";
        Handler.pending.remove().run();
        check("false".equals(received[0]) && Handler.pending.isEmpty(), "Ready callback must preserve false");
        check(view.evaluations == 3, "Event must execute only once after readiness");
        view.result = "42";
        view.evaluateJavascript("1 + 41", result -> received[0] = result);
        check("1 + 41".equals(view.lastScript) && "42".equals(received[0]), "Other scripts must pass through");
        view.result = "true";
        view.evaluateJavascript("window.Capacitor.triggerEvent(\\\"test\\\", \\\"window\\\", {\\\"text\\\":\\\"100% 中文\\\"})", null);
        System.out.println("PAYLOAD=" + Base64.getEncoder().encodeToString(view.lastScript.getBytes(StandardCharsets.UTF_8)));
        check(Handler.pending.isEmpty(), "Ready event must not retry");
        view.result = "\\\"lumos:bridge-pending\\\"";
        StringBuilder order = new StringBuilder();
        view.evaluateJavascript("window.Capacitor.triggerEvent('pause', 'document');", result -> order.append("pause "));
        beforeQueueCheck(view, order);
        received[0] = null;
        int before = view.evaluations;
        view.evaluateJavascript("window.Capacitor.triggerEvent('pause', 'document');", result -> received[0] = result);
        while (!Handler.pending.isEmpty()) Handler.pending.remove().run();
        check(view.evaluations - before == 201 && Log.warnings == 1, "Retry must be bounded and logged");
        check("null".equals(received[0]), "Timeout must finish callback");
        view.evaluateJavascript("window.Capacitor.triggerEvent('resume', 'document');", null);
        check(!Handler.pending.isEmpty(), "Missing bridge must schedule retry with null callback");
        view.destroy();
        check(Handler.pending.isEmpty(), "Destroy must cancel retries");
        before = view.evaluations;
        view.evaluateJavascript("1", null);
        check(view.evaluations == before, "Destroyed WebView must not evaluate");
        LumosWebView delayed = new LumosWebView(null, null);
        delayed.holdCallback = true;
        delayed.evaluateJavascript("window.Capacitor.triggerEvent('resume', 'document');", null);
        delayed.destroy();
        delayed.delayedCallback.onReceiveValue("\\\"lumos:bridge-pending\\\"");
        check(Handler.pending.isEmpty(), "Late callback must not revive destroyed WebView");
        System.out.println("Native retry checks passed");
      }
      static void beforeQueueCheck(LumosWebView view, StringBuilder order) {
        int before = view.evaluations;
        view.result = "true";
        view.evaluateJavascript("window.Capacitor.triggerEvent('resume', 'document');", result -> order.append("resume"));
        check(view.evaluations == before && order.length() == 0, "Later events must not overtake a pending event");
        Handler.pending.remove().run();
        check("pause resume".equals(order.toString()) && Handler.pending.isEmpty(), "Lifecycle events must retain native order");
        view.result = "\\\"lumos:bridge-pending\\\"";
      }
    }`
};
const filenames = [];
for (const [name, contents] of Object.entries(sources)) {
  const filename = path.join(directory, name);
  await mkdir(path.dirname(filename), { recursive: true });
  await writeFile(filename, contents, 'utf8');
  filenames.push(filename);
}
// Only compile the isolated Java regression harness against these doubles.
execFileSync('javac', ['-encoding', 'UTF-8', '-d', directory, ...filenames], { stdio: 'pipe', windowsHide: true });
const output = execFileSync('java', ['-cp', directory, 'BridgeEventHarness'], { encoding: 'utf8', windowsHide: true });
const script = Buffer.from(output.match(/^SCRIPT=(.+)$/m)[1], 'base64').toString('utf8');
const payloadScript = Buffer.from(output.match(/^PAYLOAD=(.+)$/m)[1], 'base64').toString('utf8');
assert.equal(vm.runInNewContext(script, { window: {} }), 'lumos:bridge-pending');
assert.equal(vm.runInNewContext(script, { window: { Capacitor: {} } }), 'lumos:bridge-pending');
assert.equal(vm.runInNewContext(script, { window: { Capacitor: { triggerEvent: true } } }), 'lumos:bridge-pending');
const events = [];
const context = { window: { Capacitor: { triggerEvent: (...args) => { events.push(args); return false; } } } };
assert.equal(vm.runInNewContext(script, context), false);
assert.deepEqual(events, [['resume', 'document']]);
vm.runInNewContext(payloadScript, context);
assert.equal(events[1][0], 'test');
assert.equal(events[1][1], 'window');
assert.equal(events[1][2].text, '100% 中文');
assert.throws(() => vm.runInNewContext(script, {
  window: { Capacitor: { triggerEvent: () => { throw new Error('real listener failure'); } } }
}), /real listener failure/);
const layout = await readFile('android/app/src/main/res/layout/capacitor_bridge_layout_main.xml', 'utf8');
assert.match(layout, /<com\.mistycrown\.lumostime\.LumosWebView\s/);
assert.match(layout, /android:id="@\+id\/webview"/);
console.log('Native retry/cancellation and JavaScript bridge checks passed.');
