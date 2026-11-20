/**
 * @file PrivacyTextContext.tsx
 * @input Privacy mode and original presentation text
 * @output Stable example names shared by all privacy-aware display components
 * @pos Context (Privacy presentation)
 * @updated 2026-11-20: Keeps presentation masking separate from editable and persisted application state.
 */
import React, { createContext, useContext, useMemo, useRef } from 'react';
import { privacyPlaceholder, PrivacyTextKind } from '../utils/privacyPlaceholder';

const PrivacyTextContext = createContext({
  isPrivacyMode: false,
  protectText: (text: string, _kind?: PrivacyTextKind) => text
});

export const usePrivacyText = () => useContext(PrivacyTextContext);

export const PrivacyTextProvider = ({ isPrivacyMode, children }: { isPrivacyMode: boolean; children: React.ReactNode }) => {
  const exampleNumbers = useRef(new Map<PrivacyTextKind, Map<string, number>>());
  const value = useMemo(() => ({
    isPrivacyMode,
    protectText: (text: string, kind: PrivacyTextKind = 'todo') => {
      if (!isPrivacyMode || !text.trim()) return text;
      let numbers = exampleNumbers.current.get(kind);
      if (!numbers) {
        numbers = new Map();
        exampleNumbers.current.set(kind, numbers);
      }
      let index = numbers.get(text);
      if (index === undefined) {
        index = numbers.size + 1;
        numbers.set(text, index);
      }
      return privacyPlaceholder(text, kind, index);
    }
  }), [isPrivacyMode]);

  return <PrivacyTextContext.Provider value={value}>{children}</PrivacyTextContext.Provider>;
};
