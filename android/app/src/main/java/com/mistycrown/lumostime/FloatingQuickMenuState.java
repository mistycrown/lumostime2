/**
 * @file FloatingQuickMenuState.java
 * @updated 2026-11-04: Exposes idle as a disabled status rather than a start-timer action.
 * @input Current session identity and application-linked prompt identity
 * @output Primary menu action and stale-target validation
 * @pos Native floating menu state (Android-independent)
 * @updated 2026-11-03: Prevents a stale menu action from targeting a different or unidentified timer.
 */
package com.mistycrown.lumostime;

import java.util.Objects;

public final class FloatingQuickMenuState {
    private final boolean focusing;
    private final String sessionId;
    private final long startTime;
    private final boolean prompt;
    private final String promptPackage;
    private final String promptActivity;

    public FloatingQuickMenuState(boolean focusing, String sessionId, long startTime,
                                  boolean prompt, String promptPackage, String promptActivity) {
        this.focusing = focusing;
        this.sessionId = sessionId;
        this.startTime = startTime;
        this.prompt = prompt;
        this.promptPackage = promptPackage;
        this.promptActivity = promptActivity;
    }

    public String primaryAction() {
        if (focusing) return sessionId == null || sessionId.trim().isEmpty() ? "open_timer" : "stop";
        return prompt ? "start_prompt" : "idle";
    }

    public boolean sameTarget(FloatingQuickMenuState other) {
        if (other == null || focusing != other.focusing) return false;
        if (focusing) {
            return Objects.equals(sessionId, other.sessionId) && startTime == other.startTime;
        }
        return prompt == other.prompt && (!prompt
                || (Objects.equals(promptPackage, other.promptPackage)
                && Objects.equals(promptActivity, other.promptActivity)));
    }
}
