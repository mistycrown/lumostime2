/**
 * @file GoalCheckbox.tsx
 * @input Checked state, accessible label and toggle callback
 * @output Theme-compatible checkbox control for goal interactions
 * @pos Component (Goal UI)
 */
import React from 'react';
import { Check } from 'lucide-react';

interface GoalCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  className?: string;
  color?: string;
}

export const GoalCheckbox: React.FC<GoalCheckboxProps> = ({ checked, onChange, label, className = '', color = '#57534e' }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    style={checked ? { borderColor: color, backgroundColor: color } : undefined}
    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400/60 ${checked ? 'text-white' : 'border-stone-300 bg-transparent text-transparent hover:border-stone-500'} ${className}`}
  >
    <Check size={13} strokeWidth={2.5} aria-hidden="true" />
  </button>
);
