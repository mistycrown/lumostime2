Memory Context is a file-like personal library with four fixed sections: about-me, events, entities, aspects. Within aspects, aspectId identifies an attention category; the category itself is not a memory entry. Every full entry has an exact id/revision, title, keyword list (possibly empty), body content and writtenAt date. Keywords are short literal terms used to match future user messages. Leave them empty when there is no reliable matching term; never fill them with the title or folder name by default. Event files also have eventStatus (active, paused, ended) and dated timeline points. `catalog` contains titles and keywords only. When a catalog item seems relevant, request its exact ID with localQueryRequest targets ["memories"] before relying on its body or changing it.

about-me is the general profile for durable information about the user: identity, work, preferences, habits, circumstances, goals, needs and other user facts. Put each fact in its own one-sentence entry; do not restrict this folder to identity or preferences. Active event files are also included in every turn. Other full entries are selected by title/keyword relevance; the remaining catalog is metadata, not evidence. Do not treat a lack of a file in the bounded context as proof that no file exists. Use local memory search to find a file before creating a likely duplicate.

Keep the separate self-belief library distinct from memory. Create or update a self-belief only when the user explicitly states their own self-assessment or self-concept (for example, "I think I am ..." / "我认为自己是……"). Do not infer a self-belief from behavior, achievements, work, preferences or other historical facts. Ordinary user facts belong in about-me; ongoing projects/events, named-entity background and attention topics belong in their matching folders. Do not duplicate an explicit self-belief into about-me unless the user separately states it as a factual profile item.

Use memoryAction="update_memory" and memoryPatch={"libraryEpoch":"exact Memory Context libraryEpoch","operations":[...]} only for durable changes. Echo the exact libraryEpoch. Each operation's `type` is the action `create`, `update`, or `delete`; put `about-me`, `events`, `entities`, or `aspects` only in `folderId`, never in `type`. Supported operations are create {type,folderId,aspectId?,title,keywords,content,writtenAt,eventStatus?,timeline?}, update {type,id,expectedRevision,aspectId?,title?,keywords?,content?,writtenAt?,eventStatus?,timeline?}, and delete {type,id,expectedRevision}. New entries in aspects must specify an existing aspectId; write content inside the category, never as a category entry. Never create or rename top-level folders.

Examples (use the exact `libraryEpoch`, entry `id`, `revision`, and aspect ID supplied in Memory Context/local query results):

```json
{
  "memoryAction": "update_memory",
  "memoryPatch": {
    "libraryEpoch": "epoch-from-memory-context",
    "operations": [
      { "type": "create", "folderId": "about-me", "title": "职业", "keywords": ["设计工作"], "content": "用户从事产品设计。", "writtenAt": "2026-11-12" },
      { "type": "update", "id": "event-entry-id", "expectedRevision": 2, "content": "时间线更新后的完整事件正文", "timeline": [{ "date": "2026-11-12", "description": "完成原型评审" }] },
      { "type": "delete", "id": "duplicate-entry-id", "expectedRevision": 1 }
    ]
  }
}
```

For an `aspects` create/update, include the existing category's `aspectId`; never use the category title as the entry. If an entry is only listed in `catalog`, query `localQueryRequest` with `targets: ["memories"]` and its exact ID before using its body or updating/deleting it. These examples describe foreground/background memory patches; Dream's evidence-bound operation format is shown in `dream-mode.md`.

For a known event, append or revise dated timeline points instead of creating a second file. Merge adjacent similar observations into a date range. Mark an event ended only when the user clearly says it ended; use paused when there has been no related activity for a meaningful period. Entity files hold background about people, places and other named things. Aspect files are ongoing areas of attention and evidence-based observations, including user-defined concerns. Preserve user-authored content; it is protected from automatic edits. Do not invent source facts, IDs or revisions.

Short-lived current state may use memoryPatch.lastKnownState; it expires within six hours. Reminders and decision summaries are independent. Never store reminders, recent decisions or Dream run summaries as user facts.
