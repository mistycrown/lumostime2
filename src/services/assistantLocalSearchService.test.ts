/**
 * @file assistantLocalSearchService.test.ts
 * @updated 2026-11-18: Verifies execution labels survive task lookup and digest serialization for later edits.
 * @updated 2026-11-11: Verifies exact-ID memory follow-up after canonical create/update/delete.
 * @updated 2026-10-26: Verifies reminder settings survive lookup and digest serialization.
 * @input Synthetic local assistant-query requests plus lightweight logs/todos/categories/reviews fixtures
 * @output Regression coverage for foreground local-query matching and digest formatting
 * @pos Test (Assistant Local Query)
 * @description Verifies that foreground assistant local queries can hit shared keyword-search targets and emit stable digests for follow-up unified turns and debug rendering.
 * @updated 2026-07-06: Added basic keyword-search coverage for todo/category hits and query-history digest formatting.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { assistantLocalSearchService } from './assistantLocalSearchService';
import { assistantMemoryService } from './assistantMemoryService';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';

const installLocalStorageMock = () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear()
    }
  });
};

describe('assistantLocalSearchService', () => {
  it.each(['写论文', '2026-11-05'])('finds virtual Plans by keyword %s and exposes their identity', (query) => {
    const result = assistantLocalSearchService.runQuery({ round: 1,
      request: { mode: 'keyword_search', targets: ['logs'], query },
      logs: [{ id: 'plan', categoryId: '__timeline_plan__', activityId: '__timeline_plan__',
        title: '计划', isPlanned: true, linkedTodoId: 'paper', duration: 3600,
        startTime: new Date('2026-11-05T09:00:00').getTime(), endTime: new Date('2026-11-05T10:00:00').getTime() }],
      todos: [{ id: 'paper', categoryId: 'projects', title: '写论文', isCompleted: false }],
      categories: [], todoCategories: [], scopes: [], dailyReviews: [], weeklyReviews: [], monthlyReviews: []
    });
    expect(result.hitCount).toBe(1);
    expect(result.items[0]).toMatchObject({ id: 'plan', metadata: { isPlanned: true, linkedTodoId: 'paper' } });
    expect(result.digest).toContain('[计划]');
    expect(result.digest).toContain('@写论文');
  });

  beforeEach(() => {
    installLocalStorageMock();
  });

  it('queries the latest memory file by keyword or exact ID after create and edit, then hides deletion', () => {
    const epoch = assistantMemoryLibraryService.getLibrary().epoch;
    const created = assistantMemoryService.applyPatch({ libraryEpoch: epoch, operations: [
      { type: 'create', folderId: 'entities', title: '导师', keywords: ['导师'], content: '导师建议先检查实验设计。' }
    ] }).memoryChangeSet!.changes[0].after;
    const query = (text: string) => assistantLocalSearchService.runQuery({ round: 1,
      request: { mode: 'keyword_search', targets: ['memories'], query: text },
      logs: [], categories: [], todos: [], todoCategories: [], scopes: [], dailyReviews: [], weeklyReviews: [], monthlyReviews: []
    });
    expect(query('导师').items[0]).toMatchObject({ id: created.id, metadata: { revision: 1 } });
    assistantMemoryService.applyPatch({ libraryEpoch: epoch, operations: [
      { type: 'update', id: created.id, expectedRevision: 1, content: '导师建议先复核样本量。' }
    ] });
    expect(query(created.id).items[0]?.summary).toContain('复核样本量');
    expect(query(created.id).items[0]?.metadata?.revision).toBe(2);
    assistantMemoryService.applyPatch({ libraryEpoch: epoch, operations: [
      { type: 'delete', id: created.id, expectedRevision: 2 }
    ] });
    expect(query(created.id).items).toHaveLength(0);
  });

  it('returns existing reminder settings so later AI turns can edit calendar sync', () => {
    const reminders = { scheduledDate: { daysBefore: 1, time: '08:30', calendarSync: true } };
    const result = assistantLocalSearchService.runQuery({ round: 1,
      request: { mode: 'keyword_search', targets: ['todos'], query: '提交报告' },
      todos: [{ id: 'report', categoryId: 'work', title: '提交报告', isCompleted: false, scheduledDate: '2099-12-31', reminders }],
      logs: [], categories: [], todoCategories: [{ id: 'work', name: '工作', icon: 'W' }], scopes: [], dailyReviews: [], weeklyReviews: [], monthlyReviews: []
    });
    expect(result.items[0].metadata?.reminders).toEqual(reminders);
    expect(result.digest).toContain(JSON.stringify(reminders));
  });

  it('returns existing execution labels so later edits can preserve unmentioned labels', () => {
    const executionTags = [{ id: 'scene:home', name: '家里', group: 'scene' as const, source: 'preset' as const }];
    const result = assistantLocalSearchService.runQuery({ round: 1,
      request: { mode: 'keyword_search', targets: ['todos'], query: '提交报告' },
      todos: [{ id: 'report', categoryId: 'work', title: '提交报告', isCompleted: false, executionTags }],
      logs: [], categories: [], todoCategories: [{ id: 'work', name: '工作', icon: 'W' }], scopes: [], dailyReviews: [], weeklyReviews: [], monthlyReviews: []
    });
    expect(result.items[0].metadata?.executionTags).toEqual(executionTags);
    expect(result.digest).toContain(JSON.stringify(executionTags));
  });

  it('returns all stored principles without keyword filtering or limit slicing', () => {
    localStorage.setItem('lumostime_principles', JSON.stringify([
      {
        id: 'principle-1',
        title: '拥抱现实',
        frontText: '先看清事实',
        backText: '现实不会因为回避而消失'
      },
      {
        id: 'principle-2',
        title: '五步流程',
        frontText: '目标、问题、诊断、方案、执行',
        backText: '慢慢走完整个闭环'
      }
    ]));

    const result = assistantLocalSearchService.runQuery({
      round: 1,
      request: {
        mode: 'keyword_search',
        targets: ['principles'],
        query: '自我鼓励',
        limit: 1
      },
      logs: [],
      categories: [],
      todos: [],
      todoCategories: [],
      scopes: [],
      dailyReviews: [],
      weeklyReviews: [],
      monthlyReviews: []
    });

    expect(result.hitCount).toBe(2);
    expect(result.items).toHaveLength(2);
    expect(result.items.map((item) => item.itemType)).toEqual(['principle', 'principle']);
    expect(result.digest).toContain('[principle] id=principle-1 | 拥抱现实');
    expect(result.digest).toContain('[principle] id=principle-2 | 五步流程');
  });

  it('returns all stored self-beliefs with description metadata and legacy evidence compatibility', () => {
    localStorage.setItem('lumostime_self_beliefs', JSON.stringify([
      {
        id: 'belief-1',
        title: '我是一个学习能力很强的人',
        descriptions: [{
          id: 'description-1',
          text: '两周学完基础编程并做出第一个工具',
          date: '2026-07-06',
          source: 'manual'
        }]
      },
      {
        id: 'belief-2',
        title: '我是一个勇于尝试的人',
        evidence: [{
          id: 'legacy-evidence-1',
          text: '主动尝试把原则库接入 AI 对话',
          date: '2026-07-06',
          source: 'manual'
        }]
      }
    ]));

    const result = assistantLocalSearchService.runQuery({
      round: 1,
      request: {
        mode: 'keyword_search',
        targets: ['selfBeliefs'],
        query: '用户自我认知',
        limit: 1
      },
      logs: [],
      categories: [],
      todos: [],
      todoCategories: [],
      scopes: [],
      dailyReviews: [],
      weeklyReviews: [],
      monthlyReviews: []
    });

    expect(result.hitCount).toBe(2);
    expect(result.items).toHaveLength(2);
    expect(result.items.map((item) => item.itemType)).toEqual(['selfBelief', 'selfBelief']);
    expect(result.digest).toContain('[selfBelief] id=belief-1 | 我是一个学习能力很强的人');
    expect(result.digest).toContain('两周学完基础编程');
    expect(result.digest).toContain('[selfBelief] id=belief-2 | 我是一个勇于尝试的人');
    expect(result.digest).toContain('主动尝试把原则库接入 AI 对话');
  });

  it('returns bounded keyword-search hits across todo and category targets', () => {
    const result = assistantLocalSearchService.runQuery({
      round: 1,
      request: {
        mode: 'keyword_search',
        targets: ['todos', 'categories'],
        query: '论文',
        limit: 5
      },
      logs: [],
      categories: [{
        id: 'study',
        name: '论文研究',
        icon: '📚',
        color: '#000000',
        activities: []
      }] as any,
      todos: [{
        id: 'todo-1',
        title: '修改论文结构',
        categoryId: 'project',
        isCompleted: false,
        note: '先收敛大纲'
      }] as any,
      todoCategories: [{
        id: 'project',
        name: '项目',
        icon: '🧩'
      }] as any,
      scopes: [],
      dailyReviews: [],
      weeklyReviews: [],
      monthlyReviews: []
    });

    expect(result.hitCount).toBe(2);
    expect(result.items).toHaveLength(2);
    expect(result.items.map((item) => item.itemType)).toEqual(['category', 'todo']);
    expect(result.digest).toContain('query=论文');
    expect(result.digest).toContain('[todo] id=todo-1 | 修改论文结构');
    expect(result.digest).toContain('[category] id=study | 论文研究');
  });



  it('defaults to returning up to 20 items while preserving the full hit count', () => {
    const result = assistantLocalSearchService.runQuery({
      round: 1,
      request: {
        mode: 'keyword_search',
        targets: ['categories'],
        query: '??'
      },
      logs: [],
      categories: Array.from({ length: 25 }, (_, index) => ({
        id: `category-${index + 1}`,
        name: `???? ${index + 1}`,
        icon: '??',
        color: '#000000',
        activities: []
      })) as any,
      todos: [],
      todoCategories: [],
      scopes: [],
      dailyReviews: [],
      weeklyReviews: [],
      monthlyReviews: []
    });

    expect(result.hitCount).toBe(25);
    expect(result.items).toHaveLength(20);
  });

  it('allows larger requested limits up to the safety cap', () => {
    expect(assistantLocalSearchService.clampLimit()).toBe(20);
    expect(assistantLocalSearchService.clampLimit(50)).toBe(50);
    expect(assistantLocalSearchService.clampLimit(1000)).toBe(100);
  });

  it('matches log records through filter-expression tag and scope names even when note text does not contain the keyword', () => {
    const result = assistantLocalSearchService.runQuery({
      round: 1,
      request: {
        mode: 'filter_expression',
        targets: ['logs'],
        query: '#写作 %论文'
      },
      logs: [{
        id: 'log-1',
        title: '',
        categoryId: 'study',
        activityId: 'writing',
        scopeIds: ['paper'],
        note: '今天推进了一段第三章',
        linkedTodoId: undefined,
        startTime: new Date('2026-07-04T02:39:00+08:00').getTime(),
        endTime: new Date('2026-07-04T03:57:00+08:00').getTime()
      }] as any,
      categories: [{
        id: 'study',
        name: '学习',
        icon: '📚',
        color: '#000000',
        activities: [{
          id: 'writing',
          name: '写作',
          icon: '✍️',
          color: '#000000'
        }]
      }] as any,
      todos: [],
      todoCategories: [],
      scopes: [{
        id: 'paper',
        name: '论文',
        icon: '📝',
        color: '#000000'
      }] as any,
      dailyReviews: [],
      weeklyReviews: [],
      monthlyReviews: []
    });

    expect(result.hitCount).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.itemType).toBe('log');
    expect(result.digest).toContain('query=#写作 %论文');
  });

  it('builds skipped duplicate-query results for debug and chat rendering', () => {
    const result = assistantLocalSearchService.buildSkippedResult(2, {
      mode: 'filter_expression',
      targets: ['logs'],
      query: '#写作 %论文'
    }, '这轮查询与上一轮检索式完全相同，已拒绝执行。');

    expect(result.status).toBe('rejected_duplicate');
    expect(result.hitCount).toBe(0);
    expect(result.digest).toContain('status=rejected_duplicate');
    expect(result.digest).toContain('已拒绝执行');
  });

  it('builds a reusable local-query history digest from multiple rounds', () => {
    const digest = assistantLocalSearchService.buildQueryHistoryDigest([{
      round: 1,
      request: {
        mode: 'keyword_search',
        targets: ['todos'],
        query: '论文'
      },
      hitCount: 1,
      items: [{
        itemType: 'todo',
        id: 'todo-1',
        title: '修改论文结构',
        summary: '项目 | todo'
      }],
      digest: 'Round 1 | mode=keyword_search | targets=todos | query=论文 | hitCount=1'
    }]);

    expect(digest).toContain('=== Local Query Context ===');
    expect(digest).toContain('Round 1 | mode=keyword_search | targets=todos | query=论文 | hitCount=1');
  });
});
