/**
 * @file check-todo-recurrence-types.mjs
 * @input Project TypeScript config and recurring-schedule changes against HEAD
 * @output New TypeScript diagnostics relative to the unchanged recurring-schedule sources
 * @pos Test runner
 * @updated 2026-11-15: Compares full-project diagnostics while preserving unrelated working-tree changes.
 */
import ts from 'typescript';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const files = [
  'src/types.ts', 'src/plugins/WidgetBridgePlugin.ts',
  'src/utils/todoScheduleUtils.ts', 'src/utils/todoScheduleUtils.test.ts',
  'src/utils/todoOccurrenceUtils.ts', 'src/utils/todoOccurrenceUtils.test.ts',
  'src/utils/todoRecurringPlanUtils.ts', 'src/utils/todoRecurringPlanUtils.test.ts',
  'src/utils/todoDuplicateUtils.ts', 'src/hooks/useRecurringPlanAutoCreation.ts',
  'src/hooks/useTodoManager.ts', 'src/hooks/useTodoQuickActions.ts',
  'src/services/widgetService.ts', 'src/services/widgetService.test.ts',
  'src/services/desktopWidgetService.ts', 'src/services/desktopWidgetService.test.ts',
  'src/components/AppRoutes.tsx', 'src/components/TodoDetailModal.tsx',
  'src/components/TodoQuickActionsModal.tsx', 'src/components/TodoQuickActionsModal.test.tsx',
  'src/components/TodoOccurrenceRescheduleModal.tsx', 'src/components/TodoMonthView.tsx',
  'src/components/TodoBentoWeekView.tsx', 'src/components/DesktopTodoMonthView.tsx',
  'src/components/TimelineMultiDayPanels.tsx', 'src/components/TimelineTodoSidebar.tsx',
  'src/views/TodoView.tsx', 'src/views/TimelineView.tsx',
  'src/views/desktop/DesktopTodayWidgetView.tsx', 'src/views/desktop/DesktopMonthCalendar.tsx',
  ...['todoOccurrenceHarness', 'todoParentLinkHarness', 'todoParentUnlinkHarness', 'todoReminderHarness', 'todoSubtaskQuickHarness']
    .map((name) => `src/components/__tests__/${name}.tsx`)
];
const configFile = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
if (configFile.error) throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'));
const config = ts.parseJsonConfigFileContent(configFile.config, ts.sys, process.cwd());
const baseSources = new Map();
const key = (file) => path.resolve(file).toLowerCase();
for (const file of files) {
  try {
    baseSources.set(key(file), execFileSync('git', ['show', `HEAD:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {
    baseSources.set(key(file), undefined);
  }
}
const baselineHost = ts.createCompilerHost(config.options);
const readFile = baselineHost.readFile.bind(baselineHost);
baselineHost.readFile = (file) => baseSources.has(key(file)) ? baseSources.get(key(file)) : readFile(file);
const rootNames = config.fileNames.filter((file) => !baseSources.has(key(file)) || baseSources.get(key(file)) !== undefined);
const baseline = ts.getPreEmitDiagnostics(ts.createProgram(rootNames, config.options, baselineHost));
const current = ts.getPreEmitDiagnostics(ts.createProgram(config.fileNames, config.options));
const fingerprint = (item) => `${item.file ? key(item.file.fileName) : ''}|${item.code}|${ts.flattenDiagnosticMessageText(item.messageText, '\n')}`;
const remaining = new Map();
for (const item of baseline) remaining.set(fingerprint(item), (remaining.get(fingerprint(item)) || 0) + 1);
const added = current.filter((item) => {
  const count = remaining.get(fingerprint(item)) || 0;
  if (!count) return true;
  remaining.set(fingerprint(item), count - 1);
  return false;
});
console.log(`TypeScript diagnostics: baseline ${baseline.length}, current ${current.length}, added ${added.length}`);
if (added.length) {
  console.error(ts.formatDiagnosticsWithColorAndContext(added, {
    getCurrentDirectory: () => process.cwd(), getCanonicalFileName: (file) => file, getNewLine: () => '\n'
  }));
  process.exitCode = 1;
}
