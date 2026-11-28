const {test, expect} = require('../../tools/playwright-test.cjs');
const {signIn} = require('./feature-demo.cjs');

test('the menu selector aligns its caption and caret with the theme selector', async ({page}) => {
  await page.setViewportSize({width: 1800, height: 800});
  await signIn(page);
  await expect(page.locator('.blade-navigation-row')).toBeVisible();
  const modulePath = '/menu-select-alignment.js';
  await page.route(url => url.pathname === modulePath, route => route.fulfill({
    contentType: 'text/javascript',
    body: 'export default app => app.menuSelects.register("test.period", {run() {}});',
  }));
  await page.route(url => url.pathname === '/' && !url.search, async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/(<script type="application\/json" id="blade-config">)([\s\S]*?)(<\/script>)/, (_, start, json, end) => {
      const config = JSON.parse(json);
      config.modules.push(modulePath);
      config.menuSelects = [{id: 'test.period', value: 'classic', options: [{id: 'classic', label: 'Current period'}]}];
      config.menuTrailing = ['select:test.period'];
      return start + JSON.stringify(config).replace(/</g, '\\u003c') + end;
    });
    await route.fulfill({response, body});
  });
  await page.reload();
  const custom = page.locator('.blade-navigation-row .blade-select-caption');
  const theme = page.locator('.blade-navigation-control button').filter({hasText: /^(Blade|Blade Night|Világos|Éjjeli)$/});
  await expect(custom).toBeVisible();
  const geometry = element => {
    const caret = element.querySelector('.dhx_toolbar-button__caret');
    const arrow = caret.getBoundingClientRect();
    const label = caret.previousElementSibling.getBoundingClientRect();
    return [arrow.y, arrow.height, arrow.x - label.right, label.y + label.height / 2];
  };
  const standard = await theme.evaluate(geometry);
  const actual = await custom.evaluate(geometry);
  actual.forEach((value, index) => expect(Math.abs(value - standard[index])).toBeLessThanOrEqual(1));
});
