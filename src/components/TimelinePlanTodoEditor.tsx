/**
 * @file TimelinePlanTodoEditor.tsx
 * @input Current planned todo, todo categories, resolved theme and save/back callbacks
 * @output Hierarchical todo replacement within the plan action sheet
 * @pos Component (Timeline plan actions)
 * @updated 2026-11-12: Reuses todo association selection with confirmation, focus and back handling.
 */
import React, { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import type { TodoCategory, TodoItem } from '../types';
import { useTodoDateDialog } from '../hooks/useTodoDateDialog';
import { TodoAssociation } from './TodoAssociation';

interface TimelinePlanTodoEditorProps {
  todos: TodoItem[];
  todoCategories: TodoCategory[];
  linkedTodoId?: string;
  isDarkMode: boolean;
  onSave: (todoId: string) => boolean;
  onBack: () => void;
}

export const TimelinePlanTodoEditor: React.FC<TimelinePlanTodoEditorProps> = ({
  todos, todoCategories, linkedTodoId, isDarkMode, onSave, onBack
}) => {
  const panel = useTodoDateDialog(onBack);
  const [selectedId, setSelectedId] = useState(linkedTodoId);
  const [error, setError] = useState('');
  const selectedTodo = todos.find((todo) => todo.id === selectedId);
  const canSave = selectedTodo && !selectedTodo.isCompleted && !selectedTodo.abandonedAt && selectedId !== linkedTodoId;
  const focusStyle = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400';

  return (
    <div data-theme-mode={isDarkMode ? 'dark' : 'light'}
      className="fixed inset-0 z-[130] flex items-end justify-center bg-[rgba(15,23,42,0.12)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-12 backdrop-blur-sm md:items-center md:pb-4"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget) onBack(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="timeline-plan-todo-title"
        className="flex h-[min(36rem,75dvh)] max-h-full w-full max-w-[26rem] flex-col overflow-hidden rounded-[2rem] border border-stone-200 bg-[#faf9f6] shadow-[0_26px_70px_rgba(15,23,42,0.14)] dark:border-stone-700 dark:bg-stone-900">
        <header className="relative shrink-0 border-b border-stone-200 px-5 py-4 pr-14 dark:border-stone-700">
          <button type="button" onClick={onBack} aria-label="返回计划操作" className={`flex items-center gap-1 rounded text-xs text-stone-500 dark:text-stone-400 ${focusStyle}`}>
            <ArrowLeft size={14} />Plan
          </button>
          <h2 id="timeline-plan-todo-title" className="mt-2 text-lg font-medium text-stone-800 dark:text-stone-100">更换计划待办</h2>
          <button type="button" onClick={onBack} aria-label="关闭待办选择" className={`absolute right-4 top-4 rounded-full p-2 text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 ${focusStyle}`}><X size={16} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          <TodoAssociation todos={todos} todoCategories={todoCategories} linkedTodoId={selectedId}
            onChange={(id) => { setSelectedId(id); setError(''); }} enableHierarchy hideTitle allowClear={false} />
        </div>
        <footer className="shrink-0 border-t border-stone-200 px-4 py-4 dark:border-stone-700">
          {error && <p role="alert" className="mb-3 text-xs text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={onBack} className={`flex-1 rounded-2xl border border-stone-200 py-3 text-sm text-stone-600 dark:border-stone-700 dark:text-stone-300 ${focusStyle}`}>取消</button>
            <button type="button" disabled={!canSave} onClick={() => {
              if (!canSave || !selectedId) return;
              try {
                if (!onSave(selectedId)) setError('计划或待办已变更，请重新选择');
              } catch {
                setError('保存失败，请重试');
              }
            }} className={`flex-1 rounded-2xl bg-stone-800 py-3 text-sm text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-stone-200 dark:text-stone-900 ${focusStyle}`}>确认更换</button>
          </div>
        </footer>
      </div>
    </div>
  );
};
