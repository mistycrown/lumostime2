/**
 * @file sceneSetupProposal.ts
 * @updated 2026-11-18: Applies partial edits to existing groups and slots before validating the resulting schedule.
 * @input Strict scene proposal and current activity/scene snapshots
 * @output Stable scene changes, actionable references and time/auto-rule validation
 * @pos Service (Settings Assistant Skills)
 * @updated 2026-11-09: Validates overnight blocks and preserves unrequested scene configuration.
 */
import type { SceneCardData, SceneGroup, SceneGroupAutoSwitchConfig, SceneGroupState } from '../types';
import type { SceneSetupPlan, SceneSetupProposal, SceneSetupSnapshot } from '../types/sceneSetup';
import { isActivitySetupEmoji, isActivitySetupUIIcon, validateActivitySetupIcons } from './activitySetupIcons';
import { activitySetupRevision } from './activitySetupProposal';

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 120): v is string => typeof v === 'string' && !!v.trim() && v.length <= max;
export class SceneSetupProposalError extends Error {}
const fail = (message = '场景方案格式无效，请重新生成。'): never => { throw new SceneSetupProposalError(message); };
const exact = (v: unknown, keys: string[]): Record<string, unknown> => object(v) && Object.keys(v).every((k) => keys.includes(k)) ? v : fail();
const list = (v: unknown, max: number): unknown[] => Array.isArray(v) && v.length <= max ? v : fail();
const optionalBoolean = (v: unknown) => { if (v !== undefined && typeof v !== 'boolean') fail(); };
const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical) : object(v) ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, canonical(v[key])])) : v;
export const sceneSetupSame = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export function parseSceneSetupClock(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{4}$/.test(value)) return fail('时间请使用四位数字 HHMM。');
  const hours = Number(value.slice(0, 2)); const minutes = Number(value.slice(2));
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : fail('时间必须在 0000 至 2359 之间。');
}
const validDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{8}$/.test(value)) return false;
  const year = Number(value.slice(0, 4)), month = Number(value.slice(4, 6)), day = Number(value.slice(6));
  const date = new Date(year, month - 1, day, 12);
  return year >= 1900 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
};
function autoRule(raw: unknown): SceneGroupAutoSwitchConfig {
  const data = exact(raw, ['mode', 'startDate', 'endDate', 'weekdays']);
  if (!['disabled', 'weekday', 'weekend', 'dateRange', 'customWeekdays'].includes(String(data.mode))) return fail();
  if (data.mode === 'dateRange') {
    if (!validDate(data.startDate) || !validDate(data.endDate) || data.startDate > data.endDate || data.weekdays !== undefined) return fail('日期范围需要有效的八位日期 YYYYMMDD，开始不晚于结束。');
    return { mode: 'dateRange', startDate: data.startDate, endDate: data.endDate };
  }
  if (data.startDate !== undefined || data.endDate !== undefined) return fail();
  if (data.mode === 'customWeekdays') {
    const days = list(data.weekdays, 7);
    if (!days.length || days.some((d) => !Number.isInteger(d) || Number(d) < 0 || Number(d) > 6) || new Set(days).size !== days.length) return fail('星期必须为不重复的 0 至 6，0 表示周日。');
    return { mode: 'customWeekdays', weekdays: (days as number[]).sort() };
  }
  if (data.weekdays !== undefined) return fail();
  return { mode: data.mode as 'disabled' | 'weekday' | 'weekend' };
}

