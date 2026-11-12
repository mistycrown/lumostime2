/** @file assistantMemoryOperations.test.ts @input Untrusted model JSON @output Version/restore permission parsing regressions @updated 2026-11-12: Covers folder-name create aliases from model output. */
import { expect, it } from 'vitest';
import { normalizeMemoryOperations } from './assistantMemoryOperations';
it('requires exact target revision for updates and deletes, excluding model restores', () => {
  expect(normalizeMemoryOperations([
    { type: 'update', id: 'a', content: 'no revision' },
    { type: 'delete', id: 'a' },
    { type: 'restore', id: 'a', expectedRevision: 1 },
    { type: 'delete', id: 'a', expectedRevision: 1 },
    { type: 'update', id: 'b', expectedRevision: 2, folderId: 'past' }
  ])).toEqual([{ type: 'delete', id: 'a', expectedRevision: 1 }, { type: 'update', id: 'b', expectedRevision: 2, folderId: 'past' }]);
});
it('does not accept model-selected IDs, protection or fabricated sources for new entries', () => {
  expect(normalizeMemoryOperations([{ type: 'create', id: 'forged', folderId: 'ongoing', content: 'fact', userProtected: true, sourceRefs: [{ id: 'fake' }] }]))
    .toEqual([{ type: 'create', folderId: 'ongoing', content: 'fact' }]);
});
it('accepts only structured file metadata and dated timeline fields', () => {
  expect(normalizeMemoryOperations([{ type: 'create', folderId: 'events', title: '论文', keywords: ['论文', '论文'], content: '正在推进',
    writtenAt: '2026-11-11', eventStatus: 'active', timeline: [{ date: '2026-11-10', description: '开始' }], userProtected: true }]))
    .toEqual([{ type: 'create', folderId: 'events', title: '论文', keywords: ['论文'], content: '正在推进', writtenAt: '2026-11-11',
      eventStatus: 'active', timeline: [{ date: '2026-11-10', description: '开始' }] }]);
});
it('recovers an unambiguous folder name used as the create type', () => {
  expect(normalizeMemoryOperations([{ type: 'about-me', folderId: 'about-me', title: '我是一个设计师',
    keywords: ['设计师'], content: '我是一个设计师', writtenAt: '2026-11-12' }])).toEqual([
    { type: 'create', folderId: 'about-me', title: '我是一个设计师', keywords: ['设计师'], content: '我是一个设计师', writtenAt: '2026-11-12' }
  ]);
  expect(normalizeMemoryOperations([{ type: 'events', folderId: 'about-me', content: '混淆的文件夹' }])).toEqual([]);
});
