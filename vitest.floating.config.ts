/**
 * @file vitest.floating.config.ts
 * @updated 2026-11-04: Covers menu customization, icon snapshots and AI entry focus.
 * @input Floating-window preferences, stop/start decisions and shared navigation suites
 * @output Isolated Node regression tests without app-build side effects
 * @updated 2026-11-03: Adds the floating quick menu's opt-in regression group.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['src/services/__tests__/widgetTestSetup.ts'],
    include: [
      'src/services/floatingWindowPreferences.test.ts',
      'src/services/floatingQuickMenu*.test.ts',
      'src/utils/aiComposerFocus.test.ts',
      'src/components/ai-chat/AIBackfillChatComposer.test.ts',
      'src/components/FloatingWindowPreferences.test.tsx',
      'src/views/settings/PreferencesSettingsView.test.tsx',
      'src/hooks/useFloatingWindowSync.test.ts',
      'src/utils/floatingWindow*.test.ts',
      'src/utils/lumosTimeUrlParser.test.ts'
    ]
  }
});
