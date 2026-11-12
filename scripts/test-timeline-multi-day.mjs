/**
 * @file test-timeline-multi-day.mjs
 * @updated 2026-11-12: Checks date-only phone panels and six desktop presets from 5 through 10 days.
 * @updated 2026-11-12: Freezes scroll-event handling during native swipes to prove the hour gutter is physically outside the moving layer.
 * @updated 2026-11-12: Checks rigid column geometry throughout native swipes and disabled elastic overscroll at timeline boundaries.
 * @updated 2026-11-12: Verifies pinned-gutter clipping and persisted read-only behavior with native mouse/touch gestures.
 * @updated 2026-11-12: Verifies category guide colors, native collapse/view controls and a single pointer-following drag preview.
 * @updated 2026-11-12: Measures shared 44px planner toolbars and verifies the original date picker on desktop/mobile.
 * @updated 2026-11-12: Verifies Todo migration/peer entries, persisted content modes and native backfill gating.
 * @input Local production preview, isolated Electron profile and verified Chinese font
 * @output Desktop/mobile calendar, compact agenda, review and native time-editing checks plus screenshots
 * @pos Test Runner
 * @updated 2026-11-12: Covers native task drops, desktop planning tabs and seamless mobile scroll rebasing alongside existing gestures.
 */
import { access, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const origin = process.argv[2] || 'http://127.0.0.1:4173/';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(origin)) throw new Error('Expected a local preview origin');
await access('C:/Windows/Fonts/msyh.ttc');
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-multi-day-'));

