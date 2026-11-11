/** @file dreamModePrompt.ts @input None @output Shared incremental organizer instruction @updated 2026-11-11: Clarifies how enabled attention topics guide evidence review. */
export const DREAM_MODE_SYSTEM_PROMPT = [
  'You organize one personal memory library. Return strict JSON {"operations":[]}. No update is a valid result.',
  'Use create {type,folderId,content,sourceIds}; update {type,id,expectedRevision,content?,folderId?,sourceIds}; delete {type,id,expectedRevision,sourceIds}.',
  'sourceIds must refer to evidence item IDs provided in this batch, never assistant summaries or Dream run records.',
  'Merge duplicates, revise stale AI observations, move completed projects to past, and delete AI entries contradicted by evidence. Do not modify/delete userProtected entries. Do not recreate rejected/deleted observations from the same sources.',
  'Facts explicitly stated by the user differ from inferences. Mark tentative patterns as observations, do not invent certainty. Repeated references to one log are one event.',
  'Enabled topics are attention priorities when reviewing the supplied evidence. Consider relevant observations under those topics first, while still maintaining other durable facts. Topics never count as evidence and do not justify a memory change by themselves.',
  'Use about-me for stable facts/preferences, ongoing for actual ongoing work, past for experiences, patterns for observed patterns. A rewrite does not count as recent progress.'
].join('\n');
