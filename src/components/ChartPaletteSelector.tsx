/**
 * @file ChartPaletteSelector.tsx
 * @input The selected activity statistic palette, custom sequences, and unlock state.
 * @output A reusable palette swatch selector for chart configuration surfaces.
 * @description Keeps the locked default and premium sequence options in one selector.
 * @updated 2026-09-20: Uses UTF-8 Chinese accessibility labels in every palette surface.
 */
import React from 'react';
import type { ActivityStatisticPaletteId, CustomChartPaletteSequence } from '../types';
import { getChartPaletteOptions } from '../utils/chartPalette';

interface ChartPaletteSelectorProps {
  value: ActivityStatisticPaletteId;
  onChange: (value: ActivityStatisticPaletteId) => void;
  customSequences?: CustomChartPaletteSequence[];
  unlocked?: boolean;
  compact?: boolean;
}

export const ChartPaletteSelector: React.FC<ChartPaletteSelectorProps> = ({ value, onChange, customSequences = [], unlocked = true, compact = false }) => (
  <div className={compact ? 'grid gap-1.5 [grid-template-columns:repeat(auto-fit,minmax(64px,1fr))]' : 'grid grid-cols-2 gap-2 sm:grid-cols-3'} aria-label="图表配色">
    {getChartPaletteOptions(customSequences, !unlocked).filter((palette) => unlocked || palette.id === 'default').map((palette) => (
      <button
        key={palette.id}
        type="button"
        onClick={() => onChange(palette.id)}
        aria-label={`选择${palette.label}配色`}
        aria-pressed={value === palette.id}
        className={`rounded-md border text-left transition-colors ${compact ? 'px-1.5 py-1.5' : 'px-2.5 py-2'} ${value === palette.id ? 'border-[#b16d4c] bg-[#f1e1d5]' : 'border-[#e0d6ca] bg-[#fffdfa] hover:border-[#c9b6a4]'}`}
      >
        <span className={`mb-1 overflow-hidden rounded-sm ${compact ? 'grid w-full grid-cols-6 gap-0.5' : 'flex h-3.5 gap-0.5'}`} aria-hidden="true">
          {palette.colors.slice(0, 6).map((color, index) => <span key={`${palette.id}-${index}`} className={`min-w-0 ${compact ? 'aspect-square' : 'h-3.5 flex-1'}`} style={{ backgroundColor: color }} />)}
        </span>
        <span className={`${compact ? 'text-[9px]' : 'text-[11px]'} ${value === palette.id ? 'font-medium text-[#8f4f32]' : 'text-[#766657]'}`}>{palette.label}</span>
      </button>
    ))}
  </div>
);
