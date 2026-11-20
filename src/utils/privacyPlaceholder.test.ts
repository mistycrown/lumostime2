/**
 * @file privacyPlaceholder.test.ts
 * @input Private text with short, long, multiline and Unicode names
 * @output Equal-length placeholder and presentation isolation checks
 * @pos Test (Privacy)
 * @updated 2026-11-20: Covers Unicode length, whitespace, stable names and safe read-only editor values.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { privacyPlaceholder } from './privacyPlaceholder';
import { PrivacyTextProvider } from '../contexts/PrivacyTextContext';
import { PrivacyInput, PrivacyTextarea, PrivacyText } from '../components/PrivacyText';

describe('privacy examples', () => {
  it('uses numbered examples and fits short names without leaking original characters', () => {
    expect(privacyPlaceholder('原始待办名', 'todo', 1)).toBe('示例待办一');
    expect(privacyPlaceholder('原始日课名', 'check', 2)).toBe('示例日课二');
    expect(privacyPlaceholder('秘密', 'check', 1)).toBe('日一');
    expect(privacyPlaceholder('密', 'todo', 2)).toBe('二');
  });

  it('preserves Unicode character counts and whitespace across names and large example numbers', () => {
    fc.assert(fc.property(
      fc.array(fc.constantFrom('密', '秘', 'A', '🔐', '𠮷', ' ', '\n', '\t'), { maxLength: 300 }),
      fc.integer({ min: 1, max: 10000 }),
      (characters, index) => {
        const result = Array.from(privacyPlaceholder(characters.join(''), 'todo', index));
        expect(result).toHaveLength(characters.length);
        characters.forEach((character, offset) => {
          if (/\s/u.test(character)) expect(result[offset]).toBe(character);
          else expect(['密', '秘', 'A', '🔐', '𠮷']).not.toContain(result[offset]);
        });
      }
    ));
  });

  it('masks duplicate names consistently and makes private editor values read-only without changing their source', () => {
    const todo = { title: '原始待办名', note: '机密备注内容' };
    const content = React.createElement(React.Fragment, null,
      React.createElement(PrivacyText, { children: todo.title }),
      React.createElement(PrivacyText, { children: todo.title }),
      React.createElement(PrivacyInput, { value: todo.title, onChange() {} }),
      React.createElement(PrivacyTextarea, { value: todo.note, onChange() {} })
    );
    const render = (isPrivacyMode: boolean) => renderToStaticMarkup(React.createElement(PrivacyTextProvider, { isPrivacyMode, children: content }));
    const masked = render(true);
    expect(masked).not.toContain(todo.title);
    expect(masked).not.toContain(todo.note);
    expect(masked.match(/示例待办一/g)).toHaveLength(3);
    expect(masked.match(/readOnly=""/g)).toHaveLength(2);
    expect(todo).toEqual({ title: '原始待办名', note: '机密备注内容' });
    const restored = render(false);
    expect(restored).toContain(todo.title);
    expect(restored).toContain(todo.note);
    expect(restored).not.toContain('readOnly');
  });
});
