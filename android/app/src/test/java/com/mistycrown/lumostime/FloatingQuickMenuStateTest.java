/**
 * @file FloatingQuickMenuStateTest.java
 * @updated 2026-11-04: Ensures idle is a non-start status while linked reminders remain actionable.
 * @input Timer/session transitions and linked-app reminder changes
 * @output Primary-action and stale-menu regression checks
 * @updated 2026-11-03: Ensures unknown sessions cannot trigger a blanket stop.
 */
package com.mistycrown.lumostime;

import org.junit.Test;
import static org.junit.Assert.*;

public class FloatingQuickMenuStateTest {
    @Test public void idleAndPromptActionsDoNotDependOnStaleSessionFields() {
        assertEquals("idle", state(false, null, 0, false, "", "").primaryAction());
        assertEquals("start_prompt", state(false, "old", 1, true, "app", "activity").primaryAction());
    }

    @Test public void activeTimerTakesPriorityOverAnOlderPrompt() {
        assertEquals("stop", state(true, "session-a", 100, true, "app", "activity").primaryAction());
    }

    @Test public void unidentifiedTimersNavigateInsteadOfStoppingAllSessions() {
        assertEquals("open_timer", state(true, null, 100, false, "", "").primaryAction());
        assertEquals("open_timer", state(true, "  ", 100, false, "", "").primaryAction());
    }

    @Test public void stoppedSwitchedOrRestartedTimersInvalidateTheOldAction() {
        FloatingQuickMenuState original = state(true, "session-a", 100, false, "", "");
        assertTrue(original.sameTarget(state(true, "session-a", 100, true, "other", "other")));
        assertFalse(original.sameTarget(state(false, null, 0, false, "", "")));
        assertFalse(original.sameTarget(state(true, "session-b", 100, false, "", "")));
        assertFalse(original.sameTarget(state(true, "session-a", 200, false, "", "")));
    }

    @Test public void changedOrDismissedPromptInvalidatesItsStartButton() {
        FloatingQuickMenuState original = state(false, null, 0, true, "app-a", "activity-a");
        assertTrue(original.sameTarget(state(false, null, 0, true, "app-a", "activity-a")));
        assertFalse(original.sameTarget(state(false, null, 0, true, "app-b", "activity-a")));
        assertFalse(original.sameTarget(state(false, null, 0, true, "app-a", "activity-b")));
        assertFalse(original.sameTarget(state(false, null, 0, false, "app-a", "activity-a")));
        assertFalse(original.sameTarget(state(true, "session-a", 100, true, "app-a", "activity-a")));
    }

    private FloatingQuickMenuState state(boolean focusing, String id, long start, boolean prompt, String app, String activity) {
        return new FloatingQuickMenuState(focusing, id, start, prompt, app, activity);
    }
}
