/**
 * @file test-todo-parent-unlink.mjs
 * @input Real promotion renderer harness, production CSS and verified Chinese font
 * @output Desktop/mobile interaction results and screenshots in node_modules/.cache/todo-parent-unlink
 * @pos Test Runner
 * @updated 2026-11-04: Runs both promotion entry points in disposable hidden Electron profiles.
 */
import { build } from 'esbuild';
import { copyFile, mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-parent-unlink-'));
const output = path.resolve('node_modules/.cache/todo-parent-unlink');
await mkdir(output, { recursive: true });
const stubs = {
  IconRenderer: 'export const IconRenderer = () => null;',
  ToastContext: 'export const useToast = () => ({ addToast: () => {} });',
  SettingsContext: 'export const useOptionalSettings = () => null;',
  imageService: 'export const imageService = {};',
  ...Object.fromEntries(['DataCollectionSelector', 'DetailTimelineCard', 'TagAssociation', 'ScopeAssociation',
    'TimelineImage', 'TodoExecutionTagPicker'].map((name) => [name, `export const ${name} = () => null;`]))
};
await build({
  entryPoints: ['src/components/__tests__/todoParentUnlinkHarness.tsx'], bundle: true, platform: 'browser', format: 'iife',
  outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{"DEV":false}' },
  plugins: [{ name: 'isolated-providers', setup(builder) {
    builder.onResolve({ filter: /\/(IconRenderer|ToastContext|SettingsContext|imageService|DataCollectionSelector|DetailTimelineCard|TagAssociation|ScopeAssociation|TimelineImage|TodoExecutionTagPicker)$/ },
      ({ path: modulePath }) => ({ path: modulePath.split('/').pop(), namespace: 'test' }));
    builder.onLoad({ filter: /.*/, namespace: 'test' }, ({ path: name }) => ({ contents: stubs[name], loader: 'js' }));
  } }]
});
const stylesheet = (await readdir('dist/assets')).find((name) => name.startsWith('index-') && name.endsWith('.css'));
if (!stylesheet) throw new Error('Run npm run build before renderer verification');
await copyFile(path.join('dist/assets', stylesheet), path.join(directory, 'app.css'));
await copyFile('C:/Windows/Fonts/msyh.ttc', path.join(directory, 'chinese.ttc'));
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"><style>@font-face{font-family:VerifiedChinese;src:url(chinese.ttc)}body{font-family:VerifiedChinese;--font-family:VerifiedChinese;--app-safe-area-top:0px}</style><body><div id="root"></div><script src="test.js"></script></body></html>', 'utf8');
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const passed = [];
  for (const [name, width, height] of [['desktop', 1000, 760], ['mobile', 390, 844], ['narrow', 320, 640]]) {
    const win = new BrowserWindow({ show: false, width, height, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } });
    await win.loadFile(path.join(__dirname, 'index.html'));
    for (let i = 0; i < 100; i++) {
      if (await win.webContents.executeJavaScript('Boolean(window.__todoUnlinkHarness)')) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    passed.push({ viewport: name, checks: await win.webContents.executeJavaScript('window.__todoUnlinkHarness.run()') });
    for (const detail of [false, true]) {
      await win.webContents.executeJavaScript('window.__todoUnlinkHarness.prepare(' + detail + ')');
      await new Promise(resolve => setTimeout(resolve, 350));
      await fs.writeFile(path.join(${JSON.stringify(output)}, name + (detail ? '-detail' : '-quick') + '.png'), (await win.webContents.capturePage()).toPNG());
    }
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
