/**
 * @file ActivitySetupSystemPreview.tsx
 * @updated 2026-11-18: Defaults to changed rows with an accessible full-system toggle.
 * @updated 2026-11-16: Leaves iconless todo rows unindented by empty icon slots.
 * @updated 2026-11-16: Always renders the complete current or proposed system after the first-use choice.
 * @updated 2026-11-15: Aligns emoji before names and uiicons at the end of each row.
 * @input Complete display-only setup snapshot with exact create/update markers
 * @output Four accessible sections, category/activity and task trees, and explicit associations
 * @pos Component (Settings Assistant Presentation)
 * @updated 2026-11-09: Shows the whole proposed system with emoji + optional uiicon + name.
 */
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { ActivitySetupPreview, ActivitySetupPreviewEntity } from '../../types/activitySetup';
import { IconRenderer } from '../IconRenderer';
import { selectActivitySetupPreviewChanges } from '../../services/activitySetupPreview';

function ChangeMark({ change }: { change?: ActivitySetupPreviewEntity['change'] }) {
  if (!change) return null;
  return <span data-setup-change={change} className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] leading-none ${change === 'create'
    ? 'border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    : 'border-stone-400/40 bg-stone-500/10 text-stone-600 dark:text-stone-300'}`}>{change === 'create' ? '新增' : '修改'}</span>;
}

function Entity({ item, mark = true, strong = false, suffix }: { item: ActivitySetupPreviewEntity; mark?: boolean; strong?: boolean; suffix?: ReactNode }) {
  return <div className={`flex min-w-0 flex-1 items-start gap-2 ${item.isArchived ? 'opacity-60' : ''}`} data-setup-entity={item.id}>
    {item.icon && <span aria-hidden="true" className="inline-flex w-4 shrink-0 items-center pt-0.5" data-setup-icons>
      <span data-setup-icon="emoji"><IconRenderer icon={item.icon} size={16} /></span>
    </span>}
    <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
      <span className={strong ? 'font-semibold' : ''}>{item.name}</span>
      {item.isArchived && <span className="ml-2 text-[10px] text-stone-500">已归档</span>}
      {mark && item.previousName && <span className="mt-0.5 block text-[11px] font-normal text-stone-500">原名：{item.previousName}</span>}
    </span>
    {mark && <ChangeMark change={item.change} />}
    {suffix}
    {item.uiIcon && <span aria-hidden="true" className="inline-flex w-4 shrink-0 items-center pt-0.5" data-setup-end-icon>
      <span data-setup-icon="uiicon"><IconRenderer icon={item.uiIcon} size={16} /></span>
    </span>}
  </div>;
}

function TreeGroup({ item, count, children }: { item: ActivitySetupPreviewEntity; count: number; children: ReactNode }) {
  return <details open className="group border-b border-stone-300/40 last:border-b-0" data-setup-group={item.id}>
    <summary className="flex cursor-pointer list-none items-start gap-2 py-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400 [&::-webkit-details-marker]:hidden">
      <ChevronRight size={13} aria-hidden className="mt-1 shrink-0 text-stone-400 transition-transform group-open:rotate-90" />
      <Entity item={item} strong suffix={<span className="shrink-0 text-xs tabular-nums text-stone-400">{count}</span>} />
    </summary>
    <div className="mb-3 ml-1.5 space-y-1 border-l border-stone-300/60 pl-5">{children}</div>
  </details>;
}

