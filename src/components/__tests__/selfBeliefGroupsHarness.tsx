/**
 * @file selfBeliefGroupsHarness.tsx
 * @input Real self-belief library component and isolated test storage
 * @output Self-belief group CRUD, assignment, filtering, and persistence checks
 * @pos Renderer harness (Settings)
 * @description Mirrors the principle group harness so self-belief classification stays verified end to end.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { PrincipleLibraryView } from '../../views/settings/PrincipleLibraryView';

declare global {
  interface Window {
    __selfBeliefResult?: { passed: string[]; error?: string };
  }
}

const root = createRoot(document.getElementById('root')!);
const passed: string[] = [];
const delay = () => new Promise((resolve) => setTimeout(resolve, 60));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const click = async (text: string) => {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((item) => (
    item.textContent?.trim() === text || item.getAttribute('aria-label') === text
  ));
  if (!button) throw new Error(`Missing button: ${text}`);
  check(!button.disabled, `Disabled button: ${text}`);
  button.click();
  await delay();
};
const setValue = async (selector: string, value: string) => {
  const element = document.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>(selector);
  if (!element) throw new Error(`Missing field: ${selector}`);
  if (element instanceof HTMLButtonElement) {
    element.click();
    await delay();
    const option = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="option"]')).find((item) => item.dataset.selectValue === value);
    check(option, `Missing option: ${value}`);
    option!.click();
    await delay();
    return;
  }
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
  await delay();
};

const storedGroups = () => JSON.parse(localStorage.getItem('lumostime_self_belief_groups') || '[]');
const storedSelfBeliefs = () => JSON.parse(localStorage.getItem('lumostime_self_beliefs') || '[]');

async function run() {
  localStorage.clear();
  localStorage.setItem('lumostime_self_beliefs', JSON.stringify([{
    id: 'legacy',
    title: '我是一个愿意慢慢来的人',
    descriptions: [],
    createdAt: '2026-11-16T00:00:00.000Z',
    updatedAt: '2026-11-16T00:00:00.000Z'
  }]));
  root.render(<PrincipleLibraryView onBack={() => {}} />);
  await delay();
  await click('自我认知');
  check(document.body.innerText.includes('我是一个愿意慢慢来的人'), 'Legacy self-beliefs must remain visible');

  await click('新建自我认知分组');
  await setValue('[aria-label="自我认知分组名称"]', '能力');
  await click('保存');
  const groupId = storedGroups()[0].id;
  check(storedGroups()[0].name === '能力', 'Self-belief groups must persist');
  check(document.body.innerText.includes('该分组暂无自我认知'), 'New group must start empty');

  await click('添加自我认知');
  check(document.querySelector('[aria-label="自我认知分组"]')?.textContent?.includes('能力'), 'New self-belief inherits selected group');
  await setValue('input[placeholder="例如：我是一个学习能力很强的人"]', '我学东西很快');
  await click('创建');
  check(storedSelfBeliefs().find((item: any) => item.title === '我学东西很快')?.groupId === groupId, 'Assignment must persist');

  await click('重命名自我认知分组');
  await setValue('[aria-label="自我认知分组名称"]', '学习');
  await click('保存');
  check(storedGroups()[0].id === groupId && storedGroups()[0].name === '学习', 'Rename retains stable group ID');

  await click('筛选自我认知分组');
  check(document.querySelector('[role="listbox"]'), 'Group filter must use the shared custom dropdown');
  await click('筛选自我认知分组');
  await setValue('[aria-label="筛选自我认知分组"]', '__ungrouped__');
  check(document.body.innerText.includes('我是一个愿意慢慢来的人'), 'Ungrouped filter keeps legacy items');
  check(!document.body.innerText.includes('我学东西很快'), 'Ungrouped filter hides grouped items');
  passed.push('Group creation, inherited assignment, rename, and filtering');

  const legacyHeading = Array.from(document.querySelectorAll('h3')).find((item) => item.textContent === '我是一个愿意慢慢来的人')!;
  legacyHeading.closest('.bg-white')!.querySelector<HTMLButtonElement>('button[title="编辑"]')!.click();
  await delay();
  await setValue('[aria-label="自我认知分组"]', groupId);
  await click('保存');
  check(storedSelfBeliefs().find((item: any) => item.id === 'legacy')?.groupId === groupId, 'Moving a legacy self-belief persists');
  passed.push('Moving existing self-beliefs between groups');

  await setValue('[aria-label="筛选自我认知分组"]', groupId);
  await click('删除自我认知分组');
  await click('删除');
  check(storedGroups().length === 0, 'Deleting a group removes only the group');
  check(storedSelfBeliefs().length === 2 && !storedSelfBeliefs().some((item: any) => item.groupId), 'Deleted group members become ungrouped');
  passed.push('Group deletion preserves self-beliefs');
  window.__selfBeliefResult = { passed };
}

void run().catch((error) => {
  window.__selfBeliefResult = { passed, error: error instanceof Error ? error.stack : String(error) };
});
