const {test,expect}=require('../../tools/playwright-test.cjs');
const {execFileSync}=require('node:child_process');
const {start,errors,runtime}=require('./view-controls.cjs');
const {openMenu}=require('./feature-demo.cjs');
// A record Tree as a drop target for list rows (docs/toolkit.md#tree-drop, FB-0298). A fixture module hands `app` to
// the page, which mounts the feature demo's registry keys as a `Tree` with `drop` beside a `ListView` of the tasks
// created with `dragSource: true`: synthetic folders and documents. The page only records the `drop` events and the
// `canDrop` questions; it saves nothing, so the run changes no demo data.

/**
 * Mounts the tree ($drop: `{from, refuse}`, refusing the node named `refuse`; `"none"`: no `drop`) in a box of
 * $height px (else down to the window's foot) and, once, the task list beside it. Events go to `window.__drops`,
 * `canDrop` calls to `window.__asked`, the list's rows to `window.__rows`.
 */
const mount=(page,drop,height)=>page.evaluate(([drop,height])=>{
 const app=window.__bladeApp;
 const box=(id,left,width)=>{
  document.getElementById(id)?.remove();
  const element=document.createElement('div');element.id=id;
  Object.assign(element.style,{position:'fixed',left:left+'px',top:'110px',width:width+'px',zIndex:'5',background:'var(--dhx-background-primary, #fff)',...(height&&id==='drop-tree'?{height:height+'px'}:{bottom:'40px'})});
  document.body.append(element);return element;
 };
 window.__tree?.destroy();
 window.__drops=[];window.__asked=[];
 const options=drop==='none'?{}:{drop:{from:drop.from,canDrop:(row,records)=>{window.__asked.push([row.name,records.ids.length]);return row.name!==drop.refuse;}}};
 const tree=window.__tree=new app.components.Tree({view:'demo_registry_nodes',label:'name',initial:'none',...options});
 tree.on('drop',({row,records})=>window.__drops.push([row.name,records]));
 tree.mount(box('drop-tree',16,300));
 if(!window.__list){
  const list=window.__list=new app.components.ListView({view:'demo_tasks',dragSource:true,panel:false,mode:'table',preferencesKey:'tree-drop.tasks'});
  list.on('changed',({rows})=>{window.__rows=rows.map(row=>({id:String(row.id),title:String(row.title)}));});
  list.mount(box('drop-list',340,1000));
 }
},[drop,height]);
const node=(page,name)=>page.locator('#drop-tree').getByRole('treeitem',{name,exact:true});
/** The node's own row (its label, not its children). */
const label=(page,name)=>node(page,name).locator('.dhx_tree-list-item__text, .dhx_tree-template__wrapper').first();
/** The node's row carries Suite's drop mark (the folder row of a parent, the item of a leaf). */
const highlighted=(page,name)=>node(page,name).evaluate(item=>(item.querySelector(':scope > .dhx_tree-folder')??item).classList.contains('dhx_tree-drop--in-folder'));
const rows=page=>page.locator('#drop-list .dhx_grid-row');
/** The row's number cell: neither editable nor a mark, so a press there only starts the drag. */
const grab=(page,id)=>page.locator(`#drop-list .dhx_grid-row[data-dhx-id="${id}"] [data-dhx-col-id="_number"]`);
const drops=page=>page.evaluate(()=>window.__drops.splice(0));
/** Presses on $source and moves past Suite's drag threshold, then over $target in steps (a drag in progress). */
async function press(page,source){
 const a=await source.boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
 await page.mouse.move(a.x+a.width/2+20,a.y+a.height/2+5,{steps:5});
}
async function over(page,target){const b=await target.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:15});}
/** Requests of a resource action other than `list` and `get` (the framework's own `__` calls are left out). */
function writes(page){
 const list=[];
 page.on('request',request=>{
  if(!request.url().includes('blade=1'))return;
  let body;try{body=request.postDataJSON();}catch{return;}
  if(body?.action&&!body.action.startsWith('__')&&!['list','get'].includes(body.action))list.push(`${body.resource}.${body.action}`);
 });
 return list;
}

