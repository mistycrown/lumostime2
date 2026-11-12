/** @file assistantMemoryDisplay.test.ts @input Applied memory changes and canonical folder metadata @output Folder/aspect/event-aware update summaries @updated 2026-11-12 */
import { beforeEach, expect, it } from 'vitest';
import { assistantMemoryLibraryService } from '../services/assistantMemoryLibraryService';
import { buildMemoryChangeSections } from './assistantMemoryDisplay';

beforeEach(() => localStorage.clear());

it('shows folder, aspect, and event identity in applied memory summaries', () => {
  const library = assistantMemoryLibraryService.getLibrary();
  const aspect = assistantMemoryLibraryService.createAspect({ title: '实验复盘' }).aspects!.find(item => item.title === '实验复盘')!;
  const applied = assistantMemoryLibraryService.applyOperations([
    { type: 'create', folderId: 'about-me', title: '工作', content: '用户从事设计工作。' },
    { type: 'create', folderId: 'aspects', aspectId: aspect.id, title: '复盘方式', content: '先记录失败原因。' },
    { type: 'create', folderId: 'events', title: '论文项目', content: '正在推进论文项目。', eventStatus: 'active' },
    { type: 'create', folderId: 'entities', title: '林老师', content: '项目导师。' }
  ], { actor: 'assistant', epoch: library.epoch });

  expect(buildMemoryChangeSections(applied).map(section => section.label)).toEqual([
    '关于我 · 新增记忆',
    '方面 · 实验复盘 · 新增记忆',
    '事件 · 论文项目 · 新增记忆',
    '实体 · 林老师 · 新增记忆'
  ]);
});
