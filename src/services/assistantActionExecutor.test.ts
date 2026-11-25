/**
 * @file assistantActionExecutor.test.ts
 * @updated 2026-11-16: Verifies AI self-belief edits retain group membership.
 * @updated 2026-10-26: Verifies reminder snapshots, partial updates, invalid-write isolation and undo.
 * @updated 2026-10-18: Verifies AI principle edits retain group membership.
 * @input Synthetic local data and assistant tool calls
 * @output Coverage for assistant writeback and rollback
 * @pos Service test
 * @updated 2026-10-06: Checks attribute validation, cross-day persistence, quick-punch fallback, and rollback.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  assistantActionExecutor,
  removeStoredPrincipleById,
  removeStoredSelfBeliefById,
  rollbackAppliedChatActions,
  type AssistantActionExecutionContext
} from './assistantActionExecutor';
import type { AICreatePrincipleToolCall, AICreateSelfBeliefToolCall, AIPlannedLogToolCall, AITodoToolCall } from './aiService';
import type { AIBackfillToolCall, AIQuickAddNoteToolCall } from './quickAddService';
import { buildTodoReminderSnapshot } from '../utils/todoReminderUtils';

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

const buildBaseContext = (): AssistantActionExecutionContext => ({
  defaultDateKey: '2026-05-15',
  logs: [],
  todos: [],
  categories: [
    {
      id: 'study',
      name: '学习',
      icon: '📚',
      themeColor: '#888888',
      activities: [
        {
          id: 'writing',
          name: '写作',
          icon: '✍️',
          color: 'bg-stone-100 text-stone-700'
        }
      ]
    }
  ],
  scopes: [],
  todoCategories: [
    {
      id: 'project-general',
      name: '项目',
      icon: '📁'
    }
  ],
  autoApplyAutoLinkRules: false,
  autoLinkRules: []
});

describe('assistantActionExecutor AI log attributes', () => {
  beforeEach(installLocalStorageMock);
  it('writes validated attributes and result snapshots to both cross-day segments', () => {
    const context = buildBaseContext();
    context.categories[0].activities[0].attributes = [
      { id: 'distance', name: '距离', type: 'number', order: 0, createdAt: 1, updatedAt: 1 },
      { id: 'place', name: '地点', type: 'single', order: 1, createdAt: 1, updatedAt: 1,
        options: [{ id: 'park', label: '公园' }] }
    ];
    const result = assistantActionExecutor.applyLogToolCalls(context, [{
      toolName: 'create_log', args: {
        date: '2026-05-15', startTime: '23:00', endTime: '01:00',
        categoryId: 'study', activityId: 'writing', description: '公园走了五公里',
        attributeValues: [
          { attributeId: 'distance', value: 5 }, { attributeId: 'place', optionId: 'park' },
          { attributeId: 'unknown', value: 'ignored' }
        ]
      }
    }]);
    const expected = [{ attributeId: 'distance', value: 5 }, { attributeId: 'place', optionId: 'park' }];
    expect(result.nextLogs).toHaveLength(2);
    expect(result.actions).toHaveLength(2);
    const firstDayLog = result.nextLogs.find((log) => new Date(log.startTime).getDate() === 15)!;
    const secondDayLog = result.nextLogs.find((log) => new Date(log.startTime).getDate() === 16)!;
    expect(firstDayLog.attributeValues).toEqual(expected);
    expect(secondDayLog.attributeValues).toEqual([{ attributeId: 'place', optionId: 'park' }]);
    expect(result.actions[0]).toMatchObject({ snapshot: { attributeValues: expected } });
    expect(result.actions[1]).toMatchObject({ snapshot: { attributeValues: [{ attributeId: 'place', optionId: 'park' }] } });
    result.actions.forEach((action) => expect(action.status).toBe('applied'));
    expect(result.nextLogs[0].attributeValues).not.toBe(result.nextLogs[1].attributeValues);
    const rolledBack = rollbackAppliedChatActions(result.actions, result.nextLogs, result.nextTodos);
    expect(rolledBack.logs).toEqual([]);
  });

  it('omits attributes for the quick-punch fallback without configured definitions', () => {
    const result = assistantActionExecutor.applyLogToolCalls(buildBaseContext(), [{
      toolName: 'create_log', args: {
        date: '2026-05-15', startTime: '09:00', endTime: '10:00', description: '散步',
        categoryId: 'uncategorized', activityId: 'quick_punch',
        attributeValues: [{ attributeId: 'distance', value: 5 }]
      }
    }]);
    expect(result.actions[0].status).toBe('applied');
    expect(result.nextLogs[0].attributeValues).toBeUndefined();
  });
});

describe('assistantActionExecutor applyTodoToolCalls', () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it('creates native/calendar reminder snapshots, updates them and restores them on undo', () => {
    const context = buildBaseContext();
    const reminders = {
      scheduledDate: { daysBefore: 0, time: '09:00', calendarSync: true },
      deadlineDate: { daysBefore: 1, time: '18:00' }
    };
    const created = assistantActionExecutor.applyTodoToolCalls(context, [{ toolName: 'create_todo', args: {
      title: '交报告', categoryId: '__virtual_quick__', kind: 'quick',
      scheduledDate: '2099-12-30', deadlineDate: '2099-12-31', reminders
    } }]);
    expect(created.actions[0]).toMatchObject({ status: 'applied', snapshot: { reminders } });
    expect(buildTodoReminderSnapshot(created.nextTodos)).toHaveLength(2);
    expect(buildTodoReminderSnapshot(created.nextTodos)[1]).toMatchObject({ calendarSync: true });
    const updated = assistantActionExecutor.applyTodoUpdateToolCalls({ ...context, todos: created.nextTodos }, [{
      toolName: 'update_todo', args: { todoId: created.nextTodos[0].id, patch: {
        reminders: { scheduledDate: { daysBefore: 1, time: '08:00' }, deadlineDate: null }
      } }
    }]);
    expect(buildTodoReminderSnapshot(updated.nextTodos)).toHaveLength(1);
    expect(updated.nextTodos[0].reminders).toEqual({ scheduledDate: { daysBefore: 1, time: '08:00', calendarSync: true } });
    expect(rollbackAppliedChatActions(updated.actions, [], updated.nextTodos).todos).toEqual(created.nextTodos);
    expect(rollbackAppliedChatActions(created.actions, [], created.nextTodos).todos).toEqual([]);
  });

  it('rejects an invalid reminder atomically and cleans reminders when dates are removed', () => {
    const context = buildBaseContext();
    context.todos = [{ id: 'report', title: '报告', categoryId: 'project-general', isCompleted: false,
      scheduledDate: '2099-12-30', reminders: { scheduledDate: { daysBefore: 0, time: '09:00' } } }];
    const invalid = assistantActionExecutor.applyTodoUpdateToolCalls(context, [{ toolName: 'update_todo', args: {
      todoId: 'report', patch: { title: '不应保存', scheduledDate: null,
        reminders: { scheduledDate: { daysBefore: 0, time: '09:00' } } }
    } }]);
    expect(invalid.actions[0].status).toBe('failed');
    expect(invalid.nextTodos).toEqual(context.todos);
    const cleared = assistantActionExecutor.applyTodoUpdateToolCalls(context, [{ toolName: 'update_todo', args: {
      todoId: 'report', patch: { scheduledDate: null }
    } }]);
    expect(cleared.nextTodos[0].reminders).toBeUndefined();
    expect(buildTodoReminderSnapshot(cleared.nextTodos)).toEqual([]);
  });

  it('creates nested subtask reminders and reports their calendar preference', () => {
    const reminders = { scheduledDate: { daysBefore: 0, time: '08:00', calendarSync: true } };
    const result = assistantActionExecutor.applyTodoToolCalls(buildBaseContext(), [{ toolName: 'create_todo', args: {
      title: '写作计划', categoryId: 'project-general', linkedActivityId: 'writing',
      subtasks: [{ title: '提交草稿', scheduledDate: '2099-12-31', reminders }]
    } }], '创建计划及子任务，提醒提交草稿');
    expect(result.actions[0]).toMatchObject({ status: 'applied', snapshot: { createdSubtaskReminders: [reminders] } });
    expect(buildTodoReminderSnapshot(result.nextTodos)).toMatchObject([{ title: '提交草稿', calendarSync: true, time: '08:00' }]);
    expect(rollbackAppliedChatActions(result.actions, [], result.nextTodos).todos).toEqual([]);
  });

  it('creates quick todos inside the reserved 小事 bucket without requiring linked activity', () => {
    const toolCalls: AITodoToolCall[] = [
      {
        toolName: 'create_todo',
        args: {
          title: '取快递',
          categoryId: '__virtual_quick__',
          kind: 'quick',
          scheduledDate: '2026-05-15'
        }
      }
    ];

    const result = assistantActionExecutor.applyTodoToolCalls(buildBaseContext(), toolCalls);
    const createdTodo = result.nextTodos[0];
    const action = result.actions[0];

    expect(action.kind).toBe('create_todo');
    expect(action.status).toBe('applied');
    if (action.kind !== 'create_todo' || action.status !== 'applied') {
      throw new Error('Expected quick todo creation to succeed.');
    }

    expect(createdTodo.kind).toBe('quick');
    expect(createdTodo.categoryId).toBe('__virtual_quick__');
    expect(createdTodo.linkedActivityId).toBeUndefined();
    expect(action.snapshot.categoryId).toBe('__virtual_quick__');
    expect(action.snapshot.categoryName).toBe('小事');
  });

  it('keeps future todos in the reserved 未来 bucket while preserving project linkage', () => {
    const toolCalls: AITodoToolCall[] = [
      {
        toolName: 'create_todo',
        args: {
          title: '系统梳理博士申请材料',
          categoryId: '__virtual_future__',
          kind: 'project',
          linkedCategoryId: 'study',
          linkedActivityId: 'writing'
        }
      }
    ];

    const result = assistantActionExecutor.applyTodoToolCalls(buildBaseContext(), toolCalls);
    const createdTodo = result.nextTodos[0];
    const action = result.actions[0];

    expect(action.kind).toBe('create_todo');
    expect(action.status).toBe('applied');
    if (action.kind !== 'create_todo' || action.status !== 'applied') {
      throw new Error('Expected future todo creation to succeed.');
    }

    expect(createdTodo.kind).toBe('project');
    expect(createdTodo.categoryId).toBe('__virtual_future__');
    expect(createdTodo.linkedCategoryId).toBe('study');
    expect(createdTodo.linkedActivityId).toBe('writing');
    expect(action.snapshot.categoryId).toBe('__virtual_future__');
    expect(action.snapshot.categoryName).toBe('未来');
    expect(action.snapshot.linkedCategoryId).toBe('study');
    expect(action.snapshot.linkedActivityId).toBe('writing');
  });

  it('creates nested subtasks together with a parent todo and strips child dates unless explicitly requested', () => {
    const toolCalls: AITodoToolCall[] = [
      {
        toolName: 'create_todo',
        args: {
          title: 'Paper revision sprint',
          categoryId: 'project-general',
          kind: 'project',
          linkedCategoryId: 'study',
          linkedActivityId: 'writing',
          subtasks: [
            {
              title: 'Draft outline',
              scheduledDate: '2026-05-16'
            },
            {
              title: 'Review citations',
              note: 'Check Zotero tags',
              deadlineDate: '2026-05-20'
            }
          ]
        }
      }
    ];

    const result = assistantActionExecutor.applyTodoToolCalls(buildBaseContext(), toolCalls, '帮我拆成两个子任务');
    const parentTodo = result.nextTodos.find((todo) => !todo.parentTodoId);
    const childTodos = result.nextTodos.filter((todo) => todo.parentTodoId);
    const outlineTodo = childTodos.find((todo) => todo.title === 'Draft outline');
    const citationTodo = childTodos.find((todo) => todo.title === 'Review citations');
    const action = result.actions[0];

    expect(action.kind).toBe('create_todo');
    expect(action.status).toBe('applied');
    if (action.kind !== 'create_todo' || action.status !== 'applied' || !parentTodo) {
      throw new Error('Expected nested todo creation to succeed.');
    }

    expect(childTodos).toHaveLength(2);
    expect(childTodos.every((todo) => todo.parentTodoId === parentTodo.id)).toBe(true);
    expect(outlineTodo?.scheduledDate).toBeUndefined();
    expect(citationTodo?.deadlineDate).toBeUndefined();
    expect(citationTodo?.note).toBe('Check Zotero tags');
    expect(action.snapshot.createdSubtaskIds).toHaveLength(2);
  });
});

describe('assistantActionExecutor applyPlannedLogToolCalls', () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it('creates todo-linked timeline Plan logs without requiring activity metadata', () => {
    const context: AssistantActionExecutionContext = {
      ...buildBaseContext(),
      todos: [{
        id: 'todo-paper',
        categoryId: 'project-general',
        title: '写论文初稿',
        isCompleted: false,
        linkedCategoryId: 'study',
        linkedActivityId: 'writing'
      }]
    };
    const toolCalls: AIPlannedLogToolCall[] = [{
      toolName: 'create_planned_log',
      args: {
        todoId: 'todo-paper',
        date: '2026-05-15',
        startTime: '14:00',
        endTime: '15:30',
        note: '先处理引言'
      }
    }];

    const result = assistantActionExecutor.applyPlannedLogToolCalls(context, toolCalls);
    const action = result.actions[0];
    const createdLog = result.nextLogs[0];

    expect(action.kind).toBe('create_planned_log');
    expect(action.status).toBe('applied');
    expect(createdLog).toMatchObject({
      categoryId: '__timeline_plan__',
      activityId: '__timeline_plan__',
      linkedTodoId: 'todo-paper',
      title: '计划 · 写论文初稿',
      isPlanned: true,
      note: '先处理引言'
    });
    expect(new Date(createdLog.startTime).getHours()).toBe(14);
    expect(new Date(createdLog.endTime).getHours()).toBe(15);
    expect(result.nextTodos).toEqual(context.todos);
  });

  it('returns a failed action when the target todo cannot be resolved', () => {
    const toolCalls: AIPlannedLogToolCall[] = [{
      toolName: 'create_planned_log',
      args: {
        todoId: 'missing-todo',
        date: '2026-05-15',
        startTime: '14:00',
        endTime: '15:30'
      }
    }];

    const result = assistantActionExecutor.applyPlannedLogToolCalls(buildBaseContext(), toolCalls);
    const action = result.actions[0];

    expect(action.kind).toBe('create_planned_log');
    expect(action.status).toBe('failed');
    expect(result.nextLogs).toEqual([]);
  });
});

describe('assistantActionExecutor applyLogToolCalls quick-punch fallback', () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it('creates a quick-punch log when no local category or activity matches', () => {
    const toolCalls: AIBackfillToolCall[] = [{
      toolName: 'create_log',
      args: {
        date: '2026-05-15',
        startTime: '14:00',
        endTime: '14:30',
        description: '临时电话沟通',
        categoryId: 'uncategorized',
        activityId: 'quick_punch'
      }
    }];

    const result = assistantActionExecutor.applyLogToolCalls(buildBaseContext(), toolCalls);
    const action = result.actions[0];

    expect(action.kind).toBe('create_log');
    expect(action.status).toBe('applied');
    expect(result.nextLogs[0]).toMatchObject({
      categoryId: 'uncategorized',
      activityId: 'quick_punch',
      title: '快速打点',
      note: '临时电话沟通'
    });
    expect(action.snapshot).toMatchObject({
      categoryName: '未分类',
      activityName: '快速打点'
    });
  });
});

describe('assistantActionExecutor applyAppendLogNotesToolCalls', () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it('appends exact fragments and preserves the existing note', () => {
    const now = Date.now();
    const context: AssistantActionExecutionContext = {
      ...buildBaseContext(),
      logs: [{
        id: 'log-1',
        categoryId: 'study',
        activityId: 'writing',
        title: 'Writing',
        startTime: now - 60_000,
        endTime: now,
        duration: 60,
        note: 'existing note'
      }]
    };
    const toolCalls: AIQuickAddNoteToolCall[] = [{
      toolName: 'append_log_notes',
      args: {
        items: [
          { logId: 'missing-log', text: 'first fragment' },
          { text: 'second fragment' }
        ]
      }
    }];

    const result = assistantActionExecutor.applyAppendLogNotesToolCalls(
      context,
      toolCalls,
      'first fragment and second fragment'
    );

    expect(result.actions[0]).toMatchObject({ kind: 'edit_log', status: 'applied' });
    expect(result.nextLogs[0]?.note).toBe('existing note\nfirst fragment\nsecond fragment');
  });

  it('does not write model text that is not a source fragment', () => {
    const context: AssistantActionExecutionContext = {
      ...buildBaseContext(),
      logs: [{
        id: 'log-1',
        categoryId: 'study',
        activityId: 'writing',
        title: 'Writing',
        startTime: Date.now() - 60_000,
        endTime: Date.now(),
        duration: 60,
        note: 'existing note'
      }]
    };
    const result = assistantActionExecutor.applyAppendLogNotesToolCalls(context, [{
      toolName: 'append_log_notes',
      args: { items: [{ logId: 'log-1', text: 'rewritten fragment' }] }
    }], 'original fragment');

    expect(result.actions[0]?.status).toBe('failed');
    expect(result.nextLogs[0]?.note).toBe('existing note');
  });
});

describe('assistantActionExecutor applyTodoAndPlannedLogToolCalls', () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it('creates a todo then resolves its one-turn client reference when creating a Plan block', () => {
    const result = assistantActionExecutor.applyTodoAndPlannedLogToolCalls(buildBaseContext(), [
      {
        toolName: 'create_todo',
        args: {
          title: 'Hospital visit',
          categoryId: 'project-general',
          kind: 'project',
          linkedCategoryId: 'study',
          linkedActivityId: 'writing',
          clientRef: 'hospital-visit'
        }
      },
      {
        toolName: 'create_planned_log',
        args: {
          todoRef: 'hospital-visit',
          date: '2026-10-10',
          startTime: '07:30',
          endTime: '09:30'
        }
      }
    ]);

    expect(result.actions.map((action) => [action.kind, action.status])).toEqual([
      ['create_todo', 'applied'],
      ['create_planned_log', 'applied']
    ]);
    expect(result.nextTodos).toHaveLength(1);
    expect(result.nextLogs).toHaveLength(1);
    expect(result.nextLogs[0]).toMatchObject({
      linkedTodoId: result.nextTodos[0].id,
      isPlanned: true,
      categoryId: '__timeline_plan__'
    });
    expect(new Date(result.nextLogs[0].startTime).getHours()).toBe(7);
    expect(new Date(result.nextLogs[0].endTime).getHours()).toBe(9);
  });
});

describe('assistantActionExecutor principle-library tool calls', () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it('creates principles in localStorage and supports undo removal', () => {
    const toolCalls: AICreatePrincipleToolCall[] = [{
      toolName: 'create_principle',
      args: {
        title: '先降低行动颗粒度',
        frontText: '卡住时先做一个小到不会害怕的动作。',
        backText: '适用于启动困难。'
      }
    }];

    const actions = assistantActionExecutor.applyPrincipleToolCalls(toolCalls);
    const action = actions[0];
    const stored = JSON.parse(localStorage.getItem('lumostime_principles') || '[]');

    expect(action.kind).toBe('create_principle');
    expect(action.status).toBe('applied');
    expect(stored).toHaveLength(1);
    expect(stored[0].title).toBe('先降低行动颗粒度');

    if (action.kind !== 'create_principle' || !action.snapshot.principleId) {
      throw new Error('Expected principle action snapshot.');
    }

    expect(removeStoredPrincipleById(action.snapshot.principleId)).toBe(true);
    expect(JSON.parse(localStorage.getItem('lumostime_principles') || '[]')).toHaveLength(0);
  });

  it('updates existing principles by id and supports snapshot restore', () => {
    localStorage.setItem('lumostime_principles', JSON.stringify([{
      id: 'principle-1',
      title: '启动要轻',
      frontText: '卡住时先开始。',
      backText: '旧解释',
      groupId: 'work'
    }]));

    const toolCalls: AICreatePrincipleToolCall[] = [{
      toolName: 'create_principle',
      args: {
        id: 'principle-1',
        descriptions: [{
          text: '今天发现写一个最小步骤能缓解拖延。',
          date: '2026-07-06'
        }]
      }
    }];

    const actions = assistantActionExecutor.applyPrincipleToolCalls(toolCalls);
    const action = actions[0];
    const stored = JSON.parse(localStorage.getItem('lumostime_principles') || '[]');

    expect(action.kind).toBe('create_principle');
    expect(action.status).toBe('applied');
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe('principle-1');
    expect(stored[0].groupId).toBe('work');
    expect(stored[0].descriptions[0]).toMatchObject({
      text: '今天发现写一个最小步骤能缓解拖延。',
      source: 'ai'
    });

    if (action.kind !== 'create_principle' || !action.snapshot.previousPrinciple) {
      throw new Error('Expected principle update snapshot.');
    }

    expect(action.snapshot.previousPrinciple.backText).toBe('旧解释');
    expect(action.snapshot.previousPrinciple.groupId).toBe('work');
    expect(action.snapshot.nextPrinciple?.descriptions).toHaveLength(1);
  });

  it('creates self-beliefs in localStorage with AI descriptions and supports undo removal', () => {
    const toolCalls: AICreateSelfBeliefToolCall[] = [{
      toolName: 'create_self_belief',
      args: {
        title: '我是一个学习能力很强的人',
        descriptions: [{
          text: '两周学完基础编程并做出第一个工具。',
          date: '2026-07-06'
        }]
      }
    }];

    const actions = assistantActionExecutor.applySelfBeliefToolCalls(toolCalls);
    const action = actions[0];
    const stored = JSON.parse(localStorage.getItem('lumostime_self_beliefs') || '[]');

    expect(action.kind).toBe('create_self_belief');
    expect(action.status).toBe('applied');
    expect(stored).toHaveLength(1);
    expect(stored[0].title).toBe('我是一个学习能力很强的人');
    expect(stored[0].descriptions[0]).toMatchObject({
      text: '两周学完基础编程并做出第一个工具。',
      date: '2026-07-06',
      source: 'ai'
    });

    if (action.kind !== 'create_self_belief' || !action.snapshot.selfBeliefId) {
      throw new Error('Expected self-belief action snapshot.');
    }

    expect(removeStoredSelfBeliefById(action.snapshot.selfBeliefId)).toBe(true);
    expect(JSON.parse(localStorage.getItem('lumostime_self_beliefs') || '[]')).toHaveLength(0);
  });

  it('updates existing self-beliefs by id while preserving previous snapshot', () => {
    localStorage.setItem('lumostime_self_beliefs', JSON.stringify([{
      id: 'belief-1',
      title: '我是一个学习能力很强的人',
      groupId: 'identity',
      descriptions: [{
        id: 'description-old',
        text: '以前两周学完基础编程。',
        date: '2026-07-01',
        source: 'manual',
        createdAt: '2026-07-01T00:00:00.000Z',
        updatedAt: '2026-07-01T00:00:00.000Z'
      }],
      createdAt: '2026-07-01T00:00:00.000Z',
      updatedAt: '2026-07-01T00:00:00.000Z'
    }]));

    const toolCalls: AICreateSelfBeliefToolCall[] = [{
      toolName: 'create_self_belief',
      args: {
        id: 'belief-1',
        descriptions: [{
          text: '今天又把原则库接入了 AI 写入流程。',
          date: '2026-07-06'
        }]
      }
    }];

    const actions = assistantActionExecutor.applySelfBeliefToolCalls(toolCalls);
    const action = actions[0];
    const stored = JSON.parse(localStorage.getItem('lumostime_self_beliefs') || '[]');

    expect(action.kind).toBe('create_self_belief');
    expect(action.status).toBe('applied');
    expect(stored).toHaveLength(1);
    expect(stored[0].descriptions).toHaveLength(2);
    expect(stored[0].descriptions[1]).toMatchObject({
      text: '今天又把原则库接入了 AI 写入流程。',
      source: 'ai'
    });
    expect(stored[0].groupId).toBe('identity');

    if (action.kind !== 'create_self_belief' || !action.snapshot.previousSelfBelief) {
      throw new Error('Expected self-belief update snapshot.');
    }

    expect(action.snapshot.previousSelfBelief.descriptions).toHaveLength(1);
    expect(action.snapshot.nextSelfBelief?.descriptions).toHaveLength(2);
    expect(action.snapshot.nextSelfBelief?.groupId).toBe('identity');
  });
});

describe('assistantActionExecutor retry rollback', () => {
  beforeEach(() => {
    installLocalStorageMock();
  });

  it('reverses all applied foreground tool effects before a reply is retried', () => {
    const context = buildBaseContext();
    const todoAndPlanResult = assistantActionExecutor.applyTodoAndPlannedLogToolCalls(context, [
      {
        toolName: 'create_todo',
        args: {
          clientRef: 'draft-plan',
          title: 'Write the outline',
          categoryId: 'project-general',
          linkedCategoryId: 'study',
          linkedActivityId: 'writing'
        }
      },
      {
        toolName: 'create_planned_log',
        args: {
          todoRef: 'draft-plan',
          date: '2026-05-15',
          startTime: '09:00',
          endTime: '10:00'
        }
      }
    ], 'Create an outline plan.');
    const principleAction = assistantActionExecutor.applyPrincipleToolCalls([{
      toolName: 'create_principle',
      args: {
        title: 'Start small',
        frontText: 'Begin with one concrete step.'
      }
    }])[0];
    const selfBeliefAction = assistantActionExecutor.applySelfBeliefToolCalls([{
      toolName: 'create_self_belief',
      args: {
        title: 'I can finish difficult work',
        descriptions: []
      }
    }])[0];

    if (!principleAction || !selfBeliefAction) {
      throw new Error('Expected library tool actions to be applied.');
    }

    const actions = [...todoAndPlanResult.actions, principleAction, selfBeliefAction];
    const rollbackResult = rollbackAppliedChatActions(
      actions,
      todoAndPlanResult.nextLogs,
      todoAndPlanResult.nextTodos
    );

    expect(rollbackResult.logs).toEqual([]);
    expect(rollbackResult.todos).toEqual([]);
    expect(rollbackResult.undoneActionIds).toEqual(actions.map((action) => action.actionId));
    expect(JSON.parse(localStorage.getItem('lumostime_principles') || '[]')).toEqual([]);
    expect(JSON.parse(localStorage.getItem('lumostime_self_beliefs') || '[]')).toEqual([]);
  });
});
