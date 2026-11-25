/**
 * @file goalProgressColor.ts
 * @input Stored goal colors and the application's built-in swatches
 * @output The selected goal accent and its display color
 * @pos Utility (Goal appearance)
 */
import { COLOR_OPTIONS } from '../constants';
import type { GoalV2 } from '../types';
import { normalizeHexColor } from './colorUtils';

const builtInColors = new Set(COLOR_OPTIONS.map(({ hex }) => hex));

export function softenGoalProgressColor(color: string): string {
  return builtInColors.has(color) ? color + '99' : color;
}

export function getSelectedGoalProgressColor(goal: Pick<GoalV2, 'progressColor' | 'backgroundColor'>): string | undefined {
  // A selection made in the previous appearance UI belongs on the progress graphics.
  const previousColor = goal.backgroundColor?.trim();
  const previousOption = COLOR_OPTIONS.find(({ bg, text }) => bg + ' ' + text === previousColor);
  return previousOption?.hex || (previousColor ? normalizeHexColor(previousColor) : null) || goal.progressColor;
}

export function getGoalProgressColor(goal: Pick<GoalV2, 'progressColor' | 'backgroundColor'>): string | undefined {
  const selectedColor = getSelectedGoalProgressColor(goal);
  return selectedColor ? softenGoalProgressColor(normalizeHexColor(selectedColor) || selectedColor) : undefined;
}
