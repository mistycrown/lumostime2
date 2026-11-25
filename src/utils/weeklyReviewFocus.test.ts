/**
 * @file weeklyReviewFocus.test.ts
 * @input Legacy Markdown focus text and current item-array focus data
 * @output Regression coverage for weekly focus normalization
 * @pos Test (weekly review utility)
 * @updated 2026-11-25: Covers item storage and legacy Markdown list compatibility.
 */
import { describe, expect, test } from 'vitest';
import { getWeeklyFocusItems } from './weeklyReviewFocus';

describe('getWeeklyFocusItems', () => {
  test('preserves separate saved focus items and removes blank entries', () => {
    expect(getWeeklyFocusItems(['整理文献综述', '  ', '完成课程设计'])).toEqual(['整理文献综述', '完成课程设计']);
  });

  test('reads legacy Markdown bullets, numbered lists and task lists', () => {
    expect(getWeeklyFocusItems('- 整理文献综述\n2. 完成课程设计\n- [x] 清理数据\n')).toEqual([
      '整理文献综述',
      '完成课程设计',
      '清理数据'
    ]);
  });
});
