/**
 * @file SettingsAssistantOnboardingDialog.tsx
 * @input Program-detected initial data, explicit user choices and cleanup status
 * @output Accessible local-only first-use dialog before any model request
 * @pos Component (Settings Assistant Onboarding)
 * @updated 2026-11-16: Offers seed cleanup or retention without implicit selection on close.
 */
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { getAIChatTheme } from './AIBackfillChatTheme';

export function SettingsAssistantOnboardingDialog({ visible, busy, error, onChoose, onDismiss, theme = getAIChatTheme(true, false) }: {
  visible: boolean; busy: boolean; error: string; onChoose: (choice: 'keep' | 'clear') => void; onDismiss: () => void;
  theme?: Pick<ReturnType<typeof getAIChatTheme>, 'panelBg' | 'textPrimary' | 'textMuted'>;
}) {
  const keepButton = useRef<HTMLButtonElement>(null);
  const close = useRef(onDismiss); close.current = onDismiss;
  useEffect(() => {
    if (!visible) return;
    const previous = document.activeElement;
    keepButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); }
      if (event.key === 'Tab') {
        event.preventDefault();
        const buttons = Array.from(keepButton.current?.closest('[role="dialog"]')?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
        const index = buttons.findIndex((button) => button === document.activeElement);
        if (buttons.length) buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('keydown', onKey, true); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, [visible]);
  if (!visible) return null;
  const button = 'rounded-md border border-stone-300 px-4 py-2.5 text-sm disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500';
  return <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/25 p-5" data-settings-onboarding>
    <section role="dialog" aria-modal="true" aria-labelledby="settings-onboarding-title" aria-describedby="settings-onboarding-description" className="relative w-full max-w-md rounded-xl p-6 shadow-lg" style={{ backgroundColor: theme.panelBg, color: theme.textPrimary }}>
      <button type="button" aria-label="稍后选择" disabled={busy} onClick={onDismiss} style={{ color: theme.textMuted }} className="absolute right-4 top-4 rounded p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500"><X size={18} /></button>
      <h2 id="settings-onboarding-title" className="mb-4 pr-8 text-base font-semibold">先处理自带示例数据</h2>
      <p id="settings-onboarding-description" className="text-sm leading-7">检测到默认标签和初始数据。是否先清空自带的示例记录、标签、领域、待办、目标和自动日课示例，再开始设置？已修改或被个人内容引用的项目会保留。</p>
      {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
      {busy && <p role="status" className="mt-3 text-sm">正在处理，请稍候…</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button ref={keepButton} type="button" disabled={busy} onClick={() => onChoose('keep')} className={button}>保留示例并继续</button>
        <button type="button" disabled={busy} onClick={() => onChoose('clear')} className={button}>清空示例并继续</button>
      </div>
    </section>
  </div>;
}
