/**
 * @file FloatingQuickMenuLayout.java
 * @updated 2026-11-18: Keeps the fan centered on the bubble, aligns half-circle endpoints on one axis and places labels radially outward so corner fans stay close.
 * @input Usable viewport, anchor bounds, action dimensions and icon/label visual metrics
 * @output Icon and label bounds arranged on the largest fan that fits, without moving the fan center
 * @pos Native floating menu geometry (Android-independent)
 * @updated 2026-11-04: Supports one to four visible customized menu buttons.
 * @updated 2026-11-03: Adds edge-aware radial placement.
 */
package com.mistycrown.lumostime;

public final class FloatingQuickMenuLayout {
    private static final int[] SWEEP_CANDIDATES = {180, 90, 75, 60, 45};
    private static final double[] DIRECTION_OFFSETS = {0, 10, -10, 20, -20, 30, -30, 40, -40};

    public static final class Placement {
        public final int[] icon;
        public final int[] label;

        Placement(int[] icon, int[] label) {
            this.icon = icon;
            this.label = label;
        }
    }

    private FloatingQuickMenuLayout() {}

    public static Placement[] place(int width, int height, int anchorX, int anchorY,
                                    int anchorSize, int itemWidth, int itemHeight, int gap) {
        return place(width, height, anchorX, anchorY, anchorSize, itemWidth, itemHeight, gap, 4);
    }

    public static Placement[] place(int width, int height, int anchorX, int anchorY,
                                    int anchorSize, int itemWidth, int itemHeight, int gap,
                                    int count) {
        return place(width, height, anchorX, anchorY, anchorSize, itemWidth, itemHeight, gap,
                count,
                Math.max(1, Math.round(itemWidth * 2f / 3f)),
                Math.max(1, Math.round(itemWidth * 7f / 9f)),
                Math.max(1, Math.round(itemHeight * 5f / 16f)));
    }

    public static Placement[] place(int width, int height, int anchorX, int anchorY,
                                    int anchorSize, int itemWidth, int itemHeight, int gap,
                                    int count, int iconSize, int labelWidth, int labelHeight) {
        int[] labelWidths = new int[Math.max(0, count)];
        for (int index = 0; index < labelWidths.length; index++) labelWidths[index] = labelWidth;
        return place(width, height, anchorX, anchorY, anchorSize, itemWidth, itemHeight, gap,
                count, iconSize, labelWidths, labelHeight);
    }

