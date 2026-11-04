/**
 * @file FloatingWindowPreferences.tsx
 * @updated 2026-11-04: Exposes custom menu buttons while experimental mode is enabled.
 * @input Toast callback and device-local floating menu preference
 * @output Explicit development opt-in and immediate return to classic mode
 * @pos Component (Android preferences)
 * @updated 2026-11-03: Adds a default-off experimental menu switch with confirmation.
 */
import React, { useRef, useState } from 'react';
import { ConfirmModal } from './ConfirmModal';
import { FloatingMenuButtonEditor } from './FloatingMenuButtonEditor';
import { ToastType } from './Toast';
import { isFloatingQuickMenuEnabled, setFloatingQuickMenuEnabled } from '../services/floatingWindowPreferences';

export const FloatingWindowPreferences: React.FC<{
  onToast: (type: ToastType, message: string) => void;
}> = ({ onToast }) => {
  const [enabled, setEnabled] = useState(isFloatingQuickMenuEnabled);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const applyMode = async (nextEnabled: boolean) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setShowConfirmation(false);
    try {
      await setFloatingQuickMenuEnabled(nextEnabled);
      setEnabled(nextEnabled);
      onToast('success', nextEnabled ? '已开启新版悬浮球（开发中）' : '已恢复旧版悬浮球');
    } catch (error) {
      console.error('[FloatingWindowPreferences] Failed to change mode', error);
      onToast('error', '切换悬浮球模式失败，请重试');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="text-[10px] font-bold text-stone-400 uppercase tracking-wider pl-2">悬浮球</h3>
      <div className="flex items-center justify-between gap-3 p-4 bg-white rounded-2xl shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-bold text-stone-700">新版悬浮球</h4>
            <span className="text-[10px] text-stone-500 border border-stone-200 rounded px-1.5 py-0.5">开发中</span>
          </div>
          <p className="text-xs text-stone-400 mt-1">默认使用旧版，新版开发中</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="新版悬浮球（开发中）"
          aria-checked={enabled}
          disabled={saving}
          onClick={() => enabled ? void applyMode(false) : setShowConfirmation(true)}
          className={`flex-shrink-0 w-12 h-7 rounded-full transition-colors flex items-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2 disabled:opacity-50 ${enabled ? 'bg-stone-800' : 'bg-stone-200'}`}
        >
          <span className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0'}`} />
        </button>
      </div>
      {enabled && <FloatingMenuButtonEditor onToast={onToast} />}
      <ConfirmModal
        isOpen={showConfirmation}
        onClose={() => setShowConfirmation(false)}
        onConfirm={() => void applyMode(true)}
        type="info"
        title="新版悬浮球仍在开发中"
        description="开启后，点击悬浮球将展开快捷菜单，结束计时需再点击对应按钮；没有计时时显示空闲。快捷按钮可自定义，功能仍在开发中，可随时关闭开关恢复旧版。此开关不会自动开启悬浮球。"
        confirmText="仍要体验"
        cancelText="保留旧版"
      />
    </div>
  );
};
