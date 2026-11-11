# Settings Assistant Goal Breakdown Implementation Plan

Implementation note, 2026-11-11: Goal and achievement rule planning were implemented together in one native workflow and validated with the focused suite, production build and isolated renderer. The checkboxes below preserve the original proposed task sequence; commits and exact verification commands were consolidated where appropriate.

> **For agentic workers:** Implement each task natively in this session. Use checkbox (`- [ ]`) syntax to track progress. Do not use subagents.

**Goal:** Let the settings assistant prepare, preview, confirm and conditionally undo goal-series and stage-goal configuration without touching logs, todos or computed progress.

**Architecture:** Add a separate `goal_breakdown` skill and `goal_proposal` protocol path. Read only the target definitions and metadata required to resolve scope/activity/todo filters. Build display-only full hierarchy snapshots and commit `goals`, `majorGoals` and operation metadata in one compare-and-set batch; restore only when current values still match the plan's writes.

**Tech Stack:** React, TypeScript, existing structured JSON settings-assistant service, Vitest, IndexedDB/localStorage `storageRepository`, isolated Electron renderer harness.
**Spec:** `docs/plans/2026-11-10-settings-assistant-goal-breakdown-design.md`

## Global Constraints

- UTF-8 source and documentation; update source file headers and the owning directory README when code changes.
- Preserve the six existing metric IDs; duration target values are seconds; dates use `YYYY-MM-DD`.
- Keep model output proposal-only. Only the user's explicit confirmation control may save.
- Never read or write logs, raw progress records, achievement state, credentials or private notes for this feature.
- Do not support deletion, archival, or moving a stage goal between series in this version.
- Use the existing `CustomSelect` conventions if any dropdown UI is added; date entry remains eight plain digits (`YYYYMMDD`).
- Do not compile Android. Run focused tests, `npm run build`, and the isolated desktop/mobile renderer checks.

## Review Focus

- Duplicate or cross-type IDs in goal and series namespaces must remain distinguishable and must not rewrite existing IDs; test a goal and series sharing an ID.
- Updating a series filter must expose its inherited stage-goal effects and reject stale writes; test a concurrent child edit between prepare and confirm.
- Invalid dates, metric units, scope references and filter IDs must fail before preview persistence; test each validation class.
- A failed or stale undo must preserve later user edits; test CAS rejection and partial-operation recovery.
- Context and preview must omit private motivation/description text if not needed, raw records and computed progress; test serialized projections.

---

### Task 1: Goal Context and Skill Discovery

**Files:**
- Modify: `src/types/settingsAssistant.ts`
- Modify: `src/constants/settingsAssistantHelp.ts`
- Modify: `src/constants/settingsAssistantSkills.ts`
- Modify: `src/services/settingsAssistantContext.ts`
- Modify: `src/services/settingsAssistantContext.test.ts`
- Modify: `src/services/README.md`, `src/constants/README.md`, `src/types/README.md`

**Interfaces:**
- Add context module `goals.structure` and request kind `read_skill` ID `goal_breakdown`.
- Extend `SettingsAssistantSnapshot` with `majorGoals: MajorGoal[]`.
- Project whitelisted goal/series configuration and labels only; include IDs, titles, scope, metric, target value/unit, dates, status, parent series and filters. Exclude motivation/description, progress and raw records.
- Skill read returns the `GOAL_BREAKDOWN_SKILL` value from `settingsAssistantSkills.ts`.

- [ ] **Step 1: Add failing context tests** for complete series/child projection, pagination, filter label projection, and omission of private/progress/log fields.
- [ ] **Step 2: Run** `npx vitest run --config vitest.settings-assistant.config.ts src/services/settingsAssistantContext.test.ts`; confirm the new cases fail.
- [ ] **Step 3: Implement** the module and skill catalog entry; retain existing context paging limits.
- [ ] **Step 4: Run** the focused context tests and update the three owning READMEs.
- [ ] **Step 5: Commit** this isolated context/skill change.

### Task 2: Goal Proposal Contract and Validation

**Files:**
- Create: `src/types/goalSetup.ts`
- Create: `src/services/goalSetupProposal.ts`
- Create: `src/services/goalSetupProposal.test.ts`
- Modify: `src/types/settingsAssistant.ts`
- Modify: `src/types/README.md`, `src/services/README.md`

