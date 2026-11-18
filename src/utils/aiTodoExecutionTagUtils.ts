/**
 * @file aiTodoExecutionTagUtils.ts
 * @input Untrusted assistant task execution-tag lists
 * @output Validated tag selections using the task picker normalization rules
 * @pos Utility (Assistant todo writes)
 * @updated 2026-11-18: Validates tag replacement and explicit clearing without silently discarding malformed entries.
 */
import type { TodoExecutionTag } from '../types';
import { normalizeTodoExecutionTags } from './todoExecutionTags';

export const normalizeAITodoExecutionTags = (value: unknown): TodoExecutionTag[] => {
  if (value === null) return [];
  if (!Array.isArray(value)) throw new Error('执行标签必须是标签数组');
  for (const candidate of value) {
    if (!normalizeTodoExecutionTags([candidate]).length) {
      throw new Error('执行标签需要有效的 id 和名称');
    }
  }
  return normalizeTodoExecutionTags(value);
};