export function parseSceneSetupProposal(raw: unknown): SceneSetupProposal {
  const data = exact(raw, ['title', 'groups', 'switchMode', 'activeGroupRef']);
  if (!text(data.title) || (data.switchMode !== undefined && !['auto', 'manual'].includes(String(data.switchMode))) || (data.activeGroupRef !== undefined && !text(data.activeGroupRef, 150))) return fail();
  const refs = new Set<string>(); const ids = new Set<string>();
  const entity = (value: Record<string, unknown>, parent: string) => {
    const { id } = value;
    if (id !== undefined && !text(id, 150)) return fail('对象 ID 无效。');
    const ref = value.ref === undefined ? id : value.ref;
    const idKey = `${parent}/${id}`;
    if (!text(ref, 100) || !/^[a-zA-Z0-9_-]+$/.test(ref) || refs.has(ref) || (id && ids.has(idKey))) return fail('对象引用或 ID 重复/无效。新增对象需要唯一 ref；已有 ID 无法直接用作 ref 或有冲突时，请提供唯一 ref。');
    refs.add(ref); if (id) ids.add(idKey);
    return { ref, ...(typeof id === 'string' ? { id } : {}) };
  };
  const groups = list(data.groups ?? [], 8).map((rawGroup) => {
    const g = exact(rawGroup, ['ref', 'id', 'name', 'autoSwitch', 'timeSlots']); const identity = entity(g, 'groups');
    const groupName = g.name;
    if ((!identity.id || groupName !== undefined) && !text(groupName)) return fail('新增分组必须提供有效名称。');
    const timeSlots = list(g.timeSlots ?? [], 24).map((rawSlot) => {
      const s = exact(rawSlot, ['ref', 'id', 'name', 'icon', 'uiIcon', 'startTime', 'endTime', 'disableAutoSwitch', 'cards']); const slotIdentity = entity(s, `group:${g.id || g.ref}`);
      const { name, icon, uiIcon, startTime, endTime } = s;
      const isNew = !slotIdentity.id;
      if ((isNew || name !== undefined) && !text(name)) return fail('新增时段必须提供有效名称。');
      if ((isNew || icon !== undefined) && !isActivitySetupEmoji(icon)) return fail('时段 icon 必须是有效的 emoji。');
      if ((isNew || uiIcon !== undefined) && !isActivitySetupUIIcon(uiIcon)) return fail('时段 uiIcon 必须来自图标目录。');
      optionalBoolean(s.disableAutoSwitch);
      const start = isNew || startTime !== undefined ? parseSceneSetupClock(startTime) : undefined;
      const end = isNew || endTime !== undefined ? parseSceneSetupClock(endTime) : undefined;
      if (start !== undefined && start === end) return fail('起止时间相同的时间块无法自动切换，请拆分。');
      const cards = list(s.cards ?? [], 16).map((rawCard) => {
        const c = exact(rawCard, ['ref', 'id', 'title', 'type', 'icon', 'uiIcon', 'activityId', 'todoId', 'frontText', 'backText', 'autoEnterFocus']); const cardIdentity = entity(c, `group:${g.id || g.ref}/slot:${s.id || s.ref}`);
        if (!text(c.title) || !['timer', 'todo', 'principle'].includes(String(c.type))) return fail(); validateActivitySetupIcons(c.icon, c.uiIcon); optionalBoolean(c.autoEnterFocus);
        for (const key of ['frontText', 'backText']) if (c[key] !== undefined && (typeof c[key] !== 'string' || (c[key] as string).length > 600)) return fail();
        if ((c.type === 'timer' && (!text(c.activityId, 150) || c.todoId !== undefined)) || (c.type === 'todo' && (!text(c.todoId, 150) || c.activityId !== undefined)) || (c.type === 'principle' && (c.activityId !== undefined || c.todoId !== undefined || c.autoEnterFocus !== undefined))) return fail('卡片需要与类型匹配的真实活动或待办 ID。');
        return { ...cardIdentity, type: c.type, title: c.title.trim(), icon: c.icon, uiIcon: c.uiIcon,
          ...Object.fromEntries(['activityId', 'todoId', 'frontText', 'backText', 'autoEnterFocus'].filter((k) => c[k] !== undefined).map((k) => [k, c[k]])) } as SceneSetupProposal['groups'][number]['timeSlots'][number]['cards'][number];
      });
      return { ...slotIdentity, ...(typeof name === 'string' ? { name: name.trim() } : {}),
        ...(typeof icon === 'string' ? { icon } : {}), ...(typeof uiIcon === 'string' ? { uiIcon } : {}),
        ...(typeof startTime === 'string' ? { startTime } : {}), ...(typeof endTime === 'string' ? { endTime } : {}),
        ...(typeof s.disableAutoSwitch === 'boolean' ? { disableAutoSwitch: s.disableAutoSwitch } : {}), cards };
    });
    return { ...identity, ...(typeof groupName === 'string' ? { name: groupName.trim() } : {}),
      ...(g.autoSwitch !== undefined ? { autoSwitch: autoRule(g.autoSwitch) } : {}), timeSlots };
  });
  if (refs.size > 100 || (!groups.length && data.switchMode === undefined && data.activeGroupRef === undefined)) return fail();
  return { title: data.title.trim(), groups, ...(data.switchMode ? { switchMode: data.switchMode as 'auto' | 'manual' } : {}), ...(data.activeGroupRef ? { activeGroupRef: data.activeGroupRef as string } : {}) };
}

