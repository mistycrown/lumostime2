/**
 * @file FloatingQuickMenu.java
 * @updated 2026-11-18: Measures wrapped label widths so the radial fan can sit closer to the bubble.
 * @updated 2026-11-04: Renders configurable Lucide/theme icons, disabled idle state and one-to-four actions.
 * @input Bubble anchor and one to four labeled actions
 * @output Focusable native quick-menu overlay with safe dismissal
 * @pos Native floating menu UI
 * @updated 2026-11-03: Adds a lightweight radial launcher; outside taps are consumed and Back only dismisses.
 */
package com.mistycrown.lumostime;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;

public final class FloatingQuickMenu {
    public static final class Action {
        final String label;
        final String iconKey;
        final String iconData;
        final boolean enabled;
        final Runnable onClick;

        public Action(String label, String iconKey, String iconData, boolean enabled, Runnable onClick) {
            this.label = label;
            this.iconKey = iconKey;
            this.iconData = iconData;
            this.enabled = enabled;
            this.onClick = onClick;
        }
    }

    private final Context context;
    private final WindowManager windowManager;
    private final int windowType;
    private FrameLayout root;
    private TextView anchorButton;

    public FloatingQuickMenu(Context context, WindowManager windowManager, int windowType) {
        this.context = context;
        this.windowManager = windowManager;
        this.windowType = windowType;
    }

    public boolean isShowing() {
        return root != null;
    }

    public void setAnchorText(String text) {
        if (anchorButton != null) anchorButton.setText(text);
    }

