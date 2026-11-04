/**
 * @file FloatingQuickMenuLayoutTest.java
 * @updated 2026-11-04: Covers hidden/customized button counts and invalid counts.
 * @input Portrait, landscape, split-screen and scaled display dimensions
 * @output Bounds and overlap checks for menu actions and the bubble anchor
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
        }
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

    private boolean overlaps(int[] a, int[] b, int gap) {
        return a[0] < b[0] + b[2] + gap && a[0] + a[2] + gap > b[0]
                && a[1] < b[1] + b[3] + gap && a[1] + a[3] + gap > b[1];
    }
}