const ruleDays = (rule?: SceneGroupAutoSwitchConfig): number[] => rule?.mode === 'weekday' ? [1, 2, 3, 4, 5] : rule?.mode === 'weekend' ? [0, 6] : rule?.mode === 'customWeekdays' ? rule.weekdays || [] : [];
export function sceneAutoRulesOverlap(a?: SceneGroupAutoSwitchConfig, b?: SceneGroupAutoSwitchConfig): boolean {
  if (!a || !b || a.mode === 'disabled' || b.mode === 'disabled') return false;
  if (a.mode !== 'dateRange' && b.mode !== 'dateRange') return ruleDays(a).some((day) => ruleDays(b).includes(day));
  if (a.mode === 'dateRange' && b.mode === 'dateRange') return !!(a.startDate && a.endDate && b.startDate && b.endDate && a.startDate <= b.endDate && b.startDate <= a.endDate);
  const range = a.mode === 'dateRange' ? a : b; const days = ruleDays(a.mode === 'dateRange' ? b : a);
  if (!validDate(range.startDate) || !validDate(range.endDate)) return false;
  const date = new Date(Number(range.startDate.slice(0, 4)), Number(range.startDate.slice(4, 6)) - 1, Number(range.startDate.slice(6)), 12);
  for (let i = 0; i < 7; i += 1) {
    const key = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
    if (key > range.endDate!) break;
    if (days.includes(date.getDay())) return true;
    date.setDate(date.getDate() + 1);
  }
  return false;
}
export function validateSceneSetupSchedule(groups: SceneGroup[], touched: Set<string>, warnings: string[]): void {
  for (const group of groups.filter((g) => touched.has(g.id))) {
    if (group.autoSwitch) autoRule(group.autoSwitch);
    const windows: { start: number; end: number; name: string }[] = [];
    for (const slot of group.timeSlots) {
      const start = parseSceneSetupClock(slot.startTime.replace(':', '')); const end = parseSceneSetupClock(slot.endTime.replace(':', ''));
      if (start === end) fail(`“${slot.name}”起止时间相同。`);
      if (slot.disableAutoSwitch) { warnings.push(`“${group.name} / ${slot.name}”仅手动选择，可与其他时间段重叠。`); continue; }
      const parts = end > start ? [{ start, end }] : [{ start, end: 1440 }, { start: 0, end }];
      for (const part of parts.filter((p) => p.start < p.end)) {
        const overlap = windows.find((w) => part.start < w.end && w.start < part.end);
        if (overlap) fail(`“${group.name}”的“${slot.name}”与“${overlap.name}”自动时间段重叠，请调整或设为手动。`);
        windows.push({ ...part, name: slot.name });
      }
    }
  }
  for (let i = 0; i < groups.length; i += 1) for (let j = i + 1; j < groups.length; j += 1) {
    if ((touched.has(groups[i].id) || touched.has(groups[j].id)) && sceneAutoRulesOverlap(groups[i].autoSwitch, groups[j].autoSwitch)) fail(`“${groups[i].name}”与“${groups[j].name}”的自动分组规则重叠，请明确日期或星期。`);
  }
}

