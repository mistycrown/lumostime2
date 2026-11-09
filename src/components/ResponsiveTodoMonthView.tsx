/**
 * @file ResponsiveTodoMonthView.tsx
 * @input The existing month schedule props and current viewport width
 * @output Desktop calendar workspace from 1200px, original rolling calendar below
 * @pos Component (Todo scheduling)
 * @updated 2026-11-09: Selects the desktop calendar without mounting both interactive calendars.
 */
import React from 'react';
import { TodoMonthView, TodoMonthViewProps } from './TodoMonthView';
import { DesktopTodoMonthView } from './DesktopTodoMonthView';
import { useMediaQuery } from '../hooks/useMediaQuery';

export const ResponsiveTodoMonthView: React.FC<TodoMonthViewProps> = props => {
  const isDesktop = useMediaQuery('(min-width: 1200px)');
  return isDesktop ? <DesktopTodoMonthView {...props} /> : <TodoMonthView {...props} />;
};
