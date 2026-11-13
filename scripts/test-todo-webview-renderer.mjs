/**
 * @file test-todo-webview-renderer.mjs
 * @input Real todo renderer harness, production CSS and verified Chinese font
 * @output Mobile/desktop compatibility checks and screenshots in node_modules/.cache/todo-webview
 * @pos Test runner
 * @updated 2026-11-13: Checks reduced-effects compositing without claiming to emulate a device GPU or WebView version.
 */
import { build } from 'esbuild';
import { copyFile, mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-todo-webview-'));
const output = path.resolve('node_modules/.cache/todo-webview');
await mkdir(output, { recursive: true });
const stubs = {
  PrivacyContext: 'export const usePrivacy = () => ({ hideSensitiveContent: false });',
  ToastContext: 'export const useToast = () => ({ addToast() {} });',
  SettingsContext: 'export const useSettings = () => ({ desktopNavigationVisibility: { secondary: {} } }); export const useOptionalSettings = () => null;',
  AIChatWindowContext: 'export const useAIChatWindow = () => ({ openAIChat() {}, unreadCount: 0 });',
  useBackgroundDisplay: 'export const useBackgroundDisplay = () => ({ backgroundUrl: "data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'60\' height=\'60\'%3E%3Ccircle cx=\'30\' cy=\'30\' r=\'20\' fill=\'%23e7cad4\'/%3E%3C/svg%3E", hasBackground: true, panelOverlayOpacity: 0.5, useReducedEffects: window.__reducedEffects });',
  useCardBackground: 'export const useCardBackground = () => ({ active: false, style: {} });',
  ...Object.fromEntries(['FloatingButton', 'UIIcon', 'UnreadCountBadge'].map((name) => [name, `export const ${name} = () => null;`]))
};
await build({
  entryPoints: ['src/components/__tests__/todoWebViewRendererHarness.tsx'], bundle: true, platform: 'browser', format: 'iife',
  outfile: path.join(directory, 'test.js'), loader: { '.md': 'text' },
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{"DEV":false}' },
  plugins: [{ name: 'isolated-host', setup(builder) {
    builder.onResolve({ filter: /\/(PrivacyContext|ToastContext|SettingsContext|AIChatWindowContext|useBackgroundDisplay|useCardBackground|FloatingButton|UIIcon|UnreadCountBadge)$/ },
      ({ path: modulePath }) => ({ path: modulePath.split('/').pop(), namespace: 'test' }));
    builder.onLoad({ filter: /.*/, namespace: 'test' }, ({ path: name }) => ({ contents: stubs[name], loader: 'js' }));
  } }]
});
const stylesheet = (await readdir('dist/assets')).find((name) => /^index-.*\.css$/.test(name));
if (!stylesheet) throw new Error('Run npm run build before renderer verification');
await copyFile(path.join('dist/assets', stylesheet), path.join(directory, 'app.css'));
await copyFile('C:/Windows/Fonts/msyh.ttc', path.join(directory, 'chinese.ttc'));
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"><style>@font-face{font-family:VerifiedChinese;src:url(chinese.ttc)}body{margin:0;font-family:VerifiedChinese;--font-family:VerifiedChinese;--app-safe-area-top:0px}</style><body><div id="root"></div><script>window.__reducedEffects=new URLSearchParams(location.search).get("reduced")!=="false"</script><script src="test.js"></script></body></html>', 'utf8');
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const passed = [];
  for (const [name, width, height, reduced] of [['honor-size', 360, 828, true], ['mobile', 390, 844, true], ['desktop', 1280, 900, false]]) {
    const win = new BrowserWindow({ show: false, width, height, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } });
    await win.loadFile(path.join(__dirname, 'index.html'), { query: { reduced: String(reduced) } });
    for (let i = 0; i < 100; i++) {
      if (await win.webContents.executeJavaScript('Boolean(window.__todoWebViewHarness)')) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    passed.push({ viewport: name, checks: await win.webContents.executeJavaScript('window.__todoWebViewHarness.run(' + reduced + ')') });
    await fs.writeFile(path.join(${JSON.stringify(output)}, name + '.png'), (await win.webContents.capturePage()).toPNG());
    win.destroy();
  }
  await fs.writeFile(path.join(${JSON.stringify(output)}, 'result.json'), JSON.stringify({ passed }, null, 2));
  console.log(JSON.stringify({ passed, screenshots: ${JSON.stringify(output)} }, null, 2));
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
child.on('error', (error) => { console.error(error); process.exitCode = 1; });
