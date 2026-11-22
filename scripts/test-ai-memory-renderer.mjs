/** @file test-ai-memory-renderer.mjs @input Isolated real React memory UI and synthetic model @output CRUD smoke and verified Chinese screenshots @updated 2026-11-18: Exercises background coverage updates without memory mutations. @updated 2026-11-22: Provides offline request snapshots for memory debug-viewer smoke checks. */
import { build } from 'esbuild';
import { access, copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const directory = path.resolve('node_modules/.cache/ai-memory-smoke');
await mkdir(directory, { recursive: true });
await access('C:/Windows/Fonts/msyh.ttc');
await build({ entryPoints: ['src/components/__tests__/aiMemoryRendererHarness.tsx'], bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{}' },
  plugins: [{ name: 'synthetic-evidence-and-model', setup(builder) {
    builder.onResolve({ filter: /\?raw$/ }, args => ({ path: path.resolve(args.resolveDir, args.path.replace(/\?raw$/, '')), namespace: 'raw-prompt' }));
    builder.onLoad({ filter: /.*/, namespace: 'raw-prompt' }, async args => ({ contents: await readFile(args.path, 'utf8'), loader: 'text' }));
    builder.onResolve({ filter: /\/aiService$/ }, () => ({ path: 'model', namespace: 'offline' }));
    builder.onResolve({ filter: /\/assistantMemoryEvidenceService$/ }, () => ({ path: 'evidence', namespace: 'offline' }));
    builder.onLoad({ filter: /.*/, namespace: 'offline' }, ({ path: name }) => ({ contents: name === 'model'
      ? `let requests = 0; export const aiService = { requestStructuredJsonWithDebug: async () => ({ debug: { provider:'openai',requestedAt:new Date().toISOString(),completedAt:new Date().toISOString(),request:{url:'https://example.test',method:'POST',headers:{},body:{}},response:{status:200,ok:true,body:{operations:[]}} }, result: { operations: ++requests === 1 ? [] : [{ type:'create', folderId:'events', title:'实验进展整理', keywords:['实验进展'], content:'整理后的进展：论文实验已完成初步验证。', sourceIds:['synthetic'] }] } }) };`
      : `export const evidenceLocalDate = value => value.slice(0,10); export const collectAllMemoryEvidence = async () => [{id:'synthetic',version:'v1',occurredAt:'2026-11-10T00:00:00Z',content:'论文实验完成初步验证'}]; export const assistantMemoryEvidenceService = { getProjectContext: async () => ({todos:[],categories:[]}), collectMemoryEvidence: async processed => ({ items: processed.synthetic ? [] : [{id:'synthetic',version:'v1',occurredAt:'2026-11-10T00:00:00Z',content:'论文实验完成初步验证'}],hasMore:false }), validateEvidenceRefs: async () => true };`, loader: 'js' }));
  } }]
});
const css = (await readdir('dist/assets')).find(file => file.startsWith('index-') && file.endsWith('.css'));
if (!css) throw new Error('Run npm run build first');
await copyFile(path.join('dist/assets', css), path.join(directory, 'test.css'));
await copyFile('C:/Windows/Fonts/msyh.ttc', path.join(directory, 'chinese.ttc'));
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><link rel="stylesheet" href="test.css"><style>@font-face{font-family:VerifiedChinese;src:url(chinese.ttc)}body{font-family:VerifiedChinese,"Microsoft YaHei",serif;margin:0}.memory-settings input,.memory-settings textarea{color:inherit}.memory-settings button:focus-visible{outline:2px solid #a8a29e;outline-offset:3px}</style><body><div id="root"></div><script src="test.js"></script></body></html>', 'utf8');
await writeFile(path.join(directory, 'main.cjs'), `
const {app,BrowserWindow}=require('electron');const fs=require('node:fs/promises');const path=require('node:path');
app.setPath('userData',path.join(__dirname,'profile-'+Date.now()));
setTimeout(()=>{console.error('Memory renderer timeout');app.exit(1)},60000);
app.whenReady().then(async()=>{const win=new BrowserWindow({show:false,width:1000,height:900,webPreferences:{backgroundThrottling:false,offscreen:true}});
win.webContents.on('console-message', (_event, level, message) => { if(level>=3) console.error(message); });
await win.loadFile(path.join(__dirname,'index.html'));
for(let i=0;i<700;i++){
const capture=await win.webContents.executeJavaScript('window.__aiMemoryCapture');
if(capture){win.setContentSize(capture.includes('mobile')?390:1000,capture.includes('mobile')?844:900);
await win.webContents.executeJavaScript('document.fonts.ready.then(()=>true)');await new Promise(r=>setTimeout(r,160));
await fs.writeFile(path.join(__dirname,capture+'.png'),(await win.webContents.capturePage()).toPNG());
console.log('SCREENSHOT='+path.join(__dirname,capture+'.png'));await win.webContents.executeJavaScript('window.__aiMemoryCapture=null');}
const result=await win.webContents.executeJavaScript('window.__aiMemoryResult');if(result){console.log(JSON.stringify(result,null,2));app.exit(result.error?1:0);return;}await new Promise(r=>setTimeout(r,50));}
throw new Error('Renderer timeout');}).catch(error=>{console.error(error);app.exit(1)});
`, 'utf8');
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); process.exitCode = 1; });
