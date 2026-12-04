const { test, expect } = require('../../tools/playwright-test.cjs');
// The full menu fits at WIDE; the content-sized navigation controls leave more room than fixed slots (FB-0122).
const WIDE = { width: 1720, height: 900 };
async function login(page, name = 'demo@example.test', enter = false) {
    await page.goto('/');
    await page.getByLabel('E-mail', { exact: true }).fill(name);
    await page.getByLabel(/Jelszó/).fill('61ade-demo');
    if (enter) await page.getByLabel(/Jelszó/).press('Enter');
    else await page.getByRole('button', { name: 'Bejelentkezés', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Bejelentkezés', exact: true })).toHaveCount(0);
}
test('framework creates DHTMLX login and menu, with an empty workspace', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(WIDE);
    await page.goto('/');
    await expect(page.getByRole('dialog', { name: 'Bejelentkezés' })).toBeVisible();
    expect(await page.locator('#blade-config').evaluate(e => JSON.parse(e.textContent).menu)).toBeUndefined();
    await login(page, 'demo@example.test', true);
    await expect(page.locator('.blade-workspace')).toHaveText('');
    const footer = page.locator('.blade-session-bar');
    await expect(footer).toHaveCount(1);
    await expect(footer).toContainText('Demo User');
    await expect(footer).toContainText('61ade feature demó 0.2.0');
    const menuBox = await page.getByRole('menuitem', { name: 'Kijelentkezés', exact: true }).boundingBox();
    expect(menuBox.y).toBeLessThan(40);
    const userBox = await footer.getByText('Demo User', { exact: true }).boundingBox();
    const applicationBox = await footer.getByText('61ade feature demó 0.2.0', { exact: true }).boundingBox();
    expect(userBox.x).toBeLessThan(applicationBox.x);
    const footerBox = await footer.boundingBox();
    expect(footerBox.y + footerBox.height).toBe(page.viewportSize().height);
    for (const box of [userBox, applicationBox]) {
        expect(box.y).toBeGreaterThanOrEqual(footerBox.y);
        expect(box.y + box.height).toBeLessThanOrEqual(footerBox.y + footerBox.height);
    }
    await page.getByRole('menuitem', { name: /^Nyilvántartás/ }).click();
    await expect(page.getByRole('menuitem', { name: 'Dokumentumok', exact: true })).toHaveAttribute('aria-disabled', 'true');
    await page.getByRole('menuitem', { name: 'Kijelentkezés', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Bejelentkezés' })).toBeVisible();
    expect(errors).toEqual([]);
});
test('where the full menu fits, the row is full from its first render after sign-in', async ({ page }) => {
    // The first fit measures the labels in the menu's own font, not the page default: no `Menü` for a frame.
    await page.setViewportSize({ width: 1500, height: 900 });
    await page.addInitScript(() => { new MutationObserver(() => { if (document.querySelector('[data-dhx-id="blade-main-menu"]')) window.__compactMenu = true; }).observe(document, { childList: true, subtree: true }); });
    await login(page);
    await expect(page.getByRole('menuitem', { name: 'Kijelentkezés', exact: true })).toBeVisible();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__compactMenu ?? false)).toBe(false);
});
test('definitions control authorization; hashes cannot open a module', async ({ page }) => {
    await login(page, 'viewer@example.test');
    await page.getByRole('menuitem', { name: /^Nyilvántartás/ }).click();
    await expect(page.getByRole('menuitem', { name: 'Dokumentumok', exact: true })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Tagok', exact: true })).toHaveCount(0);
    await page.goto('/#members');
    await expect(page.locator('.blade-workspace')).toHaveText('');
    const config = await page.locator('#blade-config').textContent();
    expect(config).not.toMatch(/password_hash|can_manage|members/);
});
test('login remains a usable DHTMLX window at phone width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const box = await page.getByRole('dialog', { name: 'Bejelentkezés' }).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await login(page);
    await expect(page.getByRole('menuitem', { name: 'Kijelentkezés', exact: true })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Menü', exact: true }).click();
    await expect(page.getByRole('menuitem', { name: /^Nyilvántartás/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Kijelentkezés', exact: true })).toBeVisible();
    await page.setViewportSize(WIDE);
    await expect(page.getByRole('menuitem', { name: 'Menü', exact: true })).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: /^Nyilvántartás/ })).toBeVisible();
    await expect(page.locator('.blade-workspace')).toHaveText('');
    await page.setViewportSize({width:390,height:844});await page.getByRole('menuitem',{name:'Menü',exact:true}).click();await page.getByRole('menuitem',{name:'Kijelentkezés',exact:true}).click();await expect(page.getByRole('dialog',{name:'Bejelentkezés',exact:true})).toBeVisible();
});
test('compact desktop menu shows the open feature\'s siblings beside Menü', async ({ page }) => {
    // Below the full menu's width, with room for Menü, the demo's menu command and the five Digitális kijelző siblings.
    await page.setViewportSize({ width: 1300, height: 800 });
    await login(page);
    // The demo's menu-row command `Munkaasztal` (docs/shell.md#menu-commands) follows `Menü` on every view.
    const top = page.locator('.blade-navigation-row .dhx_menu-nav > li:not(.blade-menu-command) > button');
    const current = page.locator('.blade-navigation-row .dhx_menu-nav > li.blade-menu-current');
    const order = () => page.locator('.blade-navigation-row .dhx_menu-nav > li > button').evaluateAll(buttons => buttons.map(button => button.dataset.dhxId));
    await expect(page.getByRole('menuitem', { name: 'Menü', exact: true })).toBeVisible();
    await expect(top).toHaveCount(1);
    await expect.poll(order).toEqual(['blade-main-menu', 'command:demo.workbench']);
    await page.goto('/#view=signage_assets');
    // `Menü` may carry the attention badge of the demo's pending approvals (view.attention).
    await expect(top).toHaveText([/^Menü\d*$/, 'Médiatár', 'Alapértelmezett tartalom', 'Lejátszási listák', 'Műsorterv', 'Napi műsor']);
    await expect(current).toHaveText(['Médiatár']);
    expect((await order()).slice(0, 2)).toEqual(['blade-main-menu', 'command:demo.workbench']);
    await top.filter({ hasText: 'Műsorterv' }).click();
    await expect(page).toHaveURL(/#view=signage_schedule$/);
    await expect(current).toHaveText(['Műsorterv']);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(top).toHaveText([/^Menü\d*$/]);
});
test('invalid login returns to the DHTMLX form with safe feedback', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('E-mail', { exact: true }).fill('demo@example.test');
    await page.getByLabel(/Jelszó/).fill('incorrect');
    await page.getByRole('button', { name: 'Bejelentkezés', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Bejelentkezés' })).toBeVisible();
    await expect(page.getByText('Hibás felhasználónév vagy jelszó, illetve nem elérhető fiók.', { exact: true })).toBeVisible();
    await page.locator('[data-blade-dialog-action=ok]').click();
    await expect(page.getByLabel(/Jelszó/)).toHaveValue('');
});

test('Blade is the default and explicit theme choices survive reload', async ({ page }) => {
    await login(page);
    await expect(page.locator('html')).toHaveAttribute('data-dhx-theme', 'blade');
    await expect(page.getByRole('button', { name: 'Blade', exact: true })).toBeVisible();
    // The status bar sits on the Blade canvas gradient (themes/blade.css).
    const canvas = await page.locator('.blade-session-bar').evaluate(e => getComputedStyle(e).backgroundImage);
    expect(canvas).toContain('linear-gradient');
    await page.getByRole('button', { name: 'Blade', exact: true }).click();
    await page.getByText('Éjjeli', { exact: true }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-dhx-theme', 'dark');
    await page.getByRole('button', { name: 'Éjjeli', exact: true }).click();
    await page.getByText('Blade', { exact: true }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-dhx-theme', 'blade');
    await page.screenshot({path: require('node:path').join(process.env.BLADE_TMP_DIR || 'tmp','blade-shell.png')});
});

test('flat main-menu tabs fit their row in all skins and underline the open view\'s section',async({page})=>{
 await page.setViewportSize(WIDE);
 await login(page);
 await page.goto('/#view=signage_assets');
 await expect(page.locator('.blade-navigation-row .dhx_menu-nav > li.blade-menu-current')).toHaveText(['Digitális kijelző']);
 for(const [theme,label] of [['blade','Blade'],['light','Világos'],['dark','Éjjeli']]){
  await page.getByRole('button',{name:/^(Blade|Blade Night|Világos|Éjjeli)$/}).click();await page.getByText(label,{exact:true}).last().click();
  const button=page.getByRole('button',{name:label,exact:true});await button.hover();
  const surface=await page.getByRole('menuitem',{name:/^Nyilvántartás/}).evaluate(e=>{
   const style=getComputedStyle(e),box=e.getBoundingClientRect(),row=e.closest('.blade-navigation-row').getBoundingClientRect();
   return {border:style.borderTopWidth,background:style.backgroundColor,image:style.backgroundImage,shadow:style.boxShadow,top:box.top,bottom:box.bottom,rowTop:row.top,rowBottom:row.bottom};
  });
  expect(surface.border).toBe('0px');expect(surface.background).toBe('rgba(0, 0, 0, 0)');expect(surface.shadow).toBe('none');expect(surface.image).toBe('none');
  expect(surface.top).toBeGreaterThanOrEqual(surface.rowTop);expect(surface.bottom).toBeLessThanOrEqual(surface.rowBottom);
  const underline=await page.getByRole('menuitem',{name:/^Digitális kijelző/}).evaluate(e=>{
   const after=getComputedStyle(e,'::after');
   return {height:after.height,color:after.backgroundColor,icon:getComputedStyle(e.querySelector('.dhx_menu-button__icon')).color};
  });
  expect(underline.height).toBe('3px');expect(underline.color).not.toBe('rgba(0, 0, 0, 0)');expect(underline.icon).toBe(underline.color);
  for(const separator of await page.locator('.blade-navigation-row [role="separator"]').all()){
   const separatorBox=await separator.boundingBox();expect(separatorBox.width).toBe(1);expect(separatorBox.height).toBeGreaterThan(12);
   expect(await separator.evaluate(e=>getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  }
  const bounds=await button.evaluate(element=>{
   const row=element.closest('.blade-navigation-row'),outer=row.getBoundingClientRect(),button=element.getBoundingClientRect(),menu=row.querySelector('.dhx_menu-nav').getBoundingClientRect();
   return {top:outer.top,bottom:outer.bottom,buttonTop:button.top,buttonBottom:button.bottom,menuBottom:menu.bottom,border:parseFloat(getComputedStyle(row).borderBottomWidth)};
  });
  expect(bounds.buttonTop).toBeGreaterThanOrEqual(bounds.top);expect(bounds.buttonBottom).toBeLessThanOrEqual(bounds.bottom);expect(bounds.menuBottom).toBe(bounds.bottom-bounds.border);
  await page.screenshot({path:require('node:path').join(process.env.BLADE_TMP_DIR,'shell-hover-'+theme+'.png')});
 }
});
