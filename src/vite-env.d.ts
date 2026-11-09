/// <reference types="vite/client" />
/** @updated 2026-11-09: Includes fixed black and collapsed immersive caption themes. */
/** @updated 2026-11-09: Adds the restricted main-window caption theme capability. */
/** @updated 2026-10-16: Adds occurrence dates to desktop todo action contracts. */
/** @updated 2026-10-30: Adds typed compatible-S3 desktop transport. */

declare module '*?raw' {
  const content: string;
  export default content;
}

type DesktopWidgetBridgeAction =
  | { type: 'open_todo'; todoId: string }
  | { type: 'toggle_todo'; todoId: string; occurrenceDateKey?: string }
  | { type: 'start_focus'; todoId: string }
  | { type: 'add_quick_todo'; title: string }
  | { type: 'stop_active_session_and_save'; sessionId: string };

type DesktopTodoQuickEditorBridgePayload = {
  todoId: string;
  occurrenceDateKey?: string;
  theme: 'light' | 'dark';
  x: number;
  y: number;
};

type DesktopAIWidgetBridgeState = {
  isHiddenToEdge: boolean;
  hiddenEdge: 'left' | 'right' | null;
};

interface Window {
  desktopTitleBar?: {
    enabled: boolean;
    setTheme: (theme: 'light' | 'dark' | 'immersive' | 'immersive-hidden') => void;
  };
  compatibleS3Connection?: import('./utils/compatibleS3Transport').DesktopS3Bridge;
  feishuConnection?: {
    request: (action: 'status' | 'connect' | 'calendar' | 'test' | 'import' | 'disconnect', body?: unknown) => Promise<{ status: number; data: any }>;
  };
  ipcRenderer?: {
    on: (...args: any[]) => any;
    off: (...args: any[]) => any;
    send: (...args: any[]) => any;
    invoke: (...args: any[]) => Promise<any>;
  };
  desktopWidget?: {
    restore: (legacyTypes: import('./services/desktopWidgetService').DesktopWidgetStartupType[]) => Promise<import('./services/desktopWidgetService').DesktopWidgetStartupType[]>;
    onStartupTypesChanged: (
      listener: (types: import('./services/desktopWidgetService').DesktopWidgetStartupType[]) => void
    ) => (() => void);
    open: () => void;
    close: () => void;
    openMonth: () => void;
    closeMonth: () => void;
    openQuick?: () => void;
    closeQuick?: () => void;
    openTimer?: () => void;
    closeTimer?: () => void;
    openAI?: () => void;
    closeAI?: () => void;
    hideAIToEdge?: () => void;
    restoreAIFromEdge?: () => void;
    setAIPointerInside?: (inside: boolean) => void;
    setAIResizing?: (resizing: boolean) => void;
    openTodoQuickEditor?: (payload: DesktopTodoQuickEditorBridgePayload) => void;
    closeTodoQuickEditor?: () => void;
    openMainApp: () => void;
    requestMainAction: (action: DesktopWidgetBridgeAction) => void;
    notifyMainReady: () => void;
    onMainAction: (
      listener: (action: DesktopWidgetBridgeAction) => void
    ) => (() => void);
    setOpacity?: (opacity: number) => void;
    setTheme?: (theme: 'light' | 'dark') => void;
    getBounds?: () => Promise<{ x: number; y: number; width: number; height: number } | null>;
    setBounds?: (bounds: { x: number; y: number; width: number; height: number }) => void;
    getTodoQuickEditorState?: () => Promise<DesktopTodoQuickEditorBridgePayload | null>;
    getAIWindowState?: () => Promise<DesktopAIWidgetBridgeState | null>;
    onTodoQuickEditorState?: (
      listener: (payload: DesktopTodoQuickEditorBridgePayload) => void
    ) => (() => void);
    onAIWindowState?: (
      listener: (payload: DesktopAIWidgetBridgeState) => void
    ) => (() => void);
  };
}
