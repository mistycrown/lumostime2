/**
 * @file lumos-scroll-capture.js
 * @input Visible WebView DOM and native scroll-capture session commands
 * @output CSS-pixel scroll bounds, relative scroll delta, and reversible capture state
 * @pos Android bundled WebView adapter; no native JavaScript interface is exposed
 * @updated 2026-11-18: Adapts internal overflow containers to Android system scrolling screenshots.
 * @updated 2026-11-20: Honors visible primary scrollers in split views such as the Bento timeline.
 * @updated 2026-11-22: Adds accessibility-driven scrolling for ROMs that do not invoke Android ScrollCapture callbacks.
 * @updated 2026-11-22: Synchronizes marked Bento columns and hides marked floating overlays during capture.
 * @updated 2026-11-22: Keeps accessibility capture alive through longer MIUI interaction pauses.
 * @updated 2026-11-22: Falls back to an explicitly marked primary scroller when capture overlays hide sampling points.
 */
(() => {
  if (window.__lumosScrollCapture) return;

  let selected = null;
  let session = null;
  let accessibilitySessionId = 0;
  let accessibilityEndTimer = 0;
  const ACCESSIBILITY_SESSION_IDLE_MS = 30000;

  const boundsOf = (element) => {
    const root = element === document.scrollingElement;
    const rect = element.getBoundingClientRect();
    const scaleX = root ? 1 : rect.width / element.offsetWidth;
    const scaleY = root ? 1 : rect.height / element.offsetHeight;
    // Rotated/scaled scrollers need a different mapping than scrollTop in CSS pixels.
    if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY)
      || Math.abs(scaleX - 1) > 0.01 || Math.abs(scaleY - 1) > 0.01) return null;
    let left = root ? 0 : rect.left + element.clientLeft;
    let top = root ? 0 : rect.top + element.clientTop;
    let right = left + (root ? window.innerWidth : element.clientWidth);
    let bottom = top + (root ? window.innerHeight : element.clientHeight);

    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (Number(style.opacity) === 0 || style.visibility !== 'visible') return null;
      const clip = ancestor.getBoundingClientRect();
      if (/hidden|clip|auto|scroll/.test(style.overflowX)) {
        left = Math.max(left, clip.left + ancestor.clientLeft);
        right = Math.min(right, clip.left + ancestor.clientLeft + ancestor.clientWidth);
      }
      if (/hidden|clip|auto|scroll/.test(style.overflowY)) {
        top = Math.max(top, clip.top + ancestor.clientTop);
        bottom = Math.min(bottom, clip.top + ancestor.clientTop + ancestor.clientHeight);
      }
    }

    left = Math.max(0, left);
    top = Math.max(0, top);
    right = Math.min(window.innerWidth, right);
    bottom = Math.min(window.innerHeight, bottom);
    return right - left >= 32 && bottom - top >= 32 ? { left, top, right, bottom } : null;
  };

  const isScrollable = (element) => {
    if (!(element instanceof HTMLElement) || element.matches('textarea, input')
      || element.closest('[data-scroll-capture="exclude"], [inert], [aria-hidden="true"]')
      || element.scrollHeight <= element.clientHeight + 1) return false;
    const style = getComputedStyle(element);
    return style.visibility === 'visible' && style.display !== 'none'
      && Number(style.opacity) > 0
      && (/auto|scroll|overlay/.test(style.overflowY)
        || (element === document.scrollingElement && !/hidden|clip/.test(style.overflowY)));
  };

  const metrics = (element) => {
    if (!element?.isConnected) return null;
    const bounds = boundsOf(element);
    return bounds && { ...bounds, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight };
  };

  const search = () => {
    if (session) return null;
    const candidates = new Set(Array.from(document.querySelectorAll('*')).filter(isScrollable));
    let bestScore = 0;
    let bestPriority = 0;
    let markedFallback = null;
    let markedFallbackScore = 0;
    selected = null;
    for (const element of candidates) {
      const bounds = boundsOf(element);
      if (!bounds) continue;
      if (element.matches('[data-scroll-capture="primary"]')) {
        const score = (bounds.right - bounds.left) * (bounds.bottom - bounds.top);
        if (score > markedFallbackScore) {
          markedFallbackScore = score;
          markedFallback = element;
        }
      }
      let hits = 0;
      for (const x of [0.2, 0.5, 0.8]) {
        for (const y of [0.2, 0.5, 0.8]) {
          let hit = document.elementFromPoint(
            bounds.left + (bounds.right - bounds.left) * x,
            bounds.top + (bounds.bottom - bounds.top) * y
          );
          // Only credit the nearest scrolling ancestor. Fixed overlays cannot belong
          // to an underlying scroller, even when React mounts them inside that node.
          while (hit && !candidates.has(hit)) {
            if (getComputedStyle(hit).position === 'fixed') { hit = null; break; }
            hit = hit.parentElement;
          }
          if (hit === element) hits++;
        }
      }
      if (!hits) continue;
      const priority = element.matches('[data-scroll-capture="primary"]') ? 1 : 0;
      const score = (bounds.right - bounds.left) * (bounds.bottom - bounds.top) * hits / 9;
      if (priority > bestPriority || (priority === bestPriority && score > bestScore)) {
        bestPriority = priority;
        bestScore = score;
        selected = element;
      }
    }
    if (!selected && markedFallback) selected = markedFallback;
    return metrics(selected);
  };

  const end = (id) => {
    if (!session || session.id !== id) return null;
    window.clearTimeout(accessibilityEndTimer);
    accessibilityEndTimer = 0;
    const current = session;
    session = null;
    for (const item of current.elements) {
      item.element.scrollTo({ left: item.left, top: item.top, behavior: 'instant' });
      for (const [property, value, priority] of item.overrides) {
        if (value) item.element.style.setProperty(property, value, priority);
        else item.element.style.removeProperty(property);
      }
    }
    for (const [element, value, priority] of current.hidden) {
      if (value) element.style.setProperty('visibility', value, priority);
      else element.style.removeProperty('visibility');
    }
    current.style.remove();
    selected = null;
    return { restored: true };
  };

  const start = (id) => {
    if (session) return session.id === id ? metrics(session.element) : null;
    if (!isScrollable(selected) || !metrics(selected)) return null;
    const syncGroup = selected.dataset.scrollCaptureSync;
    const elements = (syncGroup
      ? Array.from(document.querySelectorAll('[data-scroll-capture-sync]')).filter((element) => (
        element.dataset.scrollCaptureSync === syncGroup && isScrollable(element) && metrics(element)
      ))
      : [selected]).map((element) => ({
      element,
      top: element.scrollTop,
      left: element.scrollLeft,
      range: Math.max(0, element.scrollHeight - element.clientHeight),
      overrides: ['scroll-behavior', 'scroll-snap-type', 'overflow-anchor'].map((property) => (
        [property, element.style.getPropertyValue(property), element.style.getPropertyPriority(property)]
      ))
    }));
    const style = document.createElement('style');
    style.textContent = '* { scroll-behavior: auto !important; scroll-snap-type: none !important;'
      + ' overflow-anchor: none !important; animation-play-state: paused !important; transition: none !important; }';
    document.head.appendChild(style);
    for (const item of elements) {
      item.element.style.setProperty('scroll-behavior', 'auto', 'important');
      item.element.style.setProperty('scroll-snap-type', 'none', 'important');
      item.element.style.setProperty('overflow-anchor', 'none', 'important');
    }
    session = { id, element: selected, elements, style, hidden: [] };
    for (const overlay of document.querySelectorAll('*')) {
      if (!(overlay instanceof HTMLElement)) continue;
      const position = getComputedStyle(overlay).position;
      const isCaptureOverlay = overlay.matches('[data-scroll-capture-overlay]');
      if (!isCaptureOverlay && position !== 'fixed' && position !== 'sticky') continue;
      if (elements.some(({ element }) => overlay !== element && overlay.contains(element))) continue;
      if (getComputedStyle(overlay).visibility === 'hidden') continue;
      session.hidden.push([overlay, overlay.style.getPropertyValue('visibility'), overlay.style.getPropertyPriority('visibility')]);
      overlay.style.setProperty('visibility', 'hidden', 'important');
    }
    return metrics(selected);
  };

  const scroll = (id, top) => {
    if (!session || session.id !== id || !Number.isFinite(top)) return null;
    const current = metrics(session.element);
    if (!current) return null;
    const primary = session.elements.find(({ element }) => element === session.element);
    if (!primary) return null;
    session.element.scrollTo({ top: primary.top + top, behavior: 'instant' });
    const progress = primary.range > 0 ? (session.element.scrollTop - primary.top) / primary.range : 0;
    for (const item of session.elements) {
      if (item === primary || item.range <= 0) continue;
      item.element.scrollTo({ top: item.top + progress * item.range, behavior: 'instant' });
    }
    return { ...current, delta: session.element.scrollTop - primary.top };
  };

  const accessibilityScroll = (direction) => {
    if (!Number.isFinite(direction) || (direction !== 1 && direction !== -1)) return false;
    if (!session && (!search() || !selected || !start(++accessibilitySessionId))) return false;
    const primary = session.elements.find(({ element }) => element === session.element);
    if (!primary) return false;
    session.element.scrollBy({ top: session.element.clientHeight * 0.8 * direction, behavior: 'instant' });
    const progress = primary.range > 0 ? (session.element.scrollTop - primary.top) / primary.range : 0;
    for (const item of session.elements) {
      if (item === primary || item.range <= 0) continue;
      item.element.scrollTo({ top: item.top + progress * item.range, behavior: 'instant' });
    }
    window.clearTimeout(accessibilityEndTimer);
    const id = session.id;
    accessibilityEndTimer = window.setTimeout(() => end(id), ACCESSIBILITY_SESSION_IDLE_MS);
    return true;
  };

  window.__lumosScrollCapture = { search, start, scroll, end, accessibilityScroll };
})();
