/**
 * @file useMediaQuery.ts
 * @input A browser media query
 * @output Subscribed breakpoint/preferred-theme state with an SSR fallback
 * @pos Hook (Layout)
 * @updated 2026-11-09: Selects the desktop month workspace and follows live window/theme changes.
 */
import { useCallback, useSyncExternalStore } from 'react';

export const useMediaQuery = (query: string): boolean => {
  const subscribe = useCallback((notify: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener('change', notify);
    return () => media.removeEventListener('change', notify);
  }, [query]);
  const getSnapshot = useCallback(() => window.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
};
