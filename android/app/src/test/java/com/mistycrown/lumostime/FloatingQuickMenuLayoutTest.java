/**
 * @file FloatingQuickMenuLayoutTest.java
 * @updated 2026-11-18: Asserts that actions stay clustered beside the bubble, including at every edge and corner.
 * @input Portrait, landscape, split-screen and scaled display dimensions
 * @output Bounds, overlap and bubble-to-action distance checks for menu actions
 * @updated 2026-11-04: Covers hidden/customized button counts and invalid counts.
 * @updated 2026-11-03: Covers edge/corner placement without an Android runtime.
 */
package com.mistycrown.lumostime;

import org.junit.Test;
import static org.junit.Assert.*;

public class FloatingQuickMenuLayoutTest {
    @Test public void actionsFitAtEveryEdgeAndCornerAcrossDisplayDensities() {
        int[][] screens = {{320, 480}, {360, 720}, {412, 892}, {720, 360}, {480, 320}};
        for (int scale : new int[]{1, 2, 3}) {
            for (int[] screen : screens) {
                int width = screen[0] * scale;
                int height = screen[1] * scale;
                int size = 45 * scale;
                for (int x : new int[]{0, width / 2 - size / 2, width - size}) {
                    for (int y : new int[]{0, height / 2 - size / 2, height - size}) {
                        int[][] positions = FloatingQuickMenuLayout.place(width, height, x, y,
                                size, 72 * scale, 80 * scale, 6 * scale);
                        assertEquals("screen=" + width + "x" + height + " anchor=" + x + "," + y, 4, positions.length);
                        assertValid(positions, width, height, new int[]{x, y, size, size}, 6 * scale);
                    }
                }
            }
        }
    }

    @Test public void randomBubblePositionsRemainInsideTheUsableViewport() {
        java.util.Random random = new java.util.Random(20261103L);
        for (int index = 0; index < 500; index++) {
            int width = 320 + random.nextInt(600);
            int height = 320 + random.nextInt(700);
            int x = random.nextInt(width - 45);
            int y = random.nextInt(height - 45);
            int[][] positions = FloatingQuickMenuLayout.place(width, height, x, y, 45, 72, 80, 6);
            assertEquals(4, positions.length);
            assertValid(positions, width, height, new int[]{x, y, 45, 45}, 6);
            assertTrue("actions should hug the bubble",
                    nearestActionDistance(positions, x, y, 45) <= 72 * 1.75);
        }
    }

    @Test public void actionsStayInACompactBlockBesideTheBubble() {
        int[][] screens = {{320, 480}, {360, 720}, {412, 892}, {720, 360}, {480, 320}};
        for (int scale : new int[]{1, 2, 3}) {
            for (int[] screen : screens) {
                int width = screen[0] * scale;
                int height = screen[1] * scale;
                int size = 45 * scale;
                int itemWidth = 72 * scale;
                int itemHeight = 80 * scale;
                int gap = 6 * scale;
                for (int x : new int[]{0, width / 2 - size / 2, width - size}) {
                    for (int y : new int[]{0, height / 2 - size / 2, height - size}) {
                        int[][] positions = FloatingQuickMenuLayout.place(width, height, x, y,
                                size, itemWidth, itemHeight, gap);
                        assertEquals(4, positions.length);
                        assertTrue("nearest action should stay adjacent at " + x + "," + y,
                                nearestActionDistance(positions, x, y, size) <= itemWidth * 1.75);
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
                        assertTrue(maxX - minX <= itemWidth * 2 + gap);
                        assertTrue(maxY - minY <= itemHeight * 2 + gap);
                    }
                }
            }
        }
    }

    @Test public void cornerAnchorsOpenTheClusterTowardTheScreenInterior() {
        int gap = 6;
        int[][] topLeft = FloatingQuickMenuLayout.place(360, 720, 0, 0, 45, 72, 80, gap);
        for (int[] rect : topLeft) assertTrue(rect[0] >= 45 + gap || rect[1] >= 45 + gap);

        int[][] topRight = FloatingQuickMenuLayout.place(360, 720, 315, 0, 45, 72, 80, gap);
        for (int[] rect : topRight) assertTrue(rect[0] + rect[2] <= 315 - gap || rect[1] >= 45 + gap);

        int[][] bottomLeft = FloatingQuickMenuLayout.place(360, 720, 0, 675, 45, 72, 80, gap);
        for (int[] rect : bottomLeft) assertTrue(rect[0] >= 45 + gap || rect[1] + rect[3] <= 675 - gap);

        int[][] bottomRight = FloatingQuickMenuLayout.place(360, 720, 315, 675, 45, 72, 80, gap);
        for (int[] rect : bottomRight) assertTrue(rect[0] + rect[2] <= 315 - gap || rect[1] + rect[3] <= 675 - gap);
    }

    @Test public void insufficientSpaceDoesNotExposeOverlappingActions() {
        assertEquals(0, FloatingQuickMenuLayout.place(120, 150, 0, 0, 45, 72, 80, 6).length);
    }

    @Test public void customizedMenusFitWithOneToFourVisibleButtons() {
        for (int count = 1; count <= 4; count++) {
            for (int x : new int[]{0, 145, 275}) {
                for (int y : new int[]{0, 215, 435}) {
                    int[][] positions = FloatingQuickMenuLayout.place(320, 480, x, y, 45, 72, 80, 6, count);
                    assertEquals(count, positions.length);
                    assertValid(positions, 320, 480, new int[]{x, y, 45, 45}, 6);
                }
            }
        }
        assertEquals(0, FloatingQuickMenuLayout.place(320, 480, 0, 0, 45, 72, 80, 6, 0).length);
        assertEquals(0, FloatingQuickMenuLayout.place(320, 480, 0, 0, 45, 72, 80, 6, 5).length);
    }

    private void assertValid(int[][] positions, int width, int height, int[] anchor, int gap) {
        for (int index = 0; index < positions.length; index++) {
            int[] rect = positions[index];
            assertTrue(rect[0] >= gap && rect[1] >= gap);
            assertTrue(rect[0] + rect[2] <= width - gap && rect[1] + rect[3] <= height - gap);
            assertFalse(overlaps(rect, anchor, gap));
            for (int previous = 0; previous < index; previous++) assertFalse(overlaps(rect, positions[previous], gap));
        }
    }

    private double nearestActionDistance(int[][] positions, int anchorX, int anchorY, int anchorSize) {
        double centerX = anchorX + anchorSize / 2.0;
        double centerY = anchorY + anchorSize / 2.0;
        double nearest = Double.MAX_VALUE;
        for (int[] rect : positions) {
            double distance = Math.hypot(
                    rect[0] + rect[2] / 2.0 - centerX,
                    rect[1] + rect[3] / 2.0 - centerY);
            nearest = Math.min(nearest, distance);
        }
        return nearest;
    }

    private boolean overlaps(int[] a, int[] b, int gap) {
        return a[0] < b[0] + b[2] + gap && a[0] + a[2] + gap > b[0]
                && a[1] < b[1] + b[3] + gap && a[1] + a[3] + gap > b[1];
    }
}
