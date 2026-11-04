/**
 * @file FocusNotificationPlugin.ts
 * @updated 2026-11-04: Adds menu slot and themed-icon snapshot synchronization.
 * @updated 2026-11-03: Exposes the device-local floating quick menu opt-in independently of overlay visibility.
 * @input N/A
 * @output Native Methods
 * @pos Plugin
 * @description Defines the interface for the FocusNotification capacitor plugin, managing the persistent notification bar and floating window overlay on Android.
 * @updated 2026-05-09: Added pending floating-stop recovery hooks and session-id sync so Android background stops can reconcile after resume without duplicate logs.
 * @updated 2026-05-09: Added active focus-session syncing so Android can surface timer labels in the shared persistent notification title.
 * @updated 2026-08-12: Added native side-bubble visibility control so app-awareness overlays can keep their shared service without restoring the regular floating ball.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import { registerPlugin } from '@capacitor/core';

export interface FocusNotificationActiveSession {
    id: string;
    label: string;
    startTime: number;
}

/**
 * 专注通知插件接口
 */
export interface FocusNotificationPlugin {
    /**
     * 检查是否有悬浮窗权限
     */
    checkFloatingPermission(): Promise<{ granted: boolean }>;

    checkNotificationPermission(): Promise<{ granted: boolean }>;

    /**
     * 请求悬浮窗权限
     */
    requestFloatingPermission(): Promise<void>;

    requestNotificationPermission(): Promise<{ granted: boolean }>;

    /**
     * 启动悬浮窗服务
     */
    startFloatingWindow(options?: { icon?: string, isFocusing?: boolean, startTime?: string, sessionId?: string }): Promise<void>;

    /**
     * 更新悬浮窗内容
     */
    updateFloatingWindow(options: { icon?: string, isFocusing: boolean, startTime?: string, sessionId?: string }): Promise<void>;

    /**
     * 停止悬浮窗服务
     */
    stopFloatingWindow(): Promise<void>;

    setSideBubbleEnabled(options: { enabled: boolean }): Promise<void>;

    setFloatingQuickMenuEnabled(options: { enabled: boolean }): Promise<void>;

    setFloatingQuickMenuConfig(options: { buttons: Array<{ action: string; icon: string; iconData: string | null }> }): Promise<void>;

    syncActiveSessions(options: { sessions: FocusNotificationActiveSession[] }): Promise<void>;

    consumePendingStopRequest(): Promise<{ hasPending: boolean, sessionId?: string | null, stoppedAt?: number | null }>;

    /**
     * Add a listener for a plugin event
     */
    addListener(eventName: string, listenerFunc: (data: any) => void): Promise<import('@capacitor/core').PluginListenerHandle> & import('@capacitor/core').PluginListenerHandle;

    /**
     * Remove all listeners for this plugin
     */
    removeAllListeners(): Promise<void>;
}

const FocusNotification = registerPlugin<FocusNotificationPlugin>('FocusNotification', {
    web: () => import('./web').then(m => new m.FocusNotificationWeb()),
});

export default FocusNotification;
