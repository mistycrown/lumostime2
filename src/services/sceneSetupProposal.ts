/**
 * @file sceneSetupProposal.ts
 * @updated 2026-11-18: Applies typed card edits and explicit per-slot deletions in a reversible preview.
 * @updated 2026-11-18: Applies partial edits to existing groups and slots before validating the resulting schedule.
 * @input Strict scene proposal and current activity/scene snapshots
 * @output Stable scene changes, actionable references and time/auto-rule validation
 * @pos Service (Settings Assistant Skills)
 * @updated 2026-11-09: Validates overnight blocks and preserves unrequested scene configuration.
 */
import type { SceneGroup, SceneGroupAutoSwitchConfig, SceneGroupState } from '../types';
import type { SceneCardTarget, SceneSetupPlan, SceneSetupProposal, SceneSetupSnapshot } from '../types/sceneSetup';
import { isActivitySetupEmoji, isActivitySetupUIIcon } from './activitySetupIcons';
import { activitySetupRevision } from './activitySetupProposal';
import { buildSceneSetupCard, parseSceneSetupCardFields, sceneSetupCardTitle, SceneSetupProposalError } from './sceneSetupCards';
export { SceneSetupProposalError } from './sceneSetupCards';

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 120): v is string => typeof v === 'string' && !!v.trim() && v.length <= max;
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
  let deletionCount = 0;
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
      const s = exact(rawSlot, ['ref', 'id', 'name', 'icon', 'uiIcon', 'startTime', 'endTime', 'disableAutoSwitch', 'cards', 'deleteCardIds']); const slotIdentity = entity(s, `group:${g.id || g.ref}`);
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
        if (!object(rawCard)) return fail('场景卡片必须是对象。');
        const cardIdentity = entity(rawCard, `group:${g.id || g.ref}/slot:${s.id || s.ref}`);
        const fields = parseSceneSetupCardFields(rawCard);
        if (!cardIdentity.id && !fields.type) return fail('新增场景卡片必须指定类型。');
        return { ...cardIdentity, ...fields };
      });
      const deleteCardIds = list(s.deleteCardIds === undefined ? [] : s.deleteCardIds, 16).map((id) =>
        text(id, 150) ? id : fail('删除卡片必须提供真实 ID。'));
      if (deleteCardIds.length && (isNew || new Set(deleteCardIds).size !== deleteCardIds.length
        || cards.some((card) => card.id && deleteCardIds.includes(card.id)))) return fail('删除必须指定现有时段的卡片，同一卡片不能重复删除或同时修改。');
      deletionCount += deleteCardIds.length;
      return { ...slotIdentity, ...(typeof name === 'string' ? { name: name.trim() } : {}),
        ...(typeof icon === 'string' ? { icon } : {}), ...(typeof uiIcon === 'string' ? { uiIcon } : {}),
        ...(typeof startTime === 'string' ? { startTime } : {}), ...(typeof endTime === 'string' ? { endTime } : {}),
        ...(typeof s.disableAutoSwitch === 'boolean' ? { disableAutoSwitch: s.disableAutoSwitch } : {}),
        ...(deleteCardIds.length ? { deleteCardIds } : {}), cards };
    });
    return { ...identity, ...(typeof groupName === 'string' ? { name: groupName.trim() } : {}),
      ...(g.autoSwitch !== undefined ? { autoSwitch: autoRule(g.autoSwitch) } : {}), timeSlots };
  });
  if (refs.size + deletionCount > 100 || (!groups.length && data.switchMode === undefined && data.activeGroupRef === undefined)) return fail();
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

export function validateSceneSetupChanges(before: SceneGroupState, after: SceneGroupState, warnings: string[]): void {
  const timing = (group?: SceneGroup) => group && {
    autoSwitch: group.autoSwitch,
    slots: group.timeSlots.map(({ id, startTime, endTime, disableAutoSwitch }) => ({ id, startTime, endTime, disableAutoSwitch }))
  };
  const activatingAuto = before.switchMode !== 'auto' && after.switchMode === 'auto';
  const touched = after.groups.filter((group) => activatingAuto
    || !sceneSetupSame(timing(before.groups.find((old) => old.id === group.id)), timing(group)));
  validateSceneSetupSchedule(after.groups, new Set(touched.map((group) => group.id)), warnings);
}

