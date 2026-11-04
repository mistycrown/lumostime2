/**
 * @file check-daily-check-widget-size.mjs
 * @input Production size resolver, minimal Android doubles, JDK and optional android.jar path argument.
 * @output Regression checks for portrait/landscape sizing, insets, density and launcher failures.
 * @pos Isolated native policy check; does not build or package the Android application.
 * @updated 2026-11-04: Reproduces the mixed-maximum size distortion without an Android device.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'lumos-widget-size-'));
const sources = {
  'android/util/DisplayMetrics.java': `package android.util;
    public class DisplayMetrics { public float density = 3f; }`,
  'android/content/res/Configuration.java': `package android.content.res;
    public class Configuration {
      public static final int ORIENTATION_PORTRAIT = 1, ORIENTATION_LANDSCAPE = 2;
      public int orientation = ORIENTATION_PORTRAIT;
    }`,
  'android/content/res/Resources.java': `package android.content.res;
    public class Resources {
      public final Configuration configuration = new Configuration();
      public final android.util.DisplayMetrics metrics = new android.util.DisplayMetrics();
      public Configuration getConfiguration() { return configuration; }
      public android.util.DisplayMetrics getDisplayMetrics() { return metrics; }
    }`,
  'android/content/Context.java': `package android.content;
    public class Context {
      public final android.content.res.Resources resources = new android.content.res.Resources();
      public android.content.res.Resources getResources() { return resources; }
    }`,
  'android/os/Bundle.java': `package android.os;
    public class Bundle {
      private final java.util.Map<String, Integer> values = new java.util.HashMap<>();
      public int getInt(String key, int fallback) { return values.getOrDefault(key, fallback); }
      public void putInt(String key, int value) { values.put(key, value); }
    }`,
  'android/appwidget/AppWidgetManager.java': `package android.appwidget;
    public class AppWidgetManager {
      public static final String OPTION_APPWIDGET_MIN_WIDTH = "minWidth", OPTION_APPWIDGET_MAX_WIDTH = "maxWidth",
          OPTION_APPWIDGET_MIN_HEIGHT = "minHeight", OPTION_APPWIDGET_MAX_HEIGHT = "maxHeight";
      public static final AppWidgetManager instance = new AppWidgetManager();
      public android.os.Bundle options = new android.os.Bundle();
      public boolean fail;
      public int requests;
      public static AppWidgetManager getInstance(android.content.Context context) { return instance; }
      public android.os.Bundle getAppWidgetOptions(int id) {
        requests++;
        if (fail) throw new IllegalStateException("Launcher unavailable");
        return options;
      }
    }`,
  'com/mistycrown/lumostime/WidgetDailyCheckWeekSize.java': readFileSync(
    'android/app/src/main/java/com/mistycrown/lumostime/WidgetDailyCheckWeekSize.java', 'utf8'
  ),
  'WidgetSizeHarness.java': `import android.appwidget.AppWidgetManager;
    import android.content.Context;
    import android.content.res.Configuration;
    import android.os.Bundle;
    import com.mistycrown.lumostime.WidgetDailyCheckWeekSize;
    public class WidgetSizeHarness {
      static Context context = new Context();
      static AppWidgetManager manager = AppWidgetManager.instance;
      static void equal(int actual, int expected, String label) {
        if (actual != expected) throw new AssertionError(label + ": " + actual + " != " + expected);
      }
      static int width(float inset) { return WidgetDailyCheckWeekSize.resolveWidthPx(context, 1, 250f, inset); }
      static int height() { return WidgetDailyCheckWeekSize.resolveHeightPx(context, 1, 250f); }
      static void sizes(int minWidth, int maxWidth, int minHeight, int maxHeight) {
        manager.options = new Bundle();
        manager.options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, minWidth);
        manager.options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, maxWidth);
        manager.options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, minHeight);
        manager.options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, maxHeight);
      }
      public static void main(String[] args) {
        sizes(320, 640, 210, 430);
        equal(width(0), 960, "Portrait must not use landscape width");
        equal(height(), 1290, "Portrait height");
        equal(width(32), 864, "Compact row/header content width");
        context.resources.configuration.orientation = Configuration.ORIENTATION_LANDSCAPE;
        equal(width(0), 1920, "Landscape width");
        equal(height(), 630, "Landscape must not use portrait height");
        equal(width(32), 1824, "Landscape content inset");
        context.resources.configuration.orientation = Configuration.ORIENTATION_PORTRAIT;
        // Desktop resizing updates the options while retaining the same widget ID.
        sizes(360, 720, 240, 480);
        equal(width(0), 1080, "Resized portrait width");
        equal(height(), 1440, "Resized portrait height");
        context.resources.metrics.density = 2.625f;
        equal(width(32), 861, "Fractional display density");
        context.resources.metrics.density = 3f;
        sizes(320, 320, 430, 430);
        equal(width(0), 960, "Launchers with identical size bounds");
        equal(height(), 1290, "Identical height bounds");
        sizes(0, 320, 430, 0);
        equal(width(0), 960, "Missing preferred width");
        equal(height(), 1290, "Missing preferred height");
        sizes(320, 0, 0, 430);
        context.resources.configuration.orientation = Configuration.ORIENTATION_LANDSCAPE;
        equal(width(32), 864, "Missing landscape width");
        equal(height(), 1290, "Missing landscape height");
        context.resources.configuration.orientation = Configuration.ORIENTATION_PORTRAIT;
        sizes(0, 0, 0, 0);
        equal(width(0), 750, "Empty options width fallback");
        equal(height(), 750, "Empty options height fallback");
        equal(width(32), 654, "Fallback still subtracts compact padding");
        sizes(20, 20, -1, -1);
        equal(width(32), 654, "Bounds smaller than content padding");
        equal(height(), 750, "Invalid height fallback");
        manager.fail = true;
        equal(width(32), 654, "Launcher failure fallback");
        equal(height(), 750, "Launcher failure height fallback");
        int requests = manager.requests;
        equal(WidgetDailyCheckWeekSize.resolveWidthPx(context, -1, 250f, 32f), 654, "Preview fallback");
        equal(WidgetDailyCheckWeekSize.resolveHeightPx(context, 0, 250f), 750, "Invalid ID fallback");
        equal(manager.requests, requests, "Previews must not query a launcher");
        System.out.println("Weekly widget size checks passed (portrait, landscape, resize, density, fallbacks).");
      }
    }`
};

try {
  if (process.argv[2]) {
    execFileSync('javac', ['-encoding', 'UTF-8', '-cp', resolve(process.argv[2]),
      '-d', join(directory, 'android-api'),
      'android/app/src/main/java/com/mistycrown/lumostime/WidgetDailyCheckWeekSize.java'],
    { stdio: 'inherit', windowsHide: true });
    console.log('Widget size resolver Android API check passed.');
  }
  const files = Object.entries(sources).map(([filename, source]) => {
    const target = join(directory, filename);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, source, 'utf8');
    return target;
  });
  execFileSync('javac', ['-encoding', 'UTF-8', '-d', directory, ...files], { stdio: 'inherit', windowsHide: true });
  execFileSync('java', ['-cp', directory, 'WidgetSizeHarness'], { stdio: 'inherit', windowsHide: true });
} finally {
  if (!resolve(directory).startsWith(resolve(tmpdir()) + sep) || !basename(directory).startsWith('lumos-widget-size-')) {
    throw new Error('Refusing to remove an unexpected temporary directory');
  }
  rmSync(directory, { recursive: true, force: true });
}
