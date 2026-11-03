/**
 * @file nodeCache.test.ts
 * @input Immutable log/review updates, node metadata changes and a counting link parser
 * @output Cached discovery/index equivalence and unchanged-text work bounds
 * @pos Test (Nodes)
 * @updated 2026-11-03: Verifies unchanged historical sources are not reparsed.
 */
import { expect, it, vi } from 'vitest';
import type { DailyReview, Log, NoteNode } from '../types';
import { buildNodeIndex, createCachedNodeNameReader, discoverNodes, getNodeNames } from './nodeUtils';

const node = (name: string): NoteNode => ({ id: name, name, aliases: [], description: '', createdAt: 1, updatedAt: 1 });
const log = (id: string, note: string): Log => ({ id, note, categoryId: 'c', activityId: 'a', startTime: 1, endTime: 2, duration: 1 });

it('parses only the edited log and shares discovery results with index construction', () => {
  const parse = vi.fn(getNodeNames);
  const readNames = createCachedNodeNameReader(parse);
  const nodes = [node('Alpha'), node('Beta')];
  const logs = Array.from({ length: 1000 }, (_, index) => log(String(index), '[[Alpha]] [[Beta]]'));
  expect(discoverNodes(nodes, logs, 1, [], [], [], readNames)).toBe(nodes);
  expect(parse).toHaveBeenCalledTimes(1000);
  expect(buildNodeIndex(nodes, logs, [], [], [], readNames)).toEqual(buildNodeIndex(nodes, logs));
  expect(parse).toHaveBeenCalledTimes(1000);
  const edited = logs.map((entry, index) => index === 4 ? { ...entry, note: '[[Beta]]' } : entry);
  discoverNodes(nodes, edited, 1, [], [], [], readNames);
  const next = buildNodeIndex(nodes, edited, [], [], [], readNames);
  expect(parse).toHaveBeenCalledTimes(1001);
  expect(next).toEqual(buildNodeIndex(nodes, edited));
  expect(next.get('Alpha')!.related.get('Beta')).toBe(999);
});

it('invalidates edited review answers while retaining other answer parse results', () => {
  const parse = vi.fn(getNodeNames);
  const readNames = createCachedNodeNameReader(parse);
  const nodes = [node('Alpha'), node('Beta')];
  const review = { id: 'r', date: '2026-11-03', answers: [
    { questionId: 'q1', answer: '[[Alpha]]' }, { questionId: 'q2', answer: '[[Beta]]' }
  ] } as DailyReview;
  discoverNodes(nodes, [], 1, [review], [], [], readNames);
  expect(parse).toHaveBeenCalledTimes(2);
  const next = { ...review, answers: [{ ...review.answers[0], answer: '[[Beta]]' }, review.answers[1]] };
  expect(buildNodeIndex(nodes, [], [next], [], [], readNames)).toEqual(buildNodeIndex(nodes, [], [next]));
  expect(parse).toHaveBeenCalledTimes(3);
});

it('re-resolves renamed/deleted node identities without stale associations', () => {
  const readNames = createCachedNodeNameReader();
  const logs = [log('1', '[[Alpha]] [[Beta]]')];
  buildNodeIndex([node('Alpha'), node('Beta')], logs, [], [], [], readNames);
  const metadata = [{ ...node('Alpha'), name: 'Renamed' }, node('Beta')];
  expect(buildNodeIndex(metadata, logs, [], [], [], readNames)).toEqual(buildNodeIndex(metadata, logs));
  expect(buildNodeIndex([node('Beta')], logs, [], [], [], readNames).has('Alpha')).toBe(false);
  expect(discoverNodes(metadata, logs, 1, [], [], [], readNames).map((item) => item.name)).toContain('Alpha');
});

it('accepts imported replacement objects and protects against source text mutation', () => {
  const parse = vi.fn(getNodeNames);
  const readNames = createCachedNodeNameReader(parse);
  const source = log('1', '[[Alpha]]');
  expect(readNames(source, source.note)).toEqual(['Alpha']);
  source.note = '[[Beta]]';
  expect(readNames(source, source.note)).toEqual(['Beta']);
  const imported = structuredClone(source);
  expect(readNames(imported, imported.note)).toEqual(['Beta']);
  expect(parse).toHaveBeenCalledTimes(3);
});
