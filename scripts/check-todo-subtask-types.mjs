/**
 * @file check-todo-subtask-types.mjs
 * @input Project TypeScript configuration and changed quick-subtask modules
 * @output Focused type diagnostics independent of existing errors elsewhere
 * @pos Test Runner
 * @updated 2026-11-03: Checks quick-subtask helpers, components, unit tests and renderer harness.
 */
import ts from 'typescript';
import path from 'node:path';

const files = [
  'src/components/TodoSubtaskQuickPanel.tsx', 'src/components/TodoQuickActionsModal.tsx',
  'src/components/TodoQuickActionsModal.test.tsx', 'src/components/__tests__/todoSubtaskQuickHarness.tsx',
  'src/hooks/useTodoQuickActions.ts', 'src/hooks/useTodoQuickActions.test.ts'
];
const raw = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
if (raw.error) throw new Error(ts.flattenDiagnosticMessageText(raw.error.messageText, '\n'));
const config = ts.parseJsonConfigFileContent(raw.config, ts.sys, process.cwd());
const program = ts.createProgram(files, config.options);
const targets = new Set(files.map((file) => path.resolve(file).toLowerCase()));
const diagnostics = ts.getPreEmitDiagnostics(program).filter((item) => !item.file || targets.has(path.resolve(item.file.fileName).toLowerCase()));
if (diagnostics.length) {
  console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => process.cwd(), getCanonicalFileName: (file) => file, getNewLine: () => '\n'
  }));
  process.exitCode = 1;
} else {
  console.log(`PASS: focused TypeScript diagnostics for ${files.length} quick-subtask modules`);
}
