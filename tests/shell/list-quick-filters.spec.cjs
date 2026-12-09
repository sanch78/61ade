const {test,expect}=require('../../tools/playwright-test.cjs');
const {execFileSync}=require('node:child_process');
const {signIn,openMenu}=require('./feature-demo.cjs');
// A page's own filter dialog button and quick filters on a scoped list (FB-0296, docs/toolkit.md#listview,
// docs/demos.md#d14-message-list): `Üzenetek` lists one folder through a scoped ListView. `Szűrés…` opens the list's
// own dialog (`openFilters`), `Olvasatlan` and `Érkezés` change one condition each (`setFilter`), the bar follows the
// list's conditions (`filter`). The browser runs in Budapest on 2026-10-26, so `Tegnap` is the 25-hour 2026-10-25
// (2026-10-24 22:00Z to 2026-10-25 23:00Z). The run adds prefixed rows and removes them.
const p='qf'+Date.now().toString(36);
const runtime=process.env.BLADE_TMP_DIR||'tmp',instance=process.env.BLADE_DEMO_INSTANCE||'demo';
const php=code=>execFileSync(process.env.BLADE_PHP||'php8.4',['-r',`$db=new PDO('sqlite:${runtime}/${instance}/features.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);$db->exec('PRAGMA busy_timeout=10000');${code}`],{encoding:'utf8'});
const insert=rows=>php(`$q=$db->prepare("INSERT INTO demo_messages(folder,subject,sender,unread,received_at) VALUES (?,?,'qf@example.test',?,?)");foreach(${JSON.stringify(rows).replace(/\$/g,'\\$')} as $r)$q->execute($r);`);
const YESTERDAY='2026-10-24T22:00:00.000Z/2026-10-25T23:00:00.000Z',TODAY='2026-10-25T23:00:00.000Z/2026-10-26T23:00:00.000Z';
test.describe.configure({mode:'serial'});
test.use({timezoneId:'Europe/Budapest',locale:'hu-HU'});
test.beforeAll(()=>{
 php(`$db->exec("DELETE FROM demo_messages WHERE subject LIKE '${p}%'");`);
 insert([['inbox',`${p} jelentés előtte`,1,'2026-10-24 21:59:59'],['inbox',`${p} jelentés kezdet`,1,'2026-10-24 22:00:00'],['inbox',`${p} jelentés késő`,1,'2026-10-25 22:30:00'],
  ['inbox',`${p} jelentés vég`,1,'2026-10-25 23:00:00'],['inbox',`${p} jelentés olvasott`,0,'2026-10-25 10:00:00'],['inbox',`${p} egyéb`,1,'2026-10-25 10:00:00'],
  ['inbox',`${p} jelentés ma`,1,'2026-10-26 08:00:00'],['inbox',`${p} jelentés holnap`,1,'2026-10-26 23:00:00'],['archive',`${p} jelentés archív`,1,'2026-10-25 12:00:00'],
  // 120 more of yesterday: the matching rows take two windows of 100.
  ...Array.from({length:120},(_,i)=>['inbox',`${p} jelentés tömeg ${String(i).padStart(3,'0')}`,1,`2026-10-25 ${String(1+Math.floor(i/60)).padStart(2,'0')}:${String(i%60).padStart(2,'0')}:00`])]);
});
test.afterAll(()=>php(`$db->exec("DELETE FROM demo_messages WHERE subject LIKE '${p}%'");`));

/** Every list read of the messages (request values and answer), in order. */
const reads=page=>{
 const log=[];
 page.on('response',async response=>{
  let body;try{body=response.request().postDataJSON();}catch{return;}
  if(body?.resource!=='demo_messages'||body?.action!=='list')return;
  try{log.push({values:body.values,data:(await response.json()).data});}catch{}
 });
 return log;
};
const bar=page=>page.getByRole('toolbar',{name:'Üzenetek',exact:true});
const dialog=page=>page.locator('.dhx_window').filter({has:page.getByRole('button',{name:'Alaphelyzet',exact:true})});
const rows=page=>page.locator('.dhx_grid-row, .blade-grid-card');
const row=(page,subject)=>rows(page).filter({hasText:subject});
async function open(page,email){
 await page.clock.setFixedTime(new Date('2026-10-26T09:00:00Z'));
 await signIn(page,email);
 await openMenu(page,'Üzenetek','Feature demó');
 await expect(bar(page)).toBeVisible();
}
/** Waits until the latest read requested $filters, returns it. */
async function requested(log,filters){
 await expect.poll(()=>log.at(-1)?.values.filters).toEqual(filters);
 return log.at(-1);
}

