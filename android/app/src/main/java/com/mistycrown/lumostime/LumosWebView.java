/**
 * @file LumosWebView.java
 * @input Capacitor native event scripts and WebView lifecycle
 * @output Bridge-ready event delivery with bounded startup retries
 * @pos Android WebView container
 * @updated 2026-11-03: Defers native triggerEvent calls until the JavaScript bridge exists.
 * @updated 2026-11-18: Installs Android 12+ system scroll capture for internal HTML scrollers.
 */
package com.mistycrown.lumostime;

import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.AttributeSet;
import android.util.Log;
import android.webkit.ValueCallback;

import com.getcapacitor.CapacitorWebView;

import java.util.ArrayDeque;

public class LumosWebView extends CapacitorWebView {
    private static final String TAG = "LumosWebView";
    private static final long RETRY_DELAY_MS = 50;
    private static final int MAX_RETRIES = 200;
    private static final String PENDING_RESULT = "\"lumos:bridge-pending\"";
    private static final String EVENT_SCRIPT = """
        (function () {
            if (!window.Capacitor || typeof window.Capacitor.triggerEvent !== 'function') {
                return 'lumos:bridge-pending';
            }
            return %s;
        })()
        """;

    private final Handler eventHandler = new Handler(Looper.getMainLooper());
    private final ArrayDeque<PendingEvent> pendingEvents = new ArrayDeque<>();
    private boolean eventInFlight;
    private boolean destroyed;
    private final Runnable scrollCaptureCleanup;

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
        scrollCaptureCleanup = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? LumosScrollCapture.install(this) : () -> {};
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
