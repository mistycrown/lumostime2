/**
 * @file generate-floating-menu-icons.mjs
 * @input Installed lucide-react icon nodes and license (run from repository root)
 * @output Nine native Android vector drawables matching the menu's React previews
 * @pos Script (Native UI assets)
 * @updated 2026-11-04: Adds reproducible Lucide vector exports with retained license notices.
 */
import fs from 'node:fs/promises';
const license = await fs.readFile('node_modules/lucide-react/LICENSE', 'utf8');
const { version } = JSON.parse(await fs.readFile('node_modules/lucide-react/package.json', 'utf8'));
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
for (const [key, filename] of Object.entries({timer:'timer',ai:'bot',backfill:'notebook-pen',home:'house',punch:'zap',review:'book-open',search:'search',gallery:'images',close:'x'})) {
  const { __iconNode } = await import('../node_modules/lucide-react/dist/esm/icons/' + filename + '.js');
  const paths = __iconNode.map(([tag, a]) => {
    let d = a.d;
    if (tag === 'line') d = `M${a.x1},${a.y1} L${a.x2},${a.y2}`;
    if (tag === 'circle') { const x=Number(a.cx),y=Number(a.cy),r=Number(a.r); d=`M${x-r},${y} a${r},${r} 0,1,0 ${2*r},0 a${r},${r} 0,1,0 ${-2*r},0`; }
    if (tag === 'rect') { const x=Number(a.x||0),y=Number(a.y||0),w=Number(a.width),h=Number(a.height),r=Number(a.rx||0);d=`M${x+r},${y} H${x+w-r} Q${x+w},${y} ${x+w},${y+r} V${y+h-r} Q${x+w},${y+h} ${x+w-r},${y+h} H${x+r} Q${x},${y+h} ${x},${y+h-r} V${y+r} Q${x},${y} ${x+r},${y} Z`; }
    if (!d) throw new Error('Unsupported Lucide node: '+tag);
    return `  <path android:pathData="${escape(d)}" android:fillColor="${a.fill==='currentColor'?'#44403C':'@android:color/transparent'}" android:strokeColor="#44403C" android:strokeWidth="2" android:strokeLineCap="round" android:strokeLineJoin="round" />`;
  });
  const xml=`<?xml version="1.0" encoding="utf-8"?>\n<!-- Lucide ${filename}, v${version}. Generated from the installed lucide-react icon nodes.\n${license.replace(/--+/g, value => value.split('').join(' '))}-->\n<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">\n${paths.join('\n')}\n</vector>\n`;
  await fs.writeFile(`android/app/src/main/res/drawable/floating_menu_icon_${key}.xml`,xml,'utf8');
}
