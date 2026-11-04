# Floating quick menu implementation plan

**Goal:** Add an opt-in Android floating quick menu while keeping classic behavior as the default.

**Execution:** Native, in this session, as required by AGENTS.md. No subagents or additional approval handoff.

**Spec:** Approved conversation on 2026-11-03: Preferences switch defaults off, explicitly marked 开发中; tap opens an inward fan with current timer action, AI assistant, supplement log and return-to-app.

**Architecture:** Keep the mode device-local and mirror it to Android SharedPreferences. A separate native overlay owns menu layout and dismissal; existing start/stop and deep-link handlers own business actions. Classic mode and app-awareness visibility remain independent.

**Tech stack:** React, TypeScript, Capacitor, Android Java, Vitest, standalone JVM/JUnit checks.

## Constraints and review focus

- Default off for existing and new installs; enabling requires an in-product development notice confirmation.
- Mode changes must never enable the regular bubble or restart the shared service.
- Menu dismissal and dragging must never start/stop a timer; stale session/prompt actions must not execute.
- AI and supplement shortcuts must preserve ongoing timers and use existing navigation.
- Fit menus inside usable screen bounds, including edges and orientation changes; dismiss on screen-off and app-awareness panels.
- Preserve UTF-8, existing directories and source headers. Do not compile the Android app.

## Task 1: Preference and bridge

- [x] Add local preference service and native/web bridge methods.
- [x] Add Android-only preference switch with 开发中 label and confirmation; support disabling directly.
- [x] Restore native mode before normal floating-window initialization.
- [x] Verify default, persistence, native failure and preference markup. Interactive UI verification remains pending below.

## Task 2: Native menu and actions

- [x] Add isolated Java layout/action rules and an overlay menu renderer.
- [x] Integrate tap-versus-drag and menu lifecycle with the existing floating service.
- [x] Reuse AI/supplement links and add an open-timer link for the idle primary action.
- [x] Verify edge geometry and stale-action rules with isolated JVM tests.

## Task 3: Verification and delivery

- [x] Run affected Vitest suites and npm run build.
- [x] Smoke-test real preference interactions in an isolated Electron harness; native device checks remain explicitly pending.
- [x] Run npx cap sync android without compiling Android.
- [x] Review scoped diff and update layer READMEs.
- [x] Prepare the verified development version for commit, keeping native device checks explicitly pending.

Results: floating suite 42 passing, timer/widget suite 73 passing (10 shared preference checks), standalone JVM suite 8 passing; production build and Android sync passed. Full TypeScript diagnostics compared against HEAD: 113 before and 113 after, no introduced diagnostics. Chrome CDP and Computer Use are unavailable, so no visual smoke test or native device validation was performed. Android was not compiled. Commit deferred because required interactive verification is unavailable.

## 2026-11-04 iteration

- [x] Replace glyphs with theme UIIcon images and installed Lucide vectors, with safe image fallback.
- [x] Add four configurable positions with action/icon selection, ordering, hiding and reset.
- [x] Show idle as a disabled status, retaining linked-reminder starts and identified-session stops.
- [x] Route AI shortcuts to the composer and focus after mounting/window activation without losing drafts.
- [x] Verify 60 floating tests, 73 timer/widget tests, 9 JVM checks and 9 vector XML files.
- [x] Verify six real renderer checks on each of two viewports and inspect Chinese-font screenshots.
- [x] Build production assets and sync Android resources without compiling Android.

The November 3 interactive-test blocker was resolved using an isolated hidden Electron harness on November 4. Android-native appearance and software-keyboard verification remain device checks, independently of the completed renderer tests.
