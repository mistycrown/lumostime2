/**
 * @file FloatingQuickMenuLayout.java
 * @updated 2026-11-18: Restores an adaptive radial fan; half-circle in open space and quarter-circle near corners.
 * @input Usable viewport, anchor bounds, action dimensions and icon/label visual metrics
 * @output Action bounds arranged on the largest fan that fits, without clamping individual buttons
 * @pos Native floating menu geometry (Android-independent)
 * @updated 2026-11-04: Supports one to four visible customized menu buttons.
 * @updated 2026-11-03: Adds edge-aware radial placement.
 */
package com.mistycrown.lumostime;

public final class FloatingQuickMenuLayout {
    private static final double[] ANGLE_OFFSETS = {0, -10, 10, -20, 20, -30, 30, -40, 40};
    private static final int[] SWEEP_CANDIDATES = {180, 90, 75, 60, 45};

    private FloatingQuickMenuLayout() {}

    public static int[][] place(int width, int height, int anchorX, int anchorY,
                                int anchorSize, int itemWidth, int itemHeight, int gap) {
        return place(width, height, anchorX, anchorY, anchorSize, itemWidth, itemHeight, gap, 4);
    }

    public static int[][] place(int width, int height, int anchorX, int anchorY,
                                int anchorSize, int itemWidth, int itemHeight, int gap, int count) {
        return place(width, height, anchorX, anchorY, anchorSize, itemWidth, itemHeight, gap,
                count,
                Math.max(1, Math.round(itemWidth * 2f / 3f)),
                Math.max(1, Math.round(itemWidth * 7f / 9f)),
                Math.max(1, Math.round(itemHeight * 5f / 16f)));
    }

    public static int[][] place(int width, int height, int anchorX, int anchorY,
                                int anchorSize, int itemWidth, int itemHeight, int gap, int count,
                                int iconSize, int labelWidth, int labelHeight) {
        if (count < 1 || count > 4) return new int[0][];
        int margin = gap;
        if (width < itemWidth + margin * 2 || height < itemHeight + margin * 2) {
            return new int[0][];
        }
        int size = Math.max(1, Math.min(anchorSize, Math.min(width, height)));
        int[] anchor = {
                clamp(anchorX, 0, width - size),
                clamp(anchorY, 0, height - size), size, size};
        double centerX = anchor[0] + size / 2.0;
        double centerY = anchor[1] + size / 2.0;
        double inward = Math.toDegrees(Math.atan2(height / 2.0 - centerY, width / 2.0 - centerX));
        double baseDirection = Math.round(inward / 45.0) * 45.0;

        int maxSweep = count == 1 ? 0 : count == 2 ? 90 : 180;
        int minRadius = (int) Math.ceil(size / 2.0 + iconSize / 2.0 + gap);
        int maxRadius = Math.max(itemWidth, itemHeight) * 4;
        int maxShift = Math.max(1, Math.round(itemWidth * 2f / 3f));
        for (int sweep : sweepsFor(maxSweep)) {
            int[][] best = null;
            double bestScore = Double.MAX_VALUE;
            for (double offset : ANGLE_OFFSETS) {
                double direction = baseDirection + offset;
                for (int radius = minRadius; radius <= maxRadius; radius++) {
                    int[][] positions = buildFan(centerX, centerY, radius, direction, sweep,
                            count, itemWidth, itemHeight, iconSize);
                    int[] shift = shiftIntoBounds(positions, width, height, margin);
                    if (shift == null) continue;
                    int shiftX = shift[0];
                    int shiftY = shift[1];
                    if (Math.abs(shiftX) + Math.abs(shiftY) > maxShift) continue;
                    translate(positions, shiftX, shiftY);
                    if (!fits(positions, anchor, gap, itemWidth, itemHeight,
                            iconSize, labelWidth, labelHeight)) continue;
                    double score = radius + Math.abs(offset) * 2
                            + (Math.abs(shiftX) + Math.abs(shiftY)) * 0.5;
                    if (score < bestScore) {
                        bestScore = score;
                        best = positions;
                    }
                    break;
                }
            }
            if (best != null) return best;
        }
        return new int[0][];
    }