    public static Placement[] place(int width, int height, int anchorX, int anchorY,
                                    int anchorSize, int itemWidth, int itemHeight, int gap,
                                    int count, int iconSize, int[] labelWidths, int labelHeight) {
        if (count < 1 || count > 4 || width <= 0 || height <= 0
                || labelWidths == null || labelWidths.length < count) {
            return new Placement[0];
        }
        iconSize = Math.max(1, iconSize);
        labelHeight = Math.max(1, labelHeight);
        if (width < iconSize || height < iconSize) return new Placement[0];

        int size = Math.max(1, Math.min(anchorSize, Math.min(width, height)));
        int[] anchor = {
                clamp(anchorX, 0, width - size),
                clamp(anchorY, 0, height - size), size, size};
        double centerX = anchor[0] + size / 2.0;
        double centerY = anchor[1] + size / 2.0;
        double inward = Math.toDegrees(Math.atan2(height / 2.0 - centerY, width / 2.0 - centerX));

        int maxSweep = count == 1 ? 0 : count == 2 ? 90 : 180;
        int minRadius = (int) Math.ceil(size / 2.0 + iconSize / 2.0 + gap);
        int maxRadius = Math.max(itemWidth, itemHeight) * 4;
        int edgeSlack = (int) Math.ceil(Math.max(0, iconSize - size) / 2.0);
        for (int sweep : sweepsFor(maxSweep)) {
            Placement[] best = null;
            double bestScore = Double.MAX_VALUE;
            for (double direction : directionsFor(sweep, inward)) {
                for (int radius = minRadius; radius <= maxRadius; radius++) {
                    Placement[] placements = buildFan(centerX, centerY, radius, direction, sweep,
                            count, iconSize, labelWidths, labelHeight, gap, width, height);
                    if (!fits(placements, width, height, anchor, gap, edgeSlack)) continue;
                    double score = radius + angularDistance(direction, inward) * 0.35;
                    if (score < bestScore) {
                        bestScore = score;
                        best = placements;
                    }
                    break;
                }
            }
            if (best != null) return best;
        }
        return new Placement[0];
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

    private static double[] directionsFor(int sweep, double inward) {
        if (sweep == 180) {
            double nearestAxis = Math.round(inward / 90.0) * 90.0;
            return new double[]{nearestAxis, nearestAxis + 90, nearestAxis - 90,
                    nearestAxis + 180};
        }
        double base = Math.round(inward / 45.0) * 45.0;
        double[] directions = new double[DIRECTION_OFFSETS.length];
        for (int index = 0; index < DIRECTION_OFFSETS.length; index++) {
            directions[index] = base + DIRECTION_OFFSETS[index];
        }
        return directions;
    }

    private static Placement[] buildFan(double centerX, double centerY, int radius,
                                        double direction, int sweep, int count,
                                        int iconSize, int[] labelWidths, int labelHeight, int gap,
                                        int width, int height) {
        Placement[] placements = new Placement[count];
        int labelGap = Math.max(1, Math.round(gap / 2f));
        for (int index = 0; index < count; index++) {
            int labelWidth = Math.max(1, labelWidths[index]);
            double angle = count == 1
                    ? direction
                    : direction - sweep / 2.0 + sweep * index / (count - 1.0);
            double radians = Math.toRadians(angle);
            double cosine = Math.cos(radians);
            double sine = Math.sin(radians);
            int[] icon = {
                    (int) Math.round(centerX + cosine * radius - iconSize / 2.0),
                    (int) Math.round(centerY + sine * radius - iconSize / 2.0),
                    iconSize, iconSize};
            int[] label;
            boolean horizontalLabel = Math.abs(cosine) >= Math.abs(sine)
                    || (sweep == 90 && Math.abs(cosine) >= 0.5 - 1e-9);
            if (horizontalLabel) {
                int labelX = cosine >= 0
                        ? icon[0] + iconSize + labelGap
                        : icon[0] - labelWidth - labelGap;
                int labelY = icon[1] + (iconSize - labelHeight) / 2;
                label = new int[]{labelX, labelY, labelWidth, labelHeight};
            } else {
                int labelX = icon[0] + (iconSize - labelWidth) / 2;
                int labelY = sine >= 0
                        ? icon[1] + iconSize + labelGap
                        : icon[1] - labelHeight - labelGap;
                label = new int[]{labelX, labelY, labelWidth, labelHeight};
            }
            label[0] = clamp(label[0], 0, Math.max(0, width - labelWidth));
            label[1] = clamp(label[1], 0, Math.max(0, height - labelHeight));
            placements[index] = new Placement(icon, label);
        }
        return placements;
    }

    private static boolean fits(Placement[] placements, int width, int height, int[] anchor,
                                int gap, int edgeSlack) {
        int visualGap = Math.max(1, gap / 3);
        for (int index = 0; index < placements.length; index++) {
            int[] icon = placements[index].icon;
            int[] label = placements[index].label;
            if (!inside(icon, -edgeSlack, width + edgeSlack, -edgeSlack, height + edgeSlack)
                    || !inside(label, 0, width, 0, height)) {
                return false;
            }
            if (iconOverlapsRect(icon, label, visualGap)) return false;
            if (iconsOverlap(icon, anchor, gap) || overlaps(label, anchor, gap)) return false;
            for (int previous = 0; previous < index; previous++) {
                Placement other = placements[previous];
                if (iconsOverlap(icon, other.icon, visualGap)
                        || iconOverlapsRect(icon, other.label, visualGap)
                        || iconOverlapsRect(other.icon, label, visualGap)
                        || overlaps(label, other.label, visualGap)) {
                    return false;
                }
            }
        }
        return true;
    }

    private static boolean inside(int[] rect, int minX, int maxX, int minY, int maxY) {
        return rect[0] >= minX && rect[1] >= minY
                && rect[0] + rect[2] <= maxX && rect[1] + rect[3] <= maxY;
    }

    private static boolean overlaps(int[] a, int[] b, int gap) {
        return a[0] < b[0] + b[2] + gap && a[0] + a[2] + gap > b[0]
                && a[1] < b[1] + b[3] + gap && a[1] + a[3] + gap > b[1];
    }

    private static boolean iconsOverlap(int[] first, int[] second, int gap) {
        double deltaX = first[0] + first[2] / 2.0 - second[0] - second[2] / 2.0;
        double deltaY = first[1] + first[3] / 2.0 - second[1] - second[3] / 2.0;
        double minimum = (first[2] + second[2]) / 2.0 + gap;
        return deltaX * deltaX + deltaY * deltaY < minimum * minimum;
    }

    private static boolean iconOverlapsRect(int[] icon, int[] rect, int gap) {
        double centerX = icon[0] + icon[2] / 2.0;
        double centerY = icon[1] + icon[3] / 2.0;
        double nearestX = clamp(centerX, rect[0], rect[0] + rect[2]);
        double nearestY = clamp(centerY, rect[1], rect[1] + rect[3]);
        double deltaX = centerX - nearestX;
        double deltaY = centerY - nearestY;
        double radius = icon[2] / 2.0 + gap;
        return deltaX * deltaX + deltaY * deltaY < radius * radius;
    }

    private static double angularDistance(double first, double second) {
        double difference = Math.abs((first - second) % 360);
        return Math.min(difference, 360 - difference);
    }

    private static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
