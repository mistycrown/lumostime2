/**
 * @file aiComposerFocus.ts
 * @input Deferred composer lookup after an explicit AI navigation request
 * @output One focused composer with cursor at the existing draft's end, plus cancellation
 * @pos Utility (AI chat navigation)
 * @updated 2026-11-04: Waits for conversation mounting and Android window activation before focusing.
 */
export const scheduleAIComposerFocus = (getInput: () => HTMLTextAreaElement | null): (() => void) => {
  let cancelled = false;
  let retry: number | undefined;
  let firstFrame: number | undefined;
  let secondFrame: number | undefined;
  const cancel = () => {
    cancelled = true;
    window.clearTimeout(retry);
    window.clearTimeout(deadline);
    if (firstFrame !== undefined) window.cancelAnimationFrame(firstFrame);
    if (secondFrame !== undefined) window.cancelAnimationFrame(secondFrame);
    window.removeEventListener('focus', onWindowFocus);
  };
  const attempt = () => {
    if (cancelled) return;
    const input = getInput();
    if (input?.isConnected && document.visibilityState !== 'hidden' && document.hasFocus()) {
      input.focus({ preventScroll: true });
      if (document.activeElement === input) {
        const end = input.value.length;
        input.setSelectionRange(end, end);
        cancel();
        return;
      }
    }
    retry = window.setTimeout(attempt, 80);
  };
  const onWindowFocus = () => {
    window.clearTimeout(retry);
    attempt();
  };
  const deadline = window.setTimeout(cancel, 2500);
  window.addEventListener('focus', onWindowFocus);
  firstFrame = window.requestAnimationFrame(() => {
    secondFrame = window.requestAnimationFrame(attempt);
  });
  return cancel;
};
