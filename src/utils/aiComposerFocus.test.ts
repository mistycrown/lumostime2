/**
 * @file aiComposerFocus.test.ts
 * @input Deferred textarea and inactive/resuming document state
 * @output Focus lifecycle checks for AI shortcut entry without modifying drafts
 * @updated 2026-11-04: Covers mount delays, Android activation, cleanup and bounded retries.
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { scheduleAIComposerFocus } from './aiComposerFocus';

let doc: { visibilityState: string; hasFocus: ReturnType<typeof vi.fn>; activeElement: unknown };
let events: EventTarget;
const makeInput = () => {
  const input = { isConnected: true, value: 'existing draft', focus: vi.fn(), setSelectionRange: vi.fn() };
  input.focus.mockImplementation(() => { doc.activeElement = input; });
  return input as unknown as HTMLTextAreaElement;
};

beforeEach(() => {
  vi.useFakeTimers();
  events = new EventTarget();
  doc = { visibilityState: 'visible', hasFocus: vi.fn(() => true), activeElement: null };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', {
    setTimeout, clearTimeout,
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 16),
    cancelAnimationFrame: clearTimeout,
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events)
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('waits for mounting and focuses at the existing draft end exactly once', () => {
  let input: HTMLTextAreaElement | null = null;
  scheduleAIComposerFocus(() => input);
  vi.advanceTimersByTime(40);
  input = makeInput();
  vi.advanceTimersByTime(100);
  expect(input.focus).toHaveBeenCalledTimes(1);
  expect(input.setSelectionRange).toHaveBeenCalledWith(14, 14);
  expect(input.value).toBe('existing draft');
  vi.advanceTimersByTime(3000);
  expect(input.focus).toHaveBeenCalledTimes(1);
});

test('waits for Android window activation before requesting focus', () => {
  const input = makeInput();
  doc.hasFocus.mockReturnValue(false);
  scheduleAIComposerFocus(() => input);
  vi.advanceTimersByTime(300);
  expect(input.focus).not.toHaveBeenCalled();
  doc.hasFocus.mockReturnValue(true);
  events.dispatchEvent(new Event('focus'));
  expect(input.focus).toHaveBeenCalledTimes(1);
});

test('closing the chat cancels pending focus and cannot steal focus later', () => {
  const input = makeInput();
  const cancel = scheduleAIComposerFocus(() => input);
  cancel();
  vi.advanceTimersByTime(3000);
  events.dispatchEvent(new Event('focus'));
  expect(input.focus).not.toHaveBeenCalled();
});

test('expires when no connected composer becomes available', () => {
  const input = makeInput();
  Object.defineProperty(input, 'isConnected', { value: false });
  scheduleAIComposerFocus(() => input);
  vi.advanceTimersByTime(3000);
  expect(input.focus).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
