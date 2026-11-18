/**
 * @file sceneSetupCommands.test.ts
 * @updated 2026-11-18: Verifies add, edit, delete and undo for all native scene card types.
 * @input Synthetic schedules, interrupted saves and subsequent manual edits
 * @output Scene confirmation/recovery/undo and time-block validation coverage
 * @pos Test (Settings Assistant Skills)
 * @updated 2026-11-09: Exercises storage boundaries and overnight scheduling without running card actions.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { createSceneSetupCommands, readSceneSetupState, publishSceneSetupChange } from './sceneSetupCommands';
import { buildSceneSetupPlan, parseSceneSetupProposal, sceneAutoRulesOverlap, sceneSetupSame } from './sceneSetupProposal';
import { sceneSetupExample, sceneSetupState, sceneSetupStructure } from './__tests__/sceneSetupFixtures';
import { LocalStorageFallbackRepository } from '../repositories/storageRepository';
import type { SceneGroupState } from '../types';
import type { SceneCardTarget, SceneSetupCard } from '../types/sceneSetup';
import { getSceneCardAction } from '../utils/sceneCardActionUtils';
import { getCurrentSceneSlotWindow } from '../utils/sceneTimelineMatchUtils';

const harness = () => {
  let scenes = sceneSetupState(); const structure = sceneSetupStructure();
  const records = new Map<string, unknown>();
  const repository = {
    getMeta: async <T,>(key: string) => structuredClone(records.get(key) ?? null) as T | null,
    setMeta: async (key: string, value: unknown) => { records.set(key, structuredClone(value)); },
    compareAndSetBatch: vi.fn(async (expected, writes) => {
      if (!expected.every((entry: any) => sceneSetupSame(records.get(entry.key) ?? null, entry.value))) return false;
      writes.forEach((entry: any) => records.set(entry.key, structuredClone(entry.value))); return true;
    })
  };
  const save = vi.fn((expected: SceneGroupState, next: SceneGroupState) => {
    if (!sceneSetupSame(expected, scenes)) throw new Error('conflict'); scenes = structuredClone(next);
  });
  const notify = vi.fn();
  const cardTargets: SceneCardTarget[] = [
    { kind: 'manualCheck', id: 'water', name: '喝水', groupName: '习惯', manualMode: 'count' },
    { kind: 'reviewQuestion', id: 'daily-q', name: '今天学了什么', groupName: '日回顾', sourceType: 'dailyReview' },
    { kind: 'principle', id: 'principle', name: '专注眼前', groupId: 'habits' },
    { kind: 'principle', id: 'principle-2', name: '定期复盘' },
    { kind: 'principleGroup', id: 'habits', name: '习惯' }
  ];
  const options = { getStructure: () => structure, getCardTargets: () => cardTargets, readScenes: () => structuredClone(scenes), saveScenes: save, notify, repository };
  return { commands: createSceneSetupCommands(options), options, structure, cardTargets, repository, records, save, notify,
    get scenes() { return scenes; }, setScenes: (next: SceneGroupState) => { scenes = next; } };
};
beforeEach(() => localStorage.clear());

describe('scene time-block proposals', () => {
  it('creates dual-icon slots and native actions with explicit switching and rest buffers', async () => {
    const snapshot = { scenes: sceneSetupState(), structure: sceneSetupStructure() }; const original = structuredClone(snapshot);
    const plan = await buildSceneSetupPlan(snapshot, sceneSetupExample());
    expect(snapshot).toEqual(original);
    const group = plan.changes[0].after;
    expect(group.timeSlots[0]).toMatchObject({ startTime: '09:00', endTime: '11:00', icon: '📖', uiIcon: 'ui:book' });
    expect(getSceneCardAction(group.timeSlots[0].cards[0])).toEqual({ type: 'startTimer', categoryId: 'cat', activityId: 'reading' });
    expect(getSceneCardAction(group.timeSlots[0].cards[1])).toEqual({ type: 'startTodo', todoId: 'read-book' });
    expect(getSceneCardAction(group.timeSlots[1].cards[0])).toEqual({ type: 'none' });
    expect(plan.summary.some((item) => item.detail.includes('次日'))).toBe(true);
    expect(getCurrentSceneSlotWindow(group.timeSlots[2], new Date(2026, 10, 9, 2))).not.toBeNull();
    expect(plan.switching.after).toEqual({ switchMode: 'auto', activeGroupId: group.id });
  });

  it('does not change switching unless the proposal explicitly specifies it', async () => {
    const h = harness(); const proposal = sceneSetupExample(); delete proposal.switchMode; delete proposal.activeGroupRef;
    const plan = await h.commands.prepare(proposal); await h.commands.confirm(plan.id);
    expect(h.scenes.switchMode).toBe('manual'); expect(h.scenes.activeGroupId).toBe('base');
    expect(plan.warnings.join('')).toContain('仍为手动');
  });

  it.each(['2400', '2360', '900', '09:00', 'abcd'])('rejects invalid or non-digit-entry clocks %s', async (clock) => {
    const p = sceneSetupExample(); p.groups[0].timeSlots[0].startTime = clock;
    expect(() => parseSceneSetupProposal(p)).toThrow();
  });

  it('accepts touching boundaries and rejects overnight overlaps', async () => {
    const h = harness(); const p = sceneSetupExample();
    await expect(h.commands.prepare(p)).resolves.toMatchObject({ status: 'pending' });
    p.groups[0].timeSlots[0].startTime = '0630';
    await expect(h.commands.prepare(p)).rejects.toThrow('重叠');
    p.groups[0].timeSlots[0].disableAutoSwitch = true;
    expect((await h.commands.prepare(p)).warnings.join('')).toContain('手动选择');
    p.groups[0].timeSlots[0].endTime = '0630';
    await expect(h.commands.prepare(p)).rejects.toThrow('相同');
  });

  it.each(['20260230', '20261301', '2026-11-09', '20260001'])('rejects invalid calendar date %s', (date) => {
    const p = sceneSetupExample(); p.groups[0].autoSwitch = { mode: 'dateRange', startDate: date, endDate: '20261231' };
    expect(() => parseSceneSetupProposal(p)).toThrow('日期');
  });

  it('validates weekday/date rules and detects overlapping automatic groups', async () => {
    expect(sceneAutoRulesOverlap({ mode: 'weekday' }, { mode: 'weekend' })).toBe(false);
    expect(sceneAutoRulesOverlap({ mode: 'weekday' }, { mode: 'dateRange', startDate: '20261109', endDate: '20261109' })).toBe(true);
    expect(sceneAutoRulesOverlap({ mode: 'weekend' }, { mode: 'dateRange', startDate: '20261109', endDate: '20261113' })).toBe(false);
    expect(sceneAutoRulesOverlap({ mode: 'dateRange', startDate: '20261109', endDate: '20261110' }, { mode: 'dateRange', startDate: '20261110', endDate: '20261111' })).toBe(true);
    const h = harness(); const p = sceneSetupExample(); p.groups.push({ ref: 'other', name: '周一安排', autoSwitch: { mode: 'customWeekdays', weekdays: [1] }, timeSlots: [] });
    await expect(h.commands.prepare(p)).rejects.toThrow('规则重叠');
    p.groups[1].autoSwitch = { mode: 'customWeekdays', weekdays: [0, 0] };
    await expect(h.commands.prepare(p)).rejects.toThrow('星期');
  });

  it('rejects guessed references, archived activities and ended tasks', async () => {
    const h = harness(); const p = sceneSetupExample('missing');
    await expect(h.commands.prepare(p)).rejects.toThrow('活动');
    h.structure.categories[0].isArchived = true;
    await expect(h.commands.prepare(sceneSetupExample())).rejects.toThrow('归档');
    h.structure.categories[0].isArchived = false; h.structure.todos[0].isCompleted = true;
    await expect(h.commands.prepare(sceneSetupExample())).rejects.toThrow('待办');
  });

  it('rejects todo shortcuts with no usable activity but supports a live inherited parent link', async () => {
    const h = harness(); h.structure.todos[0].linkedActivityId = undefined;
    await expect(h.commands.prepare(sceneSetupExample())).rejects.toThrow('尚未关联');
    h.structure.todos.push({ id: 'parent', categoryId: 'books', title: '主任务', linkedActivityId: 'reading', linkedCategoryId: 'cat', isCompleted: false });
    h.structure.todos[0].parentTodoId = 'parent';
    await expect(h.commands.prepare(sceneSetupExample())).resolves.toMatchObject({ status: 'pending' });
    h.structure.todos[1].isCompleted = true;
    await expect(h.commands.prepare(sceneSetupExample())).rejects.toThrow('主任务');
  });

  it('rejects execution fields, deleting instructions and arbitrary actions', () => {
    for (const modify of [(p: any) => { p.execute = true; }, (p: any) => { p.groups[0].delete = true; }, (p: any) => { p.groups[0].timeSlots[0].cards[0].action = { type: 'startTimer' }; }]) {
      const p = sceneSetupExample(); modify(p); expect(() => parseSceneSetupProposal(p)).toThrow();
    }
  });

  it('preserves existing complex cards, slot styling and unrelated slots on a targeted edit', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample()); await h.commands.confirm(plan.id);
    const group = h.scenes.groups[1], slot = group.timeSlots[0];
    slot.displayTitle = 'keep title'; slot.cards.push({ id: 'stats', type: 'stats', title: '统计', action: { type: 'none' }, filterActivityIds: ['reading'] });
    const edit = { title: '改时间', groups: [{ ref: 'g', id: group.id, name: group.name, timeSlots: [{ ref: 's', id: slot.id, name: slot.name, icon: slot.icon, uiIcon: slot.uiIcon!, startTime: '0930', endTime: '1100', cards: [] }] }] };
    const next = await h.commands.prepare(edit);
    expect(next.changes[0].after.timeSlots).toHaveLength(3);
    expect(next.changes[0].after.timeSlots[0]).toMatchObject({ displayTitle: 'keep title', cards: expect.arrayContaining([expect.objectContaining({ id: 'stats', type: 'stats' })]) });
  });

  it('supports legacy copied slot/card ids in different parents and rejects duplicate ids within one parent', () => {
    const p = sceneSetupExample(); const first = p.groups[0]; first.id = 'g1'; first.timeSlots[0].id = 'slot'; first.timeSlots[0].cards[0].id = 'card';
    const second = structuredClone(first); second.id = 'g2'; second.ref = 'copy'; second.name = '周末';
    second.timeSlots = [structuredClone(second.timeSlots[0])]; second.timeSlots[0].ref = 'copy-slot';
    second.timeSlots[0].cards = [structuredClone(second.timeSlots[0].cards[0])]; second.timeSlots[0].cards[0].ref = 'copy-card';
    p.groups.push(second); expect(() => parseSceneSetupProposal(p)).not.toThrow();
    first.timeSlots[0].cards[1].id = 'card'; expect(() => parseSceneSetupProposal(p)).toThrow('重复');
  });
});

describe('confirmed scene commands', () => {
  const cardCases = [
    { ref: 'timer', type: 'timer', title: '读书', activityId: 'reading' },
    { ref: 'todo', type: 'todo', title: '读完一本书', todoId: 'read-book' },
    { ref: 'check', type: 'checklist', title: '喝水', checkItemId: 'water', checkActionMode: 'increment' },
    { ref: 'nav', type: 'navigation', title: '看统计', targetView: 'stats-today' },
    { ref: 'manual', type: 'principle', title: '凡事有始终', principleSource: 'manual', frontText: '今天做一件事' },
    { ref: 'library', type: 'principle', principleSource: 'library', principleId: 'principle' },
    { ref: 'random', type: 'principle', principleSource: 'random' },
    { ref: 'reference', type: 'reference', title: '回看今天', sourceType: 'dailyReview', dateOffset: 'today', questionId: 'daily-q' },
    { ref: 'stats', type: 'stats', title: '阅读时长', filterActivityIds: ['reading'], enableGoal: true, goalValue: 30, goalType: 'min' }
  ] satisfies (SceneSetupCard & { ref: keyof typeof typeEdits })[];
  const typeEdits = {
    timer: { patch: { autoEnterFocus: true }, expected: { autoEnterFocus: true } },
    todo: { patch: { autoEnterFocus: true }, expected: { autoEnterFocus: true } },
    check: { patch: { checkActionMode: 'reset' }, expected: { action: { checkActionMode: 'reset' } } },
    nav: { patch: { targetView: 'weekly-review' }, expected: { action: { targetView: 'weekly-review' } } },
    manual: { patch: { frontText: '专注一个目标' }, expected: { frontText: '专注一个目标' } },
    library: { patch: { principleId: 'principle-2' }, expected: { principleId: 'principle-2', title: '定期复盘' } },
    random: { patch: { principleGroupId: 'habits' }, expected: { principleGroupId: 'habits' } },
    reference: { patch: { dateOffset: 'yesterday' }, expected: { action: { dateOffset: 'yesterday', questionId: 'daily-q' } } },
    stats: { patch: { goalValue: 45 }, expected: { goalValue: 45, goalType: 'min', filterActivityIds: ['reading'] } }
  };
  const morning = () => readSceneSetupState({ getItem: () => null });
  const cardPatch = (fields: { cards?: unknown[]; deleteCardIds?: string[] }) => ({
    title: '调整早晨卡片', groups: [{ id: 'scene-group-default', timeSlots: [{ id: 'morning', ...fields }] }]
  });

  it.each(cardCases)('adds, edits, deletes and restores $ref cards through confirmed commands', async (cardInput) => {
    const h = harness(); const original = morning(); h.setScenes(original);
    const current = () => h.scenes.groups[0].timeSlots[0].cards;
    const add = await h.commands.prepare(cardPatch({ cards: [cardInput] }));
    expect(h.scenes).toEqual(original);
    await h.commands.confirm(add.id);
    const added = current().at(-1)!;
    expect(current().slice(0, -1)).toEqual(original.groups[0].timeSlots[0].cards);
    expect(added.type).toBe(cardInput.type);
    const expectedActions = { timer: 'startTimer', todo: 'startTodo', checklist: 'toggleCheck', navigation: 'navigate',
      principle: 'none', reference: 'reference', stats: 'none' };
    expect(added.action.type).toBe(expectedActions[cardInput.type]);
    if (cardInput.ref === 'random') expect(added).toMatchObject({ title: '', principleSource: 'random' });
    if (cardInput.ref === 'library') expect(added).toMatchObject({ title: '专注眼前', principleId: 'principle' });
    const edit = await h.commands.prepare(cardPatch({ cards: [{ id: added.id, color: '#123456' }] }));
    await h.commands.confirm(edit.id);
    expect(current().at(-1)).toEqual({ ...added, color: '#123456' });
    const typeEdit = typeEdits[cardInput.ref];
    const adjustment = await h.commands.prepare(cardPatch({ cards: [{ id: added.id, ...typeEdit.patch }] }));
    await h.commands.confirm(adjustment.id);
    const adjusted = current().at(-1)!;
    expect(adjusted).toMatchObject(typeEdit.expected);
    const removal = await h.commands.prepare(cardPatch({ deleteCardIds: [added.id] }));
    expect(removal.summary.some((row) => row.label.startsWith('删除卡片：'))).toBe(true);
    expect(current().at(-1)?.id).toBe(added.id);
    await h.commands.confirm(removal.id);
    expect(current()).toEqual(original.groups[0].timeSlots[0].cards);
    await h.commands.undo(removal.id);
    expect(current().at(-1)).toEqual(adjusted);
  });

  it('sets and clears a random principle group and rejects stale linked targets', async () => {
    const h = harness(); h.setScenes(morning());
    const add = await h.commands.prepare(cardPatch({ cards: [{ ref: 'random', type: 'principle', principleSource: 'random', principleGroupId: 'habits' }] }));
    await h.commands.confirm(add.id);
    const card = h.scenes.groups[0].timeSlots[0].cards.at(-1)!;
    expect(card.principleGroupId).toBe('habits');
    const clear = await h.commands.prepare(cardPatch({ cards: [{ id: card.id, principleGroupId: null }] }));
    await h.commands.confirm(clear.id);
    expect(h.scenes.groups[0].timeSlots[0].cards.at(-1)?.principleGroupId).toBeUndefined();
    const linked = await h.commands.prepare(cardPatch({ cards: [cardCases[2]] }));
    h.cardTargets.splice(0, 1);
    await expect(h.commands.confirm(linked.id)).rejects.toThrow('已变化');
    expect(h.scenes.groups[0].timeSlots[0].cards.some((item) => item.id.startsWith('scene-card') && item.type === 'checklist')).toBe(false);
  });

  it('rejects incorrect target types, unsupported actions and cross-slot deletions', async () => {
    const h = harness(); h.setScenes(morning());
    const reference = { ref: 'r', type: 'reference', title: '引用', sourceType: 'weeklyReview', dateOffset: 'thisWeek', questionId: 'daily-q' };
    await expect(h.commands.prepare(cardPatch({ cards: [reference] }))).rejects.toThrow('真实问题');
    await expect(h.commands.prepare(cardPatch({ cards: [{ ref: 'n', type: 'navigation', title: '跳转', targetView: 'https://example.test' }] }))).rejects.toThrow('targetView');
    await expect(h.commands.prepare(cardPatch({ deleteCardIds: ['6'] }))).rejects.toThrow('不属于此时段');
    await expect(h.commands.prepare(cardPatch({ cards: [{ id: '1', title: '改名' }], deleteCardIds: ['1'] }))).rejects.toThrow('同时修改');
    expect(h.save).not.toHaveBeenCalled();
  });

  it('converts a card type by ID and clears the previous type’s fields without editing legacy timing', async () => {
    const h = harness(); const original = morning();
    const slot = original.groups[0].timeSlots[0];
    slot.endTime = '09:15';
    h.setScenes(original);
    const source = slot.cards.find((item) => item.type === 'principle')!;
    const plan = await h.commands.prepare(cardPatch({ cards: [{ id: source.id, type: 'navigation', title: '看统计', targetView: 'stats-today' }] }));
    await h.commands.confirm(plan.id);
    const editedSlot = h.scenes.groups[0].timeSlots[0];
    const card = editedSlot.cards.find((item) => item.id === source.id);
    expect(card).toMatchObject({ id: source.id, type: 'navigation', action: { type: 'navigate', targetView: 'stats-today' } });
    expect(card?.principleId).toBeUndefined();
    expect(editedSlot.endTime).toBe('09:15');
    await h.commands.undo(plan.id);
    expect(h.scenes).toEqual(original);
  });
  it('prepares and cancels without saving any scene configuration', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample());
    expect(h.save).not.toHaveBeenCalled(); expect(h.notify).not.toHaveBeenCalled();
    await h.commands.cancel(plan.id); await expect(h.commands.confirm(plan.id)).rejects.toThrow('不能');
    expect(h.scenes).toEqual(sceneSetupState());
  });

  it('is idempotent under repeated concurrent confirmation and restores metadata after restart', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample());
    const results = await Promise.all([h.commands.confirm(plan.id), h.commands.confirm(plan.id)]);
    expect(results.map((r) => r.status)).toEqual(['applied', 'applied']);
    expect(h.save).toHaveBeenCalledOnce(); expect(h.scenes.groups).toHaveLength(2);
    expect((await createSceneSetupCommands(h.options).load(plan.id)).status).toBe('applied');
  });

  it('rejects changed scene data, changed references and expired previews before saving', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample());
    h.scenes.groups[0].name = 'manual edit';
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('已变化');
    h.setScenes(sceneSetupState()); h.structure.todos[0].title = 'changed';
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('已变化');
    const h2 = harness(); const expired = await h2.commands.prepare(sceneSetupExample()); expired.createdAt -= 31 * 60000;
    await h2.repository.setMeta(`assistant-scene-setup:${expired.id}`, expired);
    await expect(h2.commands.confirm(expired.id)).rejects.toThrow('过期');
    expect(h.save).not.toHaveBeenCalled();
  });

  it('refuses a failed intent CAS without touching scene configuration', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample());
    h.repository.compareAndSetBatch.mockResolvedValueOnce(false);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('操作状态'); expect(h.save).not.toHaveBeenCalled();
  });

  it('retries an interrupted authoritative save without duplicating groups', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample());
    h.save.mockImplementationOnce(() => { throw new Error('quota'); });
    expect(await h.commands.confirm(plan.id)).toMatchObject({ status: 'partial', plan: { status: 'saving' } });
    expect(h.scenes.groups).toHaveLength(1);
    expect(await createSceneSetupCommands(h.options).confirm(plan.id)).toMatchObject({ status: 'applied' });
    expect(h.scenes.groups).toHaveLength(2);
  });

  it('reports saved scenes truthfully when completion metadata fails and resumes without rewriting', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample()); const original = h.repository.compareAndSetBatch.getMockImplementation()!; let calls = 0;
    h.repository.compareAndSetBatch.mockImplementation(async (...args) => ++calls === 2 ? false : original(...args));
    expect(await h.commands.confirm(plan.id)).toMatchObject({ status: 'partial', message: expect.stringContaining('配置已保存') });
    expect(await createSceneSetupCommands(h.options).confirm(plan.id)).toMatchObject({ status: 'applied' });
    expect(h.save).toHaveBeenCalledOnce();
  });

  it('does not overwrite newer manual edits during recovery', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample());
    h.notify.mockImplementationOnce(() => { throw new Error('refresh'); }); await h.commands.confirm(plan.id);
    h.scenes.groups[1].name = 'newer manual name';
    expect((await h.commands.confirm(plan.id)).status).toBe('partial');
    expect(h.scenes.groups[1].name).toBe('newer manual name'); expect(h.save).toHaveBeenCalledOnce();
  });

  it('undo preserves unrelated groups and rejects edits to the affected group', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample()); await h.commands.confirm(plan.id);
    h.scenes.groups.push({ id: 'unrelated', name: '后来新建', timeSlots: [] });
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
    expect(h.scenes.groups.map((g) => g.id)).toEqual(['base', 'unrelated']);
    expect(h.scenes.switchMode).toBe('manual'); expect(h.scenes.activeGroupId).toBe('base');
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
    const h2 = harness(); const plan2 = await h2.commands.prepare(sceneSetupExample()); await h2.commands.confirm(plan2.id);
    h2.scenes.groups[1].timeSlots[0].name = 'later edit';
    await expect(h2.commands.undo(plan2.id)).rejects.toThrow('后续编辑');
  });

  it('retries partial undo and can cancel an intent which never saved scenes', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample()); await h.commands.confirm(plan.id);
    h.notify.mockImplementationOnce(() => { throw new Error('refresh'); });
    expect(await h.commands.undo(plan.id)).toMatchObject({ status: 'partial', plan: { status: 'reverting' } });
    expect(await h.commands.undo(plan.id)).toMatchObject({ status: 'undone' });
    const h2 = harness(); const p2 = await h2.commands.prepare(sceneSetupExample()); h2.save.mockImplementationOnce(() => { throw new Error('quota'); }); await h2.commands.confirm(p2.id);
    expect(await h2.commands.undo(p2.id)).toMatchObject({ status: 'undone' }); expect(h2.scenes).toEqual(sceneSetupState());
  });

  it('does not overwrite a later manual switch-mode edit on undo', async () => {
    const h = harness(); const plan = await h.commands.prepare(sceneSetupExample()); await h.commands.confirm(plan.id);
    h.scenes.switchMode = 'manual'; await expect(h.commands.undo(plan.id)).rejects.toThrow('切换设置');
    expect(h.scenes.groups).toHaveLength(2); expect(h.save).toHaveBeenCalledOnce();
  });
});

describe('existing scene storage and update events', () => {
  it('does not replace corrupt current or legacy storage with defaults', () => {
    for (const value of ['{bad', '{}', '{"groups":[]}']) {
      localStorage.setItem('sceneGroupState', value); expect(() => readSceneSetupState()).toThrow(); expect(localStorage.getItem('sceneGroupState')).toBe(value);
    }
    localStorage.clear(); localStorage.setItem('sceneTimeSlots', '{}'); expect(() => readSceneSetupState()).toThrow();
  });

  it('saves through the existing normalizer and keeps reload recovery independent of key order', async () => {
    localStorage.setItem('sceneGroupState', JSON.stringify(sceneSetupState()));
    const repository = new LocalStorageFallbackRepository();
    const commands = createSceneSetupCommands({ getStructure: sceneSetupStructure, notify: vi.fn(), repository: {
      getMeta: (key) => repository.get('meta', key), setMeta: (key, value) => repository.set('meta', key, value), compareAndSetBatch: (expected, writes) => repository.compareAndSetBatch(expected, writes)
    } });
    const plan = await commands.prepare(sceneSetupExample()); expect((await commands.confirm(plan.id)).status).toBe('applied');
    expect(readSceneSetupState().groups).toHaveLength(2); expect((await commands.undo(plan.id)).status).toBe('undone');
    expect(readSceneSetupState().groups).toHaveLength(1);
  });

  it('notifies the existing scene page, settings and widget event listeners', () => {
    const dispatchEvent = vi.fn(); vi.stubGlobal('window', { dispatchEvent });
    publishSceneSetupChange(); expect(dispatchEvent.mock.calls.map(([event]) => event.type)).toEqual(['lumostime:local-data-timestamp-updated', 'sceneGroupsUpdated', 'sceneTimeSlotsUpdated']);
    vi.unstubAllGlobals();
  });
});
