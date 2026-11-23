# Goal System v2 Core Implementation Plan

> **For agentic workers:** Implementation runs natively in the current session under repository instructions.

**Goal:** Establish the v2 goal model, unified evaluator and lossless legacy migration without removing legacy read compatibility.

**Architecture:** Add discriminated v2 GoalItem types, keep evaluation pure and context-driven, and isolate storage migration in the data repository boundary. Migration maps each legacy MajorGoal to one container and one item, keeping phase Goals as checkpoints.

**Tech Stack:** TypeScript, React application contracts, IndexedDB/localStorage repository, Vitest.
**Spec:** `docs/plans/2026-11-23-goal-system-v2-design.md`

## Global Constraints

- All modified files use UTF-8 and preserve project headers.
- Scope remains the first-level entity; v2 Goal is required to have one scope and at least one item at creation/migration boundaries.
- Date ranges are local calendar days and are evaluated as left-closed, right-open intervals.
- Legacy goals and majorGoals remain available as migration input and rollback data.
- Run focused Vitest checks and `npm run build`; do not compile Android.

## Review Focus

- Cross-midnight records must contribute only their overlap with the metric range.
- Overlapping positive checkpoints must never double-count aggregate progress.
- Limit stages must be non-overlapping in new data and must score continuously at stage boundaries.
- Orphan phase goals and archived legacy goals must migrate without data loss or inferred archive outcomes.
- Failed migration or backup persistence must leave legacy data untouched and prevent startup from overwriting it.

### Task 1: V2 Domain Types and Evaluator

**Files:** Modify `src/types.ts`; create `src/utils/goalEvaluation.ts` and `src/utils/goalEvaluation.test.ts`.

**Interfaces:** `evaluateGoal(goal, context, now)` returns capped aggregate progress, item evaluations, and lifecycle state. Context contains logs, todos, categories, scopes, todo categories, daily reviews and check templates.

- [ ] Test all scoring branches and boundary cases from Review Focus.
- [ ] Implement valid date-window, log overlap, leaf-todo, habit and milestone evaluation as pure functions.
- [ ] Run focused tests and typecheck/build.

### Task 2: Deterministic Legacy Migration

**Files:** Create `src/utils/goalMigration.ts` and `src/utils/goalMigration.test.ts`.

**Interfaces:** `migrateLegacyGoals({goals, majorGoals, now})` returns v2 goals with stable IDs; each legacy series maps to one item and its phases to checkpoints.

- [ ] Test deterministic IDs, series/checkpoint shape, task_count mapping, orphan fallback and archived outcome locking.
- [ ] Implement deterministic conversion while preserving each legacy metric window.
- [ ] Run focused tests.

### Task 3: Repository Backup and goals_v2 Startup Integration

**Files:** Modify `src/repositories/dataRepository.ts`, `src/repositories/dataRepository.test.ts`, and `src/contexts/CategoryScopeContext.tsx`.

**Interfaces:** Repository snapshot exposes legacy collections and v2 goals. On first load, save a complete migration backup, migrate legacy values, then atomically persist `goals_v2` and migration metadata before exposing v2 state.

- [ ] Test first migration, repeat startup, existing v2 precedence, and backup/write failure behavior.
- [ ] Implement storage key, snapshot fields, migration metadata and persistence integration.
- [ ] Run repository tests and `npm run build`.

### Task 4: Verification and Commit

**Files:** Current task files only.

- [ ] Run focused tests, inspect actual repository values through tests, run production build, and inspect the complete diff.
- [ ] Commit only current-task code and test files; leave pre-existing user changes untouched.
