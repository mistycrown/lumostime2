package com.mistycrown.lumostime;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.res.Configuration;
import android.os.Bundle;

/**
 * @file WidgetDailyCheckWeekSize.java
 * @input Launcher size ranges, current orientation, display density and content insets.
 * @output Bitmap dimensions for both daily-check weekly widgets.
 * @updated 2026-11-04: Keeps portrait and landscape dimensions paired instead of mixing maxima.
 */
public final class WidgetDailyCheckWeekSize {
    private WidgetDailyCheckWeekSize() {}

    public static int resolveWidthPx(Context context, int appWidgetId, float fallbackDp, float insetDp) {
        return resolveDimensionPx(context, appWidgetId, fallbackDp, insetDp, true);
    }

    public static int resolveHeightPx(Context context, int appWidgetId, float fallbackDp) {
        return resolveDimensionPx(context, appWidgetId, fallbackDp, 0f, false);
    }

    private static int resolveDimensionPx(
            Context context, int appWidgetId, float fallbackDp, float insetDp, boolean width
    ) {
        float density = context.getResources().getDisplayMetrics().density;
        int fallback = Math.max(1, (int) ((fallbackDp - insetDp) * density));
        if (appWidgetId <= 0) return fallback;

        try {
            Bundle options = AppWidgetManager.getInstance(context).getAppWidgetOptions(appWidgetId);
            boolean landscape = context.getResources().getConfiguration().orientation
                    == Configuration.ORIENTATION_LANDSCAPE;
            // Portrait uses minWidth/maxHeight; landscape uses maxWidth/minHeight.
            String minKey = width ? AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH
                    : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT;
            String maxKey = width ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
                    : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT;
            boolean useMin = width != landscape;
            int sizeDp = options.getInt(useMin ? minKey : maxKey, 0);
            if (sizeDp <= 0) sizeDp = options.getInt(useMin ? maxKey : minKey, 0);
            return sizeDp > insetDp ? Math.max(1, (int) ((sizeDp - insetDp) * density)) : fallback;
        } catch (RuntimeException ignored) {
            return fallback;
        }
    }
}
