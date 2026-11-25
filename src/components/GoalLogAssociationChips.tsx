/**
 * @file GoalLogAssociationChips.tsx
 * @input Goal and progress-item associations for a log
 * @output Compact goal labels for timeline surfaces
 * @pos Component (Goal UI)
 */
import React from 'react';
import type { GoalLogAssociation } from '../utils/goalLogAssociations';

export const GoalLogAssociationChips: React.FC<{ associations: GoalLogAssociation[] }> = ({ associations }) => {
  if (associations.length === 0) return null;
  return <>
    {associations.map((association) => <span
      key={`${association.goalId}-${association.itemId}`}
      className="inline-flex max-w-full items-center gap-1 rounded border border-stone-200 bg-stone-50/30 px-2 py-0.5 text-[10px] font-medium text-stone-500"
      title={`${association.goalTitle} / ${association.itemTitle}`}
    >
      <span aria-hidden="true" className="font-bold" style={{ color: association.color || undefined }}>◌</span>
      <span className="truncate">{association.goalTitle}</span>
      <span className="text-stone-300">/</span>
      <span className="truncate">{association.itemTitle}</span>
    </span>)}
  </>;
};
