/**
 * @file DesktopViewMenu.tsx
 * @input View choices and their existing page callbacks
 * @output Active-page controls in the persistent desktop navigation menu
 * @pos Component (Navigation)
 * @updated 2026-11-09: Moves wide-screen view switches out of mobile floating controls.
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';

export interface DesktopViewMenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  onClick: () => void;
}

export const DesktopViewMenu: React.FC<{ label: string; items: DesktopViewMenuItem[] }> = ({ label, items }) => {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.getElementById('desktop-view-menu')), []);
  if (!host) return null;
  return createPortal(
    <div className="desktop-view-menu-content" role="group" aria-label={label}>
      <div className="desktop-nav-caption" aria-hidden="true">{label}</div>
      {items.map(({ id, label: itemLabel, icon: Icon, active, onClick }) => (
        <button key={id} type="button" className="desktop-nav-tool desktop-view-choice" aria-label={itemLabel}
          title={itemLabel} aria-pressed={active} onClick={onClick}>
          <Icon size={16} strokeWidth={1.5} aria-hidden="true" /><span>{itemLabel}</span>
        </button>
      ))}
    </div>, host
  );
};