test('marked rows dropped on a node that takes them report one drop; a refusing node stays plain; hover opens a node; nothing changes',async({page})=>{
 const failures=errors(page),written=writes(page);
 await start(page);
 // Option checks: a wrong shape throws; a resource with or without canDrop is accepted.
 const thrown=await page.evaluate(()=>{
  const C=window.__bladeApp.components,attempt=drop=>{try{new C.Tree({view:'demo_registry_nodes',label:'name',drop}).destroy();return 'created';}catch(error){return error.constructor.name;}};
  return [attempt('demo_tasks'),attempt({}),attempt({from:''}),attempt({from:'demo_tasks',canDrop:true}),attempt({from:'demo_tasks'}),attempt({from:'demo_tasks',canDrop:()=>true})];
 });
 expect(thrown).toEqual(['TypeError','TypeError','TypeError','TypeError','created','created']);
 await mount(page,{from:'demo_tasks',refuse:'HKEY_LOCAL_MACHINE'});
 await expect(node(page,'HKEY_CURRENT_USER')).toBeVisible();
 await expect(rows(page).nth(2)).toBeVisible();
 const before=await page.evaluate(()=>window.__rows);
 const [first,second,third]=before.map(row=>row.id);
 // The source's grip says only that the row drags: what a drop does is the target's.
 await expect(page.locator(`#drop-list .dhx_grid-row[data-dhx-id="${first}"] .blade-drag-handle`)).toHaveAttribute('title','Húzható');

 // Two marked rows dragged by one of them onto a node that takes them: highlighted, then one drop with both ids.
 await page.getByRole('checkbox',{name:`Sor jelölése: ${first}`,exact:true}).check();
 await page.getByRole('checkbox',{name:`Sor jelölése: ${second}`,exact:true}).check();
 await press(page,grab(page,second));await over(page,label(page,'HKEY_CURRENT_USER'));
 await expect.poll(()=>highlighted(page,'HKEY_CURRENT_USER')).toBe(true);
 await page.mouse.up();
 expect(await drops(page)).toEqual([['HKEY_CURRENT_USER',{resource:'demo_tasks',ids:[first,second]}]]);
 await expect.poll(()=>highlighted(page,'HKEY_CURRENT_USER')).toBe(false);
 expect(await page.evaluate(()=>window.__asked.at(-1))).toEqual(['HKEY_CURRENT_USER',2]);

 // An unmarked row over a refusing node: no highlight; the collapsed node opens after a short hover, and its child,
 // which takes the row, is highlighted; back on the refusing node a release reports nothing.
 await expect(node(page,'HKEY_LOCAL_MACHINE')).toHaveAttribute('aria-expanded','false');
 await press(page,grab(page,third));await over(page,label(page,'HKEY_LOCAL_MACHINE'));
 await expect.poll(()=>page.evaluate(()=>window.__asked.at(-1))).toEqual(['HKEY_LOCAL_MACHINE',1]);
 expect(await highlighted(page,'HKEY_LOCAL_MACHINE')).toBe(false);
 await expect(node(page,'HKEY_LOCAL_MACHINE')).toHaveAttribute('aria-expanded','true');
 await expect(node(page,'SOFTWARE')).toBeVisible();
 expect(await highlighted(page,'HKEY_LOCAL_MACHINE')).toBe(false);
 await over(page,label(page,'SOFTWARE'));
 await expect.poll(()=>highlighted(page,'SOFTWARE')).toBe(true);
 await over(page,label(page,'HKEY_LOCAL_MACHINE'));
 await expect.poll(()=>highlighted(page,'SOFTWARE')).toBe(false);
 expect(await highlighted(page,'HKEY_LOCAL_MACHINE')).toBe(false);
 await page.mouse.up();
 expect(await drops(page)).toEqual([]);

 // Every matching record selected (the header checkbox): nothing takes the drag, as between lists.
 await page.locator('#drop-list').getByRole('checkbox',{name:'Az összes találat jelölése',exact:true}).click();
 await press(page,grab(page,first));await over(page,label(page,'HKEY_CURRENT_USER'));
 await page.waitForTimeout(300);
 expect(await highlighted(page,'HKEY_CURRENT_USER')).toBe(false);
 await page.mouse.up();
 expect(await drops(page)).toEqual([]);

 // Neither the source list nor the tree changed: the same rows, no task became a node, no write was sent.
 // (The grid draws only the rows in view: the loaded rows are the list's `changed` report.)
 expect(await page.evaluate(()=>window.__rows)).toEqual(before);
 for(const id of [first,second,third])await expect(page.locator(`#drop-list .dhx_grid-row[data-dhx-id="${id}"]`)).toHaveCount(1);
 const nodes=await page.locator('#drop-tree [role="treeitem"]').evaluateAll(items=>items.map(item=>item.getAttribute('aria-label')));
 expect(nodes.filter(name=>before.some(row=>row.title===name))).toEqual([]);
 expect(nodes).toContain('SOFTWARE');
 expect(written).toEqual([]);
 expect(failures).toEqual([]);
});

