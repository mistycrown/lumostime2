/**
 * @file settingsAssistantRetrieval.ts
 * @updated 2026-11-18: Continues scene structure and linked-target pages within the shared budget.
 * @updated 2026-11-11: Continues goal, scope and achievement pages within the shared retrieval budget.
 * @input Agent-selected activity structure views and bounded context readers
 * @output Automatically continued pages with explicit coverage and failure provenance
 * @pos Service (Settings Assistant Retrieval)
 * @updated 2026-11-09: Prevents ordinary multi-page activity systems from being mistaken for inaccessible data.
 */
import { SETTINGS_ASSISTANT_PROFILE } from '../constants/settingsAssistantHelp';
import type { SettingsAssistantContextResult, SettingsAssistantRequest } from '../types/settingsAssistant';

interface Options {
  readContext: (request: SettingsAssistantRequest) => SettingsAssistantContextResult | Promise<SettingsAssistantContextResult>;
  signal: AbortSignal;
  onProgress?: (text: string) => void;
}
export function createSettingsAssistantRetrieval({ readContext, signal, onProgress }: Options) {
  let pagesLeft: number = SETTINGS_ASSISTANT_PROFILE.maxStructurePages;
  let charsLeft: number = SETTINGS_ASSISTANT_PROFILE.maxStructureChars;
  const check = () => { if (signal.aborted) throw new DOMException('Request aborted', 'AbortError'); };
  return async (request: SettingsAssistantRequest): Promise<SettingsAssistantContextResult> => {
    check();
    if (request.tool !== 'read_context' || !['setup.structure', 'goals.structure', 'achievement.rules', 'scopes.catalog', 'scenes.structure', 'scenes.cardTargets'].includes(request.moduleId)) return readContext(request);
    const start = request.offset ?? 0;
    if (pagesLeft <= 0 || charsLeft <= 0) return {
      source: request.moduleId, schemaVersion: 1, loadedAt: new Date().toISOString(), dataRevision: 'unread',
      status: 'error', items: [], totalCount: 0, truncated: true, nextOffset: start,
      paginationStopReason: pagesLeft <= 0 ? 'page_limit' : 'size_limit', error: '本轮配置读取预算已用尽，尚未读取此视图。请缩小范围或下一轮继续。'
    };
    pagesLeft -= 1;
    const first = await readContext(request); check();
    if (!['ok', 'empty'].includes(first.status)) return first;
    const items = [...first.items]; const revisions = [first.dataRevision];
    let bytes = JSON.stringify(first.items).length;
    if (bytes > charsLeft) return { ...first, status: 'error', items: [], retrievedCount: 0, truncated: true, nextOffset: start, paginationStopReason: 'size_limit', error: '本次视图超过剩余预算，请使用 kinds 或 query 缩小范围。' };
    charsLeft -= bytes;
    let current = first; let offset = start; let readPages = 1;
    let stop: SettingsAssistantContextResult['paginationStopReason']; let error: string | undefined;
    while (current.truncated) {
      check();
      const next = current.nextOffset;
      if (!Number.isInteger(next) || next! <= offset || next! > 100000 || !current.items.length) { stop = 'invalid_page'; error = '分页游标无效，未将剩余条目当作已读取。'; break; }
      if (pagesLeft <= 0 || charsLeft <= 0) { stop = pagesLeft <= 0 ? 'page_limit' : 'size_limit'; error = '自动续读达到本轮预算；请按 kinds 或 query 缩小范围后继续，不能据此声称数据不存在。'; break; }
      onProgress?.(`正在读取配置，第 ${readPages + 1} 页。`);
      pagesLeft -= 1; readPages += 1;
      let page: SettingsAssistantContextResult;
      try { page = await readContext({ ...request, offset: next }); }
      catch (reason) { check(); stop = 'read_error'; error = '后续分页读取失败，已保留之前成功读取的条目。'; break; }
      check();
      if (!['ok', 'empty'].includes(page.status) || page.source !== first.source) { stop = 'read_error'; error = '后续分页未能读取，不能认为剩余条目为空。'; break; }
      if ((page.offset !== undefined && page.offset !== next) || (page.truncated && (!Number.isInteger(page.nextOffset) || page.nextOffset! <= next!))) { stop = 'invalid_page'; error = '后续分页未推进游标，未重复加入旧条目。'; break; }
      if ((first.collectionRevision && page.collectionRevision !== first.collectionRevision) || page.totalCount !== first.totalCount) return {
        ...first, status: 'error', items: [], retrievedCount: 0, readPages, truncated: true, nextOffset: start,
        paginationStopReason: 'changed', error: '分页期间配置已变化，已丢弃混合版本结果，请重新读取当前视图。'
      };
      bytes = JSON.stringify(page.items).length;
      if (bytes > charsLeft) { stop = 'size_limit'; error = '后续分页超过剩余预算，请按 kinds 或 query 缩小范围。'; break; }
      charsLeft -= bytes; items.push(...page.items); revisions.push(page.dataRevision); current = page; offset = next!;
    }
    return { ...first, items, dataRevision: revisions.join(':'), loadedAt: current.loadedAt, retrievedCount: items.length, readPages,
      truncated: Boolean(stop) || current.truncated, nextOffset: current.nextOffset,
      ...(stop ? { paginationStopReason: stop, error } : {}) };
  };
}
