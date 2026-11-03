/**
 * @file GoalFilterEditor.test.tsx
 * @input Goal expressions and tag picker callbacks
 * @output Component integration coverage for OR selection and deselection
 * @pos Component test
 * @updated 2026-11-03: Verify tag picker state and emitted goal expressions.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Category } from '../types';
import { GoalFilterEditor } from './GoalFilterEditor';

const picker = vi.hoisted(() => ({
  props: null as null | { selectedActivityIds: string[]; onChange: (ids: string[]) => void }
}));
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>();
  return { ...actual, useState: () => ['tags', vi.fn()] };
});
vi.mock('./TagMultipleAssociation', () => ({ TagMultipleAssociation: (props: NonNullable<typeof picker.props>) => {
  picker.props = props;
  return <div data-selected={props.selectedActivityIds.join(',')} />;
} }));
vi.mock('./ScopeAssociation', () => ({ ScopeAssociation: () => null }));
vi.mock('./TodoAssociation', () => ({ TodoAssociation: () => null }));

const categories = [{ id: 'cat', name: '工作', activities: [
  { id: 'read', name: '阅读' }, { id: 'write', name: '写作' }
] }] as Category[];
const render = (expression: string, onExpressionChange = vi.fn(), disabled = false) => renderToStaticMarkup(
  <GoalFilterEditor expression={expression} onExpressionChange={onExpressionChange} categories={categories}
    scopes={[]} todos={[]} todoCategories={[]} mode="record" disabled={disabled} />
);

beforeEach(() => { picker.props = null; });

describe('GoalFilterEditor tag selection', () => {
  test('reads inherited OR tags and emits OR when changing the selection', () => {
    const onChange = vi.fn();
    expect(render('#阅读 OR 写作 %学习', onChange)).toContain('data-selected="read,write"');
    picker.props!.onChange(['write']);
    expect(onChange).toHaveBeenLastCalledWith('#写作 %学习');
    render(onChange.mock.lastCall![0], onChange);
    expect(picker.props!.selectedActivityIds).toEqual(['write']);
    picker.props!.onChange(['write', 'read']);
    expect(onChange).toHaveBeenLastCalledWith('#写作 OR #阅读 %学习');
  });

  test('clears selected tags while retaining exclusions and other constraints', () => {
    const onChange = vi.fn();
    render('#阅读 OR #写作 -#工作 %学习 深度', onChange);
    picker.props!.onChange([]);
    expect(onChange).toHaveBeenCalledWith('-#工作 %学习 深度');
  });

  test('hides tag mutation controls for inherited read-only goals', () => {
    expect(render('#阅读 OR #写作', vi.fn(), true)).toContain('disabled');
    expect(picker.props).toBeNull();
  });
});
