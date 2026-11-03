/**
 * @file test-todo-subtasks.mjs
 * @input Real React quick-subtask harness, production CSS, Electron and verified Chinese font
 * @output Desktop/mobile checks and screenshots in node_modules/.cache/todo-subtasks-smoke
 * @pos Test Runner
 * @updated 2026-11-03: Runs continuous child-entry and keyboard-layout checks in disposable profiles.
 */
import { build } from 'esbuild';
import { copyFile, mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-quick-subtasks-'));
const output = path.resolve('node_modules/.cache/todo-subtasks-smoke');
await mkdir(output, { recursive: true });
await build({
  entryPoints: ['src/components/__tests__/todoSubtaskQuickHarness.tsx'], bundle: true, platform: 'browser', format: 'iife',
  outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{"DEV":false,"VITE_APP_VERSION":"test"}' },
  plugins: [{ name: 'isolated-icon', setup(builder) {
    builder.onResolve({ filter: /\/IconRenderer$/ }, () => ({ path: 'icon', namespace: 'test' }));
    builder.onLoad({ filter: /^icon$/, namespace: 'test' }, () => ({ contents: 'export const IconRenderer = () => null;', loader: 'js' }));
  } }]
});
const stylesheet = (await readdir('dist/assets')).find((name) => name.startsWith('index-') && name.endsWith('.css'));
if (!stylesheet) throw new Error('Run npm run build before renderer verification');
await copyFile(path.join('dist/assets', stylesheet), path.join(directory, 'app.css'));
await copyFile('C:/Windows/Fonts/msyh.ttc', path.join(directory, 'chinese.ttc'));
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"><style>@font-face{font-family:VerifiedChinese;src:url(chinese.ttc)}body{font-family:VerifiedChinese,"Microsoft YaHei",sans-serif;--font-family:VerifiedChinese;--app-safe-area-top:0px}</style><body><div id="root"></div><script src="test.js"></script></body></html>', 'utf8');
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
      if (await win.webContents.executeJavaScript('Boolean(window.__todoSubtaskHarness)')) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const results = await win.webContents.executeJavaScript('window.__todoSubtaskHarness.run()');
    passed.push({ viewport: name, checks: results });
    await win.webContents.executeJavaScript('window.__todoSubtaskHarness.prepare()');
    await new Promise(resolve => setTimeout(resolve, 300));
    await fs.writeFile(path.join(${JSON.stringify(output)}, name + '.png'), (await win.webContents.capturePage()).toPNG());
    if (name === 'mobile') {
      await win.webContents.executeJavaScript('window.__todoSubtaskHarness.prepare(true)');
      await new Promise(resolve => setTimeout(resolve, 300));
      await fs.writeFile(path.join(${JSON.stringify(output)}, 'mobile-keyboard.png'), (await win.webContents.capturePage()).toPNG());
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
