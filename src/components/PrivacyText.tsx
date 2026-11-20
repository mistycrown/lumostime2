/**
 * @file PrivacyText.tsx
 * @input Original display text and its privacy placeholder kind
 * @output Equal-length examples in privacy mode; original text otherwise
 * @pos Component (Privacy)
 * @updated 2026-11-20: Masks display text and read-only editor values without modifying drafts or stored data.
 */
import React from 'react';
import { usePrivacyText } from '../contexts/PrivacyTextContext';
import type { PrivacyTextKind } from '../utils/privacyPlaceholder';

export const PrivacyText = ({ children, kind = 'todo' }: { children: string | undefined | null; kind?: PrivacyTextKind }) => {
  const { protectText } = usePrivacyText();
  return <>{protectText(children || '', kind)}</>;
};

type PrivacyInputProps = React.ComponentPropsWithoutRef<'input'> & { privacyKind?: PrivacyTextKind };
export const PrivacyInput = React.forwardRef<HTMLInputElement, PrivacyInputProps>(({ privacyKind = 'todo', ...props }, ref) => {
  const { isPrivacyMode, protectText } = usePrivacyText();
  return <input {...props} ref={ref} value={typeof props.value === 'string' ? protectText(props.value, privacyKind) : props.value}
    readOnly={isPrivacyMode || props.readOnly} />;
});

type PrivacyTextareaProps = React.ComponentPropsWithoutRef<'textarea'>;
export const PrivacyTextarea = React.forwardRef<HTMLTextAreaElement, PrivacyTextareaProps>((props, ref) => {
  const { isPrivacyMode, protectText } = usePrivacyText();
  return <textarea {...props} ref={ref} value={typeof props.value === 'string' ? protectText(props.value, 'note') : props.value}
    readOnly={isPrivacyMode || props.readOnly} />;
});
