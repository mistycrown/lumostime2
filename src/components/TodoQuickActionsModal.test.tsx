/**
 * @file TodoQuickActionsModal.test.tsx
 * @updated 2026-11-25: Covers the start-timer shortcut and persistent completion toggle.
 * @updated 2026-11-16: Verifies recurring actions target the nearest pending occurrence without extra confirmation.
 * @updated 2026-11-15: Verifies independent recurring occurrence actions and the shared quick-action contract.
 * @updated 2026-11-04: Shows independent promotion only for subtasks with a save callback.
 * @updated 2026-11-03: Checks subtask entry counts and latest-parent eligibility across quick-action hosts.
 * @updated 2026-10-29: Places execution labels beside Pin for both pinned and unpinned tasks.
 * @updated 2026-10-18: Verifies abandon/restore entries, dated status and suppressed actions for closed tasks.
 * @updated 2026-10-18: Verifies dated reminder visibility, independent active state and color-only card actions.
 * @updated 2026-10-16: Supports dated recurring completion without ending the task series.
 * @updated 2026-10-11: Supplies the shared single-date selection callback.
 * @input TodoQuickActionsModal props
 * @output Regression coverage for quick category move visibility and Maybe-date summary rendering in the shared todo quick-actions sheet
 * @pos Test
 * @updated 2026-10-04: Covers main-task association next to duplicate and hierarchy-based visibility.
 * @description Ensures the shared quick-actions modal only exposes category move for standalone todos, still offers quick-todo project upgrades through the shared category-picker flow, and summarizes Maybe dates as compact title metadata.
 * @updated 2026-08-27: Added coverage that long quick-actions titles use a two-line visual clamp without changing title-edit behavior.
 * @updated 2026-10-07: Added coverage for displaying and truncating the todo note below the quick-actions title.
 * @updated 2026-06-14: Added coverage for the quick-actions duplicate entry so the modal can reuse the row swipe duplicate flow.
 * @updated 2026-05-14: Added coverage for the split `Maybe` shortcut row and `+7` date labels in the quick actions sheet, alongside Maybe summary rendering under the title.
 * @updated 2026-05-14: Added coverage for single and multi-date Maybe summaries under the quick-actions title, including full multi-date expansion instead of count folding.
 * @updated 2026-05-13: Added coverage for the quick `升级为项目` entry now that it reuses category selection instead of a silent default bucket fallback.
 * @updated 2026-05-13: Added coverage for the new `移动分类` quick action and its centered category picker.
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test, vi } from 'vitest';
import { TodoQuickActionsModal } from './TodoQuickActionsModal';
import { formatDateKey } from '../utils/todoScheduleUtils';

vi.mock('./IconRenderer', () => ({
  IconRenderer: () => <span data-testid="icon-renderer" />
}));

const todoCategories = [
  {
    id: 'cat-a',
    name: '资本论',
    icon: 'book'
  },
  {
    id: 'cat-b',
    name: '播客',
    icon: 'mic'
  }
] as any;

const baseProps = {
  isOpen: true,
  todoCategories,
  onMoveDate: vi.fn(),
  onSelectDate: vi.fn(),
  onClearDate: vi.fn(),
  onOpenDetail: vi.fn(),
  onComplete: vi.fn(),
  onUndoComplete: vi.fn(),
  onToggleAbandon: vi.fn(),
  onTogglePin: vi.fn(),
  onDuplicate: vi.fn(),
  onEditMaybeDates: vi.fn(),
  onSkipNextRecurrence: vi.fn(),
  onRescheduleOccurrence: vi.fn(),
  onMoveCategory: vi.fn(),
  onUpgradeToProject: vi.fn(),
  onUpdateNote: vi.fn(),
  onDelete: vi.fn(),
  onClose: vi.fn(),
  onForceClose: vi.fn(),
  openedAt: 0,
  showUpgradeToProject: false
};

describe('TodoQuickActionsModal category move', () => {
  test('shows no pending target and no occurrence actions after the recurrence has ended', () => {
    const todo = { id: 'ended-pattern', title: 'Read', categoryId: 'cat-a', isCompleted: false,
      recurrenceRule: { frequency: 'daily' as const, startDate: '2026-01-01', endDate: '2026-01-02' } };
    const html = renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={todo} />);
    expect(html).toContain('最近未完成');
    expect(html).toContain('暂无');
    expect(html).toContain('title="没有待完成的轮次"');
    expect(html).not.toContain('跳过本次');
    expect(html).not.toContain('改期本次');
  });
  test('offers independent promotion for subtasks while retaining parent reassociation', () => {
    const todo = { id: 'child', categoryId: 'cat-a', title: 'Child', isCompleted: false, parentTodoId: 'parent' };
    const render = (patch = {}, onUnlinkParent: (() => void) | undefined = vi.fn()) => renderToStaticMarkup(
      <TodoQuickActionsModal {...baseProps} todo={{ ...todo, ...patch }} onUnlinkParent={onUnlinkParent} onLinkParent={vi.fn()} />
    );
    expect(render()).toContain('独立为主任务');
    expect(render()).toContain('关联到主任务');
    expect(render({ parentTodoId: undefined })).not.toContain('独立为主任务');
    expect(renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={todo} />)).not.toContain('独立为主任务');
    expect(render({ isCompleted: true })).toContain('独立为主任务');
    expect(render({ abandonedAt: '2026-11-04' })).toContain('独立为主任务');
  });

  test('offers subtask entry with a count only for live active ordinary parents', () => {
    const parent = { id: 'parent', categoryId: 'cat-a', title: '主任务', isCompleted: false };
    const child = { ...parent, id: 'child', parentTodoId: parent.id, title: '步骤' };
    const html = renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={parent} todos={[parent, child]} onSaveTodo={vi.fn()} />);
    expect(html).toContain('添加子任务');
    expect(html).toMatch(/添加子任务<\/span><span[^>]*>1<\/span>/);
    for (const patch of [{ parentTodoId: 'other' }, { kind: 'quick' as const }, { isCompleted: true },
      { abandonedAt: '2026-11-03' }, { recurrenceRule: { frequency: 'daily' as const, startDate: '2026-11-03' } }]) {
      expect(renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={parent} todos={[{ ...parent, ...patch }]} onSaveTodo={vi.fn()} />)).not.toContain('添加子任务');
    }
    expect(renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={parent} todos={[]} onSaveTodo={vi.fn()} />)).not.toContain('添加子任务');
    expect(renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={parent} todos={[parent]} />)).not.toContain('添加子任务');
  });
  test('renders execution tag editing and selection count in the Pin row', () => {
    for (const pin of [true, false]) {
      const html = renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} onSaveTodo={vi.fn()}
        todo={{ id: 'labels', categoryId: 'cat-a', title: 'Read', isCompleted: false, pin,
          executionTags: [{ id: 'energy:low', name: '低精力', group: 'energy', source: 'preset' }] }} />);
      expect(html).toMatch(/grid grid-cols-2 gap-2"><button[^>]*>[\s\S]*?<span>(?:取消 Pin|Pin)<\/span><\/button><div><button[^>]*aria-label="执行标签"/);
      expect(html).toContain('aria-haspopup="dialog" aria-expanded="false"');
      expect(html).toContain('>1</span>');
    }
  });
  test('shows abandonment with its date and a restore action, without completion or reminder actions', () => {
    const todo = { id: 'abandoned', categoryId: 'cat-a', title: 'Read', isCompleted: false,
      abandonedAt: '2026-10-18T04:00:00Z', scheduledDate: '2026-10-20' };
    const html = renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={todo} onUpdateReminder={vi.fn()} />);
    expect(html).toContain('aria-label="放弃日期');
    expect(html).toContain('lucide-ban');
    expect(html).not.toContain('已放弃');
    expect(html).toContain('10/18');
    expect(html).toContain('恢复待办');
    expect(html).toMatch(/grid grid-cols-2 gap-2"><button[^>]*>[\s\S]*?恢复待办[\s\S]*?<\/button><button[^>]*>[\s\S]*?删除任务[\s\S]*?<\/button><\/div>/);
    expect(html).not.toContain('title="标记完成"');
    expect(html).not.toContain('设置安排提醒');
    expect(renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={{ ...todo, abandonedAt: undefined }} />))
      .toContain('放弃任务');
  });
  test('shows separate icon-only reminder actions only for selected dates and colors configured ones', () => {
    const todo = { id: 'reminder', categoryId: 'cat-a', title: '写作', isCompleted: false };
    const render = (patch = {}) => renderToStaticMarkup(<TodoQuickActionsModal {...baseProps}
      todo={{ ...todo, ...patch }} onUpdateReminder={vi.fn()} />);
    expect(render()).not.toContain('设置安排提醒');
    const arranged = render({ scheduledDate: '2026-10-22' });
    expect(arranged).toContain('设置安排提醒');
    expect(arranged).not.toContain('设置截止提醒');
    expect(arranged).toContain('data-active="false" data-icon-only="true"');
    const configured = render({ scheduledDate: '2026-10-22', deadlineDate: '2026-10-24',
      reminders: { scheduledDate: { daysBefore: 0, time: '09:15' } } });
    expect(configured).toContain('aria-label="编辑安排提醒" data-active="true" data-icon-only="true"');
    expect(configured).toContain('aria-label="设置截止提醒" data-active="false" data-icon-only="true"');
    expect(configured).toContain('style="color:var(--accent-color)"');
    expect(configured).not.toContain('background-color:var(--accent-color)');
    expect(render({ scheduledDate: '2026-10-22', isCompleted: true })).not.toContain('设置安排提醒');
  });
  test('offers direct completion of the nearest pending occurrence regardless of the opened date', () => {
    const todo = {
      id: 'repeat', title: 'Read', categoryId: 'cat-a', isCompleted: false,
      recurrenceRule: { frequency: 'daily', startDate: '2026-10-01' }
    } as any;
    const html = renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={todo} occurrenceDateKey="2026-10-16" />);
    expect(html).toContain('aria-label="完成本次"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('lucide-calendar-clock');
    expect(html).toContain('最近未完成');
    expect(html).toContain(formatDateKey(new Date()));
    expect(html).not.toContain('选择完成日期');
    expect(html).not.toContain('取消完成');
    expect(html).not.toContain('撤销本次完成');
  });

  test('offers occurrence undo while keeping the series open', () => {
    const todo = {
      id: 'repeat', title: 'Read', categoryId: 'cat-a', isCompleted: false,
      recurrenceRule: { frequency: 'daily', startDate: '2026-10-01' },
      occurrenceCompletions: { '2026-10-16': { completedAt: '2026-10-17T05:30:00Z' } }
    } as any;
    const html = renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={todo} occurrenceDateKey="2026-10-16" />);
    expect(html).toContain('aria-label="撤销本次完成"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('lucide-calendar-check');
    expect(html).not.toContain('<span>撤销本次完成</span>');
    expect(html).not.toContain('取消完成');
    expect(html).not.toContain('恢复循环');
  });

  test('uses a restore-series action when the recurring series itself is completed', () => {
    const todo = {
      id: 'repeat-ended', title: 'Read', categoryId: 'cat-a', isCompleted: true, completedAt: '2026-11-20T04:00:00Z',
      recurrenceRule: { frequency: 'daily', startDate: '2026-10-01' }
    } as any;
    const html = renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={todo} />);

    expect(html).toContain('aria-label="恢复循环"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('lucide-repeat-2');
  });

  test('keeps the completion toggle resident for both completed and incomplete tasks', () => {
    const todo = { id: 'toggle', categoryId: 'cat-a', title: 'Toggle', isCompleted: false };
    const incomplete = renderToStaticMarkup(<TodoQuickActionsModal {...baseProps} todo={todo} />);
    const completed = renderToStaticMarkup(
      <TodoQuickActionsModal {...baseProps} todo={{ ...todo, isCompleted: true, completedAt: '2026-11-25T04:00:00Z' }} />
    );

    expect(incomplete).toContain('aria-label="标记完成"');
    expect(incomplete).toContain('aria-pressed="false"');
    expect(completed).toContain('aria-label="标记未完成"');
    expect(completed).toContain('aria-pressed="true"');
    expect(completed).not.toContain('取消完成');
  });

  test('places a start-timer shortcut beside the detail shortcut for active tasks', () => {
    const todo = { id: 'timer', categoryId: 'cat-a', title: 'Timer', isCompleted: false };
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal {...baseProps} todo={todo} onStartTimer={vi.fn()} />
    );

    expect(html).toContain('title="打开详情"');
    expect(html).toContain('title="开始计时"');
    expect(html).toMatch(/title="打开详情"[\s\S]*title="开始计时"[\s\S]*aria-label="标记完成"/);
    expect(renderToStaticMarkup(
      <TodoQuickActionsModal {...baseProps} todo={{ ...todo, kind: 'quick', categoryId: '__virtual_quick__' }} onStartTimer={vi.fn()} />
    )).not.toContain('title="开始计时"');
    expect(renderToStaticMarkup(
      <TodoQuickActionsModal {...baseProps} todo={{ ...todo, isCompleted: true }} onStartTimer={vi.fn()} />
    )).not.toContain('title="开始计时"');
  });
  test('renders main-task association beside duplicate for eligible tasks', () => {
    const todo = { id: 'leaf', title: 'Leaf', categoryId: 'cat-a', isCompleted: false } as any;
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal {...baseProps} todo={todo} todos={[todo]} onLinkParent={vi.fn()} />
    );
    expect(html).toMatch(/创建副本[\s\S]*关联到主任务/);
  });

  test('hides main-task association when the source already has children', () => {
    const todo = { id: 'parent', title: 'Parent', categoryId: 'cat-a', isCompleted: false } as any;
    const child = { ...todo, id: 'child', parentTodoId: todo.id };
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal {...baseProps} todo={todo} todos={[todo, child]} onLinkParent={vi.fn()} />
    );
    expect(html).toContain('创建副本');
    expect(html).not.toContain('关联到主任务');
  });

  test('clamps the displayed todo title to two lines', () => {
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal
        {...baseProps}
        todo={{
          id: 'todo-title-clamp',
          categoryId: 'cat-a',
          title: 'A deliberately long todo title that needs more than two lines in the quick actions sheet',
          isCompleted: false
        } as any}
      />
    );

    expect(html).toContain('line-clamp-2');
  });

  test('renders the todo note below the title with single-line truncation', () => {
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal
        {...baseProps}
        todo={{
          id: 'todo-note',
          categoryId: 'cat-a',
          title: 'Task title',
          note: 'A deliberately long note that should stay on one line in the quick actions header',
          isCompleted: false
        } as any}
      />
    );

    expect(html).toMatch(/Task title[\s\S]*truncate[\s\S]*A deliberately long note/);
  });

  test('renders the move-category action for standalone todos', () => {
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal
        {...baseProps}
        todo={{
          id: 'todo-1',
          categoryId: 'cat-a',
          title: 'Read chapter',
          isCompleted: false
        } as any}
      />
    );

    expect(html).toContain('移动分类');
    expect(html).toContain('修改备注');
  });

  test('hides the move-category action for subtasks', () => {
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal
        {...baseProps}
        todo={{
          id: 'todo-2',
          categoryId: 'cat-a',
          parentTodoId: 'parent-1',
          title: 'Child task',
          isCompleted: false
        } as any}
      />
    );

    expect(html).not.toContain('移动分类');
  });

  test('renders the upgrade-to-project action for quick todos', () => {
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal
        {...baseProps}
        showUpgradeToProject
        todo={{
          id: 'todo-3',
          categoryId: '__virtual_quick__',
          kind: 'quick',
          title: 'Quick reminder',
          isCompleted: false
        } as any}
      />
    );

    expect(html).toContain('升级为项目');
  });

  test('shows a single Maybe date directly in the title summary', () => {
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal
        {...baseProps}
        todo={{
          id: 'todo-4',
          categoryId: 'cat-a',
          title: 'Single maybe',
          isCompleted: false,
          maybeDates: ['2099-05-20']
        } as any}
      />
    );

    expect(html).toContain('Maybe');
    expect(html).toContain('5/20');
    expect(html).not.toContain('+1');
  });

  test('shows all Maybe dates in order when multiple dates exist', () => {
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal
        {...baseProps}
        todo={{
          id: 'todo-5',
          categoryId: 'cat-a',
          title: 'Multiple maybe',
          isCompleted: false,
          maybeDates: ['2099-05-22', '2099-05-20', '2099-05-21']
        } as any}
      />
    );

    expect(html).toContain('Maybe');
    expect(html).toContain('5/20, 5/21, 5/22');
    expect(html).not.toContain('+2');
  });

  test('renders inline Maybe shortcuts and renames next-week quick labels to +7', () => {
    const html = renderToStaticMarkup(
      <TodoQuickActionsModal
        {...baseProps}
        todo={{
          id: 'todo-6',
          categoryId: 'cat-a',
          title: 'Shortcut row',
          isCompleted: false
        } as any}
      />
    );

    expect(html).toContain('Maybe');
    expect(html).toContain('今');
    expect(html).toContain('明');
    expect(html.match(/\+7/g)?.length).toBeGreaterThanOrEqual(3);
  });
});
