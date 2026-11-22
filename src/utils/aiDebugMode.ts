/**
 * @file aiDebugMode.ts
 * @input Shared local AI debug preference
 * @output Debug switch used by chat and background memory workflows
 * @pos Utility (AI Diagnostics)
 * @updated 2026-11-22: Shares the capture preference outside React components.
 */
export const AI_DEBUG_MODE_KEY = 'lumostime_ai_chat_debug_mode_v1';

export const isAIDebugEnabled = (): boolean => (
  typeof localStorage !== 'undefined' && localStorage.getItem(AI_DEBUG_MODE_KEY) === 'true'
);
