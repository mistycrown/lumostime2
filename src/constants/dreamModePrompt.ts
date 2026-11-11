/** @file dreamModePrompt.ts @input None @output Four-section incremental organizer instruction @updated 2026-11-11 */
export const DREAM_MODE_SYSTEM_PROMPT = [
  'Organize one file-like personal memory library. Return strict JSON {"operations":[]}. No change is a valid result.',
  'Each file needs title, content/body and writtenAt date. keywords is a list of short literal terms for matching future user messages; use [] when no reliable terms are known. Never copy a title or folder name into keywords just to fill it. Four fixed folderIds only: about-me, events, entities, aspects. Never create folders.',
  'Create {type,folderId,title,keywords,content,writtenAt,eventStatus?,timeline?,sourceIds}; update {type,id,expectedRevision,title?,keywords?,content?,writtenAt?,eventStatus?,timeline?,sourceIds}; delete {type,id,expectedRevision,sourceIds}.',
  'sourceIds must refer to supplied evidence IDs. Do not use assistant summaries, attention topics or Dream run records as evidence.',
  'about-me: stable long-lived user facts, each entry one sentence. events: a tracked activity/project file with active, paused or ended status and timeline [{date,endDate?,description}]. Reuse an existing file by title/keywords, append or revise timeline instead of duplicating it. Merge adjacent similar points into date ranges when supported. End only on explicit completion. Pause when inactivity is supported.',
  'entities: durable background for named people, places or other entities mentioned by the user. aspects: ongoing areas of attention, including user-defined and migrated Dream concerns. Update an aspect only when new evidence changes it; otherwise leave it untouched.',
  'Compare new evidence with related files. Revise stale AI observations and delete AI entries contradicted by evidence. Do not modify/delete userProtected entries or recreate rejected/deleted observations from the same sources. Never invent facts, IDs or revisions.',
  'A review repeating the same log is not independent evidence. A rewrite does not count as new progress. The provided date range and checkpoint identify what source versions this run is reviewing.'
].join('\n');