**Interfaces:**
- `GoalSetupProposal`: `{ title: string; majorGoals: GoalSetupMajorGoalInput[]; goals: GoalSetupGoalInput[] }`.
- Inputs use unique proposal-local `ref`, optional existing `id`, required `scopeId`, metric, target, start/end dates and optional filters; goals may use `majorGoalId` or `majorGoalRef`.
- `parseGoalSetupProposal(value: unknown): GoalSetupProposal` rejects unknown keys, duplicate refs/IDs, unsupported statuses, deletes, archive requests, parent moves, invalid dates, invalid metric ranges, missing scope/filter IDs and invalid series inheritance.
- Add `SettingsAssistantStep` variant `{ kind: 'goal_proposal'; proposal: GoalSetupProposal }`.

- [ ] **Step 1: Write failing parser tests** for valid additions/updates, seconds and count metrics, malformed dates, duplicate IDs/refs, unknown fields, invalid references and prohibited archive/delete/move operations.
- [ ] **Step 2: Run** `npx vitest run --config vitest.settings-assistant.config.ts src/services/goalSetupProposal.test.ts`; confirm failures.
- [ ] **Step 3: Implement** typed parsing and cross-reference validation without reading storage in the parser.
- [ ] **Step 4: Run** parser tests and update headers/READMEs.
- [ ] **Step 5: Commit** proposal contract and parser.

### Task 3: Full Goal Tree Projection

**Files:**
- Create: `src/services/goalSetupPreview.ts`
- Create: `src/services/goalSetupPreview.test.ts`
- Modify: `src/types/goalSetup.ts`
- Modify: `src/services/README.md`, `src/types/README.md`

**Interfaces:**
- `buildGoalSetupPlan(state: GoalSetupState, raw: unknown): Promise<GoalSetupPlan>` parses and resolves refs, retains unmentioned entities, records transaction before/after values and attaches a display-only snapshot.
- `buildGoalSetupPreview(next: GoalSetupState, plan: GoalSetupPlan): GoalSetupPreview` contains the complete goal hierarchy for affected scopes, display labels for metrics/units/filters, inherited series values, and exact `create`/`update` markers.
- Snapshot types omit motivation, descriptions, and computed progress.

- [ ] **Step 1: Write failing projection tests** for unchanged siblings, new/updated series and stages, typed same-ID entities, inherited filter changes, and privacy omissions.
- [ ] **Step 2: Run** `npx vitest run --config vitest.settings-assistant.config.ts src/services/goalSetupPreview.test.ts`; confirm failures.
- [ ] **Step 3: Implement** typed-ID projection and deterministic hierarchy ordering; validate all IDs against live state.
- [ ] **Step 4: Run** preview tests and update headers/READMEs.
- [ ] **Step 5: Commit** projection logic and tests.

### Task 4: Conditional Save, Cancel and Undo

**Files:**
- Create: `src/services/goalSetupCommands.ts`
- Create: `src/services/goalSetupCommands.test.ts`
- Create: `src/components/ai-chat/useGoalSetupCommands.ts`
- Modify: `src/types/goalSetup.ts`
- Modify: `src/repositories/dataRepository.ts` only if a narrowly scoped atomic notification hook is required.
- Modify: `src/services/README.md`, `src/components/ai-chat/README.md`

**Interfaces:**
- `createGoalSetupCommands({ getState, repository, now? })` returns `prepare`, `load`, `cancel`, `confirm` and `undo`.
- Plan metadata key is `assistant-goal-setup:${id}` in `meta`; goal arrays use `REPOSITORY_KEYS.GOALS` and `REPOSITORY_KEYS.MAJOR_GOALS` in `data`.
- Confirm/undo use `compareAndSetBatch`; do not fall back to unconditional multi-key writes when CAS is unavailable.
- Command result includes the updated plan and a bounded user-facing status message; duplicate confirm is idempotent.

