/**
 * @file privacyPlaceholder.ts
 * @input Private display text, placeholder kind and stable example number
 * @output Example text with the same Unicode character count and whitespace
 * @pos Utility (Privacy)
 * @updated 2026-11-20: Generates presentation-only examples without retaining private characters.
 */

export type PrivacyTextKind = 'todo' | 'check' | 'group' | 'note';

const labels: Record<PrivacyTextKind, string> = {
  todo: '待办', check: '日课', group: '分组', note: '备注'
};
const digits = '零一二三四五六七八九';

const exampleNumber = (index: number): string => {
  if (index < 10) return digits[index];
  if (index < 100) return `${index < 20 ? '' : digits[Math.floor(index / 10)]}十${index % 10 ? digits[index % 10] : ''}`;
  return String(index);
};

export function privacyPlaceholder(text: string, kind: PrivacyTextKind, index: number): string {
  const characters = Array.from(text);
  const length = characters.filter(character => !/\s/u.test(character)).length;
  if (!length) return text;

  const suffix = Array.from(exampleNumber(index));
  const label = labels[kind];
  const prefix = Array.from(length >= label.length + suffix.length + 2 ? `示例${label}` : label);
  const bodyLength = Math.max(0, length - suffix.length);
  const body = [...prefix, ...Array.from('内容'.repeat(Math.ceil(length / 2)))].slice(0, bodyLength);
  const replacement = [...body, ...suffix].slice(-length);
  let offset = 0;
  return characters.map(character => /\s/u.test(character) ? character : replacement[offset++]).join('');
}
