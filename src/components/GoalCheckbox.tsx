/**
 * @file GoalCheckbox.tsx
 * @input Checked state, accessible label and toggle callback
 * @output Theme-compatible checkbox control for goal interactions
 * @pos Component (Goal UI)
 * @updated 2026-11-27: Supports full-row checkboxes with the same visual mark.
 */
import React from 'react';
import { Check } from 'lucide-react';

interface GoalCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  className?: string;
  color?: string;
  children?: React.ReactNode;
}

export const GoalCheckbox: React.FC<GoalCheckboxProps> = ({ checked, onChange, label, className = '', color = '#57534e', children }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={'inline-flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400/60 ' + className}
  >
    <span
      aria-hidden="true"
      style={checked ? { borderColor: color, backgroundColor: color } : undefined}
      className={'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ' + (checked ? 'text-white' : 'border-stone-300 bg-transparent text-transparent')}
    >
      <Check size={13} strokeWidth={2.5} />
    </span>
    {children}
  </button>
);