    private static int[] sweepsFor(int maxSweep) {
        if (maxSweep == 0) return new int[]{0};
        int[] selected = new int[SWEEP_CANDIDATES.length];
        int length = 0;
        for (int sweep : SWEEP_CANDIDATES) {
            if (sweep <= maxSweep) selected[length++] = sweep;
        }
        int[] result = new int[length];
        System.arraycopy(selected, 0, result, 0, length);
        return result;
    }

    private static int[][] buildFan(double centerX, double centerY, int radius,
                                    double direction, int sweep, int count,
                                    int itemWidth, int itemHeight, int iconSize) {
        int[][] positions = new int[count][];
        for (int index = 0; index < count; index++) {
            double angle = count == 1
                    ? direction
                    : direction - sweep / 2.0 + sweep * index / (count - 1.0);
            double radians = Math.toRadians(angle);
            positions[index] = new int[]{
                    (int) Math.round(centerX + Math.cos(radians) * radius - itemWidth / 2.0),
                    (int) Math.round(centerY + Math.sin(radians) * radius - iconSize / 2.0),
                    itemWidth, itemHeight};
        }
        return positions;
    }

    private static int[] shiftIntoBounds(int[][] positions, int width, int height, int margin) {
        int minX = Integer.MAX_VALUE;
        int minY = Integer.MAX_VALUE;
        int maxX = Integer.MIN_VALUE;
        int maxY = Integer.MIN_VALUE;
        for (int[] rect : positions) {
            minX = Math.min(minX, rect[0]);
            minY = Math.min(minY, rect[1]);
            maxX = Math.max(maxX, rect[0] + rect[2]);
            maxY = Math.max(maxY, rect[1] + rect[3]);
        }
        int lowX = margin - minX;
        int highX = width - margin - maxX;
        int lowY = margin - minY;
        int highY = height - margin - maxY;
        if (lowX > highX || lowY > highY) return null;
        return new int[]{clamp(0, lowX, highX), clamp(0, lowY, highY)};
    }

    private static void translate(int[][] positions, int shiftX, int shiftY) {
        for (int[] rect : positions) {
            rect[0] += shiftX;
            rect[1] += shiftY;
        }
    }

    private static boolean fits(int[][] positions, int[] anchor, int gap,
                                int itemWidth, int itemHeight, int iconSize,
                                int labelWidth, int labelHeight) {
        int visualGap = Math.max(1, gap / 3);
        for (int index = 0; index < positions.length; index++) {
            if (overlaps(positions[index], anchor, gap)) return false;
            for (int previous = 0; previous < index; previous++) {
                if (visualOverlaps(positions[index], positions[previous], itemWidth, itemHeight,
                        iconSize, labelWidth, labelHeight, visualGap)) return false;
            }
        }
        return true;
    }

    private static boolean visualOverlaps(int[] a, int[] b, int itemWidth, int itemHeight,
                                          int iconSize, int labelWidth, int labelHeight, int gap) {
        int iconOffset = (itemWidth - iconSize) / 2;
        int labelOffset = (itemWidth - labelWidth) / 2;
        int bottomPadding = Math.max(1, Math.round(itemHeight * 0.05f));
        int labelTop = itemHeight - labelHeight - bottomPadding;
        int[] aIcon = {a[0] + iconOffset, a[1], iconSize, iconSize};
        int[] aLabel = {a[0] + labelOffset, a[1] + labelTop, labelWidth, labelHeight};
        int[] bIcon = {b[0] + iconOffset, b[1], iconSize, iconSize};
        int[] bLabel = {b[0] + labelOffset, b[1] + labelTop, labelWidth, labelHeight};
        return overlaps(aIcon, bIcon, gap)
                || overlaps(aIcon, bLabel, gap)
                || overlaps(aLabel, bIcon, gap)
                || overlaps(aLabel, bLabel, gap);
    }

    private static boolean overlaps(int[] a, int[] b, int gap) {
        return a[0] < b[0] + b[2] + gap && a[0] + a[2] + gap > b[0]
                && a[1] < b[1] + b[3] + gap && a[1] + a[3] + gap > b[1];
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