export async function buildSceneSetupPlan(snapshot: SceneSetupSnapshot, raw: unknown): Promise<SceneSetupPlan> {
  const p = parseSceneSetupProposal(raw); const next = structuredClone(snapshot.scenes); const summary: SceneSetupPlan['summary'] = []; const warnings: string[] = [];
  const groupRefs = new Map<string, string>();
  const usedTargets = new Set<SceneCardTarget>();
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
      for (const id of s.deleteCardIds ?? []) {
        const index = slot.cards.findIndex((card) => card.id === id);
        if (index < 0) fail('要删除的卡片不存在或不属于此时段。');
        const [removed] = slot.cards.splice(index, 1);
        summary.push({ label: `删除卡片：${sceneSetupCardTitle(removed)}`, icon: removed.icon, uiIcon: removed.uiIcon,
          detail: `${group.name} / ${slot.name}` });
      }
      for (const patch of s.cards) {
        const old = patch.id ? slot.cards.find((card) => card.id === patch.id) : undefined;
        if (patch.id && !old) fail('要修改的卡片不存在或不属于此时段。');
        const { card, detail } = buildSceneSetupCard(patch, old, snapshot, usedTargets);
        if (sceneSetupSame(old, card)) continue;
        upsert(slot.cards, card);
        const descriptions = [`${group.name} / ${slot.name}`, detail];
        if (patch.frontText !== undefined) descriptions.push(`正面：${patch.frontText || '留空'}`);
        if (patch.backText !== undefined) descriptions.push(`背面：${patch.backText || '留空'}`);
        if (patch.fallbackText !== undefined) descriptions.push(`备用文字：${patch.fallbackText || '留空'}`);
        if (patch.color !== undefined) descriptions.push(`颜色：${patch.color}`);
        if (patch.autoEnterFocus !== undefined) descriptions.push(patch.autoEnterFocus ? '点击后进入专注' : '关闭自动进入专注');
        summary.push({ label: `${old ? '修改' : '新增'}卡片：${sceneSetupCardTitle(card)}`, icon: card.icon, uiIcon: card.uiIcon,
          detail: descriptions.join('；') });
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
  validateSceneSetupChanges(snapshot.scenes, next, warnings);
  summary.unshift({ label: '场景切换', detail: `分组${next.switchMode === 'auto' ? '自动' : '手动'}切换${p.switchMode ? '（本方案明确设置）' : '（保持原设置）'}；默认分组：${next.groups.find((g) => g.id === next.activeGroupId)?.name}` });
  if (next.switchMode === 'manual' && p.groups.some((g) => g.autoSwitch && g.autoSwitch.mode !== 'disabled')) warnings.push('当前仍为手动分组模式；已配置的星期/日期规则在启用自动分组后生效。');
  const changes = next.groups.flatMap((after) => { const before = snapshot.scenes.groups.find((g) => g.id === after.id) || null; return sceneSetupSame(before, after) ? [] : [{ id: after.id, before, after }]; });
  const pick = (state: SceneGroupState) => ({ switchMode: state.switchMode, activeGroupId: state.activeGroupId });
  const switching = { before: pick(snapshot.scenes), after: pick(next) };
  if (!changes.length && sceneSetupSame(switching.before, switching.after)) fail('方案与当前场景相同，无需重复设置。');
  return { id: crypto.randomUUID(), version: 1, skillId: 'time_blocks', title: p.title, createdAt: Date.now(), baseScene: structuredClone(snapshot.scenes),
    baseStructureRevision: await activitySetupRevision(snapshot.structure), ...(usedTargets.size ? { cardTargets: [...usedTargets] } : {}),
    changes, switching, summary, warnings: [...new Set(warnings)], status: 'pending' };
}

export function sceneRuleLabel(rule?: SceneGroupAutoSwitchConfig): string {
  if (!rule || rule.mode === 'disabled') return '不按日期自动切换';
  if (rule.mode === 'dateRange') return `日期 ${rule.startDate}—${rule.endDate}`;
  if (rule.mode === 'customWeekdays') return `星期 ${(rule.weekdays || []).map((d) => ['日', '一', '二', '三', '四', '五', '六'][d]).join('、')}`;
  return rule.mode === 'weekday' ? '周一至周五' : '周六、周日';
}
