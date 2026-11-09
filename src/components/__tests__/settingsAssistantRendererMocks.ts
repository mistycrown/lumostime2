/**
 * @file settingsAssistantRendererMocks.ts
 * @updated 2026-11-09: Exercises shipped study/dev IDs shared across category/activity/task-category types.
 * @updated 2026-11-09: Simulates a malformed follow-up reply and preserves its failed exchange during correction.
 * @updated 2026-11-09: Verifies real automatic activity paging before returning a completeness claim.
 * @updated 2026-11-09: Supplies a multi-round time-block proposal using only ids returned by real context readers.
 * @updated 2026-11-09: Adds proposal-only onboarding responses for the real renderer flow.
 * @input Synthetic settings-assistant gateway requests
 * @output Deterministic offline model responses and request capture
 * @pos Renderer Test Support
 * @updated 2026-11-08: Exercises the real read loop without network access or credentials.
 */
import { activitySetupExample, sharedIdActivitySetupExample } from '../../services/__tests__/activitySetupFixtures';
import { sceneSetupExample } from '../../services/__tests__/sceneSetupFixtures';
export const modelCalls: string[] = [];
export const useSettings = () => ({ emojiStyle: 'native' });
export const aiService = {
  async requestStructuredJsonWithDebug(params: { userPrompt: string; normalizeResult: (value: unknown) => unknown }, options: { signal?: AbortSignal }) {
    modelCalls.push(params.userPrompt);
    const input = JSON.parse(params.userPrompt);
    if (input.message === '等待取消') {
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    }
    let output: unknown;
    if (input.message === '测试回复格式纠正') {
      if (!input.results.length) output = { kind: 'read', requests: [
        { tool: 'read_skill', id: 'activity_system' }, { tool: 'read_context', moduleId: 'setup.structure' }, { tool: 'read_context', moduleId: 'icons.catalog' }
      ] };
      else output = input.outputValidation
        ? { kind: 'clarify', reply: '回复格式已自动纠正，已保留读取结果，尚未修改配置。' }
        : { kind: 'clarify', questions: ['有哪些近期项目？'] };
    } else if (input.message === '完整读取活动体系') {
      if (!input.results.length) output = { kind: 'read', requests: [{ tool: 'read_context', moduleId: 'setup.structure' }] };
      else {
        const result = input.results[0].result;
        if (result.truncated || result.retrievedCount !== 85 || !result.items.some((item: any) => item.id === 'todo-1')) throw new Error('Activity paging did not complete');
        output = { kind: 'reply', reply: `完整读取：${result.countsByKind.category} 个分类、${result.countsByKind.activity} 项活动、${result.countsByKind.scope} 个领域、${result.countsByKind.todoCategory} 个待办分类和 ${result.countsByKind.todo} 项待办，续读 ${result.readPages} 页。` };
      }
    } else if (input.message.includes('设置时间块')) {
      if (!input.results.length) output = { kind: 'read', requests: [
        { tool: 'read_skill', id: 'time_blocks' }, { tool: 'read_context', moduleId: 'setup.structure' }, { tool: 'read_context', moduleId: 'scenes.structure' }
      ] };
      else if (!input.results.some((entry: any) => entry.result.source === 'icons.catalog')) output = { kind: 'read', requests: [{ tool: 'read_context', moduleId: 'icons.catalog' }] };
      else {
        const items = input.results.find((entry: any) => entry.result.source === 'setup.structure').result.items;
        output = { kind: 'scene_proposal', proposal: sceneSetupExample(items.find((item: any) => item.kind === 'activity').id, items.find((item: any) => item.kind === 'todo').id) };
      }
    } else if (input.message === '测试默认体系同ID') {
      output = !input.results.length ? { kind: 'read', requests: [
        { tool: 'read_skill', id: 'activity_system' }, { tool: 'read_context', moduleId: 'setup.structure' }, { tool: 'read_context', moduleId: 'icons.catalog' }
      ] } : { kind: 'proposal', proposal: sharedIdActivitySetupExample() };
    } else if (input.message.includes('设置阅读体系')) {
      output = !input.results.length ? { kind: 'read', requests: [
        { tool: 'read_skill', id: 'activity_system' },
        { tool: 'read_context', moduleId: 'setup.structure' },
        { tool: 'read_context', moduleId: 'icons.catalog' }
      ] } : { kind: 'proposal', proposal: activitySetupExample() };
    } else if (input.message.includes('+待办') || input.message.includes('关闭')) {
      output = { kind: 'reply', reply: '当前阶段仅支持查询，尚未执行修改。请打开交互偏好手动设置。', pageIds: ['preferences'] };
    } else if (!input.results.length) {
      output = { kind: 'read', requests: [input.message.includes('目标')
        ? { tool: 'read_context', moduleId: 'goals.items' }
        : { tool: 'read_context', moduleId: 'settings.preferences', keys: ['autocompleteEnabled'] }] };
    } else {
      const result = input.results[0].result;
      output = input.message.includes('目标')
        ? { kind: 'reply', reply: `阅读目标是 ${result.items[0].targetValue / 3600} 小时。`, pageIds: ['goals'] }
        : { kind: 'reply', reply: `当前自动补全已${result.items[0].value ? '开启' : '关闭'}。`, pageIds: ['preferences'] };
    }
    const debug = input.message === '测试回复格式纠正'
      ? { response: { ok: true, status: 200, body: { choices: [{ message: { content: JSON.stringify(output) } }] } } }
      : {};
    try { return { result: params.normalizeResult(output), debug }; }
    catch (error) { Object.assign(error as object, { debug }); throw error; }
  }
};
