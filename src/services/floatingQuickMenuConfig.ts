/**
 * @file floatingQuickMenuConfig.ts
 * @input Device-local menu slots and supported action/icon identifiers
 * @output Validated four-slot configuration shared by preferences and Android sync
 * @pos Service (Floating window configuration)
 * @updated 2026-11-04: Adds configurable actions, ordering, hidden slots and theme-aware icon choices.
 */
export const FLOATING_MENU_CONFIG_KEY = 'floating_window_quick_menu_buttons';
export const FLOATING_MENU_CONFIG_CHANGED_EVENT = 'lumostime:floating-menu-config-changed';

export const FLOATING_MENU_ACTIONS = [
  { value: 'timer', label: '当前计时', icon: 'timer' },
  { value: 'open_ai_assistant', label: 'AI 助手', icon: 'ai' },
  { value: 'open_supplement_log', label: '补记', icon: 'backfill' },
  { value: 'return_app', label: '返回应用', icon: 'home' },
  { value: 'quick_punch', label: '快速打点', icon: 'punch' },
  { value: 'open_today_review', label: '今日回顾', icon: 'review' },
  { value: 'open_search', label: '搜索', icon: 'search' },
  { value: 'open_gallery', label: '画廊', icon: 'gallery' },
  { value: 'none', label: '隐藏', icon: 'timer' }
] as const;

export type FloatingMenuAction = typeof FLOATING_MENU_ACTIONS[number]['value'];
export type FloatingMenuIcon = typeof FLOATING_MENU_ACTIONS[number]['icon'];
export interface FloatingMenuSlot {
  action: FloatingMenuAction;
  icon: FloatingMenuIcon | 'auto';
}

export const DEFAULT_FLOATING_MENU_SLOTS: readonly FloatingMenuSlot[] = [
  { action: 'timer', icon: 'auto' },
  { action: 'open_ai_assistant', icon: 'auto' },
  { action: 'open_supplement_log', icon: 'auto' },
  { action: 'return_app', icon: 'auto' }
];

export const normalizeFloatingMenuSlots = (value: unknown): FloatingMenuSlot[] => {
  const slots = Array.isArray(value) ? value : [];
  const result = DEFAULT_FLOATING_MENU_SLOTS.map((fallback, index) => {
    const candidate = slots[index];
    if (!candidate || typeof candidate !== 'object') return { ...fallback };
    return {
      action: FLOATING_MENU_ACTIONS.some(item => item.value === candidate.action) ? candidate.action : fallback.action,
      icon: candidate.icon === 'auto' || FLOATING_MENU_ACTIONS.some(item => item.icon === candidate.icon) ? candidate.icon : 'auto'
    } as FloatingMenuSlot;
  });
  if (result.every(slot => slot.action === 'none')) result[0] = { ...DEFAULT_FLOATING_MENU_SLOTS[0] };
  return result;
};

export const readFloatingMenuSlots = (): FloatingMenuSlot[] => {
  try {
    return normalizeFloatingMenuSlots(JSON.parse(localStorage.getItem(FLOATING_MENU_CONFIG_KEY) || 'null'));
  } catch {
    return normalizeFloatingMenuSlots(null);
  }
};

export const resolveFloatingMenuIcon = (slot: FloatingMenuSlot): FloatingMenuIcon => (
  slot.icon === 'auto' ? FLOATING_MENU_ACTIONS.find(item => item.value === slot.action)!.icon : slot.icon
);
