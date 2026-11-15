/**
 * @file test-settings-assistant-renderer.mjs
 * @updated 2026-11-15: Loads raw Markdown prompts used by current chat dependencies.
 * @updated 2026-11-09: Accepts an isolated production CSS directory for complete-system preview verification.
 * @updated 2026-11-09: Captures confirmed scene plans and verifies native payload compatibility offline.
 * @updated 2026-11-09: Verifies confirmed activity setup and conditional IndexedDB transactions.
 * @input Real settings-assistant UI harness, production CSS and verified Chinese font
 * @output Offline interaction checks and screenshots in an isolated temporary profile
 * @pos Test Runner
 * @updated 2026-11-08: Adds desktop/mobile smoke verification without real accounts or model requests.
 */
import { build } from 'esbuild';
import { access, copyFile, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-settings-assistant-'));
const mocks = path.resolve('src/components/__tests__/settingsAssistantRendererMocks.ts');
await access('C:/Windows/Fonts/msyh.ttc');
await build({
  entryPoints: ['src/components/__tests__/settingsAssistantRendererHarness.tsx'],
  bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js'),
  loader: { '.md': 'text' },
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{"DEV":false,"VITE_APP_VERSION":"test"}' },
  plugins: [{ name: 'offline-settings-model', setup(builder) {
    builder.onResolve({ filter: /(^|\/)aiService$/ }, () => ({ path: mocks }));
    builder.onResolve({ filter: /(^|\/)SettingsContext$/ }, () => ({ path: mocks }));
  } }]
});
const assetsDirectory = process.env.SETTINGS_ASSISTANT_ASSETS_DIR || 'dist/assets';
const productionHtml = await readFile(path.join(assetsDirectory, '..', 'index.html'), 'utf8');
const css = productionHtml.match(/href=["'][^"']*\/(index-[^"'/]+\.css)["']/)?.[1];
if (!css) throw new Error('Run npm run build first');
await copyFile(path.join(assetsDirectory, css), path.join(directory, 'test.css'));
await copyFile('C:/Windows/Fonts/msyh.ttc', path.join(directory, 'chinese.ttc'));
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><link rel="stylesheet" href="test.css"><style>@font-face{font-family:VerifiedChinese;src:url(chinese.ttc)}body,.font-serif{font-family:VerifiedChinese,"Microsoft YaHei",serif}body{margin:0;background:#faf9f6}</style><body><div id="root"></div><script src="test.js"></script></body></html>', 'utf8');
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
setTimeout(() => { console.error('Settings assistant renderer timeout'); app.exit(1); }, 45000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1000, height: 850, webPreferences: { contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  await win.loadFile(path.join(__dirname, 'index.html'));
  for (let i = 0; i < 650; i++) {
    const capture = await win.webContents.executeJavaScript('window.__settingsAssistantCapture');
    if (capture) {
      win.setSize(capture.endsWith('-mobile') ? 390 : 1000, capture.endsWith('-mobile') ? 844 : 850);
      await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
      await win.webContents.executeJavaScript('(() => { const messages = document.querySelector("[data-messages]"); if (messages) messages.scrollTop = messages.scrollHeight; })()');
      win.webContents.invalidate();
      await new Promise(resolve => setTimeout(resolve, 100));
      await win.webContents.executeJavaScript('(() => { const messages = document.querySelector("[data-messages]"); if (messages) messages.scrollTop = messages.scrollHeight; })()');
      const imagePath = path.join(__dirname, capture + '.png');
      await fs.writeFile(imagePath, (await win.webContents.capturePage()).toPNG());
      console.log('SETTINGS_ASSISTANT_SCREENSHOT=' + imagePath);
      await win.webContents.executeJavaScript('window.__settingsAssistantCapture = null');
    }
    const result = await win.webContents.executeJavaScript('window.__settingsAssistantResult');
    if (result) { console.log(JSON.stringify(result, null, 2)); app.exit(result.error ? 1 : 0); return; }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('Renderer did not complete');
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
child.on('error', (error) => { console.error(error); process.exitCode = 1; });
