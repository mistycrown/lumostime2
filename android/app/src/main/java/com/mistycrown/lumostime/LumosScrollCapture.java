/**
 * @file LumosScrollCapture.java
 * @input Android 12+ system capture requests and bundled DOM scrolling adapter
 * @output Viewport-sized buffers on the system Surface with original scroll state restored
 * @pos Android WebView system scrolling screenshot integration
 * @updated 2026-11-18: Bridges nested HTML scrolling containers to ScrollCaptureCallback.
 */
package com.mistycrown.lumostime;

import android.annotation.TargetApi;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.PorterDuff;
import android.graphics.Rect;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.ScrollCaptureCallback;
import android.view.ScrollCaptureSession;
import android.view.Surface;
import android.view.View;
import android.webkit.WebView;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;

@TargetApi(31)
final class LumosScrollCapture implements ScrollCaptureCallback {
    private static final String TAG = "LumosScrollCapture";
    private static final String ADAPTER = "window.__lumosScrollCapture";
    private static final long SCRIPT_TIMEOUT_MS = 800;
    private final WebView webView;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final String adapterScript;
    private long generation;
    private long sessionId;
    private boolean active;
    private boolean destroyed;
    private double scaleX;
    private double scaleY;

    static Runnable install(WebView webView) {
        try {
            LumosScrollCapture callback = new LumosScrollCapture(webView);
            webView.setScrollCaptureHint(View.SCROLL_CAPTURE_HINT_INCLUDE);
            webView.setScrollCaptureCallback(callback);
            return callback::destroy;
        } catch (IOException error) {
            Log.e(TAG, "Could not load system scroll capture adapter", error);
            return () -> {};
        }
    }

