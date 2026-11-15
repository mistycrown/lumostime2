/**
 * @file activitySetupProfile.test.ts
 * @input Default and customized tag structures with aggregate usage evidence
 * @output Checks deterministic onboarding hints without relying on model inference
 * @pos Test (Settings Assistant Profile)
 * @updated 2026-11-15: Covers icon/order differences, customized labels and prior use.
 */
import { describe, expect, it } from 'vitest';
import { getActivitySetupProfile } from './activitySetupProfile';
import { defaultActivitySetupState } from './__tests__/activitySetupFixtures';

describe('program-verified default tags', () => {
  it('recognizes shipped defaults despite reordered groups, activities and changed icons', () => {
    const { categories } = defaultActivitySetupState();
    categories.reverse(); categories.forEach((category) => { category.activities.reverse(); category.icon = '🌱'; category.uiIcon = 'ui:study'; });
    expect(getActivitySetupProfile(categories, { timeRecordCount: 0, activeTimerCount: 0 })).toMatchObject({ isDefaultTagSystem: true, onboardingCandidate: true });
  });
  it.each(['rename', 'move', 'archive', 'attribute'])('recognizes customized tags: %s', (kind) => {
    const { categories } = defaultActivitySetupState();
    if (kind === 'rename') categories[0].activities[0].name = '我的通勤';
    if (kind === 'move') categories[1].activities.push(categories[0].activities.pop()!);
    if (kind === 'archive') categories[0].isArchived = true;
    if (kind === 'attribute') categories[0].activities[0].attributes = [{ id: 'a', name: '类型', type: 'single', order: 0, createdAt: 1, updatedAt: 1, options: [] }];
    expect(getActivitySetupProfile(categories).isDefaultTagSystem).toBe(false);
  });
  it('does not infer first use from default tags when use is known or unknown', () => {
    const { categories } = defaultActivitySetupState();
    expect(getActivitySetupProfile(categories).onboardingCandidate).toBe(false);
    expect(getActivitySetupProfile(categories, { timeRecordCount: 1, activeTimerCount: 0 }).onboardingCandidate).toBe(false);
    expect(getActivitySetupProfile(categories, { timeRecordCount: 0, activeTimerCount: 1 }).onboardingCandidate).toBe(false);
  });
});