    public void show(View anchor, String anchorText, Action[] actions) {
        dismiss();
        if (actions.length < 1 || actions.length > 4 || !anchor.isAttachedToWindow()) return;
        FrameLayout menuRoot = new FrameLayout(context) {
            private boolean receivedFocus;

            @Override
            public boolean dispatchKeyEvent(KeyEvent event) {
                int keyCode = event.getKeyCode();
                if (keyCode == KeyEvent.KEYCODE_BACK || keyCode == KeyEvent.KEYCODE_ESCAPE) {
                    if (event.getAction() == KeyEvent.ACTION_UP) dismiss();
                    return true;
                }
                return super.dispatchKeyEvent(event);
            }

            @Override
            public void onWindowFocusChanged(boolean hasWindowFocus) {
                super.onWindowFocusChanged(hasWindowFocus);
                if (hasWindowFocus) receivedFocus = true;
                else if (receivedFocus && root == this) dismiss();
            }
        };
        root = menuRoot;
        menuRoot.setBackgroundColor(Color.TRANSPARENT);
        menuRoot.setFocusableInTouchMode(true);
        menuRoot.setOnClickListener(view -> dismiss());

        WindowManager.LayoutParams layout = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                windowType, WindowManager.LayoutParams.FLAG_DIM_BEHIND
                        | WindowManager.LayoutParams.FLAG_ALT_FOCUSABLE_IM,
                PixelFormat.TRANSLUCENT);
        layout.gravity = Gravity.TOP | Gravity.START;
        layout.dimAmount = 0.12f;
        layout.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING;
        try {
            windowManager.addView(menuRoot, layout);
            menuRoot.requestFocus();
            menuRoot.post(() -> {
                if (root != menuRoot) return;
                if (!anchor.isAttachedToWindow()) {
                    dismiss();
                    return;
                }
                int[] anchorLocation = new int[2];
                int[] rootLocation = new int[2];
                anchor.getLocationOnScreen(anchorLocation);
                menuRoot.getLocationOnScreen(rootLocation);
                int size = anchor.getWidth();
                int anchorX = Math.max(0, Math.min(menuRoot.getWidth() - size, anchorLocation[0] - rootLocation[0]));
                int anchorY = Math.max(0, Math.min(menuRoot.getHeight() - size, anchorLocation[1] - rootLocation[1]));
                int itemWidth = dp(72);
                int itemHeight = dp(80);
                int iconSize = dp(48);
                int labelHeight = dp(25);
                int labelWidth = measureMaxLabelWidth(actions, itemWidth, labelHeight);
                int[][] positions = FloatingQuickMenuLayout.place(menuRoot.getWidth(), menuRoot.getHeight(),
                        anchorX, anchorY, size, itemWidth, itemHeight, dp(6), actions.length,
                        iconSize, labelWidth, labelHeight);
                if (positions.length != actions.length) {
                    dismiss();
                    Toast.makeText(context, "屏幕空间不足，请调整悬浮球位置后重试", Toast.LENGTH_SHORT).show();
                    return;
                }
                FrameLayout anchorControl = new FrameLayout(context);
                anchorControl.setBackground(circle("#FFFFFF"));
                anchorControl.setContentDescription("收起快捷菜单");
                anchorControl.setFocusable(true);
                anchorControl.setOnFocusChangeListener((view, focused) ->
                        view.setBackground(circle(focused ? "#E7E5E4" : "#FFFFFF")));
                anchorControl.setOnClickListener(view -> dismiss());
                if (anchorText != null) {
                    anchorButton = text(anchorText, 11);
                    anchorControl.addView(anchorButton, new FrameLayout.LayoutParams(size, size));
                } else {
                    ImageView closeIcon = new ImageView(context);
                    closeIcon.setImageResource(R.drawable.floating_menu_icon_close);
                    anchorControl.addView(closeIcon, new FrameLayout.LayoutParams(dp(20), dp(20), Gravity.CENTER));
                }
                FrameLayout.LayoutParams anchorParams = new FrameLayout.LayoutParams(size, size);
                anchorParams.leftMargin = anchorX;
                anchorParams.topMargin = anchorY;
                menuRoot.addView(anchorControl, anchorParams);
                for (int index = 0; index < actions.length; index++) {
                    addAction(menuRoot, actions[index], positions[index], index);
                }
            });
        } catch (Exception error) {
            Log.w("FloatingQuickMenu", "Could not show menu", error);
            dismiss();
            Toast.makeText(context, "快捷菜单暂时无法打开", Toast.LENGTH_SHORT).show();
        }
    }

    private void addAction(FrameLayout menuRoot, Action action, int[] bounds, int index) {
        LinearLayout item = new LinearLayout(context);
        item.setOrientation(LinearLayout.VERTICAL);
        item.setGravity(Gravity.CENTER);
        item.setContentDescription(action.label);
        item.setFocusable(action.enabled);
        item.setOnClickListener(view -> {
            // Dismiss before invoking business logic; one touch cannot reach the app below.
            dismiss();
            action.onClick.run();
        });
        item.setEnabled(action.enabled);
        ImageView icon = new ImageView(context);
        android.graphics.Bitmap themed = FloatingQuickMenuIcons.themedBitmap(action.iconData);
        if (themed != null) icon.setImageBitmap(themed);
        else icon.setImageResource(FloatingQuickMenuIcons.vectorResource(action.iconKey));
        icon.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int iconPadding = dp(themed == null ? 12 : 7);
        icon.setPadding(iconPadding, iconPadding, iconPadding, iconPadding);
        icon.setBackground(circle("#FFFDF8"));
        icon.setElevation(dp(2));
        item.addView(icon, new LinearLayout.LayoutParams(dp(48), dp(48)));
        item.setOnFocusChangeListener((view, focused) ->
                icon.setBackground(circle(focused ? "#E7E5E4" : "#FFFDF8")));
        TextView label = text(action.label, 12);
        label.setPadding(dp(4), 0, dp(4), 0);
        label.setMaxWidth(dp(72));
        GradientDrawable labelBackground = new GradientDrawable();
        labelBackground.setColor(Color.parseColor("#F2FFFDF8"));
        labelBackground.setCornerRadius(dp(5));
        label.setBackground(labelBackground);
        label.setMaxLines(1);
        label.setEllipsize(android.text.TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, dp(25));
        labelParams.topMargin = dp(3);
        labelParams.gravity = Gravity.CENTER_HORIZONTAL;
        item.addView(label, labelParams);
        FrameLayout.LayoutParams itemParams = new FrameLayout.LayoutParams(bounds[2], bounds[3]);
        itemParams.leftMargin = bounds[0];
        itemParams.topMargin = bounds[1];
        menuRoot.addView(item, itemParams);
        item.setAlpha(0f);
        item.setTranslationY(dp(6));
        item.animate().alpha(action.enabled ? 1f : 0.45f).translationY(0f).setStartDelay(index * 20L).setDuration(150).start();
    }

    public void dismiss() {
        FrameLayout previous = root;
        root = null;
        anchorButton = null;
        if (previous != null) {
            try {
                windowManager.removeView(previous);
            } catch (Exception error) {
                Log.w("FloatingQuickMenu", "Could not remove menu", error);
            }
        }
    }

    private TextView text(String value, int size) {
        TextView view = new TextView(context);
        view.setText(value);
        view.setTextColor(Color.parseColor("#292524"));
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        view.setGravity(Gravity.CENTER);
        return view;
    }

    private int measureMaxLabelWidth(Action[] actions, int maxWidth, int labelHeight) {
        int measured = 0;
        for (Action action : actions) {
            TextView probe = text(action.label, 12);
            probe.setPadding(dp(4), 0, dp(4), 0);
            probe.setMaxWidth(maxWidth);
            probe.setMaxLines(1);
            probe.measure(
                    View.MeasureSpec.makeMeasureSpec(maxWidth, View.MeasureSpec.AT_MOST),
                    View.MeasureSpec.makeMeasureSpec(labelHeight, View.MeasureSpec.EXACTLY));
            measured = Math.max(measured, probe.getMeasuredWidth());
        }
        return Math.max(1, measured);
    }

    private GradientDrawable circle(String color) {
        GradientDrawable background = new GradientDrawable();
        background.setShape(GradientDrawable.OVAL);
        background.setColor(Color.parseColor(color));
        background.setStroke(dp(1), Color.parseColor("#E7E5E4"));
        return background;
    }

    private int dp(int value) {
        return Math.round(value * context.getResources().getDisplayMetrics().density);
    }
}
