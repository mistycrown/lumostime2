# Goal System v2 Design

The finalized PRD defines a three-level model: Scope remains the long-term direction, a v2 Goal is a dated result container, and its weighted GoalItems measure progress from logs, todos, daily checks, or manual milestones. The existing Goal and MajorGoal records remain readable as migration inputs; each legacy MajorGoal becomes one v2 Goal with one metric item, and its old phase Goals become checkpoints on that item.

The v2 model is stored as one `goals_v2` collection while legacy collections remain intact. Migration is deterministic and repeatable, and it stores an original-data snapshot before writing the migrated collection. A pure `evaluateGoal` function owns item progress, weighted capped goal progress, negative-limit phase scoring, and lifecycle status. Date handling uses local inclusive calendar dates represented as half-open timestamp ranges.

This implementation slice establishes the types, evaluator, deterministic migration and repository startup integration. Existing screens continue reading legacy data until their dedicated UI slices are migrated; the evaluator is introduced as the sole v2 calculation contract for those future screens.

## Validation

Vitest covers clipping of cross-day logs, overlapping positive checkpoints, duration-limit phase scoring and weighting, milestone weights, capped aggregate progress, lifecycle transitions, migration shape, deterministic IDs, and snapshot-before-write behavior. `npm run build` verifies the application integration.
