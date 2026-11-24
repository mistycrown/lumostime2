/**
 * @file export-goal-demo-data.mjs
 * @input Shipped example definitions and the production goal evaluator
 * @output UTF-8, synthetic goal-demo JSON with evaluated progress at a fixed local date
 * @updated 2026-11-24: Exports a reproducible design handoff without reading user storage.
 */
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

process.env.TZ = 'Asia/Shanghai';
const fixedTime = new Date('2026-11-24T12:00:00+08:00').getTime();
const NativeDate = globalThis.Date;

const result = await build({
  stdin: {
    contents: `
      import { CATEGORIES, SCOPES, INITIAL_LOGS, INITIAL_TODOS, MOCK_TODO_CATEGORIES, INITIAL_DAILY_REVIEWS, DEFAULT_CHECK_TEMPLATES } from './src/constants';
      import { createGoalExamples } from './src/constants/goalExamples';
      import { GOAL_GUIDE_TITLE, GOAL_CONTAINER_HINT } from './src/constants/goalHints';
      import { evaluateGoal } from './src/utils/goalEvaluation';
      import { validateGoalV2 } from './src/utils/goalValidation';
      export function snapshot() {
        const now = new Date();
        const context = { categories: CATEGORIES, scopes: SCOPES, logs: INITIAL_LOGS, todos: INITIAL_TODOS, todoCategories: MOCK_TODO_CATEGORIES, dailyReviews: INITIAL_DAILY_REVIEWS, checkTemplates: DEFAULT_CHECK_TEMPLATES };
        const goals = createGoalExamples(now);
        const booleanItem = (id, completed) => ({ id, title: '提交终稿', kind: 'manual_milestone', inputType: 'boolean', isCompleted: completed, weight: 1, order: 0 });
        const extra = [
          { ...goals[0], id: 'demo-paused', title: '暂缓专题调研', status: 'paused', items: [booleanItem('demo-paused-item', false)] },
          { ...goals[0], id: 'demo-completed', title: '完成会议投稿', status: 'completed', completedAt: now.toISOString(), items: [booleanItem('demo-completed-item', true)] },
          { ...goals[0], id: 'demo-failed', title: '上期学习计划', endDate: '2026-11-20', status: 'failed', failedAt: now.toISOString(), items: [booleanItem('demo-failed-item', false)] },
          { ...goals[0], id: 'demo-archived-completed', title: '已归档的投稿计划', status: 'archived', outcomeBeforeArchive: 'completed', archivedAt: now.toISOString(), items: [booleanItem('demo-archive-item', true)] },
          { ...goals[0], id: 'demo-archived-failed', title: '已归档的调研计划', status: 'archived', outcomeBeforeArchive: 'failed', archivedAt: now.toISOString(), items: [booleanItem('demo-archive-failed-item', false)] },
          { ...goals[0], id: 'demo-abandoned', title: '主动放下的竞赛', status: 'archived', outcomeBeforeArchive: 'abandoned', archivedAt: now.toISOString(), items: [booleanItem('demo-abandoned-item', false)] },
          { ...goals[0], id: 'demo-broken-binding', title: '待修复的项目关联', items: [{ id: 'demo-broken-item', title: '父待办已删除', kind: 'todo_project', mode: 'bound_parent_todo', parentTodoId: 'missing-parent', weight: 1, order: 0 }] }
        ];
        const allGoals = [...goals, ...extra];
        allGoals.forEach(goal => { const error = validateGoalV2(goal); if (error) throw new Error(goal.id + ': ' + error); });
        return {
          meta: { description: 'Synthetic built-in data plus named UI edge cases. No user data.', schemaVersion: 2, now: now.toISOString(), timeZone: 'Asia/Shanghai', recommendedInitialGoalIds: goals.map(goal => goal.id) },
          guide: { title: GOAL_GUIDE_TITLE, message: GOAL_CONTAINER_HINT },
          ...context,
          goals: allGoals,
          evaluations: allGoals.map(goal => evaluateGoal(goal, context, now)),
          emptyState: { goals: [], logs: [], todos: [] }
        };
      }
    `,
    resolveDir: process.cwd(),
    loader: 'ts'
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  logLevel: 'silent'
});

try {
  globalThis.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [fixedTime])); }
    static now() { return fixedTime; }
  };
  const { snapshot } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
  const data = snapshot();
  const target = path.resolve('docs/design/goal-frontend-demo-data.json');
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`Exported ${data.goals.length} goals, ${data.logs.length} logs and ${data.evaluations.length} evaluations to ${target}`);
} finally {
  globalThis.Date = NativeDate;
}
