/**
 * @file useResponsiveSidebar.ts
 * @input Viewport media-query changes and sidebar toggle actions
 * @output Independent mobile/desktop sidebar state, expanded by default on desktop
 * @pos Hook (Layout)
 * @updated 2026-11-08: Preserves compact mobile rails while exposing desktop category labels.
 */
import { Dispatch, SetStateAction, useEffect, useState } from 'react';

export const useResponsiveSidebar = (): [boolean, Dispatch<SetStateAction<boolean>>] => {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 1200px)').matches);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(true);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1200px)');
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return isDesktop ? [desktopOpen, setDesktopOpen] : [mobileOpen, setMobileOpen];
};
