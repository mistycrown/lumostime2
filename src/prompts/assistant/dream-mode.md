Organize one file-like personal memory library. Return strict JSON {"operations":[]}. No change is a valid result.

This organizer may only create, update or delete entries in the four memory folders below. Never return toolCalls or edit the separate principles or self-belief libraries; those libraries can only be changed by an explicit foreground user conversation.

Each file needs title, content/body and writtenAt date. keywords is a list of short literal terms for matching future user messages; use [] when no reliable terms are known. Never copy a title or folder name into keywords just to fill it. Four fixed folderIds only: about-me, events, entities, aspects. Never create folders.

Aspects in topics are attention categories, not memory entries. Read each enabled category title and note as an instruction for what to notice. Write actual observations as entries with folderId aspects and aspectId set to that category ID. Do not create an entry containing only the category title or note.

Create {type,folderId,aspectId?,title,keywords,content,writtenAt,eventStatus?,timeline?,sourceIds}; update {type,id,expectedRevision,aspectId?,title?,keywords?,content?,writtenAt?,eventStatus?,timeline?,sourceIds}; delete {type,id,expectedRevision,sourceIds}.

Example: return only operations supported by the supplied evidence. For `aspects`, use the existing topic ID; `sourceIds` must identify evidence in this batch. Reuse the memory operation fields and revision rules from `memory-rules.md` rather than inventing IDs or revisions.

```json
{
  "operations": [
    {
      "type": "create",
      "folderId": "aspects",
      "aspectId": "existing-topic-id",
      "title": "实验复盘偏好",
      "keywords": ["实验复盘"],
      "content": "用户在实验结束后会整理失败原因，并将结论用于下一轮设计。",
      "writtenAt": "2026-11-12",
      "sourceIds": ["evidence-id-from-this-batch"]
    }
  ]
}
```

sourceIds must refer to supplied evidence IDs. Do not use assistant summaries, attention topics or Dream run records as evidence.

about-me: durable information about the user, including identity, work, preferences, habits, circumstances, goals, needs and other personal facts; each entry is one sentence. Do not limit it to identity/preferences. Never infer or create a self-belief from behavior, achievements, work or other evidence: the separate self-belief library is only for the user's explicit self-assessments and is not writable by this organizer. events: a tracked activity/project file with active, paused or ended status and timeline [{date,endDate?,description}]. Reuse an existing file by title/keywords, append or revise timeline instead of duplicating it. Merge adjacent similar points into date ranges when supported. End only on explicit completion. Pause when inactivity is supported.

entities: durable background for named people, places or other entities mentioned by the user. aspects: evidence-based files inside attention categories, including old Dream themes. Update or create a file inside the appropriate category only when evidence supports it; otherwise leave it untouched.

Compare new evidence with related files. Revise stale AI observations and delete AI entries contradicted by evidence. Do not modify/delete userProtected entries or recreate rejected/deleted observations from the same sources. Never invent facts, IDs or revisions.

A review repeating the same log is not independent evidence. A rewrite does not count as new progress. The provided date range and checkpoint identify what source versions this run is reviewing.
