/**
 * @file FloatingQuickMenuLayout.java
 * @updated 2026-11-18: Places actions as a compact cluster hugging the bubble so edge and corner anchors no longer scatter them.
 * @input Usable viewport, anchor bounds and action touch-target dimensions
 * @output Non-overlapping action bounds beside the bubble, using a 2x2 block for three or four actions
 * @pos Native floating menu geometry (Android-independent)
 * @updated 2026-11-04: Supports one to four visible customized menu buttons.
 * @updated 2026-11-03: Adds edge-aware fan placement with a compact-screen grid fallback.
 */
package com.mistycrown.lumostime;

public final class FloatingQuickMenuLayout {
    private static final int SIDE_RIGHT = 0;
    private static final int SIDE_LEFT = 1;
    private static final int SIDE_BELOW = 2;
    private static final int SIDE_ABOVE = 3;
    private static final double COMPACTNESS_WEIGHT = 0.12;
    private static final double INWARD_SIDE_BONUS = 3;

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
        int size = Math.max(1, Math.min(anchorSize, Math.min(width, height)));
        int[] anchor = {
                clamp(anchorX, 0, width - size),
                clamp(anchorY, 0, height - size), size, size};

        int[][] positions = bestCluster(width, height, anchor, itemWidth, itemHeight, gap,
                count, shapesFor(count), margin);
        // Narrow split-screen windows may only have room for a single column or row.
        if (positions == null && count >= 3) {
            positions = bestCluster(width, height, anchor, itemWidth, itemHeight, gap,
                    count, new int[][]{{1, count}}, margin);
        }
        if (positions == null) {
            positions = bestCluster(width, height, anchor, itemWidth, itemHeight, gap,
                    count, new int[][]{{count, 1}}, margin);
        }
        return positions != null ? positions : new int[0][];
    }

    private static int[][] shapesFor(int count) {
        if (count == 1) return new int[][]{{1, 1}};
        if (count == 2) return new int[][]{{1, 2}, {2, 1}};
        return new int[][]{{2, (count + 1) / 2}};
    }

    private static int[][] bestCluster(int width, int height, int[] anchor,
                                       int itemWidth, int itemHeight, int gap, int count,
                                       int[][] shapes, int margin) {
        int centerX = anchor[0] + anchor[2] / 2;
        int centerY = anchor[1] + anchor[3] / 2;
        int[][] best = null;
        double bestScore = Double.MAX_VALUE;
        for (int[] shape : shapes) {
            int columns = shape[0];
            int rows = shape[1];
            int clusterWidth = columns * itemWidth + (columns - 1) * gap;
            int clusterHeight = rows * itemHeight + (rows - 1) * gap;
            for (int side = SIDE_RIGHT; side <= SIDE_ABOVE; side++) {
                int[] origin = clusterOrigin(side, width, height, anchor, clusterWidth,
                        clusterHeight, gap, margin);
                if (origin == null) continue;
                int[][] positions = buildCluster(origin[0], origin[1], columns, count,
                        itemWidth, itemHeight, gap);
                if (!fits(positions, anchor, gap)) continue;
                double centerDistance = Math.hypot(
                        origin[0] + clusterWidth / 2.0 - centerX,
                        origin[1] + clusterHeight / 2.0 - centerY);
                double score = centerDistance
                        + COMPACTNESS_WEIGHT * (clusterWidth + clusterHeight)
                        + (isInwardSide(side, centerX, centerY, width, height) ? 0 : INWARD_SIDE_BONUS);
                if (score < bestScore) {
                    bestScore = score;
                    best = positions;
                }
            }
        }
        return best;
    }

    private static int[] clusterOrigin(int side, int width, int height, int[] anchor,
                                       int clusterWidth, int clusterHeight, int gap, int margin) {
        if (clusterWidth > width - margin * 2 || clusterHeight > height - margin * 2) return null;
        int centeredX = clamp(anchor[0] + anchor[2] / 2 - clusterWidth / 2,
                margin, width - margin - clusterWidth);
        int centeredY = clamp(anchor[1] + anchor[3] / 2 - clusterHeight / 2,
                margin, height - margin - clusterHeight);
        switch (side) {
            case SIDE_RIGHT: {
                int x = anchor[0] + anchor[2] + gap;
                return x + clusterWidth <= width - margin ? new int[]{x, centeredY} : null;
            }
            case SIDE_LEFT: {
                int x = anchor[0] - gap - clusterWidth;
                return x >= margin ? new int[]{x, centeredY} : null;
            }
            case SIDE_BELOW: {
                int y = anchor[1] + anchor[3] + gap;
                return y + clusterHeight <= height - margin ? new int[]{centeredX, y} : null;
            }
            case SIDE_ABOVE: {
                int y = anchor[1] - gap - clusterHeight;
                return y >= margin ? new int[]{centeredX, y} : null;
            }
            default:
                return null;
        }
    }

    private static boolean isInwardSide(int side, int centerX, int centerY, int width, int height) {
        switch (side) {
            case SIDE_RIGHT:
                return centerX <= width / 2;
            case SIDE_LEFT:
                return centerX > width / 2;
            case SIDE_BELOW:
                return centerY <= height / 2;
            case SIDE_ABOVE:
                return centerY > height / 2;
            default:
                return false;
        }
    }

    private static int[][] buildCluster(int x, int y, int columns, int count,
                                        int itemWidth, int itemHeight, int gap) {
        int[][] positions = new int[count][];
        for (int index = 0; index < count; index++) {
            positions[index] = new int[]{
                    x + index % columns * (itemWidth + gap),
                    y + index / columns * (itemHeight + gap),
                    itemWidth, itemHeight};
        }
        return positions;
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
