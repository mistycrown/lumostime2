/**
 * @file FloatingMenuIcon.tsx
 * @input Floating-menu icon key and active UIIcon theme
 * @output UIIcon preview with the same Lucide fallback used by Android vector assets
 * @pos Component (Floating menu preferences)
 * @updated 2026-11-04: Replaces text symbols with shared theme icons and Lucide previews.
 */
import React from 'react';
import { Timer, Bot, NotebookPen, House, Zap, BookOpen, Search, Images } from 'lucide-react';
import { UIIcon } from './UIIcon';
import type { FloatingMenuIcon as FloatingMenuIconKey } from '../services/floatingQuickMenuConfig';
import { FLOATING_MENU_ICON_TYPES } from '../services/floatingQuickMenuIcons';

export const FLOATING_MENU_LUCIDE_ICONS = {
  timer: Timer, ai: Bot, backfill: NotebookPen, home: House,
  punch: Zap, review: BookOpen, search: Search, gallery: Images
};

export const FloatingMenuIcon: React.FC<{ icon: FloatingMenuIconKey; size?: number }> = ({ icon, size = 22 }) => (
  <UIIcon type={FLOATING_MENU_ICON_TYPES[icon]} fallbackIcon={FLOATING_MENU_LUCIDE_ICONS[icon]} size={size} />
);
