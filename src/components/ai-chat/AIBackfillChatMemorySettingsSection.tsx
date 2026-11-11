/**
 * @file AIBackfillChatMemorySettingsSection.tsx
 * @updated 2026-11-11: Supports opening a home-page folder directly.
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
import { dreamService } from '../../services/dreamService';
import type { MemoryEntry, MemoryLibrary, MemoryOperation } from '../../types/assistantMemory';
import { AIBackfillChatMemoryEntryEditor, memoryControlClass as control, type MemoryTheme } from './AIBackfillChatMemoryEntryEditor';
import { AIBackfillChatMemoryDreamHistory } from './AIBackfillChatMemoryDreamHistory';
import { AIBackfillChatMemoryTopics } from './AIBackfillChatMemoryTopics';
import { selectMemoryContext } from '../../services/assistantMemoryRetrievalService';

export function AIBackfillChatMemorySettingsSection({ theme, enabled, onEnabledChange, initialFolderId }: { theme: MemoryTheme; enabled: boolean; onEnabledChange: (value: boolean) => void; initialFolderId?: string | null }) {
  const [library, setLibrary] = useState<MemoryLibrary | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [folderId, setFolderId] = useState<string | null>(initialFolderId || null);
  const [editor, setEditor] = useState<MemoryEntry | 'new' | null>(null);
  const [query, setQuery] = useState('');
  const [config, setConfig] = useState(() => assistantMemoryConfigService.getConfig());
  const [runs, setRuns] = useState(() => dreamService.listRuns());
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [folderAction, setFolderAction] = useState<'new' | 'rename' | 'delete' | null>(null);
  const [destination, setDestination] = useState('about-me');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const dirty = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const perform = (action: () => void) => { try { setError(''); action(); setLibrary(libraryService.getLibrary()); } catch (e) { setError(e instanceof Error ? e.message : '保存失败'); } };
  useEffect(() => {
    const refresh = () => { try { setLibrary(libraryService.getLibrary()); setRuns(dreamService.listRuns()); } catch (e) { setError(String(e)); } };
    refresh(); return libraryService.subscribe(refresh);
  }, []);
  useEffect(() => setFolderId(initialFolderId || null), [initialFolderId]);
  const cancelEditor = () => { if (dirty.current) setDiscardConfirm(true); else setEditor(null); };
  const back = () => {
    if (discardConfirm) { setDiscardConfirm(false); return true; }
    if (editor) { cancelEditor(); return true; }
    if (folderAction) { setFolderAction(null); return true; }
    if (folderId) { setFolderId(null); setQuery(''); return true; }
    return false;
  };
  useEffect(() => {
    const handler = (event: Event) => { if (back()) event.preventDefault(); };
    const leave = (event: Event) => { if (editor && dirty.current) { setDiscardConfirm(true); event.preventDefault(); } };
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
  const updateConfig = (patch: Parameters<typeof assistantMemoryConfigService.saveConfig>[0]) => perform(() => setConfig(assistantMemoryConfigService.saveConfig(patch)));
  const organize = async () => {
    setBusy(true); setError(''); setNotice(''); controller.current = new AbortController();
    try {
      const run = await dreamService.organizeMemory({ reason: 'manual', signal: controller.current.signal });
      setNotice(run.status === 'no_evidence' ? '暂无新材料' : run.status === 'busy' ? '正在整理中' : run.status === 'disabled' ? '请先开启记忆' : `已整理 · ${run.changes.length} 项变更`);
      if (run.error) setError(run.error);
      setRuns(dreamService.listRuns());
    } catch (e) { setError(String(e)); } finally { setBusy(false); }
  };
  const folder = library?.folders.find(item => item.id === folderId);
  const entries = library?.entries.filter(entry => !entry.deletedAt && (!folderId || entry.folderId === folderId) && (folderId || !query || entry.content.toLocaleLowerCase().includes(query.toLocaleLowerCase())))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) || [];
  return <section className="memory-settings min-w-0 space-y-6 pb-8" style={{ color: theme.textPrimary }}>
    {error && <p role="alert" className="break-words border-l-2 border-stone-400 pl-3 text-sm" style={{ color: theme.dangerText }}>{error}</p>}
    {notice && <p role="status" className="text-sm" style={{ color: theme.textMuted }}>{notice}</p>}
    {!library ? <p className="text-sm">记忆库暂不可用</p> : <>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">{folderId && <button aria-label="返回文件夹" onClick={back} className="p-2 focus-visible:ring-2 focus-visible:ring-stone-400"><ArrowLeft size={18} /></button>}
          <h3 className="min-w-0 break-words font-serif text-2xl">{folder?.name || '记忆'}</h3>
          <span className="shrink-0 text-xs tabular-nums" style={{ color: theme.textMuted }}>{entries.length}</span></div>
        <button aria-label={folderId ? '新建记忆' : '新建文件夹'} className="p-2 focus-visible:ring-2 focus-visible:ring-stone-400" onClick={() => { if (folderId) { dirty.current = false; setEditor('new'); } else { setFolderAction('new'); setName(''); } }}><Plus size={18} /></button>
      </div>
      {discardConfirm && <div className="flex flex-wrap items-center gap-3 border-y py-3 text-sm" style={{ borderColor: theme.panelBorder }}><span>放弃未保存的修改？</span><button className={control} onClick={() => { dirty.current = false; setEditor(null); setDiscardConfirm(false); }}>放弃修改</button><button className={control} onClick={() => setDiscardConfirm(false)}>继续编辑</button></div>}
      {folderAction && <form className="flex flex-wrap items-center gap-2 border-y py-4" style={{ borderColor: theme.panelBorder }} onSubmit={event => { event.preventDefault(); perform(() => {
        if (folderAction === 'new') libraryService.createFolder(name);
        else if (folderAction === 'rename') libraryService.renameFolder(folderId!, name);
        else { libraryService.moveAndDeleteFolder(folderId!, destination); setFolderId(null); }
        setFolderAction(null);
      }); }}>
        {folderAction === 'delete' ? <><span className="text-sm">内容移至</span><CustomSelect ariaLabel="目标文件夹" value={destination} options={library.folders.filter(item => item.id !== folderId).map(item => ({ value: item.id, label: item.name }))} onChange={setDestination} /></>
          : <input autoFocus aria-label="文件夹名称" value={name} onChange={event => setName(event.target.value)} className={`${control} min-w-0 flex-1`} style={{ backgroundColor: theme.inputBg }} />}
        <button className={control} type="submit">{folderAction === 'delete' ? '移动并删除' : '保存'}</button><button type="button" className={control} onClick={() => setFolderAction(null)}>取消</button>
      </form>}
      {editor ? <AIBackfillChatMemoryEntryEditor key={editor === 'new' ? 'new' : editor.id} entry={editor === 'new' ? undefined : editor} folderId={folderId || 'about-me'} folders={library.folders} theme={theme} onSave={save} onCancel={cancelEditor} onDirty={value => { dirty.current = value; }} /> : <>
        {!folderId && <div className="flex items-center gap-2 border-b pb-2 focus-within:border-b-2" style={{ borderColor: theme.panelBorder }}><Search size={15} /><input aria-label="搜索记忆" className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0" value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索记忆" />{query && <button type="button" aria-label="清空搜索" className="rounded p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400" onClick={() => setQuery('')}><X size={15} /></button>}</div>}
        {!folderId && !query ? <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">{library.folders.map((item, index) => <button key={item.id} onClick={() => setFolderId(item.id)} className="group flex min-w-0 items-center gap-4 border-b py-6 text-left focus-visible:outline-stone-400" style={{ borderColor: theme.panelBorder }}>
          <Folder size={27} strokeWidth={1.2} className="shrink-0 opacity-60" /><div className="min-w-0 flex-1"><span className="mb-1 block text-[10px] tabular-nums tracking-widest opacity-40">{String(index + 1).padStart(2, '0')}</span><span className="block break-words font-serif text-lg">{item.name}</span></div><span className="text-xs tabular-nums opacity-50">{library.entries.filter(entry => entry.folderId === item.id && !entry.deletedAt).length}</span><ChevronRight size={15} className="shrink-0 opacity-40" />
        </button>)}</div> : <div className="divide-y" style={{ borderColor: theme.panelBorder }}>
          {!entries.length && <p className="py-8 text-sm" style={{ color: theme.textMuted }}>暂无记忆</p>}
          {entries.map(entry => <article key={entry.id} className="py-5" style={{ borderColor: theme.panelBorder }}>
            <div className="flex items-start gap-3"><p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm leading-7">{entry.pinned && <Pin size={12} className="mr-2 inline opacity-60" />}{entry.content}</p><button aria-label="编辑记忆" className="p-2" onClick={() => { dirty.current = false; setEditor(entry); }}><Pencil size={14} /></button><button aria-label="删除记忆" className="p-2" onClick={() => setDeleteId(entry.id)}><Trash2 size={14} /></button></div>
            <div className="mt-2 flex flex-wrap gap-3 text-[11px]" style={{ color: theme.textMuted }}><time>{new Date(entry.updatedAt).toLocaleDateString()}</time>{entry.userProtected && <span>手动维护</span>}{entry.archived && <span>已归档</span>}{entry.origin === 'legacy' && <span>旧版迁入</span>}</div>
            {entry.sourceRefs.length > 0 && <details className="mt-2 text-xs opacity-70"><summary className="cursor-pointer">来源</summary>{entry.sourceRefs.map((ref, i) => <p key={i} className="mt-2 break-words leading-5">{ref.label || ref.id} · {ref.occurredAt}</p>)}</details>}
            {deleteId === entry.id && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><span>删除这条记忆？</span><button className={control} onClick={() => { save({ type: 'delete', id: entry.id, expectedRevision: entry.revision }); setDeleteId(null); }}>确认删除</button><button className={control} onClick={() => setDeleteId(null)}>取消</button></div>}
          </article>)}
        </div>}
        {folder && <div className="flex gap-4 text-xs" style={{ color: theme.textMuted }}><button onClick={() => { setFolderAction('rename'); setName(folder.name); }}>重命名文件夹</button>{!folder.builtIn && <button onClick={() => { setFolderAction('delete'); setDestination(library.folders.find(item => item.id !== folder.id)!.id); }}>删除文件夹</button>}</div>}
      </>}
      {!folderId && !editor && <>
        <details className="border-t py-4" style={{ borderColor: theme.panelBorder }}><summary className="cursor-pointer text-sm">读取预算</summary>{(() => { const pack = selectMemoryContext(library, query); return <div className="mt-3 space-y-2 text-xs" style={{ color: theme.textMuted }}><p>本次预览 {pack.entries.length} 条 · 约 {pack.estimatedTokens} tokens（估算）</p><p>未选入 {pack.omittedIds.length} 条</p></div>; })()}</details>
        <details className="border-t py-4" style={{ borderColor: theme.panelBorder }}><summary className="cursor-pointer text-sm">已删除的记忆 · {library.entries.filter(entry => entry.deletedAt).length}</summary><div className="mt-3 divide-y" style={{ borderColor: theme.panelBorder }}>{library.entries.filter(entry => entry.deletedAt).map(entry => <article key={entry.id} className="flex items-start gap-3 py-4 text-sm"><p className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-6">{entry.content}</p><button className={control} onClick={() => save({ type: 'restore', id: entry.id, expectedRevision: entry.revision })}>恢复</button></article>)}</div></details>
        <AIBackfillChatMemoryTopics theme={theme} />
        <div className="space-y-4 border-t pt-6" style={{ borderColor: theme.panelBorder }}>
          <div className="flex items-center justify-between text-sm"><span>记忆</span><button role="switch" aria-checked={enabled} className={control} onClick={() => { if (enabled) controller.current?.abort(); onEnabledChange(!enabled); }}>{enabled ? '已开启' : '未开启'}</button></div>
          <div className="flex items-center justify-between text-sm"><span>自动整理</span><button role="switch" aria-checked={config.autoDreamEnabled} className={control} onClick={() => updateConfig({ autoDreamEnabled: !config.autoDreamEnabled })}>{config.autoDreamEnabled ? '已开启' : '未开启'}</button></div>
          <CustomSelect ariaLabel="整理频率" label="整理频率" value={String(config.dreamIntervalHours)} options={[{ value: '24', label: '每天' }, { value: '72', label: '每三天' }, { value: '168', label: '每周' }]} onChange={value => updateConfig({ dreamIntervalHours: Number(value) as 24 | 72 | 168 })} />
          <button className={control} disabled={!enabled || busy} onClick={() => void organize()}>{busy ? '整理中…' : '立即整理 · Dream'}</button>{busy && <button className={`${control} ml-2`} onClick={() => controller.current?.abort()}>停止</button>}
        </div>
        <AIBackfillChatMemoryDreamHistory runs={runs} onRevert={id => { void dreamService.revertRun(id).then(result => { setRuns(dreamService.listRuns()); setLibrary(libraryService.getLibrary()); setNotice(result.conflicts.length ? result.conflicts.join('; ') : '已撤回'); }).catch(error => setError(String(error))); }} />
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
