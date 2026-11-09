/**
 * @file test-desktop-month-workspace-renderer.mjs
 * @input Responsive calendar harness, production CSS and a verified Chinese font
 * @output Offscreen Chromium checks and desktop/mobile screenshots in a disposable directory
 * @pos Test runner
 * @updated 2026-11-09: Adds isolated calendar interaction and responsive regression verification.
 */
import { build } from 'esbuild';
import { access, copyFile, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-desktop-month-'));
const font = 'C:/Windows/Fonts/msyh.ttc';
await access(font);
await build({
  entryPoints: ['src/components/__tests__/desktopMonthWorkspaceRendererHarness.tsx'],
  bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"' }
});
const productionHtml = await readFile('dist/index.html', 'utf8');
const css = productionHtml.match(/href=["'][^"']*\/(index-[^"'/]+\.css)["']/)?.[1];
if (!css) throw new Error('Run npm run build first');
await copyFile(path.join('dist/assets', css), path.join(directory, 'test.css'));
await copyFile(font, path.join(directory, 'chinese.ttc'));
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="test.css"><style>@font-face{font-family:VerifiedChinese;src:url(chinese.ttc)}body,.font-serif{font-family:VerifiedChinese,"Microsoft YaHei",serif}body{margin:0;background:#faf9f6}</style><body><div id="root"></div><script src="test.js"></script></body></html>', 'utf8');
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
setTimeout(() => { console.error('Desktop month renderer timeout'); app.exit(1); }, 60000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true,
    webPreferences: { contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  await win.loadFile(path.join(__dirname, 'index.html'));
  for (let i = 0; i < 550; i++) {
    const width = await win.webContents.executeJavaScript('window.__desktopMonthWidth');
    if (width) {
      win.setContentSize(width, width < 1200 ? 844 : 900);
      await delay(120);
      await win.webContents.executeJavaScript('window.__desktopMonthWidth = null');
    }
    const capture = await win.webContents.executeJavaScript('window.__desktopMonthCapture');
    if (capture) {
      await delay(120);
      await fs.writeFile(path.join(__dirname, capture + '.png'), (await win.webContents.capturePage()).toPNG());
      await win.webContents.executeJavaScript('window.__desktopMonthCapture = null');
    }
    const result = await win.webContents.executeJavaScript('window.__desktopMonthResult');
    if (result) {
      console.log(JSON.stringify(result, null, 2));
      console.log('SCREENSHOTS=' + __dirname);
      if (result.error) {
        console.log('RENDERER_TEXT=' + await win.webContents.executeJavaScript('document.body.innerText'));
        await fs.writeFile(path.join(__dirname, 'failure.png'), (await win.webContents.capturePage()).toPNG());
      }
      app.exit(result.error ? 1 : 0); return;
    }
    await delay(80);
  }
  throw new Error('Renderer did not finish');
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); process.exitCode = 1; });
