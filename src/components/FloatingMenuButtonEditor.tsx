/**
 * @file FloatingMenuButtonEditor.tsx
 * @input Four device-local menu slots and current UIIcon theme
 * @output Immediate custom action, order, visibility and icon changes
 * @pos Component (Floating menu preferences)
 * @updated 2026-11-04: Adds flat button customization with shared dropdowns and theme-aware previews.
 */
import React, { useRef, useState } from 'react';
import { ArrowUp, ArrowDown, RotateCcw } from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import { FloatingMenuIcon } from './FloatingMenuIcon';
import type { ToastType } from './Toast';
import {
  DEFAULT_FLOATING_MENU_SLOTS, FLOATING_MENU_ACTIONS, readFloatingMenuSlots,
  resolveFloatingMenuIcon, type FloatingMenuSlot, type FloatingMenuIcon as IconKey
} from '../services/floatingQuickMenuConfig';
import { saveFloatingMenuSlots } from '../services/floatingQuickMenuSync';

const ICON_OPTIONS: Array<{ value: IconKey; label: string }> = [
  { value: 'timer', label: '计时' }, { value: 'ai', label: 'AI' },
  { value: 'backfill', label: '补记' }, { value: 'home', label: '首页' },
  { value: 'punch', label: '闪电' }, { value: 'review', label: '回顾' },
  { value: 'search', label: '搜索' }, { value: 'gallery', label: '图片' }
];
const focusStyle = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2';

export const FloatingMenuButtonEditor: React.FC<{ onToast: (type: ToastType, message: string) => void }> = ({ onToast }) => {
  const [slots, setSlots] = useState(readFloatingMenuSlots);
  const [editingIcon, setEditingIcon] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const save = async (next: readonly FloatingMenuSlot[]) => {
    if (savingRef.current) return;
    if (next.every(slot => slot.action === 'none')) {
      onToast('info', '至少保留一个快捷按钮');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      setSlots(await saveFloatingMenuSlots(next));
    } catch (error) {
      console.error('[FloatingMenuButtonEditor] Save failed', error);
      onToast('error', '保存快捷按钮失败，请重试');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const update = (index: number, patch: Partial<FloatingMenuSlot>) => {
    void save(slots.map((slot, position) => position === index ? { ...slot, ...patch } : slot));
  };
  const move = (index: number, direction: -1 | 1) => {
    const next = [...slots];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    setEditingIcon(null);
    void save(next);
  };

  return (
    <div className="px-1">
      <div className="flex items-center justify-between py-2">
        <h4 className="text-xs font-bold text-stone-500">快捷按钮</h4>
        <button type="button" disabled={saving} onClick={() => { setEditingIcon(null); void save(DEFAULT_FLOATING_MENU_SLOTS); }}
          className={`flex items-center gap-1 rounded px-2 py-1 text-xs text-stone-500 disabled:opacity-40 ${focusStyle}`}>
          <RotateCcw size={12} />恢复默认
        </button>
      </div>
      {slots.map((slot, index) => (
        <div key={index} className="border-t border-stone-200/70 py-3">
          <div className="flex items-center gap-2">
            <span className="w-4 text-xs tabular-nums text-stone-400">{index + 1}</span>
            <button type="button" aria-label={`按钮 ${index + 1} 的图标`} aria-expanded={editingIcon === index}
              disabled={saving || slot.action === 'none'} onClick={() => setEditingIcon(editingIcon === index ? null : index)}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-stone-600 disabled:opacity-30 ${focusStyle}`}>
              <FloatingMenuIcon icon={resolveFloatingMenuIcon(slot)} />
            </button>
            <div className="min-w-0 flex-1">
              <CustomSelect ariaLabel={`按钮 ${index + 1} 的功能`} value={slot.action} disabled={saving}
                options={FLOATING_MENU_ACTIONS.map(action => ({ value: action.value, label: action.label }))}
                onChange={action => update(index, { action: action as FloatingMenuSlot['action'] })} renderDropdownInPortal />
            </div>
            <button type="button" aria-label={`上移按钮 ${index + 1}`} disabled={saving || index === 0} onClick={() => move(index, -1)}
              className={`rounded p-1.5 text-stone-500 disabled:opacity-20 ${focusStyle}`}><ArrowUp size={15} /></button>
            <button type="button" aria-label={`下移按钮 ${index + 1}`} disabled={saving || index === slots.length - 1} onClick={() => move(index, 1)}
              className={`rounded p-1.5 text-stone-500 disabled:opacity-20 ${focusStyle}`}><ArrowDown size={15} /></button>
          </div>
          {editingIcon === index && (
            <div role="group" aria-label={`按钮 ${index + 1} 的图标选择`} className="mt-3 grid grid-cols-3 gap-2">
              <button type="button" disabled={saving} aria-pressed={slot.icon === 'auto'}
                onClick={() => update(index, { icon: 'auto' })}
                className={`rounded-lg border px-2 py-2 text-xs text-stone-600 ${slot.icon === 'auto' ? 'border-stone-400 bg-stone-100' : 'border-transparent'} ${focusStyle}`}>跟随功能</button>
              {ICON_OPTIONS.map(icon => (
                <button key={icon.value} type="button" disabled={saving} aria-pressed={slot.icon === icon.value}
                  onClick={() => update(index, { icon: icon.value })}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs text-stone-600 ${slot.icon === icon.value ? 'border-stone-400 bg-stone-100' : 'border-transparent'} ${focusStyle}`}>
                  <FloatingMenuIcon icon={icon.value} size={18} />{icon.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
