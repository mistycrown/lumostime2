/**
 * @file LumosScrollCaptureTest.java
 * @input Real Android WebView, bundled adapter, and an ImageReader-backed capture session
 * @output Device assertions for tile rendering, cancellation, and scroll restoration
 * @pos Android 12+ instrumentation tests; run on a device outside this workspace
 * @updated 2026-11-18: Verifies native system capture against an actual hardware-rendered WebView.
 */
package com.mistycrown.lumostime;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.Rect;
import android.media.Image;
import android.media.ImageReader;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.filters.SdkSuppress;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.nio.ByteBuffer;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

@RunWith(AndroidJUnit4.class)
@SdkSuppress(minSdkVersion = 31)
public class LumosScrollCaptureTest {
    private ActivityScenario<MainActivity> activity;
    private LumosWebView webView;
    private LumosScrollCapture capture;
    private ImageReader images;

    private <T> T await(Consumer<Consumer<T>> operation) throws Exception {
        CompletableFuture<T> result = new CompletableFuture<>();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> operation.accept(result::complete));
        return result.get(5, TimeUnit.SECONDS);
    }

    private String evaluate(String script) throws Exception {
        return this.<String>await(done -> webView.evaluateJavascript(script, done::accept));
    }

    private Rect search() throws Exception {
        return this.<Rect>await(done -> capture.onScrollCaptureSearch(new CancellationSignal(), done));
    }

    @Before
    public void prepareWebView() throws Exception {
        activity = ActivityScenario.launch(MainActivity.class);
        CompletableFuture<Void> loaded = new CompletableFuture<>();
        activity.onActivity(host -> {
            webView = new LumosWebView(host, null);
            webView.getSettings().setJavaScriptEnabled(true);
            host.setContentView(webView);
            try {
                capture = new LumosScrollCapture(webView);
            } catch (Exception error) {
                loaded.completeExceptionally(error);
                return;
            }
            webView.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String url) {
                    view.postVisualStateCallback(1, new WebView.VisualStateCallback() {
                        @Override
                        public void onComplete(long requestId) { loaded.complete(null); }
                    });
                }
            });
            webView.loadDataWithBaseURL("https://localhost", """
                <!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
                <style>html,body{margin:0;height:100%;overflow:hidden}
                #content{position:fixed;inset:56px 0 60px;overflow:auto;scroll-behavior:smooth}
                .stripe{height:400px}header{height:56px}</style>
                <header>Capture fixture</header><main id="content">
                <div class="stripe" style="background:#ff0000"></div>
                <div class="stripe" style="background:#00ff00"></div>
                <div class="stripe" style="background:#0000ff"></div>
                <div class="stripe" style="background:#ffff00"></div>
                <div class="stripe" style="background:#ff00ff"></div>
                <div class="stripe" style="background:#00ffff"></div></main>
                """, "text/html", "UTF-8", null);
        });
        loaded.get(10, TimeUnit.SECONDS);
    }

    @After
    public void close() throws Exception {
        if (capture != null) this.<Boolean>await(done -> capture.onScrollCaptureEnd(() -> done.accept(true)));
        if (images != null) images.close();
        if (activity != null) {
            activity.onActivity(host -> webView.destroy());
            activity.close();
        }
    }

    @Test
    public void capturesActualPixelsAndRestoresMiddlePosition() throws Exception {
        evaluate("document.querySelector('#content').scrollTo({top:450,behavior:'instant'})");
        double original = Double.parseDouble(evaluate("document.querySelector('#content').scrollTop"));
        Rect bounds = search();
        assertNotNull(bounds);
        assertFalse(bounds.isEmpty());
        double scale = webView.getResources().getDisplayMetrics().density;
        int tileHeight = Math.max(1, (int) (40 * scale));
        images = ImageReader.newInstance(bounds.width(), tileHeight, PixelFormat.RGBA_8888, 2);
        CompletableFuture<Image> frame = new CompletableFuture<>();
        images.setOnImageAvailableListener(reader -> {
            Image image = reader.acquireNextImage();
            if (image != null && !frame.complete(image)) image.close();
        }, new Handler(Looper.getMainLooper()));
        android.view.ScrollCaptureSession session = new android.view.ScrollCaptureSession(images.getSurface(), bounds, new Point());
        this.<Boolean>await(done -> capture.onScrollCaptureStart(session, new CancellationSignal(), () -> done.accept(true)));
        int top = (int) (400 * scale);
        Rect requested = new Rect(0, top, bounds.width(), top + tileHeight);
        Rect available = this.<Rect>await(done -> capture.onScrollCaptureImageRequest(session, new CancellationSignal(), requested, done));
        assertEquals(requested, available);
        try (Image image = frame.get(5, TimeUnit.SECONDS)) {
            Image.Plane plane = image.getPlanes()[0];
            ByteBuffer pixels = plane.getBuffer();
            int offset = (tileHeight / 2) * plane.getRowStride() + (bounds.width() / 2) * plane.getPixelStride();
            // Origin 450 + request 400 is blue; a stale viewport would be green.
            assertTrue((pixels.get(offset + 1) & 255) < 30);
            assertTrue((pixels.get(offset) & 255) < 30);
            assertTrue((pixels.get(offset + 2) & 255) > 200);
            assertTrue((pixels.get(offset + 3) & 255) > 200);
        }
        this.<Boolean>await(done -> capture.onScrollCaptureEnd(() -> done.accept(true)));
        assertEquals(original, Double.parseDouble(evaluate("document.querySelector('#content').scrollTop")), 1);
        assertEquals("\"smooth\"", evaluate("getComputedStyle(document.querySelector('#content')).scrollBehavior"));
    }

    @Test
    public void cancellationAndOutOfRangeRequestsProduceNoTile() throws Exception {
        Rect bounds = search();
        images = ImageReader.newInstance(bounds.width(), 64, PixelFormat.RGBA_8888, 2);
        android.view.ScrollCaptureSession session = new android.view.ScrollCaptureSession(images.getSurface(), bounds, new Point());
        this.<Boolean>await(done -> capture.onScrollCaptureStart(session, new CancellationSignal(), () -> done.accept(true)));
        CancellationSignal cancelled = new CancellationSignal();
        cancelled.cancel();
        Rect cancelledArea = this.<Rect>await(done -> capture.onScrollCaptureImageRequest(session, cancelled, new Rect(0, 0, bounds.width(), 64), done));
        assertTrue(cancelledArea.isEmpty());
        Rect unavailable = this.<Rect>await(done -> capture.onScrollCaptureImageRequest(session, new CancellationSignal(), new Rect(0, -10000, bounds.width(), -9900), done));
        assertTrue(unavailable.isEmpty());
        assertEquals(0, Double.parseDouble(evaluate("document.querySelector('#content').scrollTop")), 1);
    }
}
