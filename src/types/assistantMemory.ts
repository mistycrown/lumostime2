/**
 * @file assistantMemory.ts
 * @input Memory library operations and evidence
 * @output Versioned library, retrieval and maintenance contracts
 * @updated 2026-11-12: Carries organizer debug exchanges and progress context for visible Dream runs.
 */
export interface MemoryFolder { id: string; name: string; builtIn?: boolean; updatedAt: string }
export interface MemoryAspect { id: string; title: string; note?: string; enabled: boolean; createdAt: string; updatedAt: string; deletedAt?: string }
export interface MemorySourceRef { id: string; version: string; occurredAt: string; label?: string }
export type MemoryEventStatus = 'active' | 'paused' | 'ended';
export interface MemoryTimelinePoint { date: string; endDate?: string; description: string }
export interface MemoryEntry {
  id: string;
  folderId: string;
  aspectId?: string;
  content: string;
  title?: string;
  keywords?: string[];
  writtenAt?: string;
  eventStatus?: MemoryEventStatus;
  timeline?: MemoryTimelinePoint[];
  attentionEnabled?: boolean;
  revision: number;
  createdAt: string;
  updatedAt: string;
  lastEvidenceAt: string;
  userProtected: boolean;
  pinned: boolean;
  origin: 'user' | 'assistant' | 'dream' | 'legacy';
  sourceRefs: MemorySourceRef[];
  legacyKey?: string;
  legacyGroup?: string;
  deletedAt?: string;
  deletionId?: string;
  restoredDeletionId?: string;
  archived?: boolean;
}
export type MemoryOperation =
  | { type: 'create'; folderId: string; aspectId?: string; content: string; title?: string; keywords?: string[]; writtenAt?: string; eventStatus?: MemoryEventStatus; timeline?: MemoryTimelinePoint[]; attentionEnabled?: boolean; id?: string; pinned?: boolean; sourceRefs?: MemorySourceRef[]; legacyKey?: string; legacyGroup?: string }
  | { type: 'update'; id: string; expectedRevision: number; aspectId?: string; content?: string; title?: string; keywords?: string[]; writtenAt?: string; eventStatus?: MemoryEventStatus; timeline?: MemoryTimelinePoint[]; attentionEnabled?: boolean; folderId?: string; pinned?: boolean; sourceRefs?: MemorySourceRef[] }
  | { type: 'delete'; id: string; expectedRevision: number }
  | { type: 'restore'; id: string; expectedRevision: number };
export interface MemoryChange { before?: MemoryEntry; after: MemoryEntry }
export interface MemoryApplyResult { changes: MemoryChange[]; conflicts: string[]; epoch: string }
export interface MemoryLibrary {
  purgedEntries?: Array<{ id: string; contentHash: string; sourceHashes: string[] }>;
  version: 2;
  schemaVersion?: 3 | 4 | 5;
  epoch: string;
  updatedAt: string;
  folders: MemoryFolder[];
  aspects?: MemoryAspect[];
  entries: MemoryEntry[];
  importedKeys: string[];
  appliedOperationIds: string[];
}
export interface MemoryContextPack {
  libraryEpoch: string;
  aspects?: Array<Pick<MemoryAspect, 'id' | 'title'>>;
  entries: Array<Pick<MemoryEntry, 'id' | 'revision' | 'folderId' | 'content' | 'sourceRefs'> & { aspectId?: string; title?: string; keywords?: string[]; writtenAt?: string; eventStatus?: MemoryEventStatus; timeline?: MemoryTimelinePoint[] }>;
  catalog?: Array<Pick<MemoryEntry, 'id' | 'revision' | 'folderId'> & { aspectId?: string; title: string; keywords: string[] }>;
  estimatedTokens: number;
  omittedIds: string[];
}
export interface MemoryDreamRun {
  undoAvailable?: boolean;
  libraryEpoch?: string;
  id: string;
  status: 'completed' | 'no_evidence' | 'failed' | 'busy' | 'disabled';
  startedAt: string;
  completedAt?: string;
  rangeStart?: string;
  rangeEnd?: string;
  evidenceDates?: string[];
  changes: MemoryChange[];
  conflicts: string[];
  focusInstruction?: string;
  debugExchanges?: import('../services/aiService').AIDebugExchange[];
  processedEvidenceCount?: number;
  batchCount?: number;
  error?: string;
  revertedAt?: string;
}