export async function buildSceneSetupPlan(snapshot: SceneSetupSnapshot, raw: unknown): Promise<SceneSetupPlan> {
  const p = parseSceneSetupProposal(raw); const next = structuredClone(snapshot.scenes); const summary: SceneSetupPlan['summary'] = []; const warnings: string[] = [];
  const groupRefs = new Map<string, string>();
  const sameName = (items: { id: string; name?: string; title?: string }[], item: { id?: string; name?: string; title?: string }) => {
    if (item.id && !items.some((x) => x.id === item.id)) fail('要修改的场景对象不存在或不属于此父对象。');
    const name = item.name ?? item.title;
    if (name !== undefined && items.some((x) => x.id !== item.id && (x.name || x.title) === name)) fail('已有同名场景对象，请指定真实 ID 或改名。');
  };
  const upsert = <T extends { id: string }>(items: T[], value: T) => { const index = items.findIndex((x) => x.id === value.id); if (index < 0) items.push(value); else items[index] = value; };
  for (const g of p.groups) {
    if (next.groups.some((item) => item.id === g.ref && g.id !== g.ref)) fail('临时引用与现有分组 ID 冲突。');
    sameName(next.groups, g); const id = g.id || `scene-setup-${crypto.randomUUID()}`; groupRefs.set(g.ref, id);
    const oldGroup = next.groups.find((x) => x.id === id);
    const group: SceneGroup = { ...(oldGroup || { timeSlots: [], autoSwitch: { mode: 'disabled' } }), id,
      name: g.name ?? oldGroup?.name ?? fail('新增分组必须提供名称。'), ...(g.autoSwitch ? { autoSwitch: g.autoSwitch } : {}) };
    if (!oldGroup || group.name !== oldGroup.name || !sceneSetupSame(group.autoSwitch, oldGroup.autoSwitch)) {
      summary.push({ label: `场景组：${group.name}`, detail: `${g.id ? '修改' : '新增'}；${sceneRuleLabel(group.autoSwitch)}` });
    }
    for (const s of g.timeSlots) {
      sameName(group.timeSlots, s); const slotId = s.id || `scene-slot-${crypto.randomUUID()}`; const oldSlot = group.timeSlots.find((x) => x.id === slotId);
      const clock = (value?: string, original?: string) => value === undefined
        ? original ?? fail('新增时段必须提供起止时间。') : `${value.slice(0, 2)}:${value.slice(2)}`;
      const slot = { ...(oldSlot || { cards: [] }), id: slotId,
        name: s.name ?? oldSlot?.name ?? fail('新增时段必须提供名称。'),
        icon: s.icon ?? oldSlot?.icon ?? fail('新增时段必须提供 emoji。'),
        ...(s.uiIcon !== undefined ? { uiIcon: s.uiIcon } : {}),
        startTime: clock(s.startTime, oldSlot?.startTime), endTime: clock(s.endTime, oldSlot?.endTime),
        ...(s.disableAutoSwitch !== undefined ? { disableAutoSwitch: s.disableAutoSwitch } : {}) };
      if (!sceneSetupSame(oldSlot, slot)) {
        summary.push({ label: `${group.name} / ${slot.name}`, icon: slot.icon, uiIcon: slot.uiIcon,
          detail: `${slot.startTime}—${slot.endTime}${slot.endTime < slot.startTime ? '（次日）' : ''}；${slot.disableAutoSwitch ? '手动选择' : '按时自动切换'}` });
      }
      for (const c of s.cards) {
        sameName(slot.cards, c); const cardId = c.id || `scene-card-${crypto.randomUUID()}`; const old = slot.cards.find((x) => x.id === cardId);
        if (old && old.type !== c.type) fail('修改卡片类型请使用场景编辑器，本技能保留既有卡片类型。');
        if (old?.type === 'principle' && old.principleSource && old.principleSource !== 'manual') fail('原则库或随机原则卡片请使用场景编辑器，避免改变原有来源。');
        let detail = '无动作说明 / 休息缓冲'; let action: SceneCardData['action'] = { type: 'none' };
        if (c.type === 'timer') {
          const category = snapshot.structure.categories.find((cat) => !cat.isArchived && cat.activities.some((a) => a.id === c.activityId && !a.isArchived));
          const activity = category?.activities.find((a) => a.id === c.activityId);
          if (!category || !activity) fail('计时卡片引用的活动不存在或已归档。');
          action = { ...old?.action, type: 'startTimer', activityId: activity.id, categoryId: category.id };
          detail = `计时入口：${category.name} / ${activity.name}`;
          const ruleScopes = snapshot.structure.autoLinkRules.filter((r) => r.activityId === activity.id).map((r) => snapshot.structure.scopes.find((scope) => scope.id === r.scopeId)?.name).filter(Boolean);
          if (ruleScopes.length) detail += `；已有领域关联规则：${ruleScopes.join('、')}`;
        }
        if (c.type === 'todo') {
          const todo = snapshot.structure.todos.find((t) => t.id === c.todoId);
          if (!todo || todo.isCompleted || todo.abandonedAt || snapshot.structure.todoCategories.some((cat) => cat.id === todo.categoryId && cat.isArchived)) fail('待办卡片引用的任务不存在、已结束或已归档。');
          const parent = todo.parentTodoId ? snapshot.structure.todos.find((t) => t.id === todo.parentTodoId) : undefined;
          if (parent?.isCompleted || parent?.abandonedAt) fail('此子待办的主任务已经结束，请先核对任务状态。');
          const candidates = [todo, ...(parent ? [parent] : [])];
          if (!candidates.some((t) => snapshot.structure.categories.some((cat) => !cat.isArchived && (!t.linkedCategoryId || t.linkedCategoryId === cat.id) && cat.activities.some((a) => a.id === t.linkedActivityId && !a.isArchived)))) fail('待办尚未关联可用活动，请先完善活动关联后再设置待办卡片。');
          action = { ...old?.action, type: 'startTodo', todoId: todo.id }; detail = `待办入口：${todo.title}`;
          const scopeNames = (todo.defaultScopeIds ?? parent?.defaultScopeIds ?? []).map((id) => snapshot.structure.scopes.find((scope) => scope.id === id)?.name).filter(Boolean);
          if (scopeNames.length) detail += `；待办默认领域：${scopeNames.join('、')}`;
        }
        const value: SceneCardData = { ...old, id: cardId, type: c.type, title: c.title, icon: c.icon, uiIcon: c.uiIcon, action,
          ...(c.frontText !== undefined ? { frontText: c.frontText } : {}), ...(c.backText !== undefined ? { backText: c.backText } : {}),
          ...(c.autoEnterFocus !== undefined ? { autoEnterFocus: c.autoEnterFocus } : {}), ...(c.type === 'principle' ? { principleSource: 'manual' } : {}) };
        const notes = [c.frontText !== undefined ? `正面：${c.frontText || '留空'}` : '', c.backText !== undefined ? `背面：${c.backText || '留空'}` : ''].filter(Boolean).join('；');
        upsert(slot.cards, value); summary.push({ label: `卡片：${c.title}`, icon: c.icon, uiIcon: c.uiIcon, detail: `${group.name} / ${slot.name}；${detail}${value.autoEnterFocus ? '；点击后进入专注' : ''}${value.action.launchApp ? `；沿用已有应用启动：${value.action.appName || '关联应用'}` : ''}${notes ? `；${notes}` : ''}` });
      }
      upsert(group.timeSlots, slot);
    }
    upsert(next.groups, group);
  }
  if (p.switchMode) next.switchMode = p.switchMode;
  if (p.activeGroupRef) {
    const id = groupRefs.get(p.activeGroupRef) || p.activeGroupRef;
    if (!next.groups.some((g) => g.id === id)) fail('要激活的场景组不存在。'); next.activeGroupId = id;
  }
  const touched = new Set(p.groups.map((g) => groupRefs.get(g.ref)!));
  if (p.switchMode === 'auto') next.groups.forEach((g) => touched.add(g.id));
  validateSceneSetupSchedule(next.groups, touched, warnings);
  summary.unshift({ label: '场景切换', detail: `分组${next.switchMode === 'auto' ? '自动' : '手动'}切换${p.switchMode ? '（本方案明确设置）' : '（保持原设置）'}；默认分组：${next.groups.find((g) => g.id === next.activeGroupId)?.name}` });
  if (next.switchMode === 'manual' && p.groups.some((g) => g.autoSwitch && g.autoSwitch.mode !== 'disabled')) warnings.push('当前仍为手动分组模式；已配置的星期/日期规则在启用自动分组后生效。');
  const changes = next.groups.flatMap((after) => { const before = snapshot.scenes.groups.find((g) => g.id === after.id) || null; return sceneSetupSame(before, after) ? [] : [{ id: after.id, before, after }]; });
  const pick = (state: SceneGroupState) => ({ switchMode: state.switchMode, activeGroupId: state.activeGroupId });
  const switching = { before: pick(snapshot.scenes), after: pick(next) };
  if (!changes.length && sceneSetupSame(switching.before, switching.after)) fail('方案与当前场景相同，无需重复设置。');
  return { id: crypto.randomUUID(), version: 1, skillId: 'time_blocks', title: p.title, createdAt: Date.now(), baseScene: structuredClone(snapshot.scenes), baseStructureRevision: await activitySetupRevision(snapshot.structure), changes, switching, summary, warnings: [...new Set(warnings)], status: 'pending' };
}

export function sceneRuleLabel(rule?: SceneGroupAutoSwitchConfig): string {
  if (!rule || rule.mode === 'disabled') return '不按日期自动切换';
  if (rule.mode === 'dateRange') return `日期 ${rule.startDate}—${rule.endDate}`;
  if (rule.mode === 'customWeekdays') return `星期 ${(rule.weekdays || []).map((d) => ['日', '一', '二', '三', '四', '五', '六'][d]).join('、')}`;
  return rule.mode === 'weekday' ? '周一至周五' : '周六、周日';
}
