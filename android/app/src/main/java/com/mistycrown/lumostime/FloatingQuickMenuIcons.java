/**
 * @file FloatingQuickMenuIcons.java
 * @input Menu icon key and optional bounded PNG snapshot from the active UIIcon theme
 * @output Themed bitmap or the corresponding packaged Lucide vector resource
 * @pos Native floating menu appearance
 * @updated 2026-11-04: Replaces glyph icons with real Lucide vectors and theme images.
 */
package com.mistycrown.lumostime;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

public final class FloatingQuickMenuIcons {
    private FloatingQuickMenuIcons() {}

    public static int vectorResource(String key) {
        switch (key) {
            case "ai": return R.drawable.floating_menu_icon_ai;
            case "backfill": return R.drawable.floating_menu_icon_backfill;
            case "home": return R.drawable.floating_menu_icon_home;
            case "punch": return R.drawable.floating_menu_icon_punch;
            case "review": return R.drawable.floating_menu_icon_review;
            case "search": return R.drawable.floating_menu_icon_search;
            case "gallery": return R.drawable.floating_menu_icon_gallery;
            default: return R.drawable.floating_menu_icon_timer;
        }
    }

    public static Bitmap themedBitmap(String data) {
        if (data == null || !data.startsWith("data:image/png;base64,") || data.length() > 180000) return null;
        try {
            byte[] bytes = Base64.decode(data.substring(data.indexOf(',') + 1), Base64.DEFAULT);
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0 || bounds.outWidth > 256 || bounds.outHeight > 256) return null;
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException error) {
            return null;
        }
    }
}
