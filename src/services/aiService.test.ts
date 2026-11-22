/**
 * @file aiService.test.ts
 * @updated 2026-11-22: Covers nested structured JSON and literal control characters in model content.
 * @updated 2026-11-18: Verifies execution labels survive all foreground task tools and quick-add parsing.
 * @updated 2026-11-12: Covers OpenAI-compatible content-part arrays returned by native AI providers.
 * @updated 2026-11-12: Recovers folder-name create operations and reports malformed memory writes.
 * @updated 2026-10-26: Covers todo/calendar reminder parsing in ordinary chat and quick-add.
 * @updated 2026-10-09: Verifies node tool parsing and verbatim quick-note node references.
 * @input Mock AI transport responses and assistant request contracts
 * @output Coverage for general and quick-add AI request normalization
 * @pos Service test
 * @updated 2026-10-06: Covers custom attribute preservation through both create_log parsers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aiService, normalizeNativeFetchError } from './aiService';
import { quickAddService } from './quickAddService';

type LocalStorageMock = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
};

const createLocalStorageMock = (): LocalStorageMock => {
  const store = new Map<string, string>();

  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
};

const createJsonTextResponse = (payload: unknown) => {
  const text = JSON.stringify(payload);
  return {
    ok: true,
    status: 200,
    text: async () => text,
    json: async () => JSON.parse(text)
  };
};

describe('aiService unified turn normalization', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createLocalStorageMock(),
      configurable: true
    });
    localStorage.setItem('lumostime_ai_config', JSON.stringify({
      provider: 'openai',
      apiKey: 'test-key',
      baseUrl: 'https://example.test/v1',
      modelName: 'test-model'
    }));
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'fetch', {
      value: originalFetch,
      configurable: true
    });
    vi.restoreAllMocks();
  });

  it('preserves execution-label create, child, replacement and clear operations from a model response', async () => {
    const tag = { id: 'scene:home', name: '家里', group: 'scene', source: 'preset' };
    const calls = [
      { toolName: 'create_todo', args: { title: '整理报告', kind: 'quick', categoryId: '__virtual_quick__', executionTags: [tag],
        subtasks: [{ title: '检查错字', executionTags: [tag] }] } },
      { toolName: 'create_subtask', args: { parentTodoId: 'parent', title: '检查格式', executionTags: [tag] } },
      { toolName: 'update_todo', args: { todoId: 'todo', patch: { executionTags: [tag] } } },
      { toolName: 'update_todo', args: { todoId: 'todo', patch: { executionTags: [] } } },
      { toolName: 'update_todo', args: { todoId: 'todo', patch: { executionTags: null } } },
      { toolName: 'update_todo', args: { todoId: 'todo', patch: { note: '保留标签' } } }
    ];
    Object.defineProperty(globalThis, 'fetch', { configurable: true, value: vi.fn().mockResolvedValue(createJsonTextResponse({
      choices: [{ message: { content: JSON.stringify({ outcome: 'reply', assistantReply: '已处理', memoryAction: 'no_update', toolCalls: calls }) } }]
    })) });
    const { output } = await aiService.requestAssistantUnifiedTurnWithDebug({ mode: 'foreground', systemPrompt: 'system', userPrompt: 'user' });
    expect(output.toolCalls).toEqual(calls.map((call, index) => index === 4
      ? { ...call, args: { todoId: 'todo', patch: { executionTags: [] } } } : call));
  });

  it('preserves execution labels requested through quick-add', async () => {
    const tag = { id: 'scene:home', name: '家里', group: 'scene', source: 'preset' };
    Object.defineProperty(globalThis, 'fetch', { configurable: true, value: vi.fn().mockResolvedValue(createJsonTextResponse({
      choices: [{ message: { content: JSON.stringify({ toolCalls: [{ toolName: 'create_todo', args: {
        title: '整理报告', categoryId: 'work', linkedActivityId: 'writing', executionTags: [tag]
      } }] }) } }]
    })) });
    const { toolCall } = await quickAddService.requestQuickAddTodoWithDebug('整理报告，执行标签家里');
    expect(toolCall?.args.executionTags).toEqual([tag]);
  });

  it('normalizes a folder-name memory create and reports any discarded operation', async () => {
    Object.defineProperty(globalThis, 'fetch', { value: vi.fn().mockResolvedValue(createJsonTextResponse({
      choices: [{ message: { content: JSON.stringify({ mode: 'foreground', outcome: 'reply', assistantReply: '记下了。',
        memoryAction: 'update_memory', memoryPatch: { operations: [
          { type: 'about-me', folderId: 'about-me', title: '我是一个设计师', keywords: ['设计师'], content: '我是一个设计师', writtenAt: '2026-11-12' },
          { type: 'unknown', folderId: 'events', content: '格式错误' }
        ] } }) } }]
    })), configurable: true });
    const result = await aiService.requestAssistantUnifiedTurnWithDebug({ mode: 'foreground', systemPrompt: 'system', userPrompt: 'user' });
    expect(result.output.memoryAction).toBe('update_memory');
    expect(result.output.memoryPatch?.operations).toEqual([
      { type: 'create', folderId: 'about-me', title: '我是一个设计师', keywords: ['设计师'], content: '我是一个设计师', writtenAt: '2026-11-12' }
    ]);
    expect(result.output.memoryPatch?.rejectedOperationCount).toBe(1);
  });

  it('accepts structured content parts from OpenAI-compatible providers', async () => {
    const payload = {
      outcome: 'reply',
      assistantReply: '已处理。',
      memoryAction: 'no_update'
    };
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{ message: { content: [{ type: 'text', text: JSON.stringify(payload) }] } }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output).toMatchObject(payload);
  });

  it('parses nested JSON strings and literal newlines returned by compatible providers', async () => {
    const payload = {
      outcome: 'reply',
      assistantReply: '第一行\n第二行',
      memoryAction: 'no_update'
    };
    const contentWithLiteralNewline = `{"outcome":"reply","assistantReply":"第一行
第二行","memoryAction":"no_update"}`;
    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({
      choices: [{ message: { content: JSON.stringify(JSON.stringify(payload)) } }]
    }));
    Object.defineProperty(globalThis, 'fetch', { value: fetchSpy, configurable: true });

    const nestedResult = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground', systemPrompt: 'system', userPrompt: 'user'
    });
    expect(nestedResult.output).toMatchObject(payload);

    fetchSpy.mockResolvedValueOnce(createJsonTextResponse({
      choices: [{ message: { content: contentWithLiteralNewline } }]
    }));
    const repairedResult = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground', systemPrompt: 'system', userPrompt: 'user'
    });
    expect(repairedResult.output.assistantReply).toBe('第一行\n第二行');
  });

  it.each(['chat', 'quick'] as const)('preserves todo reminder settings through the %s parser', async (mode) => {
    const reminders = { scheduledDate: { daysBefore: 1, time: '08:30', calendarSync: true } };
    const toolCalls = [
      { toolName: 'create_todo', args: { title: '交报告', categoryId: 'work', linkedActivityId: 'writing',
        scheduledDate: '2099-12-31', reminders } },
      { toolName: 'update_todo', args: { todoId: 'todo', patch: { reminders: { deadlineDate: null,
        scheduledDate: { daysBefore: 0, time: '09:00', calendarSync: false } } } } },
      { toolName: 'update_todo', args: { todoId: 'todo', patch: { reminders: null } } }
    ];
    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({ choices: [{ message: { content: JSON.stringify({
      outcome: 'reply', memoryAction: 'no_update', toolCalls
    }) } }] }));
    Object.defineProperty(globalThis, 'fetch', { value: fetchSpy, configurable: true });
    if (mode === 'quick') {
      const result = await quickAddService.requestQuickAddTodoWithDebug('交报告，提前一天八点半提醒并同步日历');
      expect(result.toolCall?.args.reminders).toEqual(reminders);
      expect(JSON.parse(fetchSpy.mock.calls[0][1].body).messages[0].content).toContain('待办提醒权限');
    } else {
      const result = await aiService.requestAssistantUnifiedTurnWithDebug({ mode: 'foreground', systemPrompt: 'system', userPrompt: 'user' });
      expect(result.output.toolCalls).toMatchObject(toolCalls);
    }
  });

  it.each(['chat', 'quick'] as const)('preserves valid attribute shapes through the %s backfill parser', async (mode) => {
    const attributeValues = [
      { attributeId: 'distance', value: 5 },
      { attributeId: 'place', optionId: 'park' },
      { attributeId: 'equipment', optionIds: ['watch', 'phone'] },
      { attributeId: 'route', value: '湖边' }
    ];
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{ message: { content: JSON.stringify({
          outcome: 'reply', assistantReply: '已添加', memoryAction: 'no_update',
          toolCalls: [{ toolName: 'create_log', args: {
            date: '2026-10-06', startTime: '07:00', endTime: '08:00',
            description: '公园跑步五公里', categoryId: 'sport', activityId: 'running',
            attributeValues: [...attributeValues, null, { attributeId: 'bad', value: true }]
          } }]
        }) } }]
      })), configurable: true
    });
    const toolCall = mode === 'chat'
      ? (await aiService.requestAssistantUnifiedTurnWithDebug({
        mode: 'foreground', systemPrompt: 'system', userPrompt: 'user'
      })).output.toolCalls?.[0]
      : (await quickAddService.requestQuickAddBackfillWithDebug('公园跑步五公里')).toolCall;
    expect(toolCall).toMatchObject({ toolName: 'create_log', args: { attributeValues } });
  });

  it('normalizes valid node tools and drops malformed requests', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({ choices: [{ message: { content: JSON.stringify({
        outcome: 'reply', assistantReply: '已记录', memoryAction: 'no_update', toolCalls: [
          { toolName: 'upsert_node', args: { nodeId: ' wang ', description: ' 怕鸟 ' } },
          { toolName: 'upsert_node', args: { name: ' 小李 ', description: '喜欢猫', mode: 'replace' } },
          { toolName: 'upsert_node', args: { name: '小李', description: ' ' } },
          { toolName: 'upsert_node', args: { description: '怕鸟' } },
          { toolName: 'upsert_node', args: { name: '小李', description: '怕鸟', mode: 'delete' } }
        ]
      }) } }] })), configurable: true
    });
    const result = await aiService.requestAssistantUnifiedTurnWithDebug({ mode: 'foreground', systemPrompt: 'system', userPrompt: 'user' });
    expect(result.output.toolCalls).toEqual([
      { toolName: 'upsert_node', args: { nodeId: 'wang', description: '怕鸟', mode: 'append' } },
      { toolName: 'upsert_node', args: { name: '小李', description: '喜欢猫', mode: 'replace' } }
    ]);
  });

  it('passes node dictionaries into quick notes and preserves exact fragments with node ids', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({ choices: [{ message: { content: JSON.stringify({
      toolCalls: [{ toolName: 'append_log_notes', args: { items: [{ logId: 'log', text: ' 小王怕鸟 ', nodeIds: [' wang ', 'wang', null, 7] }] } }]
    }) } }] }));
    Object.defineProperty(globalThis, 'fetch', { value: fetchSpy, configurable: true });
    const result = await quickAddService.requestQuickAddNoteWithDebug(' 小王怕鸟 ', {}, { nodes: [
      { id: 'wang', name: '王小明', aliases: ['小王'], description: '喜欢咖啡' }
    ] });
    expect(result.toolCall?.args.items).toEqual([{ logId: 'log', text: ' 小王怕鸟 ', nodeIds: ['wang'] }]);
    const request = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(request.messages[0].content).toContain('王小明');
    expect(request.messages[0].content).toContain('nodeIds');
  });

  it('preserves native HTTP error text through the Fetch-compatible adapter', async () => {
    const response = normalizeNativeFetchError({
      status: 401,
      error: JSON.stringify({
        error: {
          message: 'Invalid API key'
        }
      })
    });

    expect(response.ok).toBe(false);
    expect(response.status).toBe(401);
    expect(await response.text()).toContain('Invalid API key');
    await expect(response.json()).resolves.toEqual({
      error: {
        message: 'Invalid API key'
      }
    });
  });

  it('drops create_todo tool calls that omit linkedActivityId', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [{
                toolName: 'create_todo',
                args: {
                  title: 'Read paper',
                  categoryId: 'todo-general'
                }
              }]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.debug.transport).toBe('web-fetch');
    expect(result.output.toolCalls).toBeUndefined();
  });

  it('passes the full dictionary to quick-add-backfill and preserves selected ids', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({
      choices: [{
        message: {
          content: JSON.stringify({
            toolCalls: [{
              toolName: 'create_log',
              args: {
                date: '2026-05-15',
                startTime: '09:00',
                endTime: '09:30',
                description: '和客户沟通需求',
                categoryId: 'category-work',
                activityId: 'activity-communication',
                scopeIds: ['scope-work']
              }
            }]
          })
        }
      }]
    }));
    Object.defineProperty(globalThis, 'fetch', {
      value: fetchSpy,
      configurable: true
    });

    const result = await quickAddService.requestQuickAddBackfillWithDebug('和客户沟通需求', {}, {
      activityCategories: [{
        id: 'category-work',
        name: '工作',
        activities: [{ id: 'activity-communication', name: '沟通' }]
      }],
      scopes: [{ id: 'scope-work', name: '工作' }],
      todoCategories: [{ id: 'todo-work', name: '工作事项' }]
    }, {
      currentDateTime: '2026-09-21 15:42',
      todayTimelineSummary: '09:00-10:00 Work / Reading\n14:00-15:30 Work / Meeting'
    });
    const requestInit = fetchSpy.mock.calls[0]?.[1] as { body?: string } | undefined;
    const requestBody = requestInit?.body ? JSON.parse(requestInit.body) : {};

    expect(result.toolCall).toEqual({
      toolName: 'create_log',
      args: {
        date: '2026-05-15',
        startTime: '09:00',
        endTime: '09:30',
        description: '和客户沟通需求',
        categoryId: 'category-work',
        activityId: 'activity-communication',
        scopeIds: ['scope-work']
      }
    });
    expect(requestBody.messages).toHaveLength(2);
    expect(requestBody.messages[1]).toMatchObject({ role: 'user', content: '和客户沟通需求' });
    expect(requestBody.response_format).toEqual({ type: 'json_object' });
    expect(requestBody.messages[0].content).toContain('Create exactly one already-happened timeline log');
    expect(requestBody.messages[0].content).toContain('activity-communication');
    expect(requestBody.messages[0].content).toContain('2026-09-21 15:42');
    expect(requestBody.messages[0].content).toContain('14:00-15:30 Work / Meeting');
  });

  it('uses dictionary ids for quick-add-todo instead of forcing the 小事 bucket', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({
      choices: [{
        message: {
          content: JSON.stringify({
            toolCalls: [{
              toolName: 'create_todo',
              args: {
                title: '整理会议纪要',
                categoryId: 'todo-work',
                linkedCategoryId: 'category-work',
                linkedActivityId: 'activity-writing',
                defaultScopeIds: ['scope-career']
              }
            }]
          })
        }
      }]
    }));
    Object.defineProperty(globalThis, 'fetch', {
      value: fetchSpy,
      configurable: true
    });

    const result = await quickAddService.requestQuickAddTodoWithDebug('整理会议纪要', {}, {
      activityCategories: [{
        id: 'category-work',
        name: '工作',
        activities: [{ id: 'activity-writing', name: '文档整理' }]
      }],
      scopes: [{ id: 'scope-career', name: '职业发展' }],
      todoCategories: [{ id: 'todo-work', name: '工作事项' }]
    });
    const requestInit = fetchSpy.mock.calls[0]?.[1] as { body?: string } | undefined;
    const requestBody = requestInit?.body ? JSON.parse(requestInit.body) : {};

    expect(result.toolCall).toMatchObject({
      toolName: 'create_todo',
      args: {
        title: '整理会议纪要',
        kind: 'project',
        categoryId: 'todo-work',
        linkedCategoryId: 'category-work',
        linkedActivityId: 'activity-writing',
        defaultScopeIds: ['scope-career']
      }
    });
    expect(requestBody.messages[0].content).toContain('todo-work');
    expect(requestBody.messages[0].content).not.toContain('categoryId 固定为 quick');
  });

  it('resolves relative quick-add todo dates against the supplied local date', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({
      choices: [{
        message: {
          content: JSON.stringify({
            toolCalls: [{
              toolName: 'create_todo',
              args: {
                title: '去看老师',
                categoryId: 'todo-study',
                linkedCategoryId: 'study',
                linkedActivityId: 'teacher'
              }
            }]
          })
        }
      }]
    }));
    Object.defineProperty(globalThis, 'fetch', {
      value: fetchSpy,
      configurable: true
    });

    const result = await quickAddService.requestQuickAddTodoWithDebug(
      '明天去看老师',
      {},
      {},
      {
        currentDateTime: '2026-09-23T10:00:00+08:00',
        currentDateKey: '2026-09-23'
      }
    );
    const requestInit = fetchSpy.mock.calls[0]?.[1] as { body?: string } | undefined;
    const requestBody = requestInit?.body ? JSON.parse(requestInit.body) : {};

    expect(result.toolCall?.args.scheduledDate).toBe('2026-09-24');
    expect(result.toolCall?.args.deadlineDate).toBeUndefined();
    expect(requestBody.messages[0].content).toContain('Current local date key: 2026-09-23');
  });

  it('normalizes quick-add-note fragments without rewriting their text', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              toolCalls: [{
                toolName: 'append_log_notes',
                args: {
                  items: [
                    { logId: 'log-1', text: '完成实验记录' },
                    { logId: 'log-2', text: '发现一个异常' }
                  ]
                }
              }]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await quickAddService.requestQuickAddNoteWithDebug(
      '完成实验记录，发现一个异常',
      {},
      { logs: [{ id: 'log-1', date: '2026-09-21', timeRange: '10:00-11:00', activityName: '实验' }] },
      { currentDateTime: '2026-09-21 11:05' }
    );

    expect(result.toolCall).toEqual({
      toolName: 'append_log_notes',
      args: {
        items: [
          { logId: 'log-1', text: '完成实验记录' },
          { logId: 'log-2', text: '发现一个异常' }
        ]
      }
    });
  });

  it('keeps quick create_todo tool calls for the reserved 小事 bucket without linkedActivityId', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [{
                toolName: 'create_todo',
                args: {
                  title: '取快递',
                  categoryId: '__virtual_quick__',
                  kind: 'quick',
                  scheduledDate: '2026-05-15'
                }
              }]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.toolCalls).toEqual([{
      toolName: 'create_todo',
      args: {
        title: '取快递',
        categoryId: '__virtual_quick__',
        kind: 'quick',
        scheduledDate: '2026-05-15'
      }
    }]);
  });

  it('keeps reserved 未来 create_todo tool calls when linkedActivityId is present', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [{
                toolName: 'create_todo',
                args: {
                  title: '系统梳理博士申请材料',
                  categoryId: '__virtual_future__',
                  kind: 'project',
                  linkedCategoryId: 'study',
                  linkedActivityId: 'writing'
                }
              }]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.toolCalls).toEqual([{
      toolName: 'create_todo',
      args: {
        title: '系统梳理博士申请材料',
        categoryId: '__virtual_future__',
        kind: 'project',
        linkedCategoryId: 'study',
        linkedActivityId: 'writing'
      }
    }]);
  });

  it('keeps create_planned_log tool calls and normalizes linkedTodoId aliases', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [{
                toolName: 'create_planned_log',
                args: {
                  linkedTodoId: 'todo-paper',
                  date: '2026-05-15',
                  startTime: '14:00',
                  endTime: '15:30',
                  note: '先处理引言'
                }
              }]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.toolCalls).toEqual([{
      toolName: 'create_planned_log',
      args: {
        todoId: 'todo-paper',
        date: '2026-05-15',
        startTime: '14:00',
        endTime: '15:30',
        note: '先处理引言'
      }
    }]);
  });

  it('keeps matching clientRef and todoRef values for a same-turn todo and Plan block', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [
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
              ]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.toolCalls).toEqual([
      {
        toolName: 'create_todo',
        args: expect.objectContaining({ clientRef: 'hospital-visit' })
      },
      {
        toolName: 'create_planned_log',
        args: expect.objectContaining({ todoRef: 'hospital-visit' })
      }
    ]);
  });

  it('keeps nested create_todo subtasks inside the same normalized tool call', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [{
                toolName: 'create_todo',
                args: {
                  title: 'Finish paper revision',
                  categoryId: 'project-general',
                  kind: 'project',
                  linkedCategoryId: 'study',
                  linkedActivityId: 'writing',
                  subtasks: [
                    {
                      title: 'Draft outline',
                      note: 'Focus on intro',
                      scheduledDate: '2026-05-19'
                    },
                    {
                      title: '   '
                    }
                  ]
                }
              }]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.toolCalls).toEqual([{
      toolName: 'create_todo',
      args: {
        title: 'Finish paper revision',
        categoryId: 'project-general',
        kind: 'project',
        linkedCategoryId: 'study',
        linkedActivityId: 'writing',
        subtasks: [{
          title: 'Draft outline',
          note: 'Focus on intro',
          scheduledDate: '2026-05-19'
        }]
      }
    }]);
  });

  it('keeps principle-library create tool calls after normalization', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [{
                toolName: 'create_principle',
                args: {
                  title: '先降低行动颗粒度',
                  frontText: '卡住时先做一个小到不会害怕的动作。',
                  backText: '适用于拖延、压力过载和启动困难。'
                }
              }]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.toolCalls).toEqual([{
      toolName: 'create_principle',
      args: {
        title: '先降低行动颗粒度',
        frontText: '卡住时先做一个小到不会害怕的动作。',
        backText: '适用于拖延、压力过载和启动困难。'
      }
    }]);
  });

  it('keeps self-belief create tool calls and strips blank descriptions', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [{
                toolName: 'create_self_belief',
                args: {
                  title: '我是一个学习能力很强的人',
                  descriptions: [
                    {
                      text: '两周学完基础编程并做出第一个工具。',
                      date: '2026-07-06'
                    },
                    {
                      text: '   '
                    }
                  ]
                }
              }]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.toolCalls).toEqual([{
      toolName: 'create_self_belief',
      args: {
        title: '我是一个学习能力很强的人',
        descriptions: [{
          text: '两周学完基础编程并做出第一个工具。',
          date: '2026-07-06'
        }]
      }
    }]);
  });

  it('keeps principle and self-belief update tool calls when they include existing ids', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'ok',
              memoryAction: 'no_update',
              toolCalls: [
                {
                  toolName: 'create_principle',
                  args: {
                    id: 'principle-1',
                    descriptions: [{
                      text: '新增一个适用场景。',
                      date: '2026-07-06'
                    }]
                  }
                },
                {
                  toolName: 'create_self_belief',
                  args: {
                    id: 'belief-1',
                    descriptions: [{
                      text: '新增一个自我认知描述。',
                      date: '2026-07-06'
                    }]
                  }
                }
              ]
            })
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.toolCalls).toEqual([
      {
        toolName: 'create_principle',
        args: {
          id: 'principle-1',
          descriptions: [{
            text: '新增一个适用场景。',
            date: '2026-07-06'
          }]
        }
      },
      {
        toolName: 'create_self_belief',
        args: {
          id: 'belief-1',
          descriptions: [{
            text: '新增一个自我认知描述。',
            date: '2026-07-06'
          }]
        }
      }
    ]);
  });

  it('treats empty unified-turn content as a failed decision instead of a silent success', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: ''
          }
        }]
      })),
      configurable: true
    });

    await expect(aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'background',
      systemPrompt: 'system',
      userPrompt: 'user'
    })).rejects.toThrow('AI returned no assistant decision.');
  });

  it('adds provider-aware prompt cache hints and captures cached-token metrics from OpenAI-compatible responses', async () => {
    localStorage.setItem('lumostime_ai_config', JSON.stringify({
      provider: 'openai',
      apiKey: 'test-key',
      baseUrl: 'https://api.openai.com/v1',
      modelName: 'test-model'
    }));

    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({
        usage: {
          prompt_tokens_details: {
            cached_tokens: 512
          }
        },
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'cache hit',
              memoryAction: 'no_update'
            })
          }
        }]
      }));

    Object.defineProperty(globalThis, 'fetch', {
      value: fetchSpy,
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: '=== Stable ===\nshared prefix\n=== Volatile State Anchors ===\ncurrent time',
      userPrompt: '=== Conversation Context ===\nshared thread\n=== Trigger ===\nright now',
      cacheHint: {
        keySeed: 'shared-prefix',
        scope: 'assistant_unified_turn'
      }
    });

    const requestInit = fetchSpy.mock.calls[0]?.[1] as { body?: string } | undefined;
    const requestBody = requestInit?.body ? JSON.parse(requestInit.body) : {};

    expect(requestBody.prompt_cache_key).toContain('lumostime:openai:assistant_unified_turn:test-model:');
    expect(result.debug.cache).toEqual({
      providerFamily: 'openai',
      strategy: 'prompt_cache_key',
      key: requestBody.prompt_cache_key,
      metrics: {
        cachedTokens: 512
      }
    });
  });

  it('adds explicit cache_control blocks for DashScope-compatible prompts and reads cache creation metrics', async () => {
    localStorage.setItem('lumostime_ai_config', JSON.stringify({
      provider: 'openai',
      apiKey: 'test-key',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      modelName: 'qwen-plus'
    }));

    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({
        usage: {
          prompt_tokens_details: {
            cached_tokens: 256,
            cache_creation_input_tokens: 1024
          }
        },
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'dashscope cache',
              memoryAction: 'no_update'
            })
          }
        }]
      }));

    Object.defineProperty(globalThis, 'fetch', {
      value: fetchSpy,
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system prompt',
      userPrompt: '=== Conversation Context ===\nshared thread\n=== Trigger ===\nturn-specific trigger',
      cacheHint: {
        keySeed: 'shared-prefix',
        scope: 'assistant_unified_turn'
      }
    });

    const requestInit = fetchSpy.mock.calls[0]?.[1] as { body?: string } | undefined;
    const requestBody = requestInit?.body ? JSON.parse(requestInit.body) : {};
    const userMessage = requestBody.messages?.[requestBody.messages.length - 1];

    expect(Array.isArray(userMessage?.content)).toBe(true);
    expect(userMessage.content[0]).toMatchObject({
      type: 'text',
      text: '=== Conversation Context ===\nshared thread',
      cache_control: { type: 'ephemeral' }
    });
    expect(result.debug.cache).toMatchObject({
      providerFamily: 'dashscope',
      strategy: 'explicit_cache_control',
      metrics: {
        cachedTokens: 256,
        cacheCreationInputTokens: 1024
      }
    });
    expect(result.debug.cache?.key).toContain('lumostime:dashscope:assistant_unified_turn:qwen-plus:');
  });

  it('adds top-level cache_control for OpenRouter Anthropic models', async () => {
    localStorage.setItem('lumostime_ai_config', JSON.stringify({
      provider: 'openai',
      apiKey: 'test-key',
      baseUrl: 'https://openrouter.ai/api/v1',
      modelName: 'anthropic/claude-3.7-sonnet'
    }));

    const fetchSpy = vi.fn().mockResolvedValue(createJsonTextResponse({
        usage: {
          prompt_tokens_details: {
            cache_write_tokens: 2048
          }
        },
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'openrouter cache',
              memoryAction: 'no_update'
            })
          }
        }]
      }));

    Object.defineProperty(globalThis, 'fetch', {
      value: fetchSpy,
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system prompt',
      userPrompt: 'user prompt',
      cacheHint: {
        keySeed: 'shared-prefix',
        scope: 'assistant_unified_turn'
      }
    });

    const requestInit = fetchSpy.mock.calls[0]?.[1] as { body?: string } | undefined;
    const requestBody = requestInit?.body ? JSON.parse(requestInit.body) : {};

    expect(requestBody.cache_control).toEqual({ type: 'ephemeral' });
    expect(result.debug.cache).toMatchObject({
      providerFamily: 'openrouter',
      strategy: 'top_level_cache_control',
      metrics: {
        cacheWriteTokens: 2048
      }
    });
    expect(result.debug.cache?.key).toContain('lumostime:openrouter:assistant_unified_turn:anthropic/claude-3.7-sonnet:');
  });

  it('extracts reasoning_content from OpenAI-compatible unified-turn responses', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              outcome: 'reply',
              assistantReply: 'final answer',
              memoryAction: 'no_update'
            }),
            reasoning_content: 'step one\nstep two'
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.reasoning).toEqual({
      parts: [{
        text: 'step one\nstep two'
      }],
      providerLabel: 'unknown'
    });
  });

  it('extracts Gemini thought parts into normalized reasoning summaries', async () => {
    localStorage.setItem('lumostime_ai_config', JSON.stringify({
      provider: 'gemini',
      apiKey: 'test-key',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
      modelName: 'gemini-2.5-flash'
    }));

    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                outcome: 'reply',
                assistantReply: 'gemini answer',
                memoryAction: 'no_update'
              })
            }, {
              text: 'first thought',
              thought: true
            }, {
              text: 'second thought',
              type: 'reasoning'
            }]
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestAssistantUnifiedTurnWithDebug({
      mode: 'foreground',
      systemPrompt: 'system',
      userPrompt: 'user'
    });

    expect(result.output.reasoning).toEqual({
      parts: [
        { text: 'first thought' },
        { text: 'second thought' }
      ],
      providerLabel: 'gemini'
    });
  });

  it('passes reasoning metadata through structured JSON normalization helpers', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: vi.fn().mockResolvedValue(createJsonTextResponse({
        choices: [{
          message: {
            content: JSON.stringify({
              assistantReply: 'structured answer'
            }),
            reasoning_content: 'structured step one\nstructured step two'
          }
        }]
      })),
      configurable: true
    });

    const result = await aiService.requestStructuredJsonWithDebug({
      systemPrompt: 'system',
      userPrompt: 'user',
      normalizeResult: (rawValue, meta) => ({
        ...rawValue,
        ...(meta?.reasoning ? { reasoning: meta.reasoning } : {})
      })
    });

    expect(result.result).toMatchObject({
      assistantReply: 'structured answer',
      reasoning: {
        parts: [{
          text: 'structured step one\nstructured step two'
        }],
        providerLabel: 'unknown'
      }
    });
  });
});

describe('aiService preset storage', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createLocalStorageMock(),
      configurable: true
    });
    localStorage.setItem('lumostime_ai_config', JSON.stringify({
      provider: 'openai',
      apiKey: 'default-key',
      baseUrl: 'https://api.openai.com/v1',
      modelName: 'gpt-4o-mini'
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('migrates legacy single-config storage into the default preset and keeps extra legacy profiles', () => {
    localStorage.setItem('lumostime_ai_profiles', JSON.stringify({
      deepseek: {
        provider: 'openai',
        apiKey: 'deepseek-key',
        baseUrl: 'https://api.deepseek.com',
        modelName: 'deepseek-chat'
      }
    }));

    const presets = aiService.getPresets();
    const currentPreset = aiService.getCurrentPreset();

    expect(currentPreset.id).toBe('default');
    expect(currentPreset.name).toBe('默认预设');
    expect(currentPreset.config).toEqual({
      provider: 'openai',
      apiKey: 'default-key',
      baseUrl: 'https://api.openai.com/v1',
      modelName: 'gpt-4o-mini'
    });
    expect(presets.map((preset) => preset.name)).toEqual(expect.arrayContaining(['默认预设', 'DeepSeek']));
  });

  it('creates, updates, switches, and deletes custom presets while syncing the current config', () => {
    const createdPreset = aiService.createPreset('Gemini 备用', {
      provider: 'gemini',
      apiKey: 'gemini-key',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
      modelName: 'gemini-2.5-flash'
    });

    expect(aiService.getCurrentPresetId()).toBe(createdPreset.id);
    expect(aiService.getConfig()).toEqual(createdPreset.config);

    const renamedPreset = aiService.updatePreset(createdPreset.id, {
      name: 'Gemini 工作流'
    });
    expect(renamedPreset?.name).toBe('Gemini 工作流');

    aiService.saveConfig({
      provider: 'gemini',
      apiKey: 'gemini-key-2',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
      modelName: 'gemini-2.5-pro'
    });

    expect(aiService.getCurrentPreset().config).toEqual({
      provider: 'gemini',
      apiKey: 'gemini-key-2',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
      modelName: 'gemini-2.5-pro'
    });

    aiService.setCurrentPreset(createdPreset.id);
    const deleteResult = aiService.deletePreset(createdPreset.id);

    expect(deleteResult.deleted).toBe(true);
    expect(deleteResult.currentPreset.id).toBe('default');
    expect(aiService.getCurrentPresetId()).toBe('default');
    expect(aiService.getPresets().some((preset) => preset.id === createdPreset.id)).toBe(false);
  });
});
