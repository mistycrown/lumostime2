/**
 * @file TodoCategoryMarker.tsx
 * @input Stored Todo category color and optional category identity
 * @output A compact category-colored vertical guide for scheduling task rows
 * @pos Component (Todo scheduling)
 * @updated 2026-11-12: Replaces sidebar grip icons with the Todo category's own color.
 */
import React from 'react';
import { getColorHexForCharts } from '../utils/colorAdapterUtils';

export const TodoCategoryMarker: React.FC<{ color?: string; categoryId?: string }> = ({ color, categoryId }) => <span data-todo-category-marker={categoryId || ''} aria-hidden="true"
  className="inline-block h-3 w-[2px] shrink-0 rounded-full" style={{ backgroundColor: getColorHexForCharts(color || '') }} />;