const seed = async () => {
  const key = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const todos = [
    { id: 'rail-second-category', categoryId: 'personal-list', title: '另一个分类的任务', isCompleted: false },
    { id: 'rail-schedule', categoryId: 'work-list', title: '拖动排期任务', isCompleted: false, linkedCategoryId: 'work', note: '保留任务备注' },
    { id: 'rail-plan', categoryId: 'work-list', title: '拖动计划任务', isCompleted: false, linkedCategoryId: 'work' },
    { id: 'rail-due', categoryId: 'work-list', title: '拖动截止任务', isCompleted: false, linkedCategoryId: 'work' },
    { id: 'reading', categoryId: 'work-list', title: '每日阅读', isCompleted: false, linkedCategoryId: 'work', recurrenceRule: { frequency: 'daily', interval: 1, startDate: key(monday) } },
    { id: 'design', categoryId: 'work-list', title: '整理本周设计稿并核对全部交互细节以及手机桌面两端的显示效果', isCompleted: false, linkedCategoryId: 'work', scheduledDate: key(today) },
    { id: 'meeting', categoryId: 'work-list', title: '项目讨论', isCompleted: false, linkedCategoryId: 'work', deadlineDate: key(today) }
  ];
  const logs = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday); date.setDate(monday.getDate() + index);
    return { id: `record-${index}`, categoryId: 'work', activityId: 'reading', startTime: date.getTime() + 9 * 3600000, endTime: date.getTime() + 10.5 * 3600000, duration: 5400, note: index % 2 ? '整理思路与笔记' : '阅读与写作' };
  });
  logs.push({ id: 'plan', categoryId: 'work', activityId: 'reading', linkedTodoId: 'design', isPlanned: true, startTime: today.getTime() + 11 * 3600000, endTime: today.getTime() + 12 * 3600000, duration: 3600, note: '完成设计初稿' });
  localStorage.setItem('lumostime_categories', JSON.stringify([{ id: 'work', name: '工作', icon: '📖', themeColor: '#6d8272', activities: [{ id: 'reading', name: '阅读', icon: '📖', color: '#6d8272' }] }]));
  localStorage.setItem('lumostime_todoCategories', JSON.stringify([{ id: 'work-list', name: '工作', icon: '📖', color: '#b18c6a' }, { id: 'personal-list', name: '个人', icon: '📖', color: '#8b7fa6' }]));
  localStorage.setItem('lumostime_todos', JSON.stringify(todos));
  localStorage.setItem('lumostime_logs', JSON.stringify(logs));
  localStorage.setItem('lumostime_timeline_layout', 'multi-day');
  localStorage.setItem('lumostime_timeline_mobile_days', '14');
  const db = await new Promise((resolve, reject) => { const request = indexedDB.open('lumostime_app_storage'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  await new Promise((resolve, reject) => {
    const transaction = db.transaction('app_data', 'readwrite');
    for (const name of ['todos', 'logs', 'categories', 'todoCategories']) transaction.objectStore('app_data').put({ key: name, value: JSON.parse(window.localStorage.getItem('lumostime_' + name)) });
    transaction.oncomplete = resolve; transaction.onerror = () => reject(transaction.error);
  });
  db.close();
  return { today: key(today), monday: key(monday), sunday: key(sunday), monthEnd: key(monthEnd), nextMonth: key(nextMonth) };
};

const run = async (win, url, output, seedFunction) => {
  const passed = [];
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const evaluate = async source => {
    try {
      if (source.includes('JSON.parse(localStorage.getItem(')) {
        const stored = await win.webContents.executeJavaScript(`(async () => { const db = await new Promise((resolve,reject) => {const req=indexedDB.open('lumostime_app_storage');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);}); const read = key => new Promise((resolve,reject)=>{const req=db.transaction('app_data').objectStore('app_data').get(key);req.onsuccess=()=>resolve(req.result?.value || []);req.onerror=()=>reject(req.error);}); const result={logs:await read('logs'),todos:await read('todos')};db.close();return result;})()`);
        source = source.replace(/JSON\.parse\(localStorage\.getItem\(['"]lumostime_(logs|todos)['"]\)\)/g, (_, key) => JSON.stringify(stored[key]));
      }
      return await win.webContents.executeJavaScript(source);
    }
    catch (error) { console.error('FAILED_EVALUATION=' + source); throw error; }
  };
  const check = (condition, label) => { if (!condition) throw new Error(label); };
  const until = async (source, label) => {
    for (let index = 0; index < 100; index++) { if (await evaluate(source)) return; await delay(100); }
    throw new Error(label);
  };
  const click = async selector => {
    check(await evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`), 'Missing: ' + selector);
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); await delay(150);
  };
  const point = selector => evaluate(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  const mouseAt = (type, value) => win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type, ...value, button: 'left', clickCount: 1 });
  const drag = async (selector, delta, hold) => {
    const start = await point(selector); await mouseAt('mousePressed', start); await delay(hold);
    for (let step = 1; step <= 4; step++) { await mouseAt('mouseMoved', { x: start.x, y: start.y + delta * step / 4 }); await delay(30); }
    await mouseAt('mouseReleased', { x: start.x, y: start.y + delta }); await delay(150);
  };
  const count = () => evaluate('document.querySelectorAll("[data-overview-date]").length');
  const dragTo = async (source, target) => {
    const start = await point(source);
    await mouseAt('mousePressed', start);
    for (let step = 1; step <= 12; step++) { await mouseAt('mouseMoved', { x: start.x + (target.x - start.x) * step / 12, y: start.y + (target.y - start.y) * step / 12 }); await delay(25); }
    await mouseAt('mouseReleased', target); await delay(250);
  };
  const checkGutter = async () => {
    const bands = await evaluate(`(() => {
      const root = document.querySelector('[data-overview-horizontal]').getBoundingClientRect();
      return ['dates', 'agenda', 'time'].map(name => {
        const band = document.querySelector('[data-overview-clipped-band="'+name+'"]');
        const bounds = band.getBoundingClientRect();
        const scroll = name === 'time' ? document.querySelector('[data-overview-scroll]').getBoundingClientRect() : bounds;
        const y = Math.max(bounds.top, scroll.top) + Math.min(15, scroll.height / 2);
        const hit = [4, 16, 30].some(x => document.elementsFromPoint(root.left + x, y).some(element => element.closest('[data-overview-clipped-band]')));
        const fixed = [...document.querySelectorAll('[data-overview-gutter]')].every(gutter=>!gutter.closest('[data-overview-date-scroll]')&&getComputedStyle(gutter).transform==='none');
        return { name, root: root.left, left: bounds.left, hit, fixed, valid: Math.abs(bounds.left - root.left - 32) < 1 && !hit && fixed };
      });
    })()`);
    check(bands.every(band => band.valid), 'Transparent hour gutter clipping: ' + JSON.stringify(bands));
  };
  const touchSwipe = async (direction, y = 600) => {
    const columnWidth = await evaluate('document.querySelector("[data-overview-render-date]").getBoundingClientRect().width');
    for (let index = 0; index <= 8; index++) {
      await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: index === 0 ? 'touchStart' : 'touchMove', touchPoints: [{ x: (direction === 1 ? 340 : 55) - direction * index * 28, y, id: 1 }] }); await delay(30);
      if (index > 0) check(await evaluate(`(() => {const root=document.querySelector('[data-overview-horizontal]').getBoundingClientRect();return [...document.querySelectorAll('[data-overview-render-date]')].filter(e=>{const b=e.getBoundingClientRect();return b.right>root.left+33&&b.left<root.right-1;}).length>=3;})()`), 'Adjacent dates cover viewport during touch movement');
      if (index > 0) await checkGutter();
      check(await evaluate(`(() => {
        const columns = document.querySelectorAll('[data-overview-render-date], [data-overview-column], [data-overview-todos]');
        return [...columns].every(column => Math.abs(column.getBoundingClientRect().width-${columnWidth})<0.1)
          && [...document.querySelectorAll('[data-overview-gutter]')].every(gutter=>Math.abs(gutter.getBoundingClientRect().width-32)<0.1);
      })()`), 'Native swipes keep every date column and the hour gutter at fixed widths');
    }
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const moveBlockToDate = async (id, date, touch = false, outside = false) => {
    await mouseAt('mousePressed',{x:15,y:350}); await mouseAt('mouseReleased',{x:15,y:350}); await delay(350);
    const start = await point(`[data-log-id="${id}"]`);
    const original = await evaluate(`(() => {const b=document.querySelector('[data-log-id="${id}"]').getBoundingClientRect();return {left:b.left,top:b.top};})()`);
    const column = await point(`[data-overview-column="${date}"]`);
    const end = { x: outside ? 5 : column.x, y: start.y + 18 };
    const input = async (type, p) => touch ? win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{...p,id:1}]}) : mouseAt(type,p);
    await input(touch?'touchStart':'mousePressed',start); await delay(620); await input(touch?'touchEnd':'mouseReleased',start); await delay(80);
    await input(touch?'touchStart':'mousePressed',start);
    for(let step=1;step<=12;step++) {
      const p={x:start.x+(end.x-start.x)*step/12,y:start.y+(end.y-start.y)*step/12};
      await input(touch?'touchMove':'mouseMoved',p); await delay(30);
      check(await evaluate(`(() => {const floating=document.querySelectorAll('[data-block-floating-preview]');const source=document.querySelector('[data-log-id="${id}"]');if(floating.length!==1||getComputedStyle(source).opacity!=='0')return false;const b=floating[0].getBoundingClientRect();const s=source.getBoundingClientRect();return Math.abs(b.left-(${original.left+p.x-start.x}))<2&&Math.abs(b.top-(${original.top+p.y-start.y}))<2&&Math.abs(s.top-(${original.top}))<1;})()`), 'A single floating block follows every pointer move and hides the stationary source');
    }
    if(!outside) check(await evaluate('Boolean(document.querySelector("[data-overview-block-move-preview]"))'), 'Cross-day block preview follows destination');
    await input(touch?'touchEnd':'mouseReleased',end); await delay(400);
    check(await evaluate(`!document.querySelector('[data-block-floating-preview]') && getComputedStyle(document.querySelector('[data-log-id="${id}"]')).opacity==='1'`), 'Release removes the floating preview and restores the committed or cancelled block');
  };
  const checkRail = async (deviceMode) => {
    const width = await evaluate('document.querySelector("[data-schedule-rail]").getBoundingClientRect().width');
    check(await evaluate(`(() => {const rail=document.querySelector('[data-schedule-rail]');const tabs=rail.querySelector('.desktop-month-sidebar-tabs').getBoundingClientRect();const heading=document.querySelector('[data-schedule-weekday-row],[data-overview-date-row]').getBoundingClientRect();return Math.abs(tabs.height-heading.height)<1&&[...rail.querySelectorAll('.desktop-month-sidebar-row')].every(row=>row.getBoundingClientRect().height<=27);})()`), deviceMode + ' rail tabs align with weekday row and tasks are compact');
    check(await evaluate(`(() => {const colors={'work-list':'rgb(177, 140, 106)','personal-list':'rgb(139, 127, 166)'};const markers=[...document.querySelectorAll('[data-schedule-rail] [data-todo-category-marker]')];return markers.length>1&&markers.every(e=>getComputedStyle(e).backgroundColor===colors[e.dataset.todoCategoryMarker]&&Math.abs(e.getBoundingClientRect().width-2)<0.1&&Math.abs(e.getBoundingClientRect().height-12)<0.1)&&!document.querySelector('[data-schedule-rail] .lucide-grip-vertical');})()`), deviceMode + ' tasks use short Todo-category color guides');
    const separator = await point('[data-schedule-rail-divider]');
    await mouseAt('mousePressed',separator); await mouseAt('mouseMoved',{x:separator.x-35,y:separator.y}); await mouseAt('mouseReleased',{x:separator.x-35,y:separator.y}); await delay(100);
    check(await evaluate(`Math.abs(document.querySelector('[data-schedule-rail]').getBoundingClientRect().width-${width})<1`), deviceMode + ' short separator gesture does not resize');
    await mouseAt('mousePressed',separator); await delay(430);
    await mouseAt('mouseMoved',{x:separator.x-48,y:separator.y}); await mouseAt('mouseReleased',{x:separator.x-48,y:separator.y}); await delay(150);
    const next = await evaluate('document.querySelector("[data-schedule-rail]").getBoundingClientRect().width');
    check(next > width + 30, deviceMode + ' long press widens scheduling rail');
    return next;
  };
  const openCalendar = () => click('[data-schedule-calendar-trigger]');
  const setCount = async days => {
    await openCalendar(); await click(`[data-overview-day-count="${days}"]`); await click('[aria-label="关闭日期选择"]');
    check(await count() === days, 'Calendar changes visible day count to ' + days);
  };
  const jump = async date => {
    await openCalendar(); await click(`[data-overview-calendar-date="${date}"]`);
    await until(`Boolean(document.querySelector('[data-overview-date="${date}"][data-overview-selected=true]'))`, 'Calendar jumps to ' + date);
  };
  const today = async () => {
    await evaluate('document.querySelector("[data-schedule-date-today]").click()'); await delay(150);
  };
  const showNine = async () => { await evaluate('document.querySelector("[data-overview-scroll]").scrollTop = 8 * 88'); await delay(150); };
  const checkLockedMode = async (device, date) => {
    await today(); await showNine();
    const record = `[data-overview-column="${date}"] [data-log-id^="record-"]`;
    const recordPoint = await point(record);
    await mouseAt('mousePressed', recordPoint); await delay(620); await mouseAt('mouseReleased', recordPoint); await delay(100);
    check(await evaluate('Boolean(document.querySelector("[aria-label=调整结束时间]"))'), device + ': editing is available before locking');
    const scrollTop = await evaluate('document.querySelector("[data-overview-scroll]").scrollTop');
    const toggle = await point('[data-todo-multi-day-lock]');
    await mouseAt('mousePressed', toggle); await mouseAt('mouseReleased', toggle); await delay(200);
    check(await evaluate('document.querySelector("[data-overview-locked=true]") && !document.querySelector("[aria-label=调整结束时间]") && !document.querySelector("[data-idle-time]")'), device + ': one lock click exits editing and disables backfill');
    check(await evaluate(`Math.abs(document.querySelector('[data-overview-scroll]').scrollTop-${scrollTop})<1`), 'Locking preserves vertical scroll');
    check(await evaluate('[...document.querySelectorAll("[data-overview-todo-row] button,[data-review-kind],[data-overview-schedule-rail] [data-timeline-todo-drag]")].every(button=>button.disabled)'), device + ': task, check and review controls are disabled');
    const storedBefore = await evaluate('JSON.stringify([JSON.parse(localStorage.getItem("lumostime_logs")),JSON.parse(localStorage.getItem("lumostime_todos"))])');
    await mouseAt('mousePressed', recordPoint); await mouseAt('mouseReleased', recordPoint); await delay(200);
    await drag(record, 35, 620);
    await evaluate(`document.querySelector(${JSON.stringify(record)}).dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
    check(await evaluate('!document.querySelector(".record-detail-modal,[aria-label=计划操作],[aria-label=调整结束时间],[data-block-floating-preview]")'), device + ': locked records ignore clicks, keyboard and long drags');
    const agendaHeight = await evaluate('document.querySelector("[data-overview-agenda]").getBoundingClientRect().height');
    await drag('[data-overview-divider]', 35, 430);
    await evaluate('document.querySelector("[data-overview-divider]").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true}))');
    check(await evaluate(`Math.abs(document.querySelector('[data-overview-agenda]').getBoundingClientRect().height-${agendaHeight})<1`), device + ': locked band separator ignores pointer and keyboard resizing');
    if (device === 'desktop') {
      const width = await evaluate('document.querySelector("[data-schedule-rail]").getBoundingClientRect().width');
      const divider = await point('[data-schedule-rail-divider]');
      await mouseAt('mousePressed', divider); await delay(430); await mouseAt('mouseMoved', { x: divider.x - 40, y: divider.y }); await mouseAt('mouseReleased', { x: divider.x - 40, y: divider.y });
      await dragTo('[data-overview-schedule-rail] [data-timeline-todo-drag]', recordPoint);
      check(await evaluate(`Math.abs(document.querySelector('[data-schedule-rail]').getBoundingClientRect().width-${width})<1&&!document.querySelector('[data-overview-drag-feedback]')`), 'Locked rail cannot resize or start task drags');
    } else {
      const before = await evaluate('document.querySelector("[data-overview-scroll]").scrollTop');
      for (let step=0;step<=8;step++) {
        await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:step===0?'touchStart':'touchMove',touchPoints:[{x:200,y:650-step*20,id:1}]}); await delay(30);
      }
      await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await delay(400);
      check(await evaluate(`document.querySelector('[data-overview-scroll]').scrollTop>${before}+30`), 'Locked time content still supports native vertical scrolling');
      for (const edge of ['top', 'bottom']) {
        await evaluate(`(() => { const scroller=document.querySelector('[data-overview-scroll]');scroller.scrollTop=${edge === 'top' ? '0' : 'scroller.scrollHeight'}; })()`); await delay(100);
        const bounds = await evaluate(`(() => { const rect=document.querySelector('[data-overview-scroll]').getBoundingClientRect(); return {x:rect.left+100,y:rect.top+rect.height/2,width:rect.width,height:rect.height}; })()`);
        const columnWidth = await evaluate('document.querySelector("[data-overview-column]").getBoundingClientRect().width');
        for (let step=0;step<=6;step++) {
          await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:step===0?'touchStart':'touchMove',touchPoints:[{x:bounds.x,y:bounds.y+(edge==='top'?1:-1)*step*16,id:1}]}); await delay(30);
          check(await evaluate(`(() => {const root=document.querySelector('[data-overview-scroll]').getBoundingClientRect();return Math.abs(root.width-${bounds.width})<0.1&&Math.abs(root.height-${bounds.height})<0.1&&[...document.querySelectorAll('[data-overview-column]')].every(column=>Math.abs(column.getBoundingClientRect().width-${columnWidth})<0.1);})()`), 'Vertical edge swipes keep time columns and viewport dimensions fixed');
        }
        await capture('mobile-edge-' + edge);
        await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await delay(150);
      }
      await showNine();
      await touchSwipe(1); await delay(700); await checkGutter();
    }
    const storedAfter = await evaluate('JSON.stringify([JSON.parse(localStorage.getItem("lumostime_logs")),JSON.parse(localStorage.getItem("lumostime_todos"))])');
    check(storedAfter === storedBefore, device + ': locked gestures do not change logs or tasks');
    await click('[data-todo-multi-day-mode="plans"]'); await click('[data-todo-multi-day-mode="all"]');
    await today(); await showNine();
    await capture(device + '-locked');
    const nav = key => device === 'desktop' ? `.desktop-nav-item[aria-label="${key === 'todo' ? '待办' : '脉络'}"]` : `.mobile-navigation [data-navigation-key="${key}"]`;
    await click(nav('timeline')); await click(nav('todo'));
    await until('Boolean(document.querySelector("[data-overview-locked=true]"))', 'Lock survives navigation and remount');
    const unlock = await point('[data-todo-multi-day-lock]');
    await mouseAt('mousePressed', unlock); await mouseAt('mouseReleased', unlock); await delay(200);
    check(await evaluate('document.querySelector("[data-overview-locked=false]") && localStorage.getItem("lumostime_todo_multi_day_locked")==="false" && !!document.querySelector("[data-idle-time]")'), device + ': unlocking restores content actions and backfill');
    await today(); await showNine();
    passed.push(device + ': persisted view-only lock blocks content activation, mutation and resizing while retaining navigation and scrolling');
  };
  const aligned = () => evaluate(`(() => {
    return [...document.querySelectorAll('[data-overview-date]')].every(date => ['data-overview-column', 'data-overview-todos'].every(attribute => {
      const bounds = document.querySelector('[' + attribute + '="' + date.dataset.overviewDate + '"]').getBoundingClientRect();
      const header = date.getBoundingClientRect(); return Math.abs(bounds.left - header.left) < 1 && Math.abs(bounds.width - header.width) < 1;
    }));
  })()`);
  const capture = async name => {
    await until('!document.body.innerText.includes("正在加载本地数据")', 'Data ready'); await delay(650);
    await win.webContents.insertCSS('@font-face{font-family:VerifiedChinese;src:local("Microsoft YaHei")}body,.font-serif{font-family:VerifiedChinese,"Microsoft YaHei",serif!important}');
    check(await evaluate('document.fonts.load("16px VerifiedChinese", "日期新建日回顾").then(() => document.fonts.check("16px VerifiedChinese", "日期新建日回顾"))'), 'Verified Chinese font');
    await fs.writeFile(path.join(output, name + '.png'), (await win.webContents.capturePage()).toPNG());
  };
  const openReview = async (date, kind) => {
    await click(`[data-overview-review="${date}"] [data-review-kind="${kind}"]`);
    await until(`document.querySelector('header h1')?.innerText.includes('${{ daily: 'Daily Review', weekly: 'Weekly Review', monthly: 'Monthly Review' }[kind]}')`, kind + ' review opens');
    await click('header button'); await until('Boolean(document.querySelector("[data-timeline-overview]"))', 'Returns from review');
    check(await evaluate(`document.querySelector('[data-overview-review="${date}"] [data-review-kind="${kind}"]').dataset.reviewExists === 'true'`), 'Created review switches to solid book');
  };
  const checkPlannerToolbars = async (device) => {
    let firstTop;
    let firstLeft;
    for (const [mode, label] of [['week', '周视图'], ['bento', '八宫格'], ['month', '月视图'], ['multi-day', '多日视图']]) {
      if (device === 'desktop') await click(`.desktop-view-choice[aria-label="${label}"]`);
      else { await click('[aria-label="切换排期视图"]'); await click(`[data-todo-schedule-view="${mode}"]`); }
      await until(`Boolean(document.querySelector('[data-schedule-view="${mode}"] [data-todo-schedule-toolbar]'))`, 'Shared toolbar: ' + device + '/' + mode);
      await delay(200);
      const geometry = await evaluate(`(() => { const toolbar=document.querySelector('[data-todo-schedule-toolbar]'); const b=toolbar.getBoundingClientRect();const root=document.querySelector('[data-schedule-view]').getBoundingClientRect();const buttons=[...toolbar.querySelectorAll('[data-schedule-date-navigation] button,[data-schedule-date-today],[data-schedule-toolbar-actions] > button')].map(e=>e.getBoundingClientRect());return {height:b.height,top:b.top,left:b.left,width:b.width,rootWidth:root.width,buttonHeights:buttons.map(e=>e.height),fits:buttons.every(e=>e.left>=b.left&&e.right<=b.right)&&document.documentElement.scrollWidth<=window.innerWidth}; })()`);
      check(Math.abs(geometry.height - 44) < 1 && geometry.buttonHeights.every(height=>Math.abs(height-28)<1), 'Consistent toolbar/control height: ' + device + '/' + mode);
      check(geometry.fits && Math.abs(geometry.width-geometry.rootWidth)<1, 'Full-width balanced controls: ' + device + '/' + mode);
      if (firstTop === undefined) { firstTop=geometry.top; firstLeft=geometry.left; }
      check(Math.abs(geometry.top-firstTop)<1 && Math.abs(geometry.left-firstLeft)<1, 'No toolbar jump switching views: ' + device + '/' + mode);
      const period = await evaluate('document.querySelector("[data-schedule-calendar-trigger]").textContent');
      await click('[data-schedule-date-next]'); await click('[data-schedule-date-previous]'); await delay(350);
      check(await evaluate(`document.querySelector('[data-schedule-calendar-trigger]').textContent === ${JSON.stringify(period)}`), 'Period paging roundtrip: ' + device + '/' + mode);
      await click('[data-schedule-calendar-trigger]');
      if (mode === 'multi-day') {
        const counts = await evaluate('[...document.querySelectorAll("[data-overview-day-count]")].map(button=>Number(button.dataset.overviewDayCount))');
        check(JSON.stringify(counts) === JSON.stringify(device === 'desktop' ? [5,6,7,8,9,10] : []), device + ': only desktop exposes bounded day presets');
      }
      check(await evaluate('Boolean(document.querySelector(".todo-date-picker-backdrop .todo-date-picker")) && document.querySelector(".todo-date-picker").textContent.includes("Date Picker") && getComputedStyle(document.querySelector(".todo-date-picker")).borderRadius === "32px"'), 'Original date picker retained: ' + device + '/' + mode);
      await capture(device + '-toolbar-' + mode + '-picker');
      await click('.todo-date-picker [aria-label="下个月"]');
      await click('.todo-date-picker [title="快速切换月份"]');
      check(await evaluate('document.querySelector(".todo-date-picker").textContent.includes("Quick Jump")'), 'Original month/year quick jump: ' + device + '/' + mode);
      const targetMonth = Number(dates.nextMonth.slice(5,7));
      await evaluate(`[...document.querySelectorAll('.todo-date-picker button')].find(button=>button.textContent.trim()==='${targetMonth}月').click()`); await delay(150);
      const targetDate = await evaluate(`(() => {const d=new Date('${dates.nextMonth}T12:00:00');const end=new Date(d.getFullYear(),d.getMonth()+1,0);return end.getFullYear()+'-'+String(end.getMonth()+1).padStart(2,'0')+'-'+String(end.getDate()).padStart(2,'0');})()`);
      await click(`[data-overview-calendar-date="${targetDate}"]`); await delay(350);
      const attribute = ({week:'data-week-drop-date',bento:'data-bento-drop-date',month:'data-month-drop-date','multi-day':'data-overview-date'})[mode];
      check(await evaluate(`(() => {const el=document.querySelector('[${attribute}="${targetDate}"]');if(!el)return false;const b=el.getBoundingClientRect();const root=document.querySelector('[data-schedule-view]').getBoundingClientRect();return b.bottom>root.top+44&&b.top<root.bottom&&b.right>root.left&&b.left<root.right;})()`), 'Date picker exposes selected day including month-end: ' + device + '/' + mode);
      await click('[data-schedule-date-today]');
      await capture(device + '-toolbar-' + mode);
    }
    passed.push(device + ': four aligned 44px toolbars, 28px controls, original date picker, month quick jump and period paging');
  };

  await win.loadURL(url); await until('Boolean(document.querySelector(".app-workspace"))', 'App startup');
  await until('!document.body.innerText.includes("正在加载本地数据")', 'Storage initialized before seeding'); await delay(350);
  const dates = await evaluate(`(${seedFunction})()`); win.webContents.reload();
  await until('Boolean(document.querySelector(".desktop-nav-item[aria-label=脉络]"))', 'Reloaded app');
  await click('.desktop-nav-item[aria-label="脉络"]');
  check(await evaluate('!document.querySelector(\'[aria-label="脉络视图"] [aria-label="多日视图"]\') && !document.querySelector("[data-todo-multi-day]")'), 'Multi-day removed from Chronicle');
  await click('.desktop-nav-item[aria-label="待办"]'); await until('Boolean(document.querySelector("[data-todo-multi-day]"))', 'Migrated multi-day renders inside Todo');
  await until('!document.body.innerText.includes("正在加载本地数据")', 'Initial data ready');
  win.webContents.debugger.attach('1.3');
  await checkPlannerToolbars('desktop');
  const desktopSwitch = await point('[aria-label="切换排期视图"]');
  await mouseAt('mousePressed',desktopSwitch); await mouseAt('mouseReleased',desktopSwitch); await delay(150);
  check(await evaluate('document.querySelector(\'[data-todo-schedule-view="month"]\').getBoundingClientRect().width>0'), 'Multi-day view switch menu is visible on desktop');
  await click('[data-todo-schedule-view="month"]');
  const monthCollapse = await point('[data-schedule-rail] [aria-label="收起排期栏"]');
  await mouseAt('mousePressed',monthCollapse); await mouseAt('mouseReleased',monthCollapse); await delay(150);
  check(await evaluate('!document.querySelector("[data-schedule-rail]")&&Math.abs(document.querySelector("[data-schedule-rail-collapsed]").getBoundingClientRect().width-34)<1'), 'Month rail collapses from its own header');
  await click('[data-schedule-rail-collapsed] [aria-label="展开排期栏"]');
  await click('[aria-label="切换排期视图"]'); await click('[data-todo-schedule-view="multi-day"]');
  const railWidth = await checkRail('multi-day');
  const railBackground = await evaluate('getComputedStyle(document.querySelector("[data-schedule-rail]")).backgroundColor');
  await click('.desktop-view-choice[aria-label="月视图"]');
  check(await evaluate(`Math.abs(document.querySelector('[data-schedule-rail]').getBoundingClientRect().width-${railWidth})<1 && getComputedStyle(document.querySelector('[data-schedule-rail]')).backgroundColor===${JSON.stringify(railBackground)}`), 'Month and multi-day share width preference and transparency');
  await checkRail('month');
  await click('.desktop-view-choice[aria-label="多日视图"]');
  passed.push('Month/multi-day rails share width and transparency, compact tabs/rows and guarded long-press resizing');
  check(await evaluate('Boolean(document.querySelector(\'[aria-label="待办视图"] [aria-label="周视图"]\')) && Boolean(document.querySelector(\'[aria-label="待办视图"] [aria-label="八宫格"]\')) && Boolean(document.querySelector(\'[aria-label="待办视图"] [aria-label="月视图"]\')) && document.querySelector(\'[aria-label="待办视图"] [aria-label="多日视图"]\').getAttribute("aria-pressed")==="true"'), 'Multi-day is a peer of existing Todo schedule views');
  check(await evaluate('!document.querySelector(\'[data-log-id="record-0"]\') && Boolean(document.querySelector(\'[data-log-id="plan"]\')) && !document.querySelector("[data-idle-time]")'), 'Plans-only default hides actual records and backfill');
  await showNine();
  const blank = await evaluate(`(() => {const col=document.querySelector('[data-overview-column="${dates.monday}"]').getBoundingClientRect();const scroll=document.querySelector('[data-overview-scroll]').getBoundingClientRect();return {x:col.left+col.width/2,y:scroll.top+30};})()`);
  await mouseAt('mousePressed', blank); await mouseAt('mouseReleased', blank); await delay(200);
  check(await evaluate('!document.querySelector(".record-detail-modal")'), 'Native blank click cannot add a record in plans-only mode');
  await capture('desktop-plans-only');
  await click('[data-todo-multi-day-mode="all"]');
  check(await evaluate('Boolean(document.querySelector(\'[data-log-id="record-0"]\')) && Boolean(document.querySelector("[data-idle-time]"))'), 'All mode shows records and restores idle backfill');
  await mouseAt('mousePressed', blank); await mouseAt('mouseReleased', blank);
  await until('Boolean(document.querySelector(".record-detail-modal"))', 'Native blank click opens backfill in all mode');
  await click('.record-detail-modal-header button');
  await click('[data-todo-multi-day-mode="plans"]');
  check(await evaluate('!document.querySelector("[data-idle-time]") && localStorage.getItem("lumostime_todo_multi_day_content")==="plans"'), 'Switching back immediately disables idle backfill and saves mode');
  await click('[data-todo-multi-day-mode="all"]');
  passed.push('Todo peer navigation/migration, plans-only filtering and native blank-click backfill enabled only with actual logs');
  check(await evaluate(`(() => {
    const scrollers = document.querySelectorAll('[data-overview-date-scroll], [data-overview-scroll], [data-overview-todos], [data-overview-schedule-rail] .desktop-month-sidebar-scroll');
    return [...scrollers].every(element => { const style=getComputedStyle(element); const horizontal=element.hasAttribute('data-overview-date-scroll'); return style.overscrollBehaviorX===(horizontal?'none':'auto')&&style.overscrollBehaviorY===(horizontal?'auto':'none'); });
  })()`), 'All multi-day scroll regions suppress native elastic edge stretching');
  await checkLockedMode('desktop', dates.today);
  check(await count() === 7 && await aligned(), 'Desktop has seven aligned columns');
  check(await evaluate('!document.querySelector("[data-overview-toolbar]") && !document.querySelector("[data-overview-check-band]") && !document.querySelector(\'[aria-label="展示天数"]\') && document.querySelectorAll("[data-overview-divider]").length === 1'), 'No extra range toolbar, dropdown or daily-check band');
  check(await evaluate('[...document.querySelectorAll("[data-overview-gutter]")].every(element => getComputedStyle(element).backgroundColor === "rgba(0, 0, 0, 0)")'), 'All left gutters are transparent');
  check(await evaluate('[...document.querySelectorAll("[data-overview-todo-row]")].every(element => element.getBoundingClientRect().height <= 20.1)'), 'Todos occupy single compact rows');
  check(await evaluate('[...document.querySelectorAll("[data-overview-todo-title]")].some(element => getComputedStyle(element).whiteSpace === "nowrap" && getComputedStyle(element).textOverflow === "ellipsis" && element.scrollWidth > element.clientWidth)'), 'Long todo titles truncate with ellipsis');
  check(await evaluate(`document.querySelector('[data-overview-review="${dates.monday}"] [data-review-kind="daily"]').dataset.reviewExists === 'false'`), 'Missing review uses a ghost book');
  await showNine(); await capture('desktop-seven-days');
  check(await evaluate('Boolean(document.querySelector("[data-overview-schedule-rail]"))'), 'Desktop scheduling rail visible');
  const dayTarget = await point(`[data-overview-todos="${dates.sunday}"]`);
  await dragTo('[data-overview-schedule-rail] [data-timeline-todo-drag="rail-schedule"]', dayTarget);
  await until(`Boolean(document.querySelector('[data-overview-todos="${dates.sunday}"] [data-timeline-todo-drag="rail-schedule"]'))`, 'Sidebar top drop assigns schedule date');
  await click('[data-overview-schedule-tab="deadline"]');
  await dragTo('[data-overview-schedule-rail] [data-timeline-todo-drag="rail-due"]', dayTarget);
  await until(`Boolean(document.querySelector('[data-overview-todos="${dates.sunday}"] [data-timeline-todo-drag="rail-due"]'))`, 'Due tab top drop assigns deadline');
  await click('[data-overview-schedule-tab="maybe"]');
  await dragTo('[data-overview-schedule-rail] [data-timeline-todo-drag="rail-due"]', dayTarget);
  await until(`JSON.parse(localStorage.getItem('lumostime_todos')).find(t=>t.id==='rail-due').maybeDates?.includes('${dates.sunday}')`, 'Maybe tab appends date without clearing deadline');
  const timeTarget = await evaluate(`(() => { const col = document.querySelector('[data-overview-column="${dates.sunday}"]').getBoundingClientRect(); const time = document.querySelector('[data-overview-scroll]').getBoundingClientRect(); return { x: col.left + col.width / 2, y: time.top + 100 }; })()`);
  await dragTo('[data-overview-schedule-rail] [data-timeline-todo-drag="rail-plan"]', timeTarget);
  await until(`JSON.parse(localStorage.getItem('lumostime_logs')).some(log => log.isPlanned && log.linkedTodoId === 'rail-plan')`, 'Sidebar lower drop creates linked plan');
  await dragTo(`[data-overview-todos="${dates.today}"] [data-timeline-todo-drag="design"]`, { x: timeTarget.x, y: timeTarget.y + 55 });
  await until(`JSON.parse(localStorage.getItem('lumostime_logs')).filter(log => log.isPlanned && log.linkedTodoId === 'design').length === 2`, 'Agenda task creates another plan in one gesture after inline editing');
  const planCount = await evaluate('JSON.parse(localStorage.getItem("lumostime_logs")).filter(log => log.isPlanned).length');
  await dragTo('[data-overview-schedule-rail] [data-timeline-todo-drag="rail-plan"]', { x: 5, y: 150 });
  await delay(350);
  check(await evaluate(`JSON.parse(localStorage.getItem('lumostime_logs')).filter(log => log.isPlanned).length === ${planCount}`), 'Outside drop cancels without creating a plan');
  check(await evaluate(`(() => { const todos=JSON.parse(localStorage.getItem('lumostime_todos')); return todos.find(t=>t.id==='rail-schedule').scheduledDate==='${dates.sunday}' && todos.find(t=>t.id==='rail-schedule').note==='保留任务备注' && todos.find(t=>t.id==='rail-due').deadlineDate==='${dates.sunday}' && !todos.find(t=>t.id==='rail-plan').deadlineDate && todos.find(t=>t.id==='design').scheduledDate==='${dates.today}'; })()`), 'Schedule kinds and plan drops preserve other task fields');
  await click('[aria-label="收起排期栏"]'); await click('[aria-label="展开排期栏"]');
  passed.push('Native desktop sidebar/agenda drags route to schedule or linked plan, preserve fields and cancel outside');
  const agendaHeight = await evaluate('document.querySelector("[data-overview-agenda]").clientHeight');
  await drag('[data-overview-divider]', 30, 30);
  check(await evaluate(`Math.abs(document.querySelector('[data-overview-agenda]').clientHeight - ${agendaHeight}) <= 1`), 'Short separator gesture does not resize');
  await drag('[data-overview-divider]', 30, 430);
  check(await evaluate(`document.querySelector('[data-overview-agenda]').clientHeight > ${agendaHeight} + 20`), 'Long press resizes agenda against timeline');
  await openReview(dates.monday, 'daily'); await openReview(dates.sunday, 'weekly');
  await jump(dates.monthEnd); await openReview(dates.monthEnd, 'monthly');
  await openCalendar(); await click('[aria-label="下个月"]');
  await click(`[data-overview-calendar-date="${dates.nextMonth}"]`);
  check(await evaluate(`Boolean(document.querySelector('[data-overview-date="${dates.nextMonth}"]'))`), 'Month navigation chooses another month');
  await today(); check(await evaluate(`Boolean(document.querySelector('[data-overview-date="${dates.today}"]'))`), 'Today returns to current date');
  await openCalendar(); await capture('desktop-calendar'); await click('[aria-label="关闭日期选择"]');
  passed.push('Single-line agendas, period-specific ghost/solid reviews, transparent gutters and header calendar navigation');

  await showNine(); const recordPoint = await point('[data-log-id="record-0"]');
  await mouseAt('mousePressed', recordPoint); await mouseAt('mouseReleased', recordPoint);
  await until('Boolean(document.querySelector(".record-detail-modal"))', 'Record click opens existing detail');
  await click('.record-detail-modal-header button'); await until('!document.querySelector(".record-detail-modal")', 'Detail closes');
  await mouseAt('mousePressed', recordPoint); await delay(620); await mouseAt('mouseReleased', recordPoint);
  await until('Boolean(document.querySelector(\'[data-log-id="record-0"] [aria-label="调整结束时间"]\'))', 'Long press enters existing time editing');
  const blockHeight = await evaluate('document.querySelector(\'[data-log-id="record-0"]\').getBoundingClientRect().height');
  await drag('[data-log-id="record-0"] [aria-label="调整结束时间"]', 25, 30);
  check(await evaluate(`document.querySelector('[data-log-id="record-0"]').getBoundingClientRect().height > ${blockHeight} + 10`), 'Time resize commits');
  await mouseAt('mousePressed', { x: 15, y: 350 }); await mouseAt('mouseReleased', { x: 15, y: 350 }); await delay(350);
  await openReview(dates.monday, 'daily'); await showNine();
  await click(`[data-overview-todos="${dates.monday}"] [aria-label="标记为已完成：每日阅读"]`);
  check(await evaluate('document.querySelectorAll(\'[data-overview-todos] [aria-label="标记为未完成：每日阅读"]\').length === 1'), 'Recurring completion only affects clicked date');
  await click('[data-log-id="plan"]'); await until('Boolean(document.querySelector("[aria-label=计划操作]"))', 'Existing plan actions open');
  await delay(300); await click('[aria-label="关闭计划操作"]');
  passed.push('Unchanged Bento details, native long-press/time resizing, planned-block actions and dated todo completion');
  await showNine();
  const nextDate = await evaluate(`(() => {const d=new Date('${dates.today}T12:00:00');d.setDate(d.getDate()+1);return d.toISOString().slice(0,10);})()`);
  const planBeforeMove = await evaluate('JSON.parse(localStorage.getItem("lumostime_logs")).find(log=>log.id==="plan")');
  await moveBlockToDate('plan', nextDate);
  await until(`JSON.parse(localStorage.getItem('lumostime_logs')).find(log=>log.id==='plan').startTime!==${planBeforeMove.startTime}`, 'Native desktop plan moves across days');
  const movedPlan = await evaluate('JSON.parse(localStorage.getItem("lumostime_logs")).find(log=>log.id==="plan")');
  check(movedPlan.duration===planBeforeMove.duration && movedPlan.linkedTodoId===planBeforeMove.linkedTodoId && movedPlan.note===planBeforeMove.note, 'Cross-day plan preserves duration, todo and note');
  await moveBlockToDate('plan',nextDate,false,true);
  check(await evaluate(`JSON.parse(localStorage.getItem('lumostime_logs')).find(log=>log.id==='plan').startTime===${movedPlan.startTime}`), 'Dropping block outside cancels cross-day edit');
  await moveBlockToDate('record-0',dates.sunday);
  await until(`new Date(JSON.parse(localStorage.getItem('lumostime_logs')).find(log=>log.id==='record-0').startTime).getDate()===Number('${dates.sunday}'.slice(-2))`, 'Actual record also moves across days');

  await setCount(5); const firstDate = await evaluate('document.querySelector("[data-overview-date]").dataset.overviewDate');
  await click('[aria-label="后5日"]'); await click('[aria-label="前5日"]');
  check(await evaluate(`document.querySelector('[data-overview-date]').dataset.overviewDate === '${firstDate}'`), 'Paging returns to the selected range');
  await setCount(10); await evaluate('document.querySelector(\'[data-overview-date-scroll="time"]\').scrollLeft = 300'); await delay(150); await checkGutter();
  check(await aligned(), 'Wide multi-day rows stay aligned');
  win.setContentSize(1100, 900); await delay(250);
  check(await evaluate('getComputedStyle(document.querySelector("[data-overview-schedule-rail] .desktop-month-sidebar-row")).display === "flex"'), 'Planning rail remains styled below wide desktop breakpoint');
  win.setContentSize(390, 844); await until('document.querySelectorAll("[data-overview-date]").length === 3', 'Phone default three days');
  check(await evaluate('!document.querySelector("[data-overview-schedule-rail]")'), 'Phone hides desktop rail');
  await checkPlannerToolbars('mobile');
  await today(); await showNine();
  const nextNextDate = await evaluate(`(() => {const d=new Date('${nextDate}T12:00:00');d.setDate(d.getDate()+1);return d.toISOString().slice(0,10);})()`);
  await moveBlockToDate('plan',nextNextDate,true);
  await until(`new Date(JSON.parse(localStorage.getItem('lumostime_logs')).find(log=>log.id==='plan').startTime).getDate()===Number('${nextNextDate}'.slice(-2))`, 'Native touch plan drag moves into adjacent day');
  passed.push('Single floating mouse/touch cross-day previews track each pointer sample, hide the stationary source, preserve metadata and cancel outside drops');
  await delay(500);
  check(await evaluate(`document.querySelector('[data-overview-date]').dataset.overviewDate === '${dates.today}'`), 'Today anchors first mobile date');
  check(await evaluate(`Math.abs(document.querySelector('[data-overview-date="${dates.today}"]').getBoundingClientRect().left - document.querySelector('[data-overview-horizontal]').getBoundingClientRect().left - 32) < 2`), 'Today is visually aligned after desktop/mobile resize');
  const mobilePlansBefore = await evaluate('JSON.parse(localStorage.getItem("lumostime_logs")).filter(log=>log.isPlanned&&log.linkedTodoId==="design").length');
  const mobileTaskPoint = await point(`[data-overview-todos="${dates.today}"] [data-timeline-todo-drag="design"]`);
  const mobileTimeY = await evaluate('document.querySelector("[data-overview-scroll]").getBoundingClientRect().top + 140');
  for (let step=0;step<=12;step++) {
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', {type:step===0?'touchStart':'touchMove',touchPoints:[{x:mobileTaskPoint.x,y:mobileTaskPoint.y+(mobileTimeY-mobileTaskPoint.y)*step/12,id:1}]}); await delay(30);
  }
  await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await until(`JSON.parse(localStorage.getItem('lumostime_logs')).filter(log=>log.isPlanned&&log.linkedTodoId==='design').length===${mobilePlansBefore+1}`, 'Native mobile task drag creates a plan');
  check(await evaluate('!document.querySelector("[aria-label=任务快捷操作]")'), 'Mobile drag does not open task actions');
  check(await evaluate(`document.querySelector('[data-overview-date]').dataset.overviewDate === '${dates.today}'`), 'Vertical task drag keeps the current date');
  await mouseAt('mousePressed', { x: 15, y: 350 }); await mouseAt('mouseReleased', { x: 15, y: 350 }); await delay(350);
  await showNine(); check(await aligned(), 'Phone agenda/time alignment'); await checkGutter(); await capture('mobile-three-days');
  await checkLockedMode('mobile', dates.today);
  await click('[data-todo-multi-day-lock]');
  await evaluate(`window.freezeOverviewScroll = event => {
    if (event.target.matches?.('[data-overview-date-scroll], [data-overview-horizontal]')) event.stopImmediatePropagation();
  }; document.addEventListener('scroll', window.freezeOverviewScroll, true);`);
  const stationaryGutter = await evaluate(`(() => {
    const viewport=document.querySelector('[data-overview-scroll]').getBoundingClientRect();
    const gutter=document.querySelector('[data-overview-scroll] [data-overview-gutter]').getBoundingClientRect();
    return { left:gutter.left, width:gutter.width, y:viewport.top+Math.min(150,viewport.height/2), start:document.querySelector('[data-overview-date-scroll="time"]').scrollLeft };
  })()`);
  for (let step=0;step<=8;step++) {
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:step===0?'touchStart':'touchMove',touchPoints:[{x:340-step*28,y:stationaryGutter.y,id:1}]}); await delay(30);
    check(await evaluate(`(() => {const gutter=document.querySelector('[data-overview-scroll] [data-overview-gutter]').getBoundingClientRect();return Math.abs(gutter.left-${stationaryGutter.left})<0.1&&Math.abs(gutter.width-${stationaryGutter.width})<0.1;})()`), 'Hour gutter stays fixed even when JavaScript scroll handlers cannot run');
    await checkGutter();
  }
  check(await evaluate(`Math.abs(document.querySelector('[data-overview-date-scroll="time"]').scrollLeft-${stationaryGutter.start})>60`), 'Native date content moves while the separate gutter stays fixed');
  await capture('mobile-gutter-without-scroll-events');
  await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await evaluate(`document.removeEventListener('scroll',window.freezeOverviewScroll,true);delete window.freezeOverviewScroll;document.querySelector('[data-overview-date-scroll="time"]').dispatchEvent(new Event('scroll'));`);
  await delay(800); await checkGutter();
  check(await aligned(), 'Date, agenda and time scrollers align after blocked events are released');
  await click('[data-todo-multi-day-lock]'); await today(); await showNine();
  for (const band of ['dates', 'agenda']) {
    const y=await evaluate(`(() => {const rect=document.querySelector('[data-overview-clipped-band="${band}"]').getBoundingClientRect();return rect.top+rect.height/2;})()`);
    const before=await evaluate('document.querySelector("[data-overview-date]").dataset.overviewDate');
    await touchSwipe(1,y);
    await until(`document.querySelector('[data-overview-date]').dataset.overviewDate>'${before}'`, 'Native swipes from '+band+' move the shared date range');
    check(await aligned(), 'All date bands align after '+band+' swipes');
  }
  await today(); await showNine();
  passed.push('The hour gutter stays physically fixed without scroll callbacks; date, agenda and time bands remain synchronized');
  await openCalendar(); await capture('mobile-calendar'); await click('[aria-label="关闭日期选择"]');
  const todoNav = await point('.mobile-navigation [data-navigation-key="todo"]');
  const timelineNav = await point('.mobile-navigation [data-navigation-key="timeline"]');
  await mouseAt('mousePressed', timelineNav); await mouseAt('mouseReleased', timelineNav); await delay(350);
  for (const expected of ['timeline-todo', 'timeline', 'timeline-todo', 'timeline']) {
    const nav = await point('.mobile-navigation [data-navigation-key="timeline"]');
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...nav, id: 1 }] }); await delay(40);
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(`document.querySelector('.mobile-navigation [data-navigation-key="timeline"]').dataset.timelineLayout === '${expected}'`, 'Phone cycles to ' + expected); await delay(320);
  }
  await mouseAt('mousePressed', todoNav); await mouseAt('mouseReleased', todoNav);
  await until('Boolean(document.querySelector("[data-todo-multi-day]"))', 'Phone returns to Todo multi-day');
  await click('[aria-label="切换排期视图"]'); await click('[data-todo-schedule-view="month"]');
  await until('Boolean(document.querySelector(\'[data-schedule-view="month"]\'))', 'Phone chooses peer month view');
  await click('[aria-label="切换排期视图"]'); await click('[data-todo-schedule-view="multi-day"]');
  await until('Boolean(document.querySelector("[data-todo-multi-day]"))', 'Phone chooses multi-day from Todo menu');
  check(await evaluate('document.querySelector(\'[data-todo-multi-day-mode="all"]\').getAttribute("aria-pressed")==="true"'), 'Content preference survives leaving and returning');
  check(await count() === 3, 'Phone keeps three days regardless of its old saved preference'); await showNine();
  const firstBeforeSwipe = await evaluate('document.querySelector("[data-overview-date]").dataset.overviewDate');
  const verticalBeforeSwipe = await evaluate('document.querySelector("[data-overview-scroll]").scrollTop');
  await touchSwipe(1);
  await until(`document.querySelector('[data-overview-date]').dataset.overviewDate > '${firstBeforeSwipe}'`, 'Phone swipe advances actual dates');
  await delay(500);
  check(await evaluate(`Math.abs(document.querySelector('[data-overview-scroll]').scrollTop - ${verticalBeforeSwipe}) < 1`), 'Rebasing retains visible time');
  const firstAfterSwipe = await evaluate('document.querySelector("[data-overview-date]").dataset.overviewDate');
  await touchSwipe(-1);
  await until(`document.querySelector('[data-overview-date]').dataset.overviewDate < '${firstAfterSwipe}'`, 'Reverse swipe returns to preceding dates');
  check(await aligned(), 'Touch panning preserves alignment');
  await jump(dates.monthEnd); await showNine();
  await touchSwipe(1);
  await until(`document.querySelector('[data-overview-date]').dataset.overviewDate > '${dates.monthEnd}'`, 'Seamless touch swipe crosses month boundary');
  await delay(500);
  check(await evaluate(`(() => { const root=document.querySelector('[data-overview-horizontal]').getBoundingClientRect(); const visible=[...document.querySelectorAll('[data-overview-render-date]')].map(e=>e.getBoundingClientRect()).filter(b=>b.right>root.left+33&&b.left<root.right-1); return visible.length>=3 && Math.abs(visible[0].left-root.left-32)<2 && document.querySelectorAll('[data-overview-render-date]').length===17; })()`), 'Adjacent dates remain mounted and settle without gaps');
  await touchSwipe(1); await touchSwipe(-1); await touchSwipe(1);
  // Opposing gestures can cancel momentum; the final viewport must agree with
  // the committed range regardless of which direction ultimately wins.
  await until(`(() => {
    const root=document.querySelector('[data-overview-horizontal]').getBoundingClientRect();
    const first=document.querySelector('[data-overview-date]');
    const visible=[...document.querySelectorAll('[data-overview-render-date]')].find(element=>element.getBoundingClientRect().right>root.left+33);
    return visible?.dataset.overviewRenderDate===first.dataset.overviewDate&&Math.abs(first.getBoundingClientRect().left-root.left-32)<2;
  })()`, 'Rapid repeated gestures settle on the actual visible dates');
  await delay(500);
  const beforeVerticalSwipe = await evaluate('document.querySelector("[data-overview-date]").dataset.overviewDate');
  for(let step=0;step<=8;step++) {
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:step===0?'touchStart':'touchMove',touchPoints:[{x:200,y:650-step*25,id:1}]}); await delay(30);
  }
  await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await delay(650);
  check(await evaluate(`document.querySelector('[data-overview-date]').dataset.overviewDate === '${beforeVerticalSwipe}'`), 'Vertical time scrolling does not change dates');
  await openCalendar(); check(await evaluate('!document.querySelector("[data-overview-day-count]")&&!document.querySelector(".todo-date-picker").textContent.includes("展示天数")'), 'Phone date panel has no day-count section'); await click('[aria-label="关闭日期选择"]');
  win.setContentSize(320, 640); await delay(300); await showNine();
  check(await evaluate('document.documentElement.scrollWidth <= window.innerWidth && document.querySelector("[data-overview-navigation]").getBoundingClientRect().right <= window.innerWidth'), 'Header fits narrow phone');
  await capture('mobile-narrow'); win.setContentSize(1440, 900);
  await until('document.querySelectorAll("[data-overview-date]").length === 10', 'Desktop count is independent');
  await setCount(5); await showNine(); await capture('desktop-five-days');
  passed.push('Calendar day presets, independent ranges, phone Todo peer menu, two-way Chronicle cycle, native continuous swipes and 320px layout');
  console.log(JSON.stringify({ passed }, null, 2));
};

await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
setTimeout(() => { console.error('Multi-day smoke timeout'); app.exit(1); }, 180000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true, webPreferences: { backgroundThrottling: false, offscreen: true } });
  win.webContents.on('console-message', event => { if (event.level === 'error' || event.level === 3) console.error('RENDERER_ERROR=' + event.message); });
  try { await (${run.toString()})(win, ${JSON.stringify(origin)}, __dirname, ${JSON.stringify(seed.toString())}); }
  catch (error) { console.error(error); await fs.writeFile(path.join(__dirname, 'failure.png'), (await win.webContents.capturePage()).toPNG()); console.log('SCREENSHOTS=' + __dirname); app.exit(1); return; }
  console.log('SCREENSHOTS=' + __dirname); app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(createRequire(import.meta.url)('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); process.exitCode = 1; });
