/**
 * @file FloatingQuickMenuLayoutTest.java
 * @updated 2026-11-18: Verifies adaptive half-circle and quarter-circle fans with visual, not box, separation.
 * @input Portrait, landscape, split-screen and scaled display dimensions
 * @output Fan span, bounds, anchor clearance and bubble-to-icon distance checks
 * @updated 2026-11-04: Covers hidden/customized button counts and invalid counts.
 * @updated 2026-11-03: Covers edge/corner placement without an Android runtime.
 */
package com.mistycrown.lumostime;

import java.util.Arrays;
import org.junit.Test;
import static org.junit.Assert.*;

public class FloatingQuickMenuLayoutTest {
    private static final int ITEM_WIDTH = 72;
    private static final int ITEM_HEIGHT = 80;
    private static final int GAP = 6;
    private static final int ICON_SIZE = 48;
    private static final int LABEL_WIDTH = 56;
    private static final int LABEL_HEIGHT = 25;

    @Test public void actionsFollowAnAdaptiveFanAtEveryEdgeAndCorner() {
        int[][] screens = {{320, 480}, {360, 720}, {412, 892}, {720, 360}, {480, 320}};
        for (int scale : new int[]{1, 2, 3}) {
            for (int[] screen : screens) {
                int width = screen[0] * scale;
                int height = screen[1] * scale;
                int size = 45 * scale;
                int itemWidth = ITEM_WIDTH * scale;
                int itemHeight = ITEM_HEIGHT * scale;
                int gap = GAP * scale;
                int iconSize = ICON_SIZE * scale;
                int labelWidth = LABEL_WIDTH * scale;
                int labelHeight = LABEL_HEIGHT * scale;
                for (int x : new int[]{0, width / 2 - size / 2, width - size}) {
                    for (int y : new int[]{0, height / 2 - size / 2, height - size}) {
                        int[][] positions = FloatingQuickMenuLayout.place(width, height, x, y,
                                size, itemWidth, itemHeight, gap, 4,
                                iconSize, labelWidth, labelHeight);
                        assertEquals("screen=" + width + "x" + height + " anchor=" + x + "," + y,
                                4, positions.length);
                        assertValid(positions, width, height, new int[]{x, y, size, size},
                                gap, itemWidth, itemHeight, iconSize, labelWidth, labelHeight);
                        double span = fanSpan(positions, x, y, size, itemWidth, iconSize);
                        assertTrue("fan should stay radial at " + x + "," + y + " span=" + span,
                                span >= 60 && span <= 190);
                    }
                }
            }
        }
    }

    @Test public void openSpaceUsesASemicircle() {
        assertFanSpan(392, 760, 6, 330, 150, 190);
        assertFanSpan(392, 760, 174, 70, 150, 190);
        assertFanSpan(392, 760, 174, 330, 150, 190);
        assertFanSpan(392, 760, 340, 330, 150, 190);
    }

    @Test public void cornersUseAQuarterCircle() {
        int width = 392;
        int height = 760;
        int size = 45;
        assertFanSpan(width, height, 0, 0, 70, 110);
        assertFanSpan(width, height, width - size, 0, 70, 110);
        assertFanSpan(width, height, 0, height - size, 70, 110);
        assertFanSpan(width, height, width - size, height - size, 70, 110);
    }

    @Test public void edgeActionsSitCloserThanCornerActions() {
        assertTrue("left-edge fan should stay close",
                nearestIconDistance(FloatingQuickMenuLayout.place(392, 760, 6, 330, 45,
                        ITEM_WIDTH, ITEM_HEIGHT, GAP, 4, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT),
                        6, 330, 45, ITEM_WIDTH, ICON_SIZE) <= ITEM_WIDTH * 1.5);
        assertTrue("top-edge fan should stay close",
                nearestIconDistance(FloatingQuickMenuLayout.place(392, 760, 174, 70, 45,
                        ITEM_WIDTH, ITEM_HEIGHT, GAP, 4, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT),
                        174, 70, 45, ITEM_WIDTH, ICON_SIZE) <= ITEM_WIDTH * 1.5);
        assertTrue("corner fan may be wider but must stay bounded",
                nearestIconDistance(FloatingQuickMenuLayout.place(392, 760, 0, 0, 45,
                        ITEM_WIDTH, ITEM_HEIGHT, GAP, 4, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT),
                        0, 0, 45, ITEM_WIDTH, ICON_SIZE) <= ITEM_WIDTH * 2.5);
    }

