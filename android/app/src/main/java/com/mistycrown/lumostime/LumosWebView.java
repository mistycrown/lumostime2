/**
 * @file LumosWebView.java
 * @input Capacitor native event scripts and WebView lifecycle
 * @output Bridge-ready event delivery and accessibility scrolling for internal DOM scrollers
 * @pos Android WebView container
 * @updated 2026-11-03: Defers native triggerEvent calls until the JavaScript bridge exists.
 * @updated 2026-11-18: Installs Android 12+ system scroll capture for internal HTML scrollers.
 * @updated 2026-11-22: Exposes accessibility scroll actions for MIUI long screenshots and forwards them to the visible DOM scroller.
 */
package com.mistycrown.lumostime;

import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.AttributeSet;
import android.util.Log;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.ValueCallback;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

import com.getcapacitor.CapacitorWebView;

import java.util.ArrayDeque;

public class LumosWebView extends CapacitorWebView {
    private static final String TAG = "LumosWebView";
    private static final long RETRY_DELAY_MS = 50;
    private static final int MAX_RETRIES = 200;
    private static final String PENDING_RESULT = "\"lumos:bridge-pending\"";
    private static final String SCROLL_ADAPTER_PLACEHOLDER = "__LUMOS_SCROLL_CAPTURE_ADAPTER__";
    private static final String SCROLL_DIRECTION_PLACEHOLDER = "__LUMOS_SCROLL_DIRECTION__";
    private static final String EVENT_SCRIPT = """
        (function () {
            if (!window.Capacitor || typeof window.Capacitor.triggerEvent !== 'function') {
                return 'lumos:bridge-pending';
            }
            return %s;
        })()
        """;
    private static final String ACCESSIBILITY_SCROLL_SCRIPT = """
        (() => {
            __LUMOS_SCROLL_CAPTURE_ADAPTER__
            return typeof window.__lumosScrollCapture === 'object'
                && window.__lumosScrollCapture.accessibilityScroll(__LUMOS_SCROLL_DIRECTION__);
        })()
        """;

    private final Handler eventHandler = new Handler(Looper.getMainLooper());
    private final ArrayDeque<PendingEvent> pendingEvents = new ArrayDeque<>();
    private boolean eventInFlight;
    private boolean destroyed;
    private final Runnable scrollCaptureCleanup;
    private final String scrollCaptureAdapter;

    private static final class PendingEvent {
        final String script;
        final ValueCallback<String> callback;

        PendingEvent(String script, ValueCallback<String> callback) {
            this.script = script;
            this.callback = callback;
        }
    }

    public LumosWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
        scrollCaptureAdapter = readScrollCaptureAdapter(context);
        scrollCaptureCleanup = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? LumosScrollCapture.install(this) : () -> {};
    }

    @Override
    public void onInitializeAccessibilityNodeInfo(AccessibilityNodeInfo info) {
        super.onInitializeAccessibilityNodeInfo(info);
        info.setScrollable(true);
        info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_FORWARD);
        info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_BACKWARD);
    }

    @Override
    public boolean performAccessibilityAction(int action, android.os.Bundle arguments) {
        if (action == AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
                || action == AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD) {
            String direction = action == AccessibilityNodeInfo.ACTION_SCROLL_FORWARD ? "1" : "-1";
            String script = ACCESSIBILITY_SCROLL_SCRIPT
                .replace(SCROLL_ADAPTER_PLACEHOLDER, scrollCaptureAdapter)
                .replace(SCROLL_DIRECTION_PLACEHOLDER, direction);
            evaluateJavascript(script, null);
            return true;
        }
        return super.performAccessibilityAction(action, arguments);
    }

    private static String readScrollCaptureAdapter(Context context) {
        StringBuilder script = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                context.getAssets().open("lumos-scroll-capture.js"), StandardCharsets.UTF_8))) {
            char[] buffer = new char[4096];
            int count;
            while ((count = reader.read(buffer)) != -1) script.append(buffer, 0, count);
        } catch (IOException error) {
            Log.e(TAG, "Could not load accessibility scroll adapter", error);
        }
        return script.toString();
    }

    @Override
    public void evaluateJavascript(String script, ValueCallback<String> callback) {
        if (destroyed) {
            return;
        }
        // Both Capacitor Bridge and its Cordova lifecycle adapter use this prefix.
        // Leave plugin responses and all other JavaScript evaluations untouched.
        if (script != null && script.trim().startsWith("window.Capacitor.triggerEvent(")) {
            pendingEvents.addLast(new PendingEvent(EVENT_SCRIPT.replace("%s", script.trim()), callback));
            dispatchNextEvent();
            return;
        }
        super.evaluateJavascript(script, callback);
    }

    private void dispatchNextEvent() {
        if (!destroyed && !eventInFlight && !pendingEvents.isEmpty()) {
            eventInFlight = true;
            evaluateEvent(pendingEvents.getFirst(), 0);
        }
    }

    private void evaluateEvent(PendingEvent event, int retries) {
        if (destroyed) {
            return;
        }
        super.evaluateJavascript(event.script, result -> {
            if (destroyed) {
                return;
            }
            if (PENDING_RESULT.equals(result)) {
                // Retry from Android so an initial about:blank navigation cannot erase the timer.
                if (retries < MAX_RETRIES) {
                    eventHandler.postDelayed(() -> evaluateEvent(event, retries + 1), RETRY_DELAY_MS);
                    return;
                }
                Log.w(TAG, "Native event timed out waiting for the Capacitor JavaScript bridge");
                finishEvent(event, "null");
            } else {
                finishEvent(event, result);
            }
        });
    }

    private void finishEvent(PendingEvent event, String result) {
        pendingEvents.removeFirst();
        eventInFlight = false;
        try {
            if (event.callback != null) {
                event.callback.onReceiveValue(result);
            }
        } finally {
            dispatchNextEvent();
        }
    }

    @Override
    public void destroy() {
        scrollCaptureCleanup.run();
        destroyed = true;
        eventHandler.removeCallbacksAndMessages(null);
        pendingEvents.clear();
        super.destroy();
    }
}