test('desktop: the dialog from the page toolbar, quick filters that keep it, day boundaries, scope, pages and live updates',async({page})=>{
 const failures=[];page.on('pageerror',error=>failures.push(error.message));
 await page.setViewportSize({width:1366,height:900});
 const log=reads(page);
 await open(page);
 // The dialog: the declared filters, not the folder (the scope) nor the arrival (a time range); Cancel changes nothing.
 await bar(page).getByRole('button',{name:'Szűrés…',exact:true}).click();
 await expect(dialog(page)).toBeVisible();
 for(const label of ['Tárgy','Feladó','Olvasatlan'])await expect(dialog(page).getByLabel(label,{exact:true})).toBeVisible();
 for(const label of ['Mappa','Érkezett'])await expect(dialog(page).getByLabel(label,{exact:true})).toHaveCount(0);
 const before=log.length;
 await dialog(page).getByRole('button',{name:'Mégse',exact:true}).click();
 await expect(dialog(page)).toHaveCount(0);
 expect(log.length).toBe(before);
 // Apply: the subject condition, scoped to the folder; the header filter shows it too.
 await bar(page).getByRole('button',{name:'Szűrés…',exact:true}).click();
 await dialog(page).getByLabel('Tárgy',{exact:true}).fill(`${p} jelentés`);
 await dialog(page).getByRole('button',{name:'Szűrés',exact:true}).click();
 let read=await requested(log,{subject:`${p} jelentés`});
 expect(read.values.scope).toEqual({field:'folder',value:'inbox'});
 expect(read.data.matched).toBe(127);
 await expect(page.getByRole('textbox',{name:'Szűrés: Tárgy'})).toHaveValue(`${p} jelentés`);
 // Unread keeps the subject; yesterday keeps both.
 await bar(page).getByRole('button',{name:'Olvasatlan',exact:true}).click();
 read=await requested(log,{subject:`${p} jelentés`,unread:'1'});
 expect(read.data.matched).toBe(126);
 await bar(page).getByRole('button',{name:'Tegnap',exact:true}).click();
 read=await requested(log,{subject:`${p} jelentés`,unread:'1',received_at:YESTERDAY});
 expect(read.values.scope).toEqual({field:'folder',value:'inbox'});
 // The 25-hour day: its first second and its late evening hour in, the evening before and the next midnight out.
 expect(read.data.matched).toBe(122);
 await expect(row(page,`${p} jelentés késő`)).toBeVisible();
 // The second window: scrolled to the end, the day's first message ends the list, still only this folder.
 const subjects=new Set(read.data.items.map(item=>item.subject));
 for(let i=0;i<20&&!(await row(page,`${p} jelentés kezdet`).isVisible());i++){
  await page.locator('.dhx_grid-body').first().evaluate(body=>{body.scrollTop=body.scrollHeight;});await page.waitForTimeout(250);
 }
 await expect(row(page,`${p} jelentés kezdet`)).toBeVisible();
 for(const entry of log.filter(entry=>JSON.stringify(entry.values.filters)===JSON.stringify(read.values.filters)))for(const item of entry.data.items)subjects.add(item.subject);
 expect(subjects.size).toBe(122);
 for(const out of ['előtte','vég','olvasott','ma','holnap','archív'])expect(subjects.has(`${p} jelentés ${out}`)).toBe(false);
 expect(log.filter(entry=>entry.values.cursor).length).toBeGreaterThan(0);
 expect(log.every(entry=>entry.values.scope?.value==='inbox')).toBe(true);
 // Live: a new message of the day in this folder appears; one of another folder or of today does not; a read one leaves.
 await page.locator('.dhx_grid-body').first().evaluate(body=>{body.scrollTop=0;});
 insert([['inbox',`${p} jelentés élő`,1,'2026-10-25 22:45:00'],['archive',`${p} jelentés élő archív`,1,'2026-10-25 22:46:00'],['inbox',`${p} jelentés élő ma`,1,'2026-10-25 23:10:00']]);
 // The list keeps the rows in view when one arrives above them: back to the top to see it.
 await expect(async()=>{
  await page.locator('.dhx_grid-body').first().evaluate(body=>{body.scrollTop=0;});
  await expect(row(page,`${p} jelentés élő`).first()).toBeVisible({timeout:1000});
 }).toPass({timeout:20000});
 await expect(row(page,`${p} jelentés élő archív`)).toHaveCount(0);
 await expect(row(page,`${p} jelentés élő ma`)).toHaveCount(0);
 php(`$db->exec("UPDATE demo_messages SET unread=0 WHERE subject='${p} jelentés késő'");`);
 await expect(row(page,`${p} jelentés késő`)).toHaveCount(0,{timeout:20000});
 // Today: its midnight in (the day before's end), tomorrow's out.
 await bar(page).getByRole('button',{name:'Ma',exact:true}).click();
 read=await requested(log,{subject:`${p} jelentés`,unread:'1',received_at:TODAY});
 expect(read.data.items.map(item=>item.subject).sort()).toEqual([`${p} jelentés vég`,`${p} jelentés élő ma`,`${p} jelentés ma`].sort());
 // The toolbar follows the list: Reset in the dialog removes every condition and releases both quick filters.
 await bar(page).getByRole('button',{name:'Szűrés…',exact:true}).click();
 await expect(dialog(page).getByLabel('Tárgy',{exact:true})).toHaveValue(`${p} jelentés`);
 await dialog(page).getByRole('button',{name:'Alaphelyzet',exact:true}).click();
 await requested(log,{});
 await expect(bar(page).getByRole('button',{name:'Olvasatlan',exact:true})).toHaveAttribute('aria-pressed','false');
 await expect(bar(page).getByRole('button',{name:'Bármikor',exact:true})).toHaveAttribute('aria-pressed','true');
 // Another folder keeps the conditions and lists only its own messages.
 await bar(page).getByRole('button',{name:'Olvasatlan',exact:true}).click();
 await bar(page).getByRole('button',{name:'Tegnap',exact:true}).click();
 await requested(log,{unread:'1',received_at:YESTERDAY});
 await bar(page).getByRole('button',{name:'Mappa: Beérkezett'}).click();
 await page.getByRole('menuitemradio',{name:'Archívum',exact:true}).click();
 await expect.poll(()=>log.at(-1)?.values.scope?.value).toBe('archive');
 read=log.at(-1);
 expect(read.values.filters).toEqual({unread:'1',received_at:YESTERDAY});
 expect(read.data.items.map(item=>item.subject).filter(subject=>subject.startsWith(p)).sort()).toEqual([`${p} jelentés archív`,`${p} jelentés élő archív`]);
 await expect(bar(page).getByRole('button',{name:'Tegnap',exact:true})).toHaveAttribute('aria-pressed','true');
 expect(failures).toEqual([]);
});