export function ActivitySetupSystemPreview({ preview: completePreview }: { preview: ActivitySetupPreview }) {
  const [showAll, setShowAll] = useState(false);
  const preview = showAll ? completePreview : selectActivitySetupPreviewChanges(completePreview);
  const id = useId(); const [active, setActive] = useState(() => {
    if (preview.categories.length || preview.removed?.length) return 0;
    if (preview.scopes.length) return 1;
    if (preview.todoCategories.length) return 2;
    return preview.links.length ? 3 : 0;
  });
  const activityCount = preview.categories.reduce((count, item) => count + item.activities.length, 0);
  const todoCount = preview.todoCategories.reduce((count, item) => count + item.todos.length, 0);
  const linkCount = preview.links.reduce((count, item) => count + item.scopes.length, 0);
  const entries = [
    ...preview.categories.flatMap((item) => [item, ...item.activities]), ...preview.scopes,
    ...preview.todoCategories.flatMap((item) => [item, ...item.todos]), ...preview.links.flatMap((item) => item.scopes)
  ];
  const created = entries.filter((item) => item.change === 'create').length;
  const updated = entries.filter((item) => item.change === 'update').length;
  const parts = [
    { title: '活动标签', count: activityCount, total: `${preview.categories.length} 个分类 · ${activityCount} 项活动` },
    { title: '领域', count: preview.scopes.length, total: `${preview.scopes.length} 个领域` },
    { title: '待办', count: todoCount, total: `${preview.todoCategories.length} 个分类 · ${todoCount} 项待办` },
    { title: '自动关联', count: linkCount, total: `${linkCount} 条关联` }
  ];
  const navigate = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = event.key === 'ArrowRight' ? (index + 1) % 4 : event.key === 'ArrowLeft' ? (index + 3) % 4
      : event.key === 'Home' ? 0 : event.key === 'End' ? 3 : undefined;
    if (next === undefined) return; event.preventDefault(); setActive(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };
  return <div data-setup-system>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-stone-500">
      <span>{showAll ? '完整体系' : '仅看更改'} · 4 个部分</span>
      <button type="button" aria-pressed={showAll} onClick={() => setShowAll((value) => !value)}
        className="rounded px-2 py-1 text-xs text-stone-600 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400 dark:text-stone-300">
        {showAll ? '仅看更改' : '展示全部'}
      </button>
      <span className="inline-flex items-center gap-3">{created > 0 && <span>新增 {created}</span>}{updated > 0 && <span>修改 {updated}</span>}</span>
    </div>
    {Boolean(preview.removed?.length) && <div className="mb-3 border-b border-stone-300/50 pb-3" data-setup-removed>
      <div className="mb-2 text-xs text-red-700 dark:text-red-300">将删除 {preview.removed!.length} 项</div>
      {preview.removed!.map((item) => <div key={`${item.kind}:${item.id}`} className="flex items-center gap-2 py-1 text-xs">
        <span className="shrink-0 text-stone-500">{item.kind === 'category' ? '分类' : '活动'}</span><Entity item={item} mark={false} />
      </div>)}
    </div>}
    <div role="tablist" aria-label="体系组成" className="grid grid-cols-2 border-b border-stone-300/60 sm:grid-cols-4">
      {parts.map((part, index) => <button key={part.title} type="button" role="tab" id={`${id}-tab-${index}`}
        aria-selected={active === index} aria-controls={`${id}-panel`} tabIndex={active === index ? 0 : -1}
        onClick={() => setActive(index)} onKeyDown={(event) => navigate(event, index)}
        className={`flex min-w-0 items-center justify-center gap-2 border-b-2 px-1 py-2.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-stone-400 ${active === index ? 'border-stone-600 font-semibold text-inherit dark:border-stone-300' : 'border-transparent text-stone-500'}`}>
        {part.title}<span className="text-[10px] tabular-nums text-stone-400">{part.count}</span>
      </button>)}
    </div>
    <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${active}`} tabIndex={0}
      className="mt-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400">
      <div className="mb-2 text-[11px] text-stone-500">{parts[active].total}</div>
      <div className="max-h-[40vh] min-h-16 overflow-y-auto overscroll-contain pr-2 sm:max-h-[50vh]" data-setup-scroll>
        {active === 0 && preview.categories.map((category) => <TreeGroup key={category.id} item={category} count={category.activities.length}>
          {category.activities.map((activity) => <div key={activity.id} className="py-1.5 text-[13px]" data-setup-activity><Entity item={activity} /></div>)}
          {!category.activities.length && <p className="py-1 text-xs text-stone-400">{showAll ? '暂无活动' : '活动无更改'}</p>}
        </TreeGroup>)}
        {active === 1 && <div className="divide-y divide-stone-300/40">{preview.scopes.map((scope) => <div key={scope.id} className="py-3 text-sm"><Entity item={scope} /></div>)}</div>}
        {active === 2 && preview.todoCategories.map((category) => <TreeGroup key={category.id} item={category} count={category.todos.length}>
          {category.todos.map((todo) => <div key={todo.id} className="py-2 text-[13px]" style={{ marginLeft: Math.min(todo.depth, 6) * 12 }} data-setup-todo data-depth={todo.depth}>
            <Entity item={todo} />
            {todo.isCompleted && <span className="ml-1 text-[10px] text-stone-400">已完成</span>}
            {(todo.activity || todo.scopes.length > 0) && <div className="ml-1 mt-1.5 space-y-1 text-[11px] text-stone-500">
              {todo.activity && <div className="flex items-start gap-2"><span className="w-6 shrink-0">活动</span><Entity item={todo.activity} mark={false} /></div>}
              {todo.scopes.length > 0 && <div className="flex items-start gap-2"><span className="w-6 shrink-0">领域</span><div className="min-w-0 flex-1 space-y-1">{todo.scopes.map((scope) => <Entity key={scope.id} item={scope} mark={false} />)}</div></div>}
            </div>}
          </div>)}
          {!category.todos.length && <p className="py-1 text-xs text-stone-400">{showAll ? '暂无待办' : '待办无更改'}</p>}
        </TreeGroup>)}
        {active === 3 && preview.links.map((link) => <div key={link.activity.id} className="border-b border-stone-300/40 py-3 last:border-b-0">
          <div className="text-sm"><Entity item={link.activity} mark={false} strong /></div>
          <div className="ml-2 mt-2 space-y-2 border-l border-stone-300/60 pl-4">{link.scopes.map((scope) => <div key={scope.ruleId} className="flex gap-2 text-[13px]">
            <span aria-hidden className="text-stone-400">→</span><Entity item={scope} />
          </div>)}</div>
        </div>)}
        {parts[active].count === 0 && (active !== 0 || preview.categories.length === 0) && (active !== 2 || preview.todoCategories.length === 0)
          && <p className="py-5 text-center text-xs text-stone-400">{showAll ? `暂无${parts[active].title}` : `${parts[active].title}无更改`}</p>}
      </div>
    </div>
  </div>;
}