- [ ] **Step 1: Write failing tests** for prepare-without-write, atomic confirm, stale conflict, cancel, idempotent confirm, successful undo, stale undo rejection, and unchanged logs/todos.
- [ ] **Step 2: Run** `npx vitest run --config vitest.settings-assistant.config.ts src/services/goalSetupCommands.test.ts`; confirm failures.
- [ ] **Step 3: Implement** the command state machine and atomically persist plan metadata with both goal collections.
- [ ] **Step 4: Run** tests against in-memory CAS and the existing IndexedDB harness; update docs.
- [ ] **Step 5: Commit** conditional goal commands.

### Task 5: Runtime Integration and Preview Card

**Files:**
- Modify: `src/services/settingsAssistantService.ts`
- Modify: `src/services/settingsAssistantService.test.ts` and goal-specific assistant tests
- Modify: `src/components/ai-chat/AIBackfillChatSettingsAssistantTurn.ts`
- Modify: `src/components/ai-chat/AIBackfillChatShared.tsx` if a goal plan reference needs persistence
- Create: `src/components/ai-chat/GoalSetupPlanCard.tsx`
- Create: `src/components/ai-chat/GoalSetupSystemPreview.tsx`
- Modify: `src/components/ai-chat/AIBackfillChatMainView.tsx` and `src/components/ai-chat/README.md`

**Interfaces:**
- `RunSettingsAssistantTurnOptions.onGoalProposal?: (proposal: GoalSetupProposal) => Promise<void>`.
- `goal_proposal` is accepted only after `goal_breakdown` and successful reads of `goals.structure`, `scopes.catalog`, and the needed `setup.structure` filter kinds.
- The plan card provides only confirm, cancel and conditional undo controls. The preview shows affected-scope complete hierarchy, metric units, date windows, filters, inherited values and precise change markers.

- [ ] **Step 1: Write failing runtime tests** for missing prerequisites, proposal callback dispatch, repair behavior and no model-side execute/confirm path.
- [ ] **Step 2: Run** the settings-assistant protocol/runtime tests; confirm failures.
- [ ] **Step 3: Implement** schema dispatch, instructions, proposal callback and persisted plan reference.
- [ ] **Step 4: Implement** the preview card using existing icon-free goal visuals and established assistant controls.
- [ ] **Step 5: Run** focused tests and update headers/READMEs.
- [ ] **Step 6: Commit** runtime and card integration.

### Task 6: App State Refresh and End-to-End Verification

**Files:**
- Modify: `src/components/AIBackfillChatModal.tsx` or its current assistant setup hook to provide live goal state and refresh after confirmed writes.
- Modify: `src/components/__tests__/settingsAssistantRendererHarness.tsx`
- Modify: `scripts/test-settings-assistant-renderer.mjs`
- Modify: owning `README.md` files.

**Interfaces:**
- Runtime reads live `goals` and `majorGoals` only after `CategoryScopeContext.isReady`.
- Confirmation publishes the existing data-updated event or equivalent repository notification so active views reload the saved arrays.
- Renderer seeds synthetic goal data and exercises actual preview/confirm/cancel/undo controls on desktop and mobile.

- [ ] **Step 1: Add renderer checks** for full hierarchy, unchanged goals, metric unit labels, inherited filters, no horizontal overflow, keyboard/accessibility behavior, confirm/cancel and undo.
- [ ] **Step 2: Run** `node scripts/test-settings-assistant-renderer.mjs` with the latest isolated production CSS and verify generated screenshots.
- [ ] **Step 3: Run** `npx vitest run --config vitest.settings-assistant.config.ts` and `npm run build`.
- [ ] **Step 4: Inspect** `git status`, `git diff --check` and staged diff; stage only this feature's files and commit.

## Self-Review

- Spec coverage: read privacy and skill discovery (Task 1), strict proposal format (Task 2), complete preview (Task 3), atomic confirm/cancel/undo (Task 4), user-visible interaction (Task 5), context readiness and real UI verification (Task 6).
- Failure inputs are covered in Review Focus and assigned to parser, projection, command and runtime tests.
- All cross-task signatures are explicit: `GoalSetupProposal`, `GoalSetupState`, `GoalSetupPlan`, `GoalSetupPreview`, `buildGoalSetupPlan`, `buildGoalSetupPreview`, `createGoalSetupCommands`, and `onGoalProposal`.
- No task modifies historical logs, todos, achievement data, or computed progress.
