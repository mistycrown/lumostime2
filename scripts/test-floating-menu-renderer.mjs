/**
 * @file test-floating-menu-renderer.mjs
 * @input Production CSS, real preference renderer harness and verified Microsoft YaHei font
 * @output Interaction results and default/themed screenshots in node_modules/.cache/floating-menu
 * @pos Test runner (Isolated hidden Electron)
 * @updated 2026-11-04: Verifies menu editing and icon snapshots using disposable local-only profiles.
 */
import { build } from 'esbuild';
import { access, copyFile, mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-floating-menu-'));
const output = path.resolve('node_modules/.cache/floating-menu');
await mkdir(output, { recursive: true });
await access('C:/Windows/Fonts/msyh.ttc');
await copyFile('C:/Windows/Fonts/msyh.ttc', path.join(directory, 'chinese.ttc'));
await build({
  entryPoints: ['src/components/__tests__/floatingMenuHarness.tsx'],
  bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{"DEV":false,"BASE_URL":"/"}' }
});
const stylesheet = (await readdir('dist/assets')).find(name => name.startsWith('index-') && name.endsWith('.css'));
if (!stylesheet) throw new Error('Run npm run build first');
await copyFile(path.join('dist/assets', stylesheet), path.join(directory, 'app.css'));
await mkdir(path.join(directory, 'uiicon/cat'), { recursive: true });
for (const number of ['04', '05', '06', '17', '47', '63', '73', '79']) {
  await copyFile(`public/uiicon/cat/${number}.webp`, path.join(directory, `uiicon/cat/${number}.webp`));
}
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"><style>@font-face{font-family:VerifiedChinese;src:url(chinese.ttc)}body{background:#fdfbf7;--app-safe-area-top:0px}body,button,input,main,span,p,h3,h4{font-family:VerifiedChinese!important}</style><body><div id="root"></div><script src="test.js"></script></body></html>', 'utf8');
const server = createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const filename = path.resolve(directory, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!filename.startsWith(directory + path.sep)) { response.writeHead(403).end(); return; }
  try {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttc': 'font/collection', '.webp': 'image/webp' };
    response.setHeader('Content-Type', types[path.extname(filename)] || 'application/octet-stream');
    response.end(await readFile(filename));
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const results = [];
  for (const [name, width, height] of [['mobile', 390, 844], ['narrow', 320, 760]]) {
    const win = new BrowserWindow({ show: false, width, height, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } });
    await win.loadURL(${JSON.stringify(url)});
    for (let attempt = 0; attempt < 80; attempt++) {
      if (await win.webContents.executeJavaScript('Boolean(window.__floatingMenuHarness)')) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    results.push({ viewport: name, checks: await win.webContents.executeJavaScript('window.__floatingMenuHarness.run()') });
    for (const theme of ['default', 'cat']) {
      await win.webContents.executeJavaScript('window.__floatingMenuHarness.prepare(' + JSON.stringify(theme) + ')');
      await new Promise(resolve => setTimeout(resolve, 150));
      await fs.writeFile(path.join(${JSON.stringify(output)}, name + '-' + theme + '.png'), (await win.webContents.capturePage()).toPNG());
    }
    win.destroy();
  }
  await fs.writeFile(path.join(${JSON.stringify(output)}, 'result.json'), JSON.stringify({ results }, null, 2));
  console.log(JSON.stringify({ results, screenshots: ${JSON.stringify(output)} }, null, 2));
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { server.close(); process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); server.close(); process.exitCode = 1; });
