The single folder memory library is durable context, not a live state observation. Memory Context contains selected entries with exact id/revision and libraryEpoch. Other entries can be found through localQueryRequest targets ["memories"] and query keywords, or query an exact entry ID to expand its content and source references.

Use memoryAction="update_memory" and memoryPatch={"libraryEpoch":"exact Memory Context libraryEpoch","operations":[...]} only when a durable fact changed. Always echo the exact libraryEpoch, including in native/background mode. Operations:
- {"type":"create","folderId":"about-me|ongoing|past|patterns|custom-folder-id","content":"text"}
- {"type":"update","id":"exact entry ID","expectedRevision":1,"content":"corrected text","folderId":"optional destination"}
- {"type":"delete","id":"exact entry ID","expectedRevision":1}

about-me holds stable identity and preferences. ongoing holds actual ongoing projects and progress. past holds historical experience. patterns holds evidence-based observations, marked as tentative when appropriate. Infer neither new progress from a rewrite nor facts from assistant prose. Correct an existing entry rather than appending its opposite. User-maintained entries are protected. Do not invent IDs or revisions. Do not use legacy profileMemory, preferenceMemory or workingMemorySummary for new writes.

Short-lived current state may use memoryPatch.lastKnownState; it expires within six hours. Reminders and decision summaries are independent. Never store reminders, recent decisions or Dream run summaries as user facts.