    LumosScrollCapture(WebView webView) throws IOException {
        this.webView = webView;
        StringBuilder script = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                webView.getContext().getAssets().open("lumos-scroll-capture.js"), StandardCharsets.UTF_8))) {
            char[] buffer = new char[4096];
            int count;
            while ((count = reader.read(buffer)) != -1) script.append(buffer, 0, count);
        }
        adapterScript = script.toString();
    }

    @Override
    public void onScrollCaptureSearch(CancellationSignal signal, Consumer<Rect> onReady) {
        long request = ++generation;
        if (destroyed || signal.isCanceled() || !webView.isAttachedToWindow() || active) {
            onReady.accept(new Rect());
            return;
        }
        evaluate(adapterScript + "\n" + ADAPTER + ".search()", result -> {
            if (request != generation || signal.isCanceled()) return;
            Rect bounds = readBounds(result);
            onReady.accept(bounds == null ? new Rect() : bounds);
        });
    }

    @Override
    public void onScrollCaptureStart(ScrollCaptureSession session, CancellationSignal signal, Runnable onReady) {
        long request = ++generation;
        long id = ++sessionId;
        active = false;
        if (destroyed || signal.isCanceled()) return;
        signal.setOnCancelListener(() -> handler.post(() -> {
            if (id == sessionId) finish(null);
        }));
        evaluate(ADAPTER + ".start(" + id + ")", result -> {
            if (request != generation || signal.isCanceled()) return;
            Rect bounds = readBounds(result);
            active = bounds != null && bounds.equals(session.getScrollBounds());
            if (!active) {
                evaluate(ADAPTER + ".end(" + id + ")", ignored -> onReady.run());
                return;
            }
            onReady.run();
        });
    }

    @Override
    public void onScrollCaptureImageRequest(ScrollCaptureSession session, CancellationSignal signal,
            Rect captureArea, Consumer<Rect> onComplete) {
        long request = ++generation;
        if (destroyed || !active || signal.isCanceled() || captureArea.isEmpty()) {
            onComplete.accept(new Rect());
            return;
        }
        Rect requested = new Rect(captureArea);
        evaluate(ADAPTER + ".scroll(" + sessionId + "," + (requested.top / scaleY) + ")", result -> {
            if (request != generation || signal.isCanceled() || !active) return;
            Rect bounds = readBounds(result);
            if (bounds == null || !bounds.equals(session.getScrollBounds()) || !result.has("delta")) {
                onComplete.accept(new Rect());
                return;
            }
            double delta = result.optDouble("delta", Double.NaN) * scaleY;
            if (!Double.isFinite(delta)) {
                onComplete.accept(new Rect());
                return;
            }
            int scrollDelta = (int) Math.round(delta);
            Rect available = new Rect(0, scrollDelta, bounds.width(), scrollDelta + bounds.height());
            if (!available.intersect(requested)) {
                onComplete.accept(new Rect());
                return;
            }
            Rect source = new Rect(available);
            source.offset(bounds.left, bounds.top - scrollDelta);
            // Let scroll handlers/lazy images update, then wait for Chromium's visual
            // state instead of taking a stale frame immediately after evaluateJavascript.
            handler.postDelayed(() -> {
                if (request != generation || signal.isCanceled() || !active) return;
                boolean[] completed = { false };
                Runnable timeout = () -> {
                    if (completed[0] || request != generation || signal.isCanceled() || !active) return;
                    completed[0] = true;
                    Log.w(TAG, "System scroll capture frame timed out");
                    onComplete.accept(new Rect());
                };
                handler.postDelayed(timeout, SCRIPT_TIMEOUT_MS);
                webView.postVisualStateCallback(request, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long requestId) {
                        if (completed[0] || request != generation || signal.isCanceled() || !active) return;
                        completed[0] = true;
                        handler.removeCallbacks(timeout);
                        onComplete.accept(draw(session, source) ? available : new Rect());
                    }
                });
                webView.invalidate();
            }, 80);
        });
    }

    @Override
    public void onScrollCaptureEnd(Runnable onReady) {
        finish(onReady);
    }

    private void finish(Runnable onReady) {
        ++generation;
        active = false;
        evaluate("typeof " + ADAPTER + " === 'object' ? " + ADAPTER + ".end(" + sessionId + ") : null", result -> {
            webView.invalidate();
            if (onReady != null) onReady.run();
        });
    }

    private Rect readBounds(JSONObject result) {
        if (result == null) return null;
        double width = result.optDouble("viewportWidth", 0);
        double height = result.optDouble("viewportHeight", 0);
        double left = result.optDouble("left", Double.NaN);
        double top = result.optDouble("top", Double.NaN);
        double right = result.optDouble("right", Double.NaN);
        double bottom = result.optDouble("bottom", Double.NaN);
        if (!Double.isFinite(width) || !Double.isFinite(height) || width <= 0 || height <= 0
                || !Double.isFinite(left) || !Double.isFinite(top)
                || !Double.isFinite(right) || !Double.isFinite(bottom)) return null;
        scaleX = webView.getWidth() / width;
        scaleY = webView.getHeight() / height;
        Rect bounds = new Rect((int) Math.ceil(left * scaleX), (int) Math.ceil(top * scaleY),
            (int) Math.floor(right * scaleX), (int) Math.floor(bottom * scaleY));
        return bounds.intersect(0, 0, webView.getWidth(), webView.getHeight()) ? bounds : null;
    }

    private boolean draw(ScrollCaptureSession session, Rect source) {
        try {
            Surface surface = session.getSurface();
            Canvas canvas = surface.lockHardwareCanvas();
            try {
                canvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR);
                canvas.clipRect(0, 0, source.width(), source.height());
                // Draw the root so WebView's own scroll and parent transforms match
                // what Android displays. The output is still cropped to the DOM scroller.
                View root = webView.getRootView();
                int[] webLocation = new int[2];
                int[] rootLocation = new int[2];
                webView.getLocationInWindow(webLocation);
                root.getLocationInWindow(rootLocation);
                canvas.translate(-source.left - webLocation[0] + rootLocation[0],
                    -source.top - webLocation[1] + rootLocation[1]);
                root.draw(canvas);
            } finally {
                surface.unlockCanvasAndPost(canvas);
            }
            return true;
        } catch (RuntimeException error) {
            Log.w(TAG, "Could not render system scroll capture tile", error);
            return false;
        }
    }

    private void evaluate(String script, Consumer<JSONObject> onResult) {
        if (destroyed) {
            onResult.accept(null);
            return;
        }
        boolean[] completed = { false };
        Runnable timeout = () -> {
            if (completed[0]) return;
            completed[0] = true;
            Log.w(TAG, "System scroll capture JavaScript timed out");
            onResult.accept(null);
        };
        handler.postDelayed(timeout, SCRIPT_TIMEOUT_MS);
        webView.evaluateJavascript(script, value -> {
            if (completed[0] || destroyed) return;
            completed[0] = true;
            handler.removeCallbacks(timeout);
            JSONObject result = null;
            try {
                if (value != null && !"null".equals(value)) result = new JSONObject(value);
            } catch (JSONException error) {
                Log.w(TAG, "Invalid system scroll capture response", error);
            }
            onResult.accept(result);
        });
    }

    private void destroy() {
        ++generation;
        active = false;
        destroyed = true;
        handler.removeCallbacksAndMessages(null);
        webView.setScrollCaptureCallback(null);
    }
}
