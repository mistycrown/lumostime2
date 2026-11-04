/**
 * @file FloatingQuickMenuLayout.java
 * @updated 2026-11-04: Supports one to four visible customized menu buttons.
 * @input Usable viewport, anchor bounds and action touch-target dimensions
 * @output Non-overlapping action bounds, preferring an inward radial fan
 * @pos Native floating menu geometry (Android-independent)
 * @updated 2026-11-03: Adds edge-aware fan placement with a compact-screen grid fallback.
 */
package com.mistycrown.lumostime;

public final class FloatingQuickMenuLayout {
    private FloatingQuickMenuLayout() {}

    public static int[][] place(int width, int height, int anchorX, int anchorY,
                                int anchorSize, int itemWidth, int itemHeight, int gap) {
        return place(width, height, anchorX, anchorY, anchorSize, itemWidth, itemHeight, gap, 4);
    }

    public static int[][] place(int width, int height, int anchorX, int anchorY,
                                int anchorSize, int itemWidth, int itemHeight, int gap, int count) {
        if (count < 1 || count > 4) return new int[0][];
        int margin = gap;
        if (width < itemWidth + margin * 2 || height < itemHeight + margin * 2) {
            return new int[0][];
        }
        int centerX = clamp(anchorX + anchorSize / 2, anchorSize / 2, width - anchorSize / 2);
        int centerY = clamp(anchorY + anchorSize / 2, anchorSize / 2, height - anchorSize / 2);
        int[] anchor = {centerX - anchorSize / 2, centerY - anchorSize / 2, anchorSize, anchorSize};
        double horizontal = centerX < width / 2 ? 0 : 180;
        double vertical = centerY < height / 2 ? 90 : -90;
        double diagonal = centerX < width / 2 ? vertical / 2 : 180 - vertical / 2;

        for (double direction : new double[]{horizontal, diagonal, vertical}) {
            for (double sweep : new double[]{150, 120, 90}) {
                for (double factor : new double[]{1.75, 2, 2.5, 3, 3.5}) {
                    int[][] positions = new int[count][];
                    for (int index = 0; index < count; index++) {
                        double angle = Math.toRadians(count == 1 ? direction : direction - sweep / 2 + index * sweep / (count - 1));
                        int x = (int) Math.round(centerX + Math.cos(angle) * itemWidth * factor - itemWidth / 2.0);
                        int y = (int) Math.round(centerY + Math.sin(angle) * itemWidth * factor - itemHeight / 2.0);
                        positions[index] = new int[]{
                                clamp(x, margin, width - itemWidth - margin),
                                clamp(y, margin, height - itemHeight - margin), itemWidth, itemHeight};
                    }
                    if (fits(positions, anchor, gap)) return positions;
                }
            }
        }

        // Very short split-screen windows may not have enough room for an arc.
        int columns = Math.min(2, count);
        int rows = (count + columns - 1) / columns;
        int gridWidth = itemWidth * columns + gap * (columns - 1);
        int gridHeight = itemHeight * rows + gap * (rows - 1);
        if (width < gridWidth + margin * 2 || height < gridHeight + margin * 2) {
            return new int[0][];
        }
        for (int x : new int[]{margin, width - gridWidth - margin, (width - gridWidth) / 2}) {
            for (int y : new int[]{margin, height - gridHeight - margin, (height - gridHeight) / 2}) {
                int[][] positions = new int[count][];
                for (int index = 0; index < count; index++) {
                    positions[index] = new int[]{x + index % columns * (itemWidth + gap),
                            y + index / columns * (itemHeight + gap), itemWidth, itemHeight};
                }
                if (fits(positions, anchor, gap)) return positions;
            }
        }
        return new int[0][];
    }

    private static boolean fits(int[][] positions, int[] anchor, int gap) {
        for (int index = 0; index < positions.length; index++) {
            if (overlaps(positions[index], anchor, gap)) return false;
            for (int previous = 0; previous < index; previous++) {
                if (overlaps(positions[index], positions[previous], gap)) return false;
            }
        }
        return true;
    }

    private static boolean overlaps(int[] a, int[] b, int gap) {
        return a[0] < b[0] + b[2] + gap && a[0] + a[2] + gap > b[0]
                && a[1] < b[1] + b[3] + gap && a[1] + a[3] + gap > b[1];
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
