/**
 * @file test-todo-quick-create.mjs
 * @input Real record/timer creation harness, production CSS and verified Chinese font
 * @output Isolated Electron interaction checks and desktop/mobile screenshots
 * @pos Test Runner
 * @updated 2026-11-04: Covers quick creation and log association using disposable user profiles.
 */
import { build } from 'esbuild';
import { copyFile, mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-quick-create-'));
const output = path.resolve('node_modules/.cache/todo-quick-create');
await mkdir(output, { recursive: true });
const stubs = {
  IconRenderer: 'export const IconRenderer = ({icon}) => <span>{icon}</span>;',
  ToastContext: 'export const useToast = () => ({ addToast: () => {} });',
  SettingsContext: 'export const useOptionalSettings = () => null;',
  NavigationContext: 'export const useNavigation = () => ({setIsShareViewOpen: () => {}, setSharingLog: () => {}});',
  imageService: 'export const imageService = {};',
  NoteAutocompleteTextarea: 'export const NoteAutocompleteTextarea = (props) => <textarea value={props.value || ""} readOnly />;',
  ReactionComponents: 'export const ReactionPicker = () => null; export const ReactionList = () => null;',
  ...Object.fromEntries(['ScopeAssociation', 'FocusScoreSelector', 'MoodScoreSelector', 'ImmersiveTimer',
    'FocusImageAttachments', 'RecommendedNoteTemplates', 'ActivityAttributeFields', 'CommentSection',
    'ImagePreviewModal', 'DataCollectionSelector', 'SplitLogModal', 'NodeNoteSuggestions', 'FeatureHint']
    .map((name) => [name, `export const ${name} = () => null;`]))
};
await build({
  entryPoints: ['src/components/__tests__/todoQuickCreateHarness.tsx'], bundle: true, platform: 'browser', format: 'iife',
  outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{"DEV":false}' },
  plugins: [{ name: 'isolated-providers', setup(builder) {
    builder.onResolve({ filter: /.*/ }, ({ path: modulePath }) => {
      const name = modulePath.split('/').pop();
      if (name in stubs) return { path: name, namespace: 'test' };
    });
    builder.onLoad({ filter: /.*/, namespace: 'test' }, ({ path: name }) => ({
      contents: `import React from 'react';\n${stubs[name]}`, loader: 'jsx', resolveDir: process.cwd()
    }));
  } }]
});
const stylesheet = (await readdir('dist/assets')).find((name) => name.startsWith('index-') && name.endsWith('.css'));
if (!stylesheet) throw new Error('Run npm run build before renderer verification');
await copyFile(path.join('dist/assets', stylesheet), path.join(directory, 'app.css'));
await copyFile('C:/Windows/Fonts/msyh.ttc', path.join(directory, 'chinese.ttc'));
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"><style>@font-face{font-family:VerifiedChinese;src:url(chinese.ttc)}body{font-family:VerifiedChinese;--font-family:VerifiedChinese;--app-safe-area-top:0px;--accent-color:#57534e;--text-deep:#292524}</style><body><div id="root"></div><script src="test.js"></script></body></html>', 'utf8');
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const passed = [];
  for (const [name, width, height] of [['desktop', 1000, 850], ['mobile', 390, 844], ['narrow', 320, 640]]) {
    const win = new BrowserWindow({ show: false, width, height, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } });
    win.webContents.on('console-message', event => { if (event.level === 'error') console.error(event.message); });
    await win.loadFile(path.join(__dirname, 'index.html'));
    for (let i = 0; i < 100; i++) {
      if (await win.webContents.executeJavaScript('Boolean(window.__todoQuickCreateHarness)')) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    passed.push({ viewport: name, checks: await win.webContents.executeJavaScript('window.__todoQuickCreateHarness.run()') });
    for (const mode of ['backfill', 'timer']) for (const open of [false, true]) {
      await win.webContents.executeJavaScript('window.__todoQuickCreateHarness.capture(' + JSON.stringify(mode) + ',' + open + ')');
      await new Promise(resolve => setTimeout(resolve, 500));
      await fs.writeFile(path.join(${JSON.stringify(output)}, name + '-' + mode + (open ? '-dialog' : '-linked') + '.png'), (await win.webContents.capturePage()).toPNG());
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
