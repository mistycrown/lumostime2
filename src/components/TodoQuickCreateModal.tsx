/**
 * @file TodoQuickCreateModal.tsx
 * @input Todo categories, activity categories, initial todo category and creation callback
 * @output A new ordinary todo with an optional linked activity
 * @pos Component (Modal)
 * @description Compact task creation for log and active-session association pickers.
 * @updated 2026-11-04: Reuses category/tag selectors and shared dialog dismissal.
 */
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { Category, TodoCategory, TodoItem } from '../types';
import { useTodoDateDialog } from '../hooks/useTodoDateDialog';
import { getRealTodoCategories } from '../utils/todoQuickCategoryUtils';
import { getActiveActivities } from '../utils/archiveUtils';
import { AssociationOptionGrid } from './AssociationOptionGrid';
import { TagAssociation } from './TagAssociation';

interface TodoQuickCreateModalProps {
  todoCategories: TodoCategory[];
  categories: Category[];
  initialCategoryId?: string;
  onCreate: (todo: TodoItem) => void;
  onClose: () => void;
}

export const TodoQuickCreateModal: React.FC<TodoQuickCreateModalProps> = ({
  todoCategories, categories, initialCategoryId, onCreate, onClose
}) => {
  const realCategories = getRealTodoCategories(todoCategories);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(() => (
    realCategories.find((category) => category.id === initialCategoryId)?.id || realCategories[0]?.id || ''
  ));
  const [linkedCategoryId, setLinkedCategoryId] = useState(() => (
    categories.find((category) => getActiveActivities(category).length > 0)?.id || ''
  ));
  const [linkedActivityId, setLinkedActivityId] = useState('');
  const [error, setError] = useState('');
  const panel = useTodoDateDialog(onClose);
  const canCreate = Boolean(title.trim() && realCategories.some((category) => category.id === categoryId));

  const create = () => {
    if (!canCreate) return;
    const activityCategory = categories.find((category) => category.activities.some((activity) => activity.id === linkedActivityId));
    try {
      onCreate({
        id: crypto.randomUUID(),
        kind: 'project',
        title: title.trim(),
        categoryId,
        isCompleted: false,
        createdAt: Date.now(),
        linkedCategoryId: activityCategory?.id,
        linkedActivityId: activityCategory ? linkedActivityId : undefined
      });
      onClose();
    } catch {
      setError('创建失败，请重试');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[240] flex items-center justify-center bg-stone-900/40 px-4 py-6 backdrop-blur-sm"
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="todo-quick-create-title"
        className="flex max-h-[calc(100dvh-3rem)] w-full max-w-md flex-col overflow-hidden rounded-[2rem] border border-stone-200 bg-white shadow-xl">
        <header className="flex shrink-0 items-center justify-between border-b border-stone-200 px-6 py-5">
          <h2 id="todo-quick-create-title" className="text-lg font-semibold text-stone-800">新建任务</h2>
          <button type="button" onClick={onClose} aria-label="关闭新建任务"
            className="rounded-full p-2 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400">
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 space-y-6 overflow-y-auto overscroll-contain px-6 py-5">
          <label className="block text-xs font-medium text-stone-500">
            任务名称
            <input type="text" value={title} onChange={(event) => { setTitle(event.target.value); setError(''); }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  create();
                }
              }}
              className="mt-2 w-full border-0 border-b border-stone-200 bg-transparent py-2 text-base text-stone-800 outline-none placeholder:text-stone-300 focus:border-stone-500" />
          </label>
          <section aria-label="任务分类" className="space-y-3">
            <h3 className="text-xs font-medium text-stone-500">分类</h3>
            <AssociationOptionGrid items={realCategories} isSelected={(category) => category.id === categoryId}
              onSelect={(category) => setCategoryId(category.id)}
              selectedClassName="record-association-selected border-stone-700 text-stone-800"
              unselectedClassName="bg-transparent text-stone-500 hover:bg-stone-100" />
          </section>
          <TagAssociation categories={categories} selectedCategoryId={linkedCategoryId} selectedActivityId={linkedActivityId}
            onCategorySelect={setLinkedCategoryId}
            onActivitySelect={(activityId) => {
              setLinkedActivityId(activityId);
              const category = categories.find((item) => item.activities.some((activity) => activity.id === activityId));
              if (category) setLinkedCategoryId(category.id);
            }}
            title="标签" onClear={() => setLinkedActivityId('')} />
          {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
        </div>
        <footer className="flex shrink-0 items-center justify-end gap-5 border-t border-stone-200 px-6 py-4">
          <button type="button" onClick={onClose} className="text-sm text-stone-500 hover:text-stone-800">取消</button>
          <button type="button" onClick={create} disabled={!canCreate}
            className="rounded-md px-2 py-1 text-sm font-medium text-stone-800 hover:text-stone-950 disabled:cursor-not-allowed disabled:text-stone-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400">
            创建并关联
          </button>
        </footer>
      </div>
    </div>, document.body
  );
};
