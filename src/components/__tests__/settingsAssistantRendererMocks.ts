/**
 * @file settingsAssistantRendererMocks.ts
 * @updated 2026-11-09: Adds proposal-only onboarding responses for the real renderer flow.
 * @input Synthetic settings-assistant gateway requests
 * @output Deterministic offline model responses and request capture
 * @pos Renderer Test Support
 * @updated 2026-11-08: Exercises the real read loop without network access or credentials.
 */
import { activitySetupExample } from '../../services/__tests__/activitySetupFixtures';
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
    if (input.message.includes('设置阅读体系')) {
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
    return { result: params.normalizeResult(output), debug: {} };
  }
};