test('another resource or no drop option: no target; near its lower edge a target tree scrolls and the drop lands on the node now under the pointer',async({page})=>{
 const failures=errors(page),written=writes(page);
 await start(page);
 // Rows of another resource: no node is asked or highlighted, and nothing is reported.
 await mount(page,{from:'signage_assets'});
 await expect(node(page,'HKEY_CURRENT_USER')).toBeVisible();
 await expect(rows(page).first()).toBeVisible();
 const first=(await page.evaluate(()=>window.__rows))[0].id;
 await press(page,grab(page,first));await over(page,label(page,'HKEY_CURRENT_USER'));
 await page.waitForTimeout(300);
 expect(await highlighted(page,'HKEY_CURRENT_USER')).toBe(false);
 await page.mouse.up();
 expect(await page.evaluate(()=>[window.__drops,window.__asked])).toEqual([[],[]]);
 // A tree without `drop` is no target, as before: no highlight, and the hover opens nothing.
 await mount(page,'none');
 await expect(node(page,'HKEY_CURRENT_USER')).toBeVisible();
 await press(page,grab(page,first));await over(page,label(page,'HKEY_CURRENT_USER'));
 await page.waitForTimeout(1000);
 expect(await highlighted(page,'HKEY_CURRENT_USER')).toBe(false);
 await expect(node(page,'HKEY_CURRENT_USER')).toHaveAttribute('aria-expanded','false');
 await page.mouse.up();

 // A short target tree with every node open: dragged rows held in its lower edge band scroll it.
 await mount(page,{from:'demo_tasks',refuse:''},200);
 await expect(node(page,'HKEY_CURRENT_USER')).toBeVisible();
 await page.evaluate(()=>window.__tree.expandAll());
 const scroller=page.locator('#drop-tree .blade-tree');
 await expect.poll(()=>scroller.evaluate(element=>element.scrollHeight>element.clientHeight+200)).toBe(true);
 const box=await scroller.boundingBox(),x=box.x+box.width/2,y=box.y+box.height-8;
 const at=()=>page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[role="treeitem"]')?.getAttribute('aria-label'),[x,y]);
 const entered=await at();
 // The pointer stays still in the band until the tree reaches its end: the node the scroll brought under it is the
 // target, not the one where the band was entered.
 await press(page,grab(page,first));
 await page.mouse.move(x,y,{steps:15});
 await expect.poll(()=>scroller.evaluate(element=>element.scrollTop),{timeout:5000}).toBeGreaterThan(0);
 await expect.poll(()=>scroller.evaluate(element=>element.scrollTop+element.clientHeight>=element.scrollHeight-1),{timeout:30000}).toBe(true);
 await page.waitForTimeout(300);
 const under=await at();
 expect(under).not.toBe(entered);
 await expect.poll(()=>highlighted(page,under)).toBe(true);
 await page.mouse.up();
 expect(await drops(page)).toEqual([[under,{resource:'demo_tasks',ids:[first]}]]);
 expect(written).toEqual([]);
 expect(failures).toEqual([]);
});

