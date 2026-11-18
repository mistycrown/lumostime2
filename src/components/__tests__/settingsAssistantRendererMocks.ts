/**
 * @file settingsAssistantRendererMocks.ts
 * @updated 2026-11-18: Simulates focused reads for goal edits and rule removal.
 * @updated 2026-11-18: Simulates the reported random-principle request without title or text.
 * @updated 2026-11-18: Returns an existing-slot time change with a scene proposal reply.
 * @updated 2026-11-18: Supplies a concise model reply alongside deletion proposals.
 * @updated 2026-11-16: Proposes the referenced running-activity migration without accessing raw history.
 * @updated 2026-11-15: Supplies explicit unused-label deletion drafts for confirmed chat execution.
 * @updated 2026-11-11: Supplies synthetic goal and achievement proposal turns.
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
import { activitySetupExample, sharedIdActivitySetupExample, migrationActivitySetupExample } from '../../services/__tests__/activitySetupFixtures';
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
    if (input.message === '测试迁移跑步') {
      output = !input.results.length ? { kind: 'read', requests: [
        { tool: 'read_skill', id: 'activity_system' }, { tool: 'read_context', moduleId: 'setup.structure' }, { tool: 'read_context', moduleId: 'icons.catalog' }
      ] } : { kind: 'proposal', proposal: migrationActivitySetupExample() };
    } else if (input.message === '测试删除标签') {
      output = !input.results.length ? { kind: 'read', requests: [
        { tool: 'read_skill', id: 'activity_system' }, { tool: 'read_context', moduleId: 'setup.structure' }, { tool: 'read_context', moduleId: 'icons.catalog' }
      ] } : { kind: 'proposal', reply: '已准备删除“闲置分类”及其中活动，请核对删除清单后确认。', proposal: { title: '删除闲置标签', deletions: [{ kind: 'category', id: 'unused-ui-category' }] } };
    } else if (input.message === '把完成一本书的目标值改成七小时') {
      if (!input.results.length) output = { kind: 'read', requests: [{ tool: 'read_skill', id: 'goal_breakdown' }, { tool: 'read_context', moduleId: 'goals.structure', query: '完成一本书' }] };
      else {
        const id = input.results.find((item: any) => item.result.source === 'goals.structure').result.items[0].id;
        output = { kind: 'goal_proposal', reply: '已准备把目标值改为 7 小时，请核对。', proposal: { title: '编辑阅读目标值', goals: [{ id, targetValue: 25200 }] } };
      }
    } else if (input.message === '测试目标拆解') {
      if (!input.results.length) output = { kind: 'read', requests: [{ tool: 'read_skill', id: 'goal_breakdown' }, { tool: 'read_context', moduleId: 'goals.structure' }, { tool: 'read_context', moduleId: 'scopes.catalog' }] };
      else {
        const scopeId = input.results.find((item: any) => item.result.source === 'scopes.catalog').result.items[0].id;
        const base = { scopeId, metric: 'duration_raw', startDate: '2026-01-01', endDate: '2026-12-31' };
        output = { kind: 'goal_proposal', proposal: { title: '年度学习目标', majorGoals: [{ ref: 'series', title: '阅读计划', targetValue: 36000, ...base }], goals: [{ ref: 'child', title: '完成一本书', targetValue: 18000, majorGoalRef: 'series', ...base }] } };
      }
    } else if (input.message === '删除专注获得光点规则') {
      if (!input.results.length) output = { kind: 'read', requests: [{ tool: 'read_skill', id: 'achievement_rules' }, { tool: 'read_context', moduleId: 'achievement.rules', query: '专注获得光点' }] };
      else {
        const id = input.results.find((item: any) => item.result.source === 'achievement.rules').result.items[0].id;
        output = { kind: 'achievement_proposal', reply: '已准备删除这条规则，确认后当前瓶会重算。', proposal: { title: '删除专注规则', deleteRuleIds: [id] } };
      }
    } else if (input.message === '测试成就规则') {
      if (!input.results.length) output = { kind: 'read', requests: [{ tool: 'read_skill', id: 'achievement_rules' }, { tool: 'read_context', moduleId: 'achievement.rules' }, { tool: 'read_context', moduleId: 'setup.structure' }] };
      else {
        const activityId = input.results.find((item: any) => item.result.source === 'setup.structure').result.items.find((item: any) => item.kind === 'activity').id;
        output = { kind: 'achievement_proposal', proposal: { title: '阅读光点规则', rules: [{ ref: 'reading', name: '专注获得光点', effectType: 'earn', targetType: 'activity', targetIds: [activityId], unitAmount: 30, deltaPerUnit: 1 }] } };
      }
    } else if (input.message === '测试回复格式纠正') {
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
    } else if (['把早晨和上午的分界改到0800', '帮我在早上添加一个随机原则卡片'].includes(input.message)) {
      if (!input.results.length) output = { kind: 'read', requests: [
        { tool: 'read_skill', id: 'time_blocks' }, { tool: 'read_context', moduleId: 'scenes.structure' },
        { tool: 'read_context', moduleId: 'setup.structure' }
      ] };
      else if (!input.results.some((entry: any) => entry.result.source === 'icons.catalog')) output = {
        kind: 'read', requests: [{ tool: 'read_context', moduleId: 'icons.catalog' }]
      };
      else if (input.message === '帮我在早上添加一个随机原则卡片') output = {
        kind: 'scene_proposal', reply: '已准备在早晨添加随机原则卡片，请核对预览。', proposal: {
          title: '早晨新增随机原则', groups: [{ id: 'scene-group-default', timeSlots: [{
            id: 'morning', cards: [{ ref: 'random_principle', type: 'principle', principleSource: 'random' }]
          }] }]
        }
      };
      else output = { kind: 'scene_proposal', reply: '已准备把早晨和上午的分界调整到 08:00，请核对预览。', proposal: {
        title: '调整早晨和上午的分界', groups: [{ id: 'scene-group-default',
          timeSlots: [{ id: 'morning', endTime: '0800' }, { id: 'forenoon', startTime: '0800' }] }]
      } };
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
