/**
 * @file AIBackfillChatMemorySettingsSection.tsx
 * @updated 2026-11-22: Shows automatic organizer due time and latest outcome alongside cadence settings.
 * @updated 2026-11-22: Forwards debug preference and viewer commands to organizer history.
 * @updated 2026-11-18: Refreshes coverage and history when background organizer state is saved.
 * @updated 2026-11-12: Adds confirmed trash and organizer-history clearing controls.
 * @updated 2026-11-12: Expands truncated aspect descriptions independently from folder navigation.
 * @updated 2026-11-12: Restricts add controls to aspect categories and their contents.
 * @updated 2026-11-12: Routes manual organization through the visible foreground chat command.
 * @updated 2026-11-11: Shows aspect attention categories above their memory entries.
 * @input Existing theme and shared memory switch
 * @output Unified folder library, manual CRUD, semantic config and Dream controls
 * @updated 2026-11-11: Keeps search in the directory, adds one-click clearing, and uses a neutral focus border.
 * @updated 2026-11-10: Editorial directory UI and independent maintenance settings.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Folder, Plus, Pencil, Trash2, Pin, Search, X } from 'lucide-react';
import { CustomSelect } from '../CustomSelect';
import { assistantMemoryLibraryService as libraryService } from '../../services/assistantMemoryLibraryService';
import { assistantMemoryConfigService } from '../../services/assistantMemoryConfigService';
import { assistantMemoryEmbeddingService } from '../../services/assistantMemoryEmbeddingService';
import { assistantMemoryDreamService } from '../../services/assistantMemoryDreamService';
import { assistantMemoryDreamScheduler } from '../../services/assistantMemoryDreamScheduler';
import type { MemoryAspect, MemoryEntry, MemoryLibrary, MemoryOperation } from '../../types/assistantMemory';
import { AIBackfillChatMemoryEntryEditor, memoryControlClass as control, type MemoryTheme } from './AIBackfillChatMemoryEntryEditor';
import { AIBackfillChatMemoryAspectEditor } from './AIBackfillChatMemoryAspectEditor';
import { AIBackfillChatMemoryDreamHistory } from './AIBackfillChatMemoryDreamHistory';
import { AIBackfillChatMemoryCoverage } from './AIBackfillChatMemoryCoverage';
import { selectMemoryContext } from '../../services/assistantMemoryRetrievalService';
import type { MemoryEvidenceRange } from '../../services/assistantMemoryEvidenceService';
import type { DebugViewerState } from './AIBackfillChatShared';

function AspectDescription({ title, note, color }: { title: string; note: string; color: string }) {
  const [expanded, setExpanded] = useState(false);
  return <button type="button" aria-label={`${expanded ? '收起' : '展开'}方面描述 ${title}`} aria-expanded={expanded}
    className="block w-full min-w-0 text-left text-xs leading-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400"
    style={{ color }} onClick={() => setExpanded(value => !value)}>
    <span className={`whitespace-pre-wrap break-words ${expanded ? 'block' : 'line-clamp-2'}`}>{note}</span>
  </button>;
}

export function AIBackfillChatMemorySettingsSection({ theme, enabled, onEnabledChange, initialFolderId, onOrganizeRequest, debugMode = false, onOpenDebug }: { theme: MemoryTheme; enabled: boolean; onEnabledChange: (value: boolean) => void; initialFolderId?: string | null; onOrganizeRequest?: (command: string) => void; debugMode?: boolean; onOpenDebug?: (viewer: DebugViewerState) => void }) {
  const [library, setLibrary] = useState<MemoryLibrary | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [folderId, setFolderId] = useState<string | null>(initialFolderId || null);
  const [aspectId, setAspectId] = useState<string | null>(null);
  const [editor, setEditor] = useState<MemoryEntry | 'new' | null>(null);
  const [aspectEditor, setAspectEditor] = useState<MemoryAspect | 'new' | null>(null);
  const [query, setQuery] = useState('');
  const [config, setConfig] = useState(() => assistantMemoryConfigService.getConfig());
  const [runs, setRuns] = useState(() => assistantMemoryDreamService.listRuns());
  const [dreamRuntime, setDreamRuntime] = useState(() => assistantMemoryDreamScheduler.getRuntime());
  const [coverageRefresh, setCoverageRefresh] = useState(0);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteAspectId, setDeleteAspectId] = useState<string | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [trashClearConfirm, setTrashClearConfirm] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const dirty = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const perform = (action: () => void) => { try { setError(''); action(); setLibrary(libraryService.getLibrary()); } catch (e) { setError(e instanceof Error ? e.message : '保存失败'); } };
  useEffect(() => {
    const refresh = () => { try { setLibrary(libraryService.getLibrary()); setRuns(assistantMemoryDreamService.listRuns()); setDreamRuntime(assistantMemoryDreamScheduler.getRuntime()); setCoverageRefresh(value => value + 1); } catch (e) { setError(String(e)); } };
    const unsubscribeLibrary = libraryService.subscribe(refresh);
    const unsubscribeOrganizer = assistantMemoryDreamService.subscribe(refresh);
    const timer = window.setInterval(() => setDreamRuntime(assistantMemoryDreamScheduler.getRuntime()), 60000);
    refresh();
    return () => { unsubscribeLibrary(); unsubscribeOrganizer(); window.clearInterval(timer); };
  }, []);
  useEffect(() => { setFolderId(initialFolderId || null); setAspectId(null); }, [initialFolderId]);
  const cancelEditor = () => { if (dirty.current) setDiscardConfirm(true); else { setEditor(null); setAspectEditor(null); } };
  const back = () => {
    if (discardConfirm) { setDiscardConfirm(false); return true; }
    if (editor || aspectEditor) { cancelEditor(); return true; }
    if (aspectId) { setAspectId(null); return true; }
    if (folderId) { setFolderId(null); setQuery(''); return true; }
    return false;
  };
  useEffect(() => {
    const handler = (event: Event) => { if (back()) event.preventDefault(); };
    const leave = (event: Event) => { if ((editor || aspectEditor) && dirty.current) { setDiscardConfirm(true); event.preventDefault(); } };
    window.addEventListener('lumostime:memory-back', handler);
    window.addEventListener('lumostime:memory-before-leave', leave);
    return () => { window.removeEventListener('lumostime:memory-back', handler); window.removeEventListener('lumostime:memory-before-leave', leave); };
  });
  useEffect(() => () => controller.current?.abort(), []);
  const save = (operation: MemoryOperation) => perform(() => {
    const result = libraryService.applyOperations([operation], { actor: 'user', epoch: library!.epoch });
    if (result.conflicts.length) throw new Error(result.conflicts.join('；'));
    dirty.current = false; setEditor(null);
  });
  const saveAspect = (draft: { title: string; note: string }) => perform(() => {
    if (aspectEditor === 'new') libraryService.createAspect(draft);
    else if (aspectEditor) libraryService.updateAspect(aspectEditor.id, draft);
    dirty.current = false; setAspectEditor(null);
  });
  const updateConfig = (patch: Parameters<typeof assistantMemoryConfigService.saveConfig>[0]) => perform(() => {
    const next = assistantMemoryConfigService.saveConfig(patch);
    setConfig(next);
    setDreamRuntime(assistantMemoryDreamScheduler.getRuntime());
  });
  const migrateLegacyFormat = () => {
    onOrganizeRequest?.('迁移旧版记忆');
  };
  const organize = (range?: MemoryEvidenceRange) => {
    const command = range ? `整理记忆 ${range.start.replaceAll('-', '')}-${range.end.replaceAll('-', '')}` : '整理记忆';
    onOrganizeRequest?.(command);
  };
  const latestRun = runs[0];
  const latestRunStatus = latestRun ? ({ completed: '已完成', no_evidence: '暂无新材料', failed: '整理失败', disabled: '记忆已关闭', busy: '整理中' } as const)[latestRun.status] : '暂无记录';
  const nextDreamAt = dreamRuntime.retryAt || dreamRuntime.nextDueAt;
  const folder = library?.folders.find(item => item.id === folderId);
  const aspect = library?.aspects?.find(item => item.id === aspectId && !item.deletedAt);
  const aspects = library?.aspects?.filter(item => !item.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) || [];
  const entries = library?.entries.filter(entry => !entry.deletedAt && (!folderId || (entry.folderId === folderId && (folderId !== 'aspects' || entry.aspectId === aspectId)))
    && (folderId || !query || `${entry.title} ${(entry.keywords || []).join(' ')} ${entry.content}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) || [];
  return <section className="memory-settings min-w-0 space-y-6 pb-8" style={{ color: theme.textPrimary }}>
    {error && <p role="alert" className="break-words border-l-2 border-stone-400 pl-3 text-sm" style={{ color: theme.dangerText }}>{error}</p>}
    {notice && <p role="status" className="text-sm" style={{ color: theme.textMuted }}>{notice}</p>}
    {!library ? <p className="text-sm">记忆库暂不可用</p> : <>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">{folderId && <button aria-label="返回文件夹" onClick={back} className="p-2 focus-visible:ring-2 focus-visible:ring-stone-400"><ArrowLeft size={18} /></button>}
          <h3 className="min-w-0 break-words font-serif text-2xl">{aspect?.title || folder?.name || '记忆'}</h3>
          <span className="shrink-0 text-xs tabular-nums" style={{ color: theme.textMuted }}>{folderId === 'aspects' && !aspectId ? aspects.length : entries.length}</span></div>
        {folderId === 'aspects' && <button aria-label={!aspectId ? '新增方面' : '新建记忆'} className="p-2 focus-visible:ring-2 focus-visible:ring-stone-400" onClick={() => {
          dirty.current = false;
          if (!aspectId) setAspectEditor('new');
          else setEditor('new');
        }}><Plus size={18} /></button>}
      </div>
      {discardConfirm && <div className="flex flex-wrap items-center gap-3 border-y py-3 text-sm" style={{ borderColor: theme.panelBorder }}><span>放弃未保存的修改？</span><button className={control} onClick={() => { dirty.current = false; setEditor(null); setAspectEditor(null); setDiscardConfirm(false); }}>放弃修改</button><button className={control} onClick={() => setDiscardConfirm(false)}>继续编辑</button></div>}
      {aspectEditor ? <AIBackfillChatMemoryAspectEditor key={aspectEditor === 'new' ? 'new' : aspectEditor.id} aspect={aspectEditor === 'new' ? undefined : aspectEditor} theme={theme} onSave={saveAspect} onCancel={cancelEditor} onDirty={() => { dirty.current = true; }} />
        : editor ? <AIBackfillChatMemoryEntryEditor key={editor === 'new' ? 'new' : editor.id} entry={editor === 'new' ? undefined : editor} folderId={folderId || 'about-me'} aspectId={aspectId || undefined} folders={library.folders} aspects={aspects} theme={theme} onSave={save} onCancel={cancelEditor} onDirty={value => { dirty.current = value; }} /> : <>
        {!folderId && <div className="flex items-center gap-2 border-b pb-2 focus-within:border-b-2" style={{ borderColor: theme.panelBorder }}><Search size={15} /><input aria-label="搜索记忆" className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0" value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索记忆" />{query && <button type="button" aria-label="清空搜索" className="rounded p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400" onClick={() => setQuery('')}><X size={15} /></button>}</div>}
        {!folderId && !query ? <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">{library.folders.map((item, index) => <button key={item.id} onClick={() => setFolderId(item.id)} className="group flex min-w-0 items-center gap-4 border-b py-6 text-left focus-visible:outline-stone-400" style={{ borderColor: theme.panelBorder }}>
          <Folder size={27} strokeWidth={1.2} className="shrink-0 opacity-60" /><div className="min-w-0 flex-1"><span className="mb-1 block text-[10px] tabular-nums tracking-widest opacity-40">{String(index + 1).padStart(2, '0')}</span><span className="block break-words font-serif text-lg">{item.name}</span></div><span className="text-xs tabular-nums opacity-50">{item.id === 'aspects' ? aspects.length : library.entries.filter(entry => entry.folderId === item.id && !entry.deletedAt).length}</span><ChevronRight size={15} className="shrink-0 opacity-40" />
        </button>)}</div> : folderId === 'aspects' && !aspectId ? <div className="divide-y" style={{ borderColor: theme.panelBorder }}>
          {!aspects.length && <p className="py-8 text-sm" style={{ color: theme.textMuted }}>暂无方面</p>}
          {aspects.map(item => <div key={item.id} className="py-5">
            <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><button className="block w-full text-left font-serif text-lg" onClick={() => setAspectId(item.id)}>{item.title}</button>{item.note && <div className="mt-1"><AspectDescription title={item.title} note={item.note} color={theme.textMuted} /></div>}<span className="mt-2 block text-xs" style={{ color: theme.textMuted }}>{library.entries.filter(entry => entry.folderId === 'aspects' && entry.aspectId === item.id && !entry.deletedAt).length} 条记忆 · {item.enabled ? '整理时关注' : '已暂停关注'}</span></div>
              <button aria-label={`编辑方面 ${item.title}`} className="p-2" onClick={() => { dirty.current = false; setAspectEditor(item); }}><Pencil size={14} /></button>
              <button aria-label={`删除方面 ${item.title}`} className="p-2" onClick={() => setDeleteAspectId(item.id)}><Trash2 size={14} /></button><button aria-label={`打开方面 ${item.title}`} className="p-2" onClick={() => setAspectId(item.id)}><ChevronRight size={15} /></button></div>
            {deleteAspectId === item.id && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><span>删除此方面？</span><button className={control} onClick={() => perform(() => { libraryService.deleteAspect(item.id); setDeleteAspectId(null); })}>确认删除</button><button className={control} onClick={() => setDeleteAspectId(null)}>取消</button></div>}
          </div>)}
        </div> : <div className="divide-y" style={{ borderColor: theme.panelBorder }}>
          {aspect && <div className="py-4 text-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1">{aspect.note ? <AspectDescription key={aspect.id} title={aspect.title} note={aspect.note} color={theme.textMuted} /> : <span style={{ color: theme.textMuted }}>暂无整理说明</span>}</div><button role="switch" aria-checked={aspect.enabled} className={`${control} shrink-0`} onClick={() => perform(() => { libraryService.updateAspect(aspect.id, { enabled: !aspect.enabled }); })}>{aspect.enabled ? '关注中' : '已暂停'}</button></div></div>}
          {!entries.length && <p className="py-8 text-sm" style={{ color: theme.textMuted }}>暂无记忆</p>}
          {entries.map(entry => <article key={entry.id} className="py-5" style={{ borderColor: theme.panelBorder }}>
            <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h4 className="font-serif text-lg">{entry.title || '未命名记忆'}</h4>{entry.keywords?.length ? <p className="mt-1 break-words text-xs" style={{ color: theme.textMuted }}>{entry.keywords.join(' · ')}</p> : null}<p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">{entry.pinned && <Pin size={12} className="mr-2 inline opacity-60" />}{entry.content}</p></div><button aria-label="编辑记忆" className="p-2" onClick={() => { dirty.current = false; setEditor(entry); }}><Pencil size={14} /></button><button aria-label="删除记忆" className="p-2" onClick={() => setDeleteId(entry.id)}><Trash2 size={14} /></button></div>
            {entry.folderId === 'events' && <div className="mt-3 border-l pl-3 text-xs" style={{ borderColor: theme.panelBorder }}><p style={{ color: theme.textSecondary }}>状态：{{ active: '活跃', paused: '搁置', ended: '结束' }[entry.eventStatus || 'active']}</p>{entry.timeline?.map((point, index) => <p key={index} className="mt-2 leading-5"><time>{point.date}{point.endDate ? ` — ${point.endDate}` : ''}</time> · {point.description}</p>)}</div>}
            <div className="mt-2 flex flex-wrap gap-3 text-[11px]" style={{ color: theme.textMuted }}><time>撰写 {entry.writtenAt}</time><span>修改 {new Date(entry.updatedAt).toLocaleDateString()}</span>{entry.archived && <span>已归档</span>}{entry.origin === 'legacy' && <span>旧版迁入</span>}</div>
            {entry.sourceRefs.length > 0 && <details className="mt-2 text-xs opacity-70"><summary className="cursor-pointer">来源</summary>{entry.sourceRefs.map((ref, i) => <p key={i} className="mt-2 break-words leading-5">{ref.label || ref.id} · {ref.occurredAt}</p>)}</details>}
            {deleteId === entry.id && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><span>删除这条记忆？</span><button className={control} onClick={() => { save({ type: 'delete', id: entry.id, expectedRevision: entry.revision }); setDeleteId(null); }}>确认删除</button><button className={control} onClick={() => setDeleteId(null)}>取消</button></div>}
          </article>)}
        </div>}
      </>}
      {!folderId && !editor && <>
        <details className="border-t py-4" style={{ borderColor: theme.panelBorder }}><summary className="cursor-pointer text-sm">读取预算</summary>{(() => { const pack = selectMemoryContext(library, query); return <div className="mt-3 space-y-2 text-xs" style={{ color: theme.textMuted }}><p>全文 {pack.entries.length} 条 · 目录 {pack.catalog?.length || 0} 条 · 约 {pack.estimatedTokens} tokens（估算）</p><p>未发送 {pack.omittedIds.length} 条</p></div>; })()}</details>
        <details className="border-t py-4" style={{ borderColor: theme.panelBorder }}><summary className="cursor-pointer text-sm">已删除的记忆 · {library.entries.filter(entry => entry.deletedAt).length}</summary>
          {library.entries.some(entry => entry.deletedAt) && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">{trashClearConfirm ? <><span>永久清空回收站？</span><button className={control} onClick={() => perform(() => { libraryService.emptyTrash(); setTrashClearConfirm(false); setNotice('回收站已清空'); })}>确认清空回收站</button><button className={control} onClick={() => setTrashClearConfirm(false)}>取消</button></> : <button className={control} onClick={() => setTrashClearConfirm(true)}>清空回收站</button>}</div>}
          <div className="mt-3 divide-y" style={{ borderColor: theme.panelBorder }}>{library.entries.filter(entry => entry.deletedAt).map(entry => <article key={entry.id} className="flex items-start gap-3 py-4 text-sm"><p className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-6">{entry.content}</p><button className={control} onClick={() => save({ type: 'restore', id: entry.id, expectedRevision: entry.revision })}>恢复</button></article>)}</div></details>
        <div className="space-y-4 border-t pt-6" style={{ borderColor: theme.panelBorder }}>
          <div className="flex items-center justify-between text-sm"><span>记忆</span><button role="switch" aria-checked={enabled} className={control} onClick={() => { if (enabled) controller.current?.abort(); onEnabledChange(!enabled); }}>{enabled ? '已开启' : '未开启'}</button></div>
          <div className="flex items-center justify-between text-sm"><span>自动整理</span><button role="switch" aria-checked={config.autoDreamEnabled} className={control} onClick={() => updateConfig({ autoDreamEnabled: !config.autoDreamEnabled })}>{config.autoDreamEnabled ? '已开启' : '未开启'}</button></div>
          <CustomSelect ariaLabel="整理频率" label="整理频率" value={String(config.dreamIntervalHours)} options={[{ value: '24', label: '每天' }, { value: '72', label: '每三天' }, { value: '168', label: '每周' }, { value: '336', label: '每两周' }]} onChange={value => updateConfig({ dreamIntervalHours: Number(value) as 24 | 72 | 168 | 336 })} />
          <div className="space-y-1 text-xs" style={{ color: theme.textMuted }}>
            <p>最近结果 {latestRunStatus}{latestRun?.completedAt ? ` · ${new Date(latestRun.completedAt).toLocaleString()}` : ''}{latestRun?.error ? ` · ${latestRun.error}` : ''}</p>
            <p>{dreamRuntime.retryAt ? '失败后重试' : dreamRuntime.nextDueAt <= Date.now() ? '自动整理待运行' : '下次自动整理'} · {new Date(nextDreamAt).toLocaleString()}</p>
          </div>
          <button className={control} disabled={!enabled} onClick={() => organize()}>在前台整理记忆</button>
          <button className={`${control} ml-2`} onClick={migrateLegacyFormat}>迁移旧版记忆格式</button>
        </div>
        <AIBackfillChatMemoryCoverage theme={theme} refreshKey={coverageRefresh} busy={!enabled} onOrganize={range => organize(range)} />
        <AIBackfillChatMemoryDreamHistory runs={runs} debugMode={debugMode} onOpenDebug={onOpenDebug} onClear={() => perform(() => { assistantMemoryDreamService.clearRuns(); setRuns([]); setNotice('整理记录已清空'); })} onRevert={id => { void assistantMemoryDreamService.revertRun(id).then(result => { setRuns(assistantMemoryDreamService.listRuns()); setLibrary(libraryService.getLibrary()); setNotice(result.conflicts.length ? result.conflicts.join('; ') : '已撤回'); }).catch(error => setError(String(error))); }} />
        <details className="border-t py-4" style={{ borderColor: theme.panelBorder }}><summary className="cursor-pointer text-sm">向量检索</summary><div className="mt-4 space-y-3">
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={config.embedding.enabled} onChange={event => updateConfig({ embedding: { ...config.embedding, enabled: event.target.checked } })} className="accent-stone-600" />启用向量检索</label>
          {(['baseUrl', 'model', 'apiKey'] as const).map(key => <label key={key} className="block space-y-1 text-xs"><span>{({ baseUrl: '服务地址', model: '模型', apiKey: '密钥' })[key]}</span><input type={key === 'apiKey' ? 'password' : 'text'} autoComplete="off" value={config.embedding[key]} onChange={event => { const next = { ...config, embedding: { ...config.embedding, [key]: event.target.value } }; setConfig(next); }} onBlur={() => updateConfig({ embedding: config.embedding })} className={`${control} w-full`} style={{ backgroundColor: theme.inputBg }} /></label>)}
          <button className={control} onClick={async () => { try { updateConfig({ embedding: config.embedding }); await assistantMemoryEmbeddingService.embedTexts(['连接测试']); setNotice('向量连接成功'); } catch (e) { setError(String(e)); } }}>测试连接</button>
        </div></details>
        <div className="border-t pt-4" style={{ borderColor: theme.panelBorder }}>{clearConfirm ? <div className="flex flex-wrap items-center gap-2 text-sm"><span>清空全部记忆？</span><button className={control} onClick={() => perform(() => { libraryService.clearLibrary(); setClearConfirm(false); })}>确认清空</button><button className={control} onClick={() => setClearConfirm(false)}>取消</button></div> : <button className="text-xs" style={{ color: theme.dangerText }} onClick={() => setClearConfirm(true)}>清空记忆</button>}</div>
      </>}
    </>}
  </section>;
}
