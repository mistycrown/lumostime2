/**
 * @file assistantReminderQueueService.test.ts
 * @updated 2026-11-04: Covers quota failures and durable queue writes surviving failed memory mirrors.
 * @input Reminder queue operations against mocked local storage
 * @output Regression coverage for due-reminder retry gating and queue deletion behavior
 * @pos Service Tests (Assistant Reminders)
 * @description Verifies that failed reminder dispatches stay pending for at least one minute before retry and that successful dispatch completion still removes the reminder from the queue.
 *
 * @updated 2026-05-21: Added semantic duplicate coverage so scheduled-task reminders win over equivalent unlinked reminders and recurring-task linkage survives queue collapse.
 * @updated 2026-05-17: Added duplicate agent-reminder coverage so identical pending follow-ups collapse to one stored reminder instead of firing multiple times at the same due timestamp.
 * @updated 2026-05-09: Added coverage for the one-minute failed-dispatch retry window and successful reminder removal.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./assistantMemoryService', () => ({
  assistantMemoryService: {
    replaceActiveReminders: vi.fn()
  }
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(() => false)
  }
}));

vi.mock('../plugins/AssistantAgentPlugin', () => ({
  default: {
    syncNativeReminders: vi.fn()
  }
}));

import {
  assistantReminderQueueService,
  ASSISTANT_REMINDER_MAX_DISPATCH_ATTEMPTS
} from './assistantReminderQueueService';
import { assistantMemoryService } from './assistantMemoryService';
import { Capacitor } from '@capacitor/core';
import AssistantAgent from '../plugins/AssistantAgentPlugin';

type LocalStorageMock = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
};

const createLocalStorageMock = (): LocalStorageMock => {
  const store = new Map<string, string>();

  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
};

describe('assistantReminderQueueService', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createLocalStorageMock(),
      configurable: true
    });
    vi.clearAllMocks();
    assistantReminderQueueService.clearQueue();
  });

  const reminder = { id: 'quota-reminder', type: 'self_followup' as const, status: 'pending' as const,
    dueAt: '2099-11-04T12:00:00Z', createdAt: '2099-11-04T11:00:00Z', text: 'check task', source: 'agent' as const };

  it('preserves the saved queue and does not mirror a rejected reminder after a quota failure', () => {
    assistantReminderQueueService.saveReminders([reminder]);
    const previous = localStorage.getItem(assistantReminderQueueService.getStorageKey());
    const memoryCalls = vi.mocked(assistantMemoryService.replaceActiveReminders).mock.calls.length;
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(() => assistantReminderQueueService.saveReminders([{ ...reminder, id: 'unsaved' }])).toThrow('提醒未保存');
    expect(localStorage.getItem(assistantReminderQueueService.getStorageKey())).toBe(previous);
    expect(assistantMemoryService.replaceActiveReminders).toHaveBeenCalledTimes(memoryCalls);
  });

  it('keeps a persisted reminder usable and syncs native state when its memory mirror fails', () => {
    vi.mocked(assistantMemoryService.replaceActiveReminders).mockImplementationOnce(() => { throw new Error('memory full'); });
    vi.mocked(Capacitor.isNativePlatform).mockReturnValueOnce(true);
    vi.mocked(AssistantAgent.syncNativeReminders).mockResolvedValueOnce();
    const saved = assistantReminderQueueService.saveReminders([reminder]);
    expect(assistantReminderQueueService.listReminders()).toEqual(saved);
    expect(AssistantAgent.syncNativeReminders).toHaveBeenCalledWith({ reminders: saved });
  });

  it('does not rewrite an unchanged queue when localStorage has no free space', () => {
    const saved = assistantReminderQueueService.saveReminders([reminder]);
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(assistantReminderQueueService.saveReminders(saved)).toEqual(saved);
    expect(write).not.toHaveBeenCalled();
  });

  it('delays retrying a failed due reminder until at least one minute after the last attempt', () => {
    assistantReminderQueueService.enqueueReminder({
      id: 'reminder-1',
      type: 'self_followup',
      dueAt: '2026-05-09T07:00:00.000Z',
      status: 'pending',
      text: 'check back',
      source: 'agent',
      createdAt: '2026-05-09T06:50:00.000Z',
      dispatchAttemptCount: 1,
      lastDispatchAttemptAt: '2026-05-09T07:00:30.000Z'
    });

    const dueAtThirtySeconds = assistantReminderQueueService.listDueReminders(new Date('2026-05-09T07:01:00.000Z'));
    const dueAtSixtySeconds = assistantReminderQueueService.listDueReminders(new Date('2026-05-09T07:01:30.000Z'));

    expect(dueAtThirtySeconds).toEqual([]);
    expect(dueAtSixtySeconds).toHaveLength(1);
    expect(dueAtSixtySeconds[0].id).toBe('reminder-1');
  });

  it('removes a reminder from the queue when it is marked as dispatched', () => {
    assistantReminderQueueService.enqueueReminder({
      id: 'reminder-2',
      type: 'self_followup',
      dueAt: '2026-05-09T08:00:00.000Z',
      status: 'pending',
      text: 'done follow-up',
      source: 'agent',
      createdAt: '2026-05-09T07:55:00.000Z'
    });

    const removed = assistantReminderQueueService.markDispatched('reminder-2', '2026-05-09T08:00:05.000Z');

    expect(removed).toMatchObject({
      id: 'reminder-2',
      status: 'done',
      lastDispatchedAt: '2026-05-09T08:00:05.000Z'
    });
    expect(assistantReminderQueueService.listReminders()).toEqual([]);
  });

  it('stops due dispatch after the maximum number of attempts and marks the reminder failed', () => {
    assistantReminderQueueService.enqueueReminder({
      id: 'reminder-max-attempts',
      type: 'self_followup',
      dueAt: '2026-05-09T07:00:00.000Z',
      status: 'pending',
      text: 'stop retrying',
      source: 'agent',
      createdAt: '2026-05-09T06:50:00.000Z',
      dispatchAttemptCount: ASSISTANT_REMINDER_MAX_DISPATCH_ATTEMPTS,
      lastDispatchAttemptAt: '2026-05-09T07:00:30.000Z'
    });

    expect(assistantReminderQueueService.listDueReminders(new Date('2026-05-09T08:00:00.000Z'))).toEqual([]);
    expect(assistantReminderQueueService.markDispatchFailed('reminder-max-attempts')).toMatchObject({
      id: 'reminder-max-attempts',
      status: 'failed',
      dispatchAttemptCount: ASSISTANT_REMINDER_MAX_DISPATCH_ATTEMPTS
    });
    expect(assistantReminderQueueService.listReminders()[0].status).toBe('failed');
  });

  it('returns the existing pending reminder when an identical agent reminder is enqueued again', () => {
    const firstReminder = assistantReminderQueueService.enqueueReminder({
      id: 'reminder-3',
      type: 'self_followup',
      dueAt: '2026-05-17T02:00:00.000Z',
      status: 'pending',
      text: 'check literature progress',
      source: 'agent',
      createdAt: '2026-05-17T01:50:00.000Z'
    });

    const duplicateReminder = assistantReminderQueueService.enqueueReminder({
      id: 'reminder-4',
      type: 'self_followup',
      dueAt: '2026-05-17T02:00:00.000Z',
      status: 'pending',
      text: 'check literature progress',
      source: 'agent',
      createdAt: '2026-05-17T01:55:00.000Z'
    });

    expect(duplicateReminder.id).toBe(firstReminder.id);
    expect(assistantReminderQueueService.listReminders()).toHaveLength(1);
    expect(assistantReminderQueueService.listReminders()[0].id).toBe(firstReminder.id);
  });

  it('collapses duplicate pending reminders when saving an existing queue snapshot', () => {
    assistantReminderQueueService.saveReminders([
      {
        id: 'reminder-5',
        type: 'self_followup',
        dueAt: '2026-05-17T02:00:00.000Z',
        status: 'pending',
        text: 'same reminder',
        source: 'agent',
        createdAt: '2026-05-17T01:50:00.000Z'
      },
      {
        id: 'reminder-6',
        type: 'self_followup',
        dueAt: '2026-05-17T02:00:00.000Z',
        status: 'pending',
        text: 'same reminder',
        source: 'agent',
        createdAt: '2026-05-17T01:51:00.000Z'
      }
    ]);

    const reminders = assistantReminderQueueService.listReminders();
    expect(reminders).toHaveLength(1);
    expect(reminders[0].id).toBe('reminder-5');
  });

  it('prefers the scheduled-task-linked reminder when an equivalent unlinked reminder also exists', () => {
    assistantReminderQueueService.saveReminders([
      {
        id: 'reminder-agent',
        type: 'self_followup',
        dueAt: '2026-05-22T01:00:00.000Z',
        status: 'pending',
        text: 'wake up',
        source: 'agent',
        createdAt: '2026-05-22T00:50:00.000Z'
      },
      {
        id: 'reminder-task',
        type: 'self_followup',
        dueAt: '2026-05-22T01:00:00.000Z',
        status: 'pending',
        text: 'wake up',
        scheduledTaskId: 'task-1',
        source: 'system',
        createdAt: '2026-05-22T00:55:00.000Z'
      }
    ]);

    const reminders = assistantReminderQueueService.listReminders();
    expect(reminders).toHaveLength(1);
    expect(reminders[0].id).toBe('reminder-task');
    expect(reminders[0].scheduledTaskId).toBe('task-1');
  });
});
