package com.mistycrown.lumostime;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Updated 2026-10-16: Supports dated recurring completion and preserves series history.
 * Rendering and actions for the dedicated quick-todo widget.
 * Updated 2026-11-25: Invalidates cached list factories on manual refresh and refreshes only quick-todo widgets after add.
 * Updated 2026-08-12: Animates the manual refresh control while the widget redraws.
 * Updated 2026-10-06: Rebinds the list to each saved payload revision so home-screen additions render without opening the app.
 */
public final class WidgetQuickTodoProviderSupport {
    public static final String ACTION_COMPLETE = "com.mistycrown.lumostime.action.COMPLETE_QUICK_TODO";
    public static final String ACTION_REFRESH = "com.mistycrown.lumostime.action.REFRESH_QUICK_TODO";
    public static final String ACTION_OPEN_ADD_DIALOG = "com.mistycrown.lumostime.action.OPEN_QUICK_TODO_ADD_DIALOG";
    public static final String EXTRA_TODO_ID = "quick_todo_id";

    private WidgetQuickTodoProviderSupport() {}

    public static boolean handleReceive(Context context, Intent intent) {
        if (intent == null) return false;
        String action = intent.getAction();
        if (ACTION_REFRESH.equals(action)) {
            int appWidgetId = intent.getIntExtra(
                    AppWidgetManager.EXTRA_APPWIDGET_ID,
                    AppWidgetManager.INVALID_APPWIDGET_ID
            );
            if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                bumpPayloadRevision(context);
                WidgetRefreshCoordinator.INSTANCE.refreshWidgetWithRefreshFeedback(context, appWidgetId);
            }
            return true;
        }
        if (ACTION_OPEN_ADD_DIALOG.equals(action)) {
            Intent addIntent = new Intent(context, QuickTodoAddActivity.class);
            addIntent.addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_MULTIPLE_TASK
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            context.startActivity(addIntent);
            return false;
        }
        if (!ACTION_COMPLETE.equals(action)) return false;
        String todoId = intent.getStringExtra(EXTRA_TODO_ID);
        return todoId != null && WidgetTodoPinProviderSupport.toggleTodoCompletion(context, todoId);
    }

    public static void addQuickTodo(Context context, String title) {
        String normalizedTitle = title == null ? "" : title.trim();
        if (normalizedTitle.isEmpty()) return;

        WidgetTodoPinPayload payload = WidgetStores.INSTANCE.loadTodoPinPayload(context);
        if (payload == null) {
            payload = new WidgetTodoPinPayload(
                    new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()),
                    java.util.Collections.<WidgetTodoPinItem>emptyList(), 0L,
                    java.util.Collections.<WidgetTodoPinSourceTodo>emptyList(),
                    java.util.Collections.<WidgetTodoPinSourceCategory>emptyList()
            );
        }
        long now = Math.max(System.currentTimeMillis(), payload.getSyncedAt() + 1L);
        String todoId = "widget-quick-" + now;
        java.util.List<WidgetTodoPinSourceTodo> sourceTodos = new java.util.ArrayList<>(payload.getSourceTodos());
        sourceTodos.add(new WidgetTodoPinSourceTodo(
                todoId, normalizedTitle, "quick", false, null, null, null,
                java.util.Collections.<String>emptyList(), false, null, null,
                java.util.Collections.<String>emptyList(), null, null, java.util.Collections.<String, String>emptyMap()
        ));
        WidgetStores.INSTANCE.saveTodoPinPayload(context, new WidgetTodoPinPayload(
                payload.getDate(), payload.getItems(), now, sourceTodos, payload.getSourceCategories()
        ));
        WidgetStores.INSTANCE.appendPendingTodoPinAction(context, new WidgetPendingTodoPinAction(
                "quick-create-" + todoId, todoId, false, now, "create", normalizedTitle, null
        ));
        WidgetRefreshCoordinator.INSTANCE.refreshQuickTodoWidgets(context);
    }

    private static void bumpPayloadRevision(Context context) {
        WidgetTodoPinPayload payload = WidgetStores.INSTANCE.loadTodoPinPayload(context);
        if (payload == null) return;
        long refreshedAt = Math.max(System.currentTimeMillis(), payload.getSyncedAt() + 1L);
        WidgetStores.INSTANCE.saveTodoPinPayload(context, new WidgetTodoPinPayload(
                payload.getDate(), payload.getItems(), refreshedAt,
                payload.getSourceTodos(), payload.getSourceCategories()
        ));
    }

    public static void updateWidgets(
            Context context,
            AppWidgetManager manager,
            int[] ids,
            Class<? extends android.appwidget.AppWidgetProvider> providerClass
    ) {
        updateWidgets(context, manager, ids, providerClass, R.layout.widget_layout_quick_todo_4x2);
    }

    public static void updateWidgets(
            Context context,
            AppWidgetManager manager,
            int[] ids,
            Class<? extends android.appwidget.AppWidgetProvider> providerClass,
            int layoutId
    ) {
        if (ids == null || ids.length == 0) return;
        WidgetTodoPinPayload payload = WidgetStores.INSTANCE.loadTodoPinPayload(context);
        long dataVersion = payload == null ? 0L : payload.getSyncedAt();
        for (int appWidgetId : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), layoutId);
            Intent serviceIntent = new Intent(context, WidgetQuickTodoRemoteViewsService.class);
            serviceIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            // Intent extras do not distinguish cached factories; the URI must change with the data.
            serviceIntent.setData(Uri.parse("lumostime-widget://quick-todo/" + appWidgetId + "/" + dataVersion));
            views.setRemoteAdapter(R.id.widget_quick_todo_list, serviceIntent);
            views.setEmptyView(R.id.widget_quick_todo_list, R.id.widget_quick_todo_empty);
            views.setImageViewResource(
                    R.id.widget_quick_todo_refresh_button,
                    WidgetRefreshIconResolver.resolve(context, appWidgetId)
            );
            views.setOnClickPendingIntent(R.id.widget_quick_todo_refresh_button, refreshIntent(context, appWidgetId, providerClass));
            views.setOnClickPendingIntent(
                    R.id.widget_quick_todo_add_button,
                    addIntent(context, appWidgetId, providerClass)
            );
            views.setPendingIntentTemplate(R.id.widget_quick_todo_list, completionTemplate(context, appWidgetId, providerClass));
            manager.updateAppWidget(appWidgetId, views);
            manager.notifyAppWidgetViewDataChanged(new int[] { appWidgetId }, R.id.widget_quick_todo_list);
        }
    }

    private static PendingIntent refreshIntent(Context context, int appWidgetId, Class<?> providerClass) {
        Intent intent = new Intent(context, providerClass);
        intent.setAction(ACTION_REFRESH);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(context, appWidgetId + 7600, intent, immutableFlags());
    }

    private static PendingIntent completionTemplate(Context context, int appWidgetId, Class<?> providerClass) {
        Intent intent = new Intent(context, providerClass);
        intent.setAction(ACTION_COMPLETE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(context, appWidgetId + 7700, intent, mutableFlags());
    }

    private static PendingIntent addIntent(Context context, int appWidgetId, Class<?> providerClass) {
        Intent intent = new Intent(context, providerClass);
        intent.setAction(ACTION_OPEN_ADD_DIALOG);
        intent.setData(Uri.parse("lumostime-widget://quick-todo/add/" + appWidgetId));
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(context, appWidgetId + 7800, intent, immutableFlags());
    }

    private static int immutableFlags() {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return flags;
    }

    private static int mutableFlags() {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
        else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return flags;
    }
}
