/**
 * @file assistantMemory.ts
 * @input Memory library operations and evidence
 * @output Versioned library, retrieval and maintenance contracts
 * @updated 2026-11-10: Unified folder memory contracts.
 */
export interface MemoryFolder { id: string; name: string; builtIn?: boolean; updatedAt: string }
export interface MemorySourceRef { id: string; version: string; occurredAt: string; label?: string }
export interface MemoryEntry {
  id: string;
  folderId: string;
  content: string;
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
  | { type: 'create'; folderId: string; content: string; id?: string; pinned?: boolean; sourceRefs?: MemorySourceRef[]; legacyKey?: string; legacyGroup?: string }
  | { type: 'update'; id: string; expectedRevision: number; content?: string; folderId?: string; pinned?: boolean; sourceRefs?: MemorySourceRef[] }
  | { type: 'delete'; id: string; expectedRevision: number }
  | { type: 'restore'; id: string; expectedRevision: number };
export interface MemoryChange { before?: MemoryEntry; after: MemoryEntry }
export interface MemoryApplyResult { changes: MemoryChange[]; conflicts: string[]; epoch: string }
export interface MemoryLibrary {
  version: 2;
  epoch: string;
  updatedAt: string;
  folders: MemoryFolder[];
  entries: MemoryEntry[];
  importedKeys: string[];
  appliedOperationIds: string[];
}
export interface MemoryContextPack {
  libraryEpoch: string;
  entries: Pick<MemoryEntry, 'id' | 'revision' | 'folderId' | 'content' | 'sourceRefs'>[];
  estimatedTokens: number;
  omittedIds: string[];
}
export interface MemoryDreamRun {
  libraryEpoch?: string;
  id: string;
  status: 'completed' | 'no_evidence' | 'failed' | 'busy' | 'disabled';
  startedAt: string;
  completedAt?: string;
  changes: MemoryChange[];
  conflicts: string[];
  error?: string;
  revertedAt?: string;
}
