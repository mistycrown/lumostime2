/**
 * @file preload.ts
 * @updated 2026-11-09: Allows fixed immersive and collapsed caption themes through the restricted bridge.
 * @updated 2026-11-09: Exposes the main caption capability and an allowlisted theme action.
 * @updated 2026-10-30: Exposes the restricted compatible-S3 native request bridge.
 * @updated 2026-10-16: Supports dated recurring completion without ending the task series.
 * @input Window Object
 * @output IPC Bridge
 * @pos Electron Preload
 * @description Exposes safe IPC methods to the renderer process via `contextBridge`, enabling communication between the web app and the main process.
 * @updated 2026-10-13: Exposes native widget restoration and startup preference subscriptions.
 * @updated 2026-10-02: Exposes action-only Feishu service requests without renderer access to session cookies.
 * @updated 2026-05-17: 扩展了桌面小组件的 IPC 桥接，暴露了 openTimer() 和 closeTimer() 以支持桌面计时器小组件（timer widget）的启用与停用。
 * @updated 2026-05-17: 扩展了桌面小组件的 IPC 桥接，暴露了 openQuick() 和 closeQuick() 方法以支持小事清单小组件的打开与关闭。并在 DesktopWidgetMainAction 中新增了 add_quick_todo 动作支持。
 * @updated 2026-05-18: Added desktop AI widget bridge methods plus edge-hide state subscriptions so the Electron quick-chat window can dock into a compact handle without touching raw IPC in React.
 * @updated 2026-05-17: Added quick-editor IPC bridge methods so widget clicks can open and close a transparent external todo editor window.
 * @updated 2026-05-17: Added a dedicated desktop today-widget and monthly-widget bridge so Electron windows can open, close, and forward lightweight todo actions without reaching for raw IPC in every component.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import { ipcRenderer, contextBridge } from 'electron'
import type { DesktopS3Request } from '../src/utils/compatibleS3Transport';
import { MAIN_TITLE_BAR_ARGUMENT, MAIN_TITLE_BAR_THEME_CHANNEL } from './mainWindowTitleBar';

const hasMainTitleBar = process.platform === 'win32' && process.argv.includes(MAIN_TITLE_BAR_ARGUMENT);
contextBridge.exposeInMainWorld('desktopTitleBar', {
  enabled: hasMainTitleBar,
  setTheme: (theme: 'light' | 'dark' | 'immersive' | 'immersive-hidden') => {
    if (hasMainTitleBar && (theme === 'light' || theme === 'dark' || theme === 'immersive' || theme === 'immersive-hidden')) ipcRenderer.send(MAIN_TITLE_BAR_THEME_CHANNEL, theme);
  }
});

contextBridge.exposeInMainWorld('compatibleS3Connection', {
    request: (request: DesktopS3Request) => ipcRenderer.invoke('compatible-s3:request', request)
});

contextBridge.exposeInMainWorld('feishuConnection', {
    request: (action: string, body?: unknown) => ipcRenderer.invoke('feishu:request', action, body)
});

type DesktopWidgetMainAction =
    | { type: 'open_todo'; todoId: string }
    | { type: 'toggle_todo'; todoId: string; occurrenceDateKey?: string }
    | { type: 'start_focus'; todoId: string }
    | { type: 'add_quick_todo'; title: string }
    | { type: 'stop_active_session_and_save'; sessionId: string }

type DesktopTodoQuickEditorPayload = {
    todoId: string
    occurrenceDateKey?: string
    theme: 'light' | 'dark'
    x: number
    y: number
}

const DESKTOP_WIDGET_MAIN_ACTION_CHANNEL = 'desktop-widget:main-action'
const DESKTOP_TODO_QUICK_EDITOR_STATE_CHANNEL = 'desktop-widget:todo-quick-editor-state'
const DESKTOP_AI_WIDGET_STATE_CHANNEL = 'desktop-widget:ai-window-state'

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('ipcRenderer', {
    on(...args: Parameters<typeof ipcRenderer.on>) {
        const [channel, listener] = args
        return ipcRenderer.on(channel, (event, ...args) => listener(event, ...args))
    },
    off(...args: Parameters<typeof ipcRenderer.off>) {
        const [channel, ...omit] = args
        return ipcRenderer.off(channel, ...omit)
    },
    send(...args: Parameters<typeof ipcRenderer.send>) {
        const [channel, ...omit] = args
        return ipcRenderer.send(channel, ...omit)
    },
    invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
        const [channel, ...omit] = args
        return ipcRenderer.invoke(channel, ...omit)
    },

    // You can expose other weird stuff here
})

contextBridge.exposeInMainWorld('desktopWidget', {
    restore(legacyTypes: string[]) {
        return ipcRenderer.invoke('desktop-widget:restore', legacyTypes)
    },
    onStartupTypesChanged(listener: (types: string[]) => void) {
        const wrappedListener = (_event: Electron.IpcRendererEvent, types: string[]) => listener(types)
        ipcRenderer.on('desktop-widget:startup-types-changed', wrappedListener)
        return () => ipcRenderer.off('desktop-widget:startup-types-changed', wrappedListener)
    },
    open() {
        ipcRenderer.send('desktop-widget:open')
    },
    close() {
        ipcRenderer.send('desktop-widget:close')
    },
    openMonth() {
        ipcRenderer.send('desktop-widget:open-month')
    },
    closeMonth() {
        ipcRenderer.send('desktop-widget:close-month')
    },
    openQuick() {
        ipcRenderer.send('desktop-widget:open-quick')
    },
    closeQuick() {
        ipcRenderer.send('desktop-widget:close-quick')
    },
    openTimer() {
        ipcRenderer.send('desktop-widget:open-timer')
    },
    closeTimer() {
        ipcRenderer.send('desktop-widget:close-timer')
    },
    openAI() {
        ipcRenderer.send('desktop-widget:open-ai')
    },
    closeAI() {
        ipcRenderer.send('desktop-widget:close-ai')
    },
    hideAIToEdge() {
        ipcRenderer.send('desktop-widget:hide-ai-to-edge')
    },
    restoreAIFromEdge() {
        ipcRenderer.send('desktop-widget:restore-ai-from-edge')
    },
    setAIPointerInside(inside: boolean) {
        ipcRenderer.send('desktop-widget:set-ai-pointer-inside', inside)
    },
    setAIResizing(resizing: boolean) {
        ipcRenderer.send('desktop-widget:set-ai-resizing', resizing)
    },
    openTodoQuickEditor(payload: DesktopTodoQuickEditorPayload) {
        ipcRenderer.send('desktop-widget:open-todo-quick-editor', payload)
    },
    closeTodoQuickEditor() {
        ipcRenderer.send('desktop-widget:close-todo-quick-editor')
    },
    openMainApp() {
        ipcRenderer.send('desktop-widget:open-main')
    },
    requestMainAction(action: DesktopWidgetMainAction) {
        ipcRenderer.send('desktop-widget:request-main-action', action)
    },
    notifyMainReady() {
        ipcRenderer.send('desktop-widget:main-ready')
    },
    onMainAction(listener: (action: DesktopWidgetMainAction) => void) {
        const wrappedListener = (_event: Electron.IpcRendererEvent, action: DesktopWidgetMainAction) => {
            listener(action)
        }

        ipcRenderer.on(DESKTOP_WIDGET_MAIN_ACTION_CHANNEL, wrappedListener)

        return () => {
            ipcRenderer.off(DESKTOP_WIDGET_MAIN_ACTION_CHANNEL, wrappedListener)
        }
    },
    setOpacity(opacity: number) {
        ipcRenderer.send('desktop-widget:set-opacity', opacity)
    },
    setTheme(theme: 'light' | 'dark') {
        ipcRenderer.send('desktop-widget:set-theme', theme)
    },
    getBounds() {
        return ipcRenderer.invoke('desktop-widget:get-bounds')
    },
    setBounds(bounds: { x: number; y: number; width: number; height: number }) {
        ipcRenderer.send('desktop-widget:set-bounds', bounds)
    },
    getTodoQuickEditorState() {
        return ipcRenderer.invoke('desktop-widget:get-todo-quick-editor-state')
    },
    getAIWindowState() {
        return ipcRenderer.invoke('desktop-widget:get-ai-window-state')
    },
    onTodoQuickEditorState(listener: (payload: DesktopTodoQuickEditorPayload) => void) {
        const wrappedListener = (_event: Electron.IpcRendererEvent, payload: DesktopTodoQuickEditorPayload) => {
            listener(payload)
        }

        ipcRenderer.on(DESKTOP_TODO_QUICK_EDITOR_STATE_CHANNEL, wrappedListener)

        return () => {
            ipcRenderer.off(DESKTOP_TODO_QUICK_EDITOR_STATE_CHANNEL, wrappedListener)
        }
    },
    onAIWindowState(listener: (payload: { isHiddenToEdge: boolean; hiddenEdge: 'left' | 'right' | null }) => void) {
        const wrappedListener = (
            _event: Electron.IpcRendererEvent,
            payload: { isHiddenToEdge: boolean; hiddenEdge: 'left' | 'right' | null }
        ) => {
            listener(payload)
        }

        ipcRenderer.on(DESKTOP_AI_WIDGET_STATE_CHANNEL, wrappedListener)

        return () => {
            ipcRenderer.off(DESKTOP_AI_WIDGET_STATE_CHANNEL, wrappedListener)
        }
    }
})
