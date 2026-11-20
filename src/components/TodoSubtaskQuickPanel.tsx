/**
 * @file TodoSubtaskQuickPanel.tsx
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @input Live parent/children, retained title draft and shared todo save/return callbacks
 * @output Scrollable child preview and continuous append-only subtask entry
 * @pos Component (Todo quick actions)
 * @updated 2026-11-03: Adds same-sheet child entry with keyboard avoidance, focus containment and IME-safe saving.
 */
import { PrivacyText } from './PrivacyText';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Ban, Check, ChevronDown, Circle } from 'lucide-react';
import type { TodoItem } from '../types';
import { buildQuickActionSubtask } from '../hooks/useTodoQuickActions';
import { useTodoDateDialog } from '../hooks/useTodoDateDialog';
import { getDirectChildTodos } from '../utils/todoHierarchyUtils';
import { isTodoClosed } from '../utils/todoStatusUtils';

interface TodoSubtaskQuickPanelProps {
  todo: TodoItem;
  todos: TodoItem[];
  title: string;
  onTitleChange: (title: string) => void;
  onSaveTodo: (todo: TodoItem) => void;
  onBack: () => void;
}

export const TodoSubtaskQuickPanel: React.FC<TodoSubtaskQuickPanelProps> = ({
  todo, todos, title, onTitleChange, onSaveTodo, onBack
}) => {
  const panel = useTodoDateDialog(onBack);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const addedId = useRef<string | null>(null);
  const composing = useRef(false);
  const [showClosed, setShowClosed] = useState(false);
  const [error, setError] = useState('');
  const [viewport, setViewport] = useState<{ top: number; height: number } | null>(null);
  const children = getDirectChildTodos(todos, todo.id);
  const activeChildren = children.filter((child) => !isTodoClosed(child));
  const completedChildren = children.filter((child) => child.isCompleted);
  const abandonedChildren = children.filter((child) => child.abandonedAt);

  useEffect(() => {
    if (children.length === 0) input.current?.focus({ preventScroll: true });
    const visualViewport = window.visualViewport;
    if (!visualViewport) return;
    const update = () => setViewport({ top: visualViewport.offsetTop, height: visualViewport.height });
    update();
    visualViewport.addEventListener('resize', update);
    visualViewport.addEventListener('scroll', update);
    return () => {
      visualViewport.removeEventListener('resize', update);
      visualViewport.removeEventListener('scroll', update);
    };
  }, []);

  useEffect(() => {
    if (!addedId.current) return;
    const row = Array.from(list.current?.querySelectorAll<HTMLElement>('[data-subtask-id]') || [])
      .find((element) => element.dataset.subtaskId === addedId.current);
    if (row && list.current) {
      list.current.scrollTop = row.offsetTop;
      addedId.current = null;
    }
  }, [todos]);

  const save = () => {
    if (composing.current) return;
    const child = buildQuickActionSubtask(todo.id, todos, title);
    if (!child) return;
    try {
      onSaveTodo(child);
      addedId.current = child.id;
      onTitleChange('');
      setError('');
      input.current?.focus({ preventScroll: true });
    } catch {
      setError('添加失败，请重试');
    }
  };

  const renderRow = (child: TodoItem) => (
    <div key={child.id} data-subtask-id={child.id} className="flex items-start gap-3 border-b border-stone-200/70 py-3">
      {child.abandonedAt ? <Ban size={16} className="mt-1 shrink-0 text-stone-400" aria-label="已放弃" />
        : child.isCompleted ? <Check size={16} className="mt-1 shrink-0 text-stone-400" aria-label="已完成" />
          : <Circle size={16} className="mt-1 shrink-0 text-stone-400" aria-label="未完成" />}
      <span className={`min-w-0 break-words text-sm leading-6 ${isTodoClosed(child) ? 'text-stone-400' : 'text-stone-700'}`}><PrivacyText>{child.title}</PrivacyText></span>
    </div>
  );
  const focusStyle = 'rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400';

  return (
    <div className="fixed inset-x-0 z-[130] flex items-end justify-center bg-[rgba(15,23,42,0.12)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 backdrop-blur-sm md:items-center md:py-4"
      style={{ top: viewport?.top ?? 0, height: viewport?.height ?? '100dvh' }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget) onBack(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="todo-subtask-quick-title"
        className="flex h-[30rem] max-h-full w-full max-w-[26rem] flex-col overflow-hidden rounded-[2rem] border border-stone-200 bg-[#faf9f6] shadow-[0_26px_70px_rgba(15,23,42,0.14)]">
        <header className="shrink-0 border-b border-stone-200 px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="todo-subtask-quick-title">
              <button type="button" aria-label="返回快捷操作" onClick={onBack} className={`flex items-center gap-1 py-1 text-sm text-stone-500 hover:text-stone-800 ${focusStyle}`}>
                <ArrowLeft size={16} /><span>子任务</span>
              </button>
            </h2>
            <button type="button" onClick={onBack} className={`px-1 py-1 text-sm font-medium text-stone-700 hover:text-stone-950 ${focusStyle}`}>完成</button>
          </div>
          <p className="mt-2 line-clamp-2 break-words text-base font-medium text-stone-800"><PrivacyText>{todo.title}</PrivacyText></p>
        </header>
        <div ref={list} aria-label="已有子任务" className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
          {activeChildren.map(renderRow)}
          {(completedChildren.length > 0 || abandonedChildren.length > 0) && <>
            <button type="button" aria-expanded={showClosed} onClick={() => setShowClosed((value) => !value)}
              className={`my-2 flex w-full items-center gap-2 py-2 text-left text-xs text-stone-400 hover:text-stone-600 ${focusStyle}`}>
              {completedChildren.length > 0 && <span>已完成 {completedChildren.length} 项</span>}
              {abandonedChildren.length > 0 && <span>已放弃 {abandonedChildren.length} 项</span>}
              <ChevronDown size={14} className={`ml-auto transition-transform ${showClosed ? 'rotate-180' : ''}`} />
            </button>
            {showClosed && [...completedChildren, ...abandonedChildren].map(renderRow)}
          </>}
        </div>
        <form className="shrink-0 border-t border-stone-200 px-5 py-4" onSubmit={(event) => { event.preventDefault(); save(); }}>
          <div className="flex items-center gap-3">
            <input ref={input} type="text" aria-label="子任务标题" placeholder="输入子任务标题…" autoComplete="off" enterKeyHint="enter"
              value={title} onChange={(event) => { onTitleChange(event.target.value); setError(''); }}
              onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (!event.nativeEvent.isComposing && event.keyCode !== 229 && !composing.current) save();
                }
              }}
              className="min-w-0 flex-1 border-0 border-b border-stone-200 bg-transparent py-2 text-base text-stone-800 outline-none placeholder:text-stone-400 focus:border-stone-500" />
            <button type="submit" disabled={!title.trim()} onPointerDown={(event) => event.preventDefault()}
              className={`shrink-0 px-2 py-2 text-sm font-medium text-stone-700 hover:text-stone-950 disabled:text-stone-300 ${focusStyle}`}>添加</button>
          </div>
          {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
        </form>
      </div>
    </div>
  );
};