test('phone: the same dialog from the page toolbar over the cards',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const log=reads(page);
 await open(page);
 await bar(page).getByRole('button',{name:'Szűrés…',exact:true}).click();
 await expect(dialog(page)).toBeVisible();
 const box=await dialog(page).boundingBox();
 expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);expect(box.y+box.height).toBeLessThanOrEqual(844);
 for(const label of ['Mappa','Érkezett'])await expect(dialog(page).getByLabel(label,{exact:true})).toHaveCount(0);
 await dialog(page).getByLabel('Tárgy',{exact:true}).fill(`${p} jelentés vég`);
 await dialog(page).getByRole('button',{name:'Szűrés',exact:true}).click();
 const read=await requested(log,{subject:`${p} jelentés vég`});
 expect(read.data.items.map(item=>item.subject)).toEqual([`${p} jelentés vég`]);
 const card=page.locator('.blade-grid-card').filter({hasText:`${p} jelentés vég`});
 await expect(card).toBeVisible();
 // The scope field is implied: no `Mappa` line on the card (FB-0297).
 await expect(card).toContainText('Tárgy');
 await expect(card).not.toContainText('Mappa');
});

test('field permissions: the reader gets no input for a field it may not read',async({page})=>{
 await page.setViewportSize({width:1366,height:900});
 await open(page,'reader@example.test');
 await bar(page).getByRole('button',{name:'Szűrés…',exact:true}).click();
 await expect(dialog(page).getByLabel('Tárgy',{exact:true})).toBeVisible();
 await expect(dialog(page).getByLabel('Feladó',{exact:true})).toHaveCount(0);
});