// The feature demo's key browser (D8, docs/demos.md#d8-key-browser): a value dragged from the list onto another key
// moves there through the page's own saves. The run adds one prefixed value to `Environment` and removes it.
const prefix='td'+Date.now().toString(36),instance=process.env.BLADE_DEMO_INSTANCE||'demo';
const php=code=>execFileSync(process.env.BLADE_PHP||'php8.4',['-r',`$db=new PDO('sqlite:${runtime}/${instance}/features.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);$db->exec('PRAGMA busy_timeout=10000');${code}`],{encoding:'utf8'});
const cleanup=()=>php(`$db->exec("DELETE FROM demo_registry_values WHERE name LIKE '${prefix}%'");`);
test.afterAll(cleanup);

test('key browser: a value dropped on another key moves there; its own key does not take it',async({page})=>{
 const failures=errors(page);
 php(`$db->exec("INSERT INTO demo_registry_values(key_id,name,type,string_value) SELECT id,'${prefix} érték','REG_SZ','x' FROM demo_registry_keys WHERE name='Environment' AND parent_id=(SELECT id FROM demo_registry_keys WHERE name='HKEY_CURRENT_USER' AND parent_id='')");`);
 await start(page);
 await openMenu(page,'Kulcsböngésző','Feature demó');
 const tree=page.getByRole('tree',{name:'Kulcsok',exact:true}),key=name=>tree.getByRole('treeitem',{name,exact:true});
 const keyLabel=name=>key(name).locator('.dhx_tree-list-item__text, .dhx_tree-template__wrapper').first();
 const keyMarked=name=>key(name).evaluate(item=>(item.querySelector(':scope > .dhx_tree-folder')??item).classList.contains('dhx_tree-drop--in-folder'));
 await expect(key('HKEY_CURRENT_USER')).toBeVisible();
 await tree.focus();await page.keyboard.press('ArrowRight');
 await keyLabel('Environment').click();
 const values=page.getByRole('tabpanel',{name:'Értékek',exact:true}),value=values.locator('.dhx_grid-row').filter({hasText:`${prefix} érték`});
 await expect(value).toHaveCount(1);
 await expect(value.locator('.blade-drag-handle')).toHaveAttribute('title','Húzható');
 const where=()=>php(`echo $db->query("SELECT k.name FROM demo_registry_values v JOIN demo_registry_keys k ON k.id=v.key_id WHERE v.name='${prefix} érték'")->fetchColumn();`);
 // Over its own key nothing is marked; over HKEY_CURRENT_USER the key is marked and the drop moves the value there.
 await press(page,value.getByText(`${prefix} érték`,{exact:true}));
 await over(page,keyLabel('Environment'));
 await page.waitForTimeout(300);
 expect(await keyMarked('Environment')).toBe(false);
 await over(page,keyLabel('HKEY_CURRENT_USER'));
 await expect.poll(()=>keyMarked('HKEY_CURRENT_USER')).toBe(true);
 await page.mouse.up();
 await expect(page.locator('.blade-toast',{hasText:'1 érték áthelyezve ide: HKEY_CURRENT_USER.'})).toBeVisible();
 await expect.poll(where).toBe('HKEY_CURRENT_USER');
 await expect(value).toHaveCount(0);
 await keyLabel('HKEY_CURRENT_USER').click();
 await expect(value).toHaveCount(1);
 expect(failures).toEqual([]);
});
