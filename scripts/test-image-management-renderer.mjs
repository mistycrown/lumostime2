/**
 * @file test-image-management-renderer.mjs
 * @input Real image settings harness, production CSS and installed Electron/esbuild
 * @output Isolated smoke results and Chinese-font desktop/mobile screenshots in a temporary directory
 * @updated 2026-11-03: Isolates cloud recovery and captures the invalid-reference preview.
 * @updated 2026-11-03: Checks the full image workflow without accessing user data or cloud services.
 */
import { build } from 'esbuild';
import { access, copyFile, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-image-management-'));
await access('C:/Windows/Fonts/msyh.ttc');
const mocks = path.resolve('src/components/__tests__/imageManagementMocks.tsx');
await build({
  entryPoints: ['src/components/__tests__/imageManagementHarness.tsx'],
  bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{}' },
  plugins: [{ name: 'offline-image-management', setup(builder) {
    builder.onResolve({ filter: /.*/ }, args => {
      if (['@capacitor/core', '@capacitor/filesystem'].includes(args.path)
        || ['syncService', 'webdavService', 'excelExportService', 'JournalPdfExportPanel'].includes(path.basename(args.path))) return { path: mocks };
    });
  } }]
});
const css = (await readdir('dist/assets')).find(file => file.startsWith('index-') && file.endsWith('.css'));
if (!css) throw new Error('Run npm run build first');
await copyFile(path.join('dist/assets', css), path.join(directory, 'test.css'));
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><link rel="stylesheet" href="test.css"><style>@font-face{font-family:VerifiedChinese;src:local("Microsoft YaHei")}body,.font-serif{font-family:VerifiedChinese!important}</style><body><div id="root"></div><script src="test.js"></script></body></html>', 'utf8');
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1100, height: 950, webPreferences: { backgroundThrottling: false, offscreen: true } });
  win.webContents.on('console-message', event => { if (event.level === 'error') console.error('RENDERER', event.message); });
  await win.loadFile(path.join(__dirname, 'index.html'));
  for (let attempt = 0; attempt < 500; attempt++) {
    const capture = await win.webContents.executeJavaScript('window.__imageManagementCapture');
    if (capture) {
      win.setSize(capture.endsWith('mobile') ? 390 : 1100, capture.endsWith('mobile') ? 844 : 950);
      await new Promise(resolve => setTimeout(resolve, 150));
      await win.webContents.executeJavaScript(capture.startsWith('image-unlink')
        ? 'document.querySelector("[data-image-missing-preview]").scrollIntoView({block:"start"})'
        : '[...document.querySelectorAll("h3")].find(h => h.textContent.includes("图片管理")).scrollIntoView({block:"start"})');
      await new Promise(resolve => setTimeout(resolve, 150));
      const screenshot = path.join(__dirname, capture + '.png');
      await fs.writeFile(screenshot, (await win.webContents.capturePage()).toPNG());
      console.log('RENDERER_SCREENSHOT=' + screenshot);
      await win.webContents.executeJavaScript('window.__imageManagementCapture = null');
    }
    const result = await win.webContents.executeJavaScript('window.__imageManagementResult');
    if (result) { console.log(JSON.stringify(result, null, 2)); app.exit(result.error ? 1 : 0); return; }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Image management renderer timeout');
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); process.exitCode = 1; });
