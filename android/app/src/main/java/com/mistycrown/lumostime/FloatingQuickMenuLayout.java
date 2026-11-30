/**
 * @file FloatingQuickMenuLayout.java
 * @updated 2026-11-30: Insets both endpoints of the wide fan to improve touch clearance at screen edges.
 * @updated 2026-11-18: Keeps the action radius fixed while choosing the sweep and direction that fit the viewport.
 * @updated 2026-11-18: Keeps the fan centered on the bubble, aligns half-circle endpoints on one axis and places labels radially outward so corner fans stay close.
 * @input Usable viewport, anchor bounds, action radius and icon/label dimensions
 * @output Icon and label bounds on a fan centered on the floating ball
 * @pos Native floating menu geometry (Android-independent)
 * @updated 2026-11-04: Supports one to four visible customized menu buttons.
 * @updated 2026-11-03: Adds edge-aware radial placement.
 */
package com.mistycrown.lumostime;

public final class FloatingQuickMenuLayout {
    private static final int WIDE_FAN_END_INSET_DEGREES = 12;
    private static final int WIDE_FAN_SWEEP_DEGREES = 180 - 2 * WIDE_FAN_END_INSET_DEGREES;
    private static final int[] SWEEP_CANDIDATES = {WIDE_FAN_SWEEP_DEGREES, 90, 88, 75, 60, 45};
    private static final int MAX_LABEL_GAP_STEPS = 4;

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
                                    int anchorSize, int radius, int iconSize, int gap,
                                    int[] labelWidths, int labelHeight) {
        int count = labelWidths.length;
        if (count < 1 || count > 4 || radius <= 0 || iconSize <= 0
                || width < iconSize || height < iconSize) {
            return new Placement[0];
        }
        labelHeight = Math.max(1, labelHeight);

        int size = Math.max(1, Math.min(anchorSize, Math.min(width, height)));
        int[] anchor = {
                clamp(anchorX, 0, width - size),
                clamp(anchorY, 0, height - size), size, size};
        double centerX = anchor[0] + size / 2.0;
        double centerY = anchor[1] + size / 2.0;
        double inward = Math.toDegrees(Math.atan2(height / 2.0 - centerY, width / 2.0 - centerX));

        int maxSweep = count == 1 ? 0 : count == 2 ? 90 : WIDE_FAN_SWEEP_DEGREES;
        for (int sweep : sweepsFor(maxSweep)) {
            Placement[] best = null;
            double bestAngle = Double.MAX_VALUE;
            int directionStep = sweep > 90 ? 90 : 5;
            for (int direction = 0; direction < 360; direction += directionStep) {
                double angle = angularDistance(direction, inward);
                if (angle >= bestAngle) continue;
                Placement[] placements = buildFan(centerX, centerY, radius, direction, sweep,
                        iconSize, labelWidths, labelHeight);
                if (!iconsFit(placements, width, height, anchor, gap)
                        || !placeLabels(placements, 0, width, height, anchor, gap)) continue;
                bestAngle = angle;
                best = placements;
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

    private static Placement[] buildFan(double centerX, double centerY, int radius,
                                        double direction, int sweep,
                                        int iconSize, int[] labelWidths, int labelHeight) {
        int count = labelWidths.length;
        Placement[] placements = new Placement[count];
        for (int index = 0; index < count; index++) {
            double angle = count == 1
                    ? direction
                    : direction - sweep / 2.0 + sweep * index / (count - 1.0);
            double radians = Math.toRadians(angle);
            int[] icon = {
                    (int) Math.round(centerX + Math.cos(radians) * radius - iconSize / 2.0),
                    (int) Math.round(centerY + Math.sin(radians) * radius - iconSize / 2.0),
                    iconSize, iconSize};
            placements[index] = new Placement(icon,
                    new int[]{0, 0, Math.max(1, labelWidths[index]), labelHeight});
        }
        return placements;
    }

    private static boolean iconsFit(Placement[] placements, int width, int height, int[] anchor, int gap) {
        int touchGap = Math.max(1, gap / 6);
        for (int index = 0; index < placements.length; index++) {
            int[] icon = placements[index].icon;
            if (!inside(icon, width, height) || iconsOverlap(icon, anchor, gap)) return false;
            for (int previous = 0; previous < index; previous++) {
                if (iconsOverlap(icon, placements[previous].icon, touchGap)) return false;
            }
        }
        return true;
    }

    private static boolean placeLabels(Placement[] placements, int index, int width, int height,
                                       int[] anchor, int gap) {
        if (index == placements.length) return true;
        int[] icon = placements[index].icon;
        int[] label = placements[index].label;
        int labelWidth = label[2];
        int labelHeight = label[3];
        if (labelWidth > width || labelHeight > height) return false;

        double iconX = icon[0] + icon[2] / 2.0;
        double iconY = icon[1] + icon[3] / 2.0;
        double dx = iconX - (anchor[0] + anchor[2] / 2.0);
        double dy = iconY - (anchor[1] + anchor[3] / 2.0);
        double distance = Math.hypot(dx, dy);
        // Try the radial position first, then the two outward sides of the icon.
        double[][] directions = {{dx / distance, dy / distance},
                {Math.signum(dx), 0}, {0, Math.signum(dy)}};
        int baseGap = Math.max(1, Math.round(gap / 2f));
        for (int step = 0; step <= MAX_LABEL_GAP_STEPS; step++) {
            for (double[] direction : directions) {
                double x = direction[0];
                double y = direction[1];
                if (x == 0 && y == 0) continue;
                // Project the label's half extents onto its ray to clear the icon.
                double offset = icon[2] / 2.0 + baseGap + step * gap
                        + (Math.abs(x) * labelWidth + Math.abs(y) * labelHeight) / 2.0;
                label[0] = clamp((int) Math.round(iconX + x * offset - labelWidth / 2.0),
                        0, width - labelWidth);
                label[1] = clamp((int) Math.round(iconY + y * offset - labelHeight / 2.0),
                        0, height - labelHeight);
                double labelX = label[0] + labelWidth / 2.0 - iconX;
                double labelY = label[1] + labelHeight / 2.0 - iconY;
                if (dx * labelX + dy * labelY <= 0) continue;
                if (labelFits(placements, index, anchor, gap)
                        && placeLabels(placements, index + 1, width, height, anchor, gap)) return true;
            }
        }
        return false;
    }

    private static boolean labelFits(Placement[] placements, int index, int[] anchor, int gap) {
        int[] label = placements[index].label;
        int visualGap = Math.max(1, gap / 3);
        if (overlaps(label, anchor, gap)) return false;
        for (int other = 0; other < placements.length; other++) {
            if (iconOverlapsRect(placements[other].icon, label, visualGap)
                    || (other < index && overlaps(placements[other].label, label, visualGap))) return false;
        }
        return true;
    }

    private static boolean inside(int[] rect, int width, int height) {
        return rect[0] >= 0 && rect[1] >= 0
                && rect[0] + rect[2] <= width && rect[1] + rect[3] <= height;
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
