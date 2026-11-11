/**
 * @file goalSetupProposal.test.ts
 * @input Goal series and stage-goal proposals
 * @output Regression checks for strict setup proposal parsing
 * @pos Test (Settings Assistant)
 */
import { describe, expect, it } from 'vitest';
import { parseGoalSetupProposal } from './goalSetupProposal';

const valid = (): any => ({
  title: '完成论文',
  majorGoals: [{ ref: 'thesis', title: '完成博士论文', scopeId: 'phd', metric: 'duration_raw', targetValue: 360000, startDate: '2026-11-10', endDate: '2027-06-30' }],
  goals: [{ ref: 'chapter', title: '完成第三章', scopeId: 'phd', metric: 'task_count', targetValue: 3, startDate: '2026-11-10', endDate: '2026-12-31', majorGoalRef: 'thesis' }]
});

describe('parseGoalSetupProposal', () => {
  it('accepts a new series with a linked stage goal and converts nothing implicitly', () => {
    expect(parseGoalSetupProposal(valid())).toMatchObject({ title: '完成论文', majorGoals: [{ ref: 'thesis' }], goals: [{ ref: 'chapter', majorGoalRef: 'thesis' }] });
  });

  it.each([
    ['invalid date', (input: any) => { input.goals[0].startDate = '2026-02-30'; }],
    ['reversed date range', (input: any) => { input.goals[0].startDate = '2027-01-01'; }],
    ['unknown field', (input: any) => { input.goals[0].delete = true; }],
    ['duplicate reference', (input: any) => { input.goals[0].ref = input.majorGoals[0].ref; }],
    ['invalid metric', (input: any) => { input.goals[0].metric = 'calories'; }],
    ['non-finite target', (input: any) => { input.goals[0].targetValue = Infinity; }],
    ['unsupported status mutation', (input: any) => { input.goals[0].status = 'archived'; }],
    ['delete request', (input: any) => { input.deleteIds = ['goal-id']; }]
  ])('rejects %s before any storage access', (_label, mutate) => {
    const proposal = valid(); mutate(proposal);
    expect(() => parseGoalSetupProposal(proposal)).toThrow();
  });

  it('rejects ambiguous series references', () => {
    const proposal = valid(); proposal.goals[0].majorGoalId = 'existing-series';
    expect(() => parseGoalSetupProposal(proposal)).toThrow(/不能同时提供/);
  });

  it('rejects duplicate IDs in one namespace while allowing cross-type reuse', () => {
    const proposal = valid();
    proposal.majorGoals[0].id = 'shared'; proposal.goals[0].id = 'shared';
    expect(() => parseGoalSetupProposal(proposal)).not.toThrow();
    proposal.goals.push({ ...proposal.goals[0], ref: 'second' });
    expect(() => parseGoalSetupProposal(proposal)).toThrow(/重复/);
  });
});
