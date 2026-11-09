/**
 * @file DesktopViewMenu.tsx
 * @updated 2026-11-09: Allows page-management actions alongside configurable view switches.
 * @updated 2026-11-09: Filters secondary view switches using desktop navigation preferences.
 * @input View choices and their existing page callbacks
 * @output Active-page controls in the persistent desktop navigation menu
 * @pos Component (Navigation)
 * @updated 2026-11-09: Moves wide-screen view switches out of mobile floating controls.
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import { useSettings, type DesktopSecondaryNavigationKey } from '../contexts/SettingsContext';

export interface DesktopViewMenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
  visibilityKey?: DesktopSecondaryNavigationKey;
  active?: boolean;
  onClick: () => void;
}

export const DesktopViewMenu: React.FC<{ label: string; items: DesktopViewMenuItem[] }> = ({ label, items }) => {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const { desktopNavigationVisibility } = useSettings();
  useEffect(() => setHost(document.getElementById('desktop-view-menu')), []);
  const visibleItems = items.filter((item) => !item.visibilityKey || desktopNavigationVisibility.secondary[item.visibilityKey]);
  if (!host || visibleItems.length === 0) return null;
  return createPortal(
    <div className="desktop-view-menu-content" role="group" aria-label={label}>
      <div className="desktop-nav-caption" aria-hidden="true">{label}</div>
      {visibleItems.map(({ id, label: itemLabel, icon: Icon, active, onClick }) => (
        <button key={id} type="button" className="desktop-nav-tool desktop-view-choice" aria-label={itemLabel}
          title={itemLabel} aria-pressed={active} onClick={onClick}>
          <Icon size={16} strokeWidth={1.5} aria-hidden="true" /><span>{itemLabel}</span>
        </button>
      ))}
    </div>, host
  );
};
