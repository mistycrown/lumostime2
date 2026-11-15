/**
 * @file activitySetupProposal.test.ts
 * @input Model proposals that update existing objects without redundant temporary refs
 * @output Regression coverage for translator onboarding and actionable field errors
 * @pos Test (Settings Assistant Activity Proposal)
 * @updated 2026-11-15: Reproduces the existing life-category proposal rejection.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { buildActivitySetupPlan, materializeActivitySetupChanges, parseActivitySetupProposal } from './activitySetupProposal';
import { defaultActivitySetupState } from './__tests__/activitySetupFixtures';

const translatorProposal = () => ({
  title: '自由职业翻译的活动体系整理方案',
  categories: [
    { id: 'life', name: '生活', icon: '🏠', uiIcon: 'ui:home', activities: [
      { ref: 'cooking', name: '做饭', icon: '🍳', uiIcon: 'ui:cooking' },
      { ref: 'petcare', name: '照顾猫', icon: '🐱', uiIcon: 'ui:pet' }
    ] },
    { ref: 'cat_work', name: '工作', icon: '💼', uiIcon: 'ui:briefcase', activities: [
      { ref: 'trans', name: '笔译', icon: '📝', uiIcon: 'ui:editing' },
      { ref: 'interp', name: '口译准备', icon: '🎧', uiIcon: 'ui:language' },
      { ref: 'term', name: '术语整理', icon: '📚', uiIcon: 'ui:tags' },
      { ref: 'client', name: '客户沟通', icon: '📞', uiIcon: 'ui:call' },
      { ref: 'billing', name: '账单事务', icon: '🧾', uiIcon: 'ui:bill' }
    ] }
  ],
  scopes: [
    { ref: 'sc_trans', name: '翻译事业', icon: '🌐', uiIcon: 'ui:language' },
    { ref: 'sc_portfolio', name: '个人作品集', icon: '🗂️', uiIcon: 'ui:folder' }
  ],
  todoCategories: [
    { ref: 'tc_clientA', name: '客户A · 产品说明书', icon: '📘', uiIcon: 'ui:editing' },
    { ref: 'tc_work', name: '工作事务', icon: '💼', uiIcon: 'ui:briefcase' },
    { ref: 'tc_portfolio', name: '作品集', icon: '🗂️', uiIcon: 'ui:folder' },
    { ref: 'tc_life', name: '生活事务', icon: '🧾', uiIcon: 'ui:bill' }
  ],
  todos: [
    { ref: 'td1', name: '完成客户A说明书第一批翻译', icon: '📝', uiIcon: 'ui:editing', categoryRef: 'tc_clientA', activityRef: 'trans', scopeRefs: ['sc_trans'] },
    { ref: 'td2', name: '建立客户A术语表并统一用词', icon: '📚', uiIcon: 'ui:tags', categoryRef: 'tc_clientA', activityRef: 'term', scopeRefs: ['sc_trans'] },
    { ref: 'td3', name: '校对客户A说明书译文', icon: '🔍', uiIcon: 'ui:search', categoryRef: 'tc_clientA', activityRef: 'trans', scopeRefs: ['sc_trans'] },
    { ref: 'td4', name: '与客户A确认交期与报价', icon: '📞', uiIcon: 'ui:call', categoryRef: 'tc_clientA', activityRef: 'client', scopeRefs: ['sc_trans'] },
    { ref: 'td5', name: '准备下月口译任务背景资料', icon: '🎧', uiIcon: 'ui:language', categoryRef: 'tc_work', activityRef: 'interp', scopeRefs: ['sc_trans'] },
    { ref: 'td6', name: '处理本月账单与开发票', icon: '🧾', uiIcon: 'ui:bill', categoryRef: 'tc_work', activityRef: 'billing', scopeRefs: ['sc_trans'] },
    { ref: 'td7', name: '列出作品集目录与收录标准', icon: '🗂️', uiIcon: 'ui:folder', categoryRef: 'tc_portfolio', activityRef: 'organize', scopeRefs: ['sc_portfolio'] },
    { ref: 'td8', name: '选3篇代表译文整理进作品集', icon: '📄', uiIcon: 'ui:editing', categoryRef: 'tc_portfolio', activityRef: 'trans', scopeRefs: ['sc_portfolio', 'sc_trans'] },
    { ref: 'td9', name: '预约猫咪年度疫苗', icon: '🐱', uiIcon: 'ui:pet', categoryRef: 'tc_life', activityRef: 'petcare' },
    { ref: 'td10', name: '恢复每周三次跑步', icon: '🏃', uiIcon: 'ui:workout', categoryRef: 'tc_life', activityRef: 'workout' }
  ],
  links: [
    { activityRef: 'trans', scopeRef: 'sc_trans' }, { activityRef: 'interp', scopeRef: 'sc_trans' },
    { activityRef: 'term', scopeRef: 'sc_trans' }, { activityRef: 'client', scopeRef: 'sc_trans' },
    { activityRef: 'billing', scopeRef: 'sc_trans' }, { activityRef: 'organize', scopeRef: 'sc_portfolio' },
    { activityRef: 'reading', scopeRef: 's3' }
  ]
});

describe('activity proposal boundary', () => {
  it('prepares translator onboarding with an id-only existing category and preserves historical objects', async () => {
    const state = defaultActivitySetupState(); const original = structuredClone(state);
    const plan = await buildActivitySetupPlan(state, translatorProposal());
    expect(state).toEqual(original);
    expect(plan.status).toBe('pending');
    const next = materializeActivitySetupChanges(state, plan);
    const life = next.categories.find((item) => item.id === 'life')!;
    expect(life.activities).toEqual(expect.arrayContaining(original.categories.find((item) => item.id === 'life')!.activities));
    expect(life.activities.some((item) => item.name === '照顾猫')).toBe(true);
    expect(next.todos.find((item) => item.title === '完成客户A说明书第一批翻译')?.linkedActivityId).toBe(next.categories.find((item) => item.name === '工作')?.activities.find((item) => item.name === '笔译')?.id);
    expect(next.todos).toHaveLength(original.todos.length + 10);
    expect(materializeActivitySetupChanges(next, plan, true)).toEqual(original);
  });

  it('reports the precise missing ref on a new object instead of guessing its identity', () => {
    expect(() => parseActivitySetupProposal({ title: '测试', scopes: [{ name: '新领域', icon: '📚', uiIcon: 'ui:book' }] })).toThrow('scopes[0].ref');
  });

  it('reports the precise nested invalid icon for model repair', () => {
    const proposal = translatorProposal(); proposal.categories[1].activities[0].uiIcon = 'ui:invented';
    expect(() => parseActivitySetupProposal(proposal)).toThrow('categories[1].activities[0]');
  });

  it('continues to reject unknown existing ids and duplicate references', async () => {
    const proposal = translatorProposal(); proposal.categories[0].id = 'nonexistent';
    await expect(buildActivitySetupPlan(defaultActivitySetupState(), proposal)).rejects.toThrow('找不到要修改的对象');
    expect(() => parseActivitySetupProposal({ ...translatorProposal(), scopes: [
      { ref: 'trans', name: '重复引用', icon: '📚', uiIcon: 'ui:book' }
    ] })).toThrow('ref');
  });
});
