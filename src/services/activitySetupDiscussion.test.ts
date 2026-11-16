/**
 * @file activitySetupDiscussion.test.ts
 * @input Complete proposed structures and explicit deletion plans
 * @output Verifies that discussion covers unchanged content and deletion effects before writes
 * @pos Test (Settings Assistant Discussion)
 * @updated 2026-11-16: Verifies iconless concrete todos do not leak undefined tokens into the draft.
 * @updated 2026-11-15: Checks full natural-language review rather than a generic preview invitation.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { buildActivitySetupPlan } from './activitySetupProposal';
import { formatActivitySetupDiscussion } from './activitySetupDiscussion';
import { defaultActivitySetupState } from './__tests__/activitySetupFixtures';

describe('complete natural-language activity discussion', () => {
  it('includes unchanged activity, scope and task hierarchies and explicit removals before confirmation', async () => {
    const state = defaultActivitySetupState();
    state.categories.push({ id: 'unused', name: '不需要的分类', icon: '📁', themeColor: '#78716c', activities: [] });
    const original = structuredClone(state);
    const plan = await buildActivitySetupPlan(state, { title: '生活整理', deletions: [{ kind: 'category', id: 'unused' }] });
    const text = formatActivitySetupDiscussion(plan)!;
    expect(text).toContain('目前还没有修改配置');
    expect(text).toContain('一、活动标签'); expect(text).toContain('二、领域'); expect(text).toContain('三、待办'); expect(text).toContain('四、活动与领域自动关联');
    expect(text).toContain('通勤'); expect(text).toContain(state.scopes[0].name); expect(text).toContain(state.todos[0].title);
    expect(text).toContain('拟删除的标签'); expect(text).toContain('不需要的分类'); expect(text).toContain('确认执行');
    expect(text).not.toContain('ui:'); expect(text).not.toContain('undefined'); expect(state).toEqual(original);
  });
});
