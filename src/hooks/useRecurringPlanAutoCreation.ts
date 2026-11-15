/**
 * @file useRecurringPlanAutoCreation.ts
 * @input DataContext todos/logs and the current local day
 * @output Reconciled recurring automatic timeline plans
 * @pos Hook (Todo planning automation)
 * @updated 2026-11-15: Reconciles plans after task, log and local-day changes, including same-day reloads.
 * @updated 2026-07-30: Added the first recurring auto-Plan creation hook for timeline Plan replenishment.
 */
import { useEffect, useMemo, useState } from 'react';
import { useData } from '../contexts/DataContext';
import { formatDateKey } from '../utils/todoScheduleUtils';
import {
  reconcileRecurringPlanLogs,
  buildRecurringPlanTodoSignature
} from '../utils/todoRecurringPlanUtils';

export const useRecurringPlanAutoCreation = () => {
  const { isReady, todos, logs, setLogs } = useData();
  const [dateKey, setDateKey] = useState(() => formatDateKey(new Date()));
  const configSignature = useMemo(() => buildRecurringPlanTodoSignature(todos), [todos]);

  useEffect(() => {
    const checkDate = () => setDateKey(formatDateKey(new Date()));
    const timer = window.setInterval(checkDate, 60_000);
    window.addEventListener('focus', checkDate);
    document.addEventListener('visibilitychange', checkDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', checkDate);
      document.removeEventListener('visibilitychange', checkDate);
    };
  }, []);

  useEffect(() => {
    if (!isReady) return;
    setLogs((previous) => reconcileRecurringPlanLogs(todos, previous));
  }, [configSignature, dateKey, isReady, logs, setLogs]);
};
