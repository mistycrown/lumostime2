/**
 * @file FloatingQuickMenuLayoutTest.java
 * @updated 2026-11-18: Verifies bubble-centered semicircles, compact corner quarter-circles and radially outward labels.
 * @input Portrait, landscape, split-screen and scaled display dimensions
 * @output Fan span, centered radius, endpoint alignment, bounds and label direction checks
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
                int[] labelWidths = new int[4];
                Arrays.fill(labelWidths, LABEL_WIDTH * scale);
                int labelHeight = LABEL_HEIGHT * scale;
                for (int x : new int[]{0, width / 2 - size / 2, width - size}) {
                    for (int y : new int[]{0, height / 2 - size / 2, height - size}) {
                        FloatingQuickMenuLayout.Placement[] placements =
                                FloatingQuickMenuLayout.place(width, height, x, y,
                                        size, itemWidth, itemHeight, gap, 4,
                                        iconSize, labelWidths, labelHeight);
                        String context = "screen=" + width + "x" + height + " anchor=" + x + "," + y;
                        assertEquals(context, 4, placements.length);
                        assertValid(placements, width, height, new int[]{x, y, size, size},
                                gap, iconSize, size);
                        assertCenteredRadius(placements, x, y, size, iconSize, context);
                        assertRadialLabels(placements, x, y, size, iconSize, context);
                        double span = fanSpan(placements, x, y, size, iconSize);
                        assertTrue("fan should stay radial at " + context + " span=" + span,
                                span >= 60 && span <= 190);
                    }
                }
            }
        }
    }

    @Test public void openSpaceUsesAnAlignedSemicircle() {
        assertAlignedSemicircle(392, 760, 6, 330);
        assertAlignedSemicircle(392, 760, 174, 70);
        assertAlignedSemicircle(392, 760, 174, 330);
        assertAlignedSemicircle(392, 760, 340, 330);
    }

    @Test public void cornersUseACompactQuarterCircle() {
        int width = 392;
        int height = 760;
        int size = 45;
        assertQuarterCircle(width, height, 0, 0);
        assertQuarterCircle(width, height, width - size, 0);
        assertQuarterCircle(width, height, 0, height - size);
        assertQuarterCircle(width, height, width - size, height - size);
    }

    @Test public void quarterCircleIconsStayNearTheBubbleCenter() {
        int[][] anchors = {{0, 0}, {347, 0}, {0, 715}, {347, 715}};
        for (int[] anchor : anchors) {
            FloatingQuickMenuLayout.Placement[] placements =
                    FloatingQuickMenuLayout.place(392, 760, anchor[0], anchor[1], 45,
                            ITEM_WIDTH, ITEM_HEIGHT, GAP, 4,
                            ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
            assertEquals(4, placements.length);
            double distance = farthestIconDistance(placements, anchor[0], anchor[1], 45, ICON_SIZE);
            assertTrue("quarter-circle radius should be compact but was " + distance,
                    distance <= 115);
        }
    }

    @Test public void randomBubblePositionsRemainInsideAndRadial() {
        java.util.Random random = new java.util.Random(20261103L);
        for (int index = 0; index < 300; index++) {
            int width = 320 + random.nextInt(600);
            int height = 320 + random.nextInt(700);
            int x = random.nextInt(width - 45);
            int y = random.nextInt(height - 45);
            FloatingQuickMenuLayout.Placement[] placements =
                    FloatingQuickMenuLayout.place(width, height, x, y, 45,
                            ITEM_WIDTH, ITEM_HEIGHT, GAP, 4,
                            ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
            String context = "screen=" + width + "x" + height + " anchor=" + x + "," + y;
            assertEquals(context, 4, placements.length);
            assertValid(placements, width, height, new int[]{x, y, 45, 45}, GAP,
                    ICON_SIZE, 45);
            assertCenteredRadius(placements, x, y, 45, ICON_SIZE, context);
            double span = fanSpan(placements, x, y, 45, ICON_SIZE);
            assertTrue("fan should not collapse into a block at " + context + " span=" + span,
                    span >= 60 && span <= 190);
            assertTrue("actions should stay near the bubble at " + context,
                    farthestIconDistance(placements, x, y, 45, ICON_SIZE) <= 170);
        }
    }

    @Test public void insufficientSpaceDoesNotExposeOverlappingActions() {
        assertEquals(0, FloatingQuickMenuLayout.place(120, 150, 0, 0, 45, 72, 80, 6).length);
    }

    @Test public void customizedMenusFitWithOneToFourVisibleButtons() {
        for (int count = 1; count <= 4; count++) {
            for (int x : new int[]{0, 145, 275}) {
                for (int y : new int[]{0, 215, 435}) {
                    FloatingQuickMenuLayout.Placement[] placements =
                            FloatingQuickMenuLayout.place(320, 480, x, y, 45,
                                    72, 80, 6, count, ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
                    assertEquals(count, placements.length);
                    assertValid(placements, 320, 480, new int[]{x, y, 45, 45}, 6,
                            ICON_SIZE, 45);
                }
            }
        }
        assertEquals(0, FloatingQuickMenuLayout.place(320, 480, 0, 0, 45, 72, 80, 6, 0).length);
        assertEquals(0, FloatingQuickMenuLayout.place(320, 480, 0, 0, 45, 72, 80, 6, 5).length);
    }

    private void assertAlignedSemicircle(int width, int height, int x, int y) {
        FloatingQuickMenuLayout.Placement[] placements =
                FloatingQuickMenuLayout.place(width, height, x, y, 45,
                        ITEM_WIDTH, ITEM_HEIGHT, GAP, 4,
                        ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
        assertEquals(4, placements.length);
        double span = fanSpan(placements, x, y, 45, ICON_SIZE);
        assertTrue("expected a semicircle but span was " + span, span >= 170 && span <= 190);
        assertEndpointsShareAxis(placements, x, y, 45, ICON_SIZE);
    }

    private void assertQuarterCircle(int width, int height, int x, int y) {
        FloatingQuickMenuLayout.Placement[] placements =
                FloatingQuickMenuLayout.place(width, height, x, y, 45,
                        ITEM_WIDTH, ITEM_HEIGHT, GAP, 4,
                        ICON_SIZE, LABEL_WIDTH, LABEL_HEIGHT);
        assertEquals(4, placements.length);
        double span = fanSpan(placements, x, y, 45, ICON_SIZE);
        assertTrue("expected a quarter-circle but span was " + span, span >= 80 && span <= 100);
    }

    private void assertValid(FloatingQuickMenuLayout.Placement[] placements, int width, int height,
                             int[] anchor, int gap, int iconSize, int anchorSize) {
        int edgeSlack = (int) Math.ceil(Math.max(0, iconSize - anchorSize) / 2.0);
        for (int index = 0; index < placements.length; index++) {
            int[] icon = placements[index].icon;
            int[] label = placements[index].label;
            assertTrue(icon[0] >= -edgeSlack && icon[1] >= -edgeSlack);
            assertTrue(icon[0] + icon[2] <= width + edgeSlack);
            assertTrue(icon[1] + icon[3] <= height + edgeSlack);
            assertTrue(label[0] >= 0 && label[1] >= 0);
            assertTrue(label[0] + label[2] <= width && label[1] + label[3] <= height);
            assertFalse(iconsOverlap(icon, anchor, gap));
            assertFalse(overlaps(label, anchor, gap));
            assertFalse("icon and its label should keep a visual gap",
                    iconOverlapsRect(icon, label, 1));
            for (int previous = 0; previous < index; previous++) {
                FloatingQuickMenuLayout.Placement other = placements[previous];
                assertFalse(iconsOverlap(icon, other.icon, 1));
                assertFalse(iconOverlapsRect(icon, other.label, 1));
                assertFalse(iconOverlapsRect(other.icon, label, 1));
                assertFalse(overlaps(label, other.label, 1));
            }
        }
    }

    private void assertCenteredRadius(FloatingQuickMenuLayout.Placement[] placements,
                                      int anchorX, int anchorY, int anchorSize, int iconSize,
                                      String context) {
        double centerX = anchorX + anchorSize / 2.0;
        double centerY = anchorY + anchorSize / 2.0;
        double minimum = Double.MAX_VALUE;
        double maximum = 0;
        for (FloatingQuickMenuLayout.Placement placement : placements) {
            int[] icon = placement.icon;
            double distance = Math.hypot(
                    icon[0] + iconSize / 2.0 - centerX,
                    icon[1] + iconSize / 2.0 - centerY);
            minimum = Math.min(minimum, distance);
            maximum = Math.max(maximum, distance);
        }
        assertTrue("fan center moved away from the bubble at " + context,
                maximum - minimum <= 1.5);
    }

    private void assertRadialLabels(FloatingQuickMenuLayout.Placement[] placements,
                                    int anchorX, int anchorY, int anchorSize, int iconSize,
                                    String context) {
        double centerX = anchorX + anchorSize / 2.0;
        double centerY = anchorY + anchorSize / 2.0;
        for (FloatingQuickMenuLayout.Placement placement : placements) {
            int[] icon = placement.icon;
            int[] label = placement.label;
            double iconX = icon[0] + iconSize / 2.0;
            double iconY = icon[1] + iconSize / 2.0;
            double labelX = label[0] + label[2] / 2.0;
            double labelY = label[1] + label[3] / 2.0;
            double dot = (iconX - centerX) * (labelX - iconX)
                    + (iconY - centerY) * (labelY - iconY);
            assertTrue("label should sit radially outward at " + context, dot > 0);
        }
    }

    private void assertEndpointsShareAxis(FloatingQuickMenuLayout.Placement[] placements,
                                          int anchorX, int anchorY, int anchorSize, int iconSize) {
        double centerX = anchorX + anchorSize / 2.0;
        double centerY = anchorY + anchorSize / 2.0;
        for (int first = 0; first < placements.length; first++) {
            for (int second = first + 1; second < placements.length; second++) {
                double firstAngle = iconAngle(placements[first], centerX, centerY, iconSize);
                double secondAngle = iconAngle(placements[second], centerX, centerY, iconSize);
                if (angularDistance(firstAngle, secondAngle) < 175) continue;
                int[] a = placements[first].icon;
                int[] b = placements[second].icon;
                assertTrue("semicircle endpoints should align on one axis",
                        Math.abs(a[0] - b[0]) <= 1 || Math.abs(a[1] - b[1]) <= 1);
                return;
            }
        }
        fail("semicircle endpoints were not found");
    }

    private double fanSpan(FloatingQuickMenuLayout.Placement[] placements,
                           int anchorX, int anchorY, int anchorSize, int iconSize) {
        if (placements.length < 2) return 0;
        double centerX = anchorX + anchorSize / 2.0;
        double centerY = anchorY + anchorSize / 2.0;
        double[] angles = new double[placements.length];
        for (int index = 0; index < placements.length; index++) {
            angles[index] = iconAngle(placements[index], centerX, centerY, iconSize);
        }
        Arrays.sort(angles);
        double largestGap = angles[0] + 360 - angles[angles.length - 1];
        for (int index = 1; index < angles.length; index++) {
            largestGap = Math.max(largestGap, angles[index] - angles[index - 1]);
        }
        return 360 - largestGap;
    }

    private double iconAngle(FloatingQuickMenuLayout.Placement placement,
                             double centerX, double centerY, int iconSize) {
        int[] icon = placement.icon;
        return Math.toDegrees(Math.atan2(
                icon[1] + iconSize / 2.0 - centerY,
                icon[0] + iconSize / 2.0 - centerX));
    }

    private double farthestIconDistance(FloatingQuickMenuLayout.Placement[] placements,
                                        int anchorX, int anchorY, int anchorSize, int iconSize) {
        double centerX = anchorX + anchorSize / 2.0;
        double centerY = anchorY + anchorSize / 2.0;
        double farthest = 0;
        for (FloatingQuickMenuLayout.Placement placement : placements) {
            int[] icon = placement.icon;
            farthest = Math.max(farthest, Math.hypot(
                    icon[0] + iconSize / 2.0 - centerX,
                    icon[1] + iconSize / 2.0 - centerY));
        }
        return farthest;
    }

    private double angularDistance(double first, double second) {
        double difference = Math.abs((first - second) % 360);
        return Math.min(difference, 360 - difference);
    }

    private boolean overlaps(int[] a, int[] b, int gap) {
        return a[0] < b[0] + b[2] + gap && a[0] + a[2] + gap > b[0]
                && a[1] < b[1] + b[3] + gap && a[1] + a[3] + gap > b[1];
    }

    private boolean iconsOverlap(int[] first, int[] second, int gap) {
        double deltaX = first[0] + first[2] / 2.0 - second[0] - second[2] / 2.0;
        double deltaY = first[1] + first[3] / 2.0 - second[1] - second[3] / 2.0;
        double minimum = (first[2] + second[2]) / 2.0 + gap;
        return deltaX * deltaX + deltaY * deltaY < minimum * minimum;
    }

    private boolean iconOverlapsRect(int[] icon, int[] rect, int gap) {
        double centerX = icon[0] + icon[2] / 2.0;
        double centerY = icon[1] + icon[3] / 2.0;
        double nearestX = clamp(centerX, rect[0], rect[0] + rect[2]);
        double nearestY = clamp(centerY, rect[1], rect[1] + rect[3]);
        double deltaX = centerX - nearestX;
        double deltaY = centerY - nearestY;
        double radius = icon[2] / 2.0 + gap;
        return deltaX * deltaX + deltaY * deltaY < radius * radius;
    }

    private double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }
}