    @Test public void randomBubblePositionsRemainInsideAndRadial() {
        java.util.Random random = new java.util.Random(20261103L);
        for (int index = 0; index < 500; index++) {
            int width = 320 + random.nextInt(600);
            int height = 320 + random.nextInt(700);
            int x = random.nextInt(width - 45);
            int y = random.nextInt(height - 45);
            int[][] positions = FloatingQuickMenuLayout.place(width, height, x, y, 45,
                    ITEM_WIDTH, ITEM_HEIGHT, GAP, 4, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
            assertEquals(4, positions.length);
            assertValid(positions, width, height, new int[]{x, y, 45, 45}, GAP,
                    ITEM_WIDTH, ITEM_HEIGHT, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
            double span = fanSpan(positions, x, y, 45, ITEM_WIDTH, ICON_SIZE);
            assertTrue("fan should not collapse into a block, span=" + span, span >= 60 && span <= 190);
            assertTrue("actions should stay near the bubble",
                    nearestIconDistance(positions, x, y, 45, ITEM_WIDTH, ICON_SIZE) <= ITEM_WIDTH * 3);
        }
    }

    @Test public void insufficientSpaceDoesNotExposeOverlappingActions() {
        assertEquals(0, FloatingQuickMenuLayout.place(120, 150, 0, 0, 45, 72, 80, 6).length);
    }

    @Test public void customizedMenusFitWithOneToFourVisibleButtons() {
        for (int count = 1; count <= 4; count++) {
            for (int x : new int[]{0, 145, 275}) {
                for (int y : new int[]{0, 215, 435}) {
                    int[][] positions = FloatingQuickMenuLayout.place(320, 480, x, y, 45,
                            72, 80, 6, count, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
                    assertEquals(count, positions.length);
                    assertValid(positions, 320, 480, new int[]{x, y, 45, 45}, 6,
                            ITEM_WIDTH, ITEM_HEIGHT, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
                }
            }
        }
        assertEquals(0, FloatingQuickMenuLayout.place(320, 480, 0, 0, 45, 72, 80, 6, 0).length);
        assertEquals(0, FloatingQuickMenuLayout.place(320, 480, 0, 0, 45, 72, 80, 6, 5).length);
    }

    private void assertFanSpan(int width, int height, int x, int y, double min, double max) {
        int[][] positions = FloatingQuickMenuLayout.place(width, height, x, y, 45,
                ITEM_WIDTH, ITEM_HEIGHT, GAP, 4, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
        assertEquals(4, positions.length);
        double span = fanSpan(positions, x, y, 45, ITEM_WIDTH, ICON_SIZE);
        assertTrue("expected fan span " + min + ".." + max + " but was " + span,
                span >= min && span <= max);
    }

    private void assertValid(int[][] positions, int width, int height, int[] anchor, int gap,
                             int itemWidth, int itemHeight, int iconSize,
                             int labelWidth, int labelHeight) {
        for (int index = 0; index < positions.length; index++) {
            int[] rect = positions[index];
            assertTrue(rect[0] >= gap && rect[1] >= gap);
            assertTrue(rect[0] + rect[2] <= width - gap && rect[1] + rect[3] <= height - gap);
            assertFalse(overlaps(rect, anchor, gap));
            for (int previous = 0; previous < index; previous++) {
                assertFalse(visualOverlaps(rect, positions[previous], gap, itemWidth, itemHeight,
                        iconSize, labelWidth, labelHeight));
            }
        }
    }

    private boolean visualOverlaps(int[] a, int[] b, int gap, int itemWidth, int itemHeight,
                                   int iconSize, int labelWidth, int labelHeight) {
        int visualGap = Math.max(1, gap / 3);
        int iconOffset = (itemWidth - iconSize) / 2;
        int labelOffset = (itemWidth - labelWidth) / 2;
        int bottomPadding = Math.max(1, Math.round(itemHeight * 0.05f));
        int labelTop = itemHeight - labelHeight - bottomPadding;
        int[] aIcon = {a[0] + iconOffset, a[1], iconSize, iconSize};
        int[] aLabel = {a[0] + labelOffset, a[1] + labelTop, labelWidth, labelHeight};
        int[] bIcon = {b[0] + iconOffset, b[1], iconSize, iconSize};
        int[] bLabel = {b[0] + labelOffset, b[1] + labelTop, labelWidth, labelHeight};
        return overlaps(aIcon, bIcon, visualGap)
                || overlaps(aIcon, bLabel, visualGap)
                || overlaps(aLabel, bIcon, visualGap)
                || overlaps(aLabel, bLabel, visualGap);
    }

    private double fanSpan(int[][] positions, int anchorX, int anchorY, int anchorSize,
                           int itemWidth, int iconSize) {
        double centerX = anchorX + anchorSize / 2.0;
        double centerY = anchorY + anchorSize / 2.0;
        double[] angles = new double[positions.length];
        for (int index = 0; index < positions.length; index++) {
            int[] rect = positions[index];
            angles[index] = Math.toDegrees(Math.atan2(
                    rect[1] + iconSize / 2.0 - centerY,
                    rect[0] + itemWidth / 2.0 - centerX));
        }
        Arrays.sort(angles);
        double largestGap = angles[0] + 360 - angles[angles.length - 1];
        for (int index = 1; index < angles.length; index++) {
            largestGap = Math.max(largestGap, angles[index] - angles[index - 1]);
        }
        return 360 - largestGap;
    }

    private double nearestIconDistance(int[][] positions, int anchorX, int anchorY, int anchorSize,
                                       int itemWidth, int iconSize) {
        double centerX = anchorX + anchorSize / 2.0;
        double centerY = anchorY + anchorSize / 2.0;
        double nearest = Double.MAX_VALUE;
        for (int[] rect : positions) {
            double distance = Math.hypot(
                    rect[0] + itemWidth / 2.0 - centerX,
                    rect[1] + iconSize / 2.0 - centerY);
            nearest = Math.min(nearest, distance);
        }
        return nearest;
    }

    private boolean overlaps(int[] a, int[] b, int gap) {
        return a[0] < b[0] + b[2] + gap && a[0] + a[2] + gap > b[0]
                && a[1] < b[1] + b[3] + gap && a[1] + a[3] + gap > b[1];
    }
}
