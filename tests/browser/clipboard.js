import assert from 'node:assert/strict';

// Loopback is a secure context even over HTTP. Serve the same local files under
// a reserved, non-loopback origin without making any external requests.
export async function clipboardFallback(page) {
  const origin = 'http://study.invalid';
  const local = new URL(page.url()).origin;
  await page.route(origin + '/**', async route => {
    // The catalog already loaded every SVG. Only the page and scripts are needed for copying.
    if (route.request().resourceType() === 'image') return route.fulfill({ status: 204 });
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({ response: await page.request.get(local + path) });
  });
  await page.goto(origin + new URL(page.url()).pathname + '#technology');
  assert.equal(await page.evaluate(() => navigator.clipboard), undefined);
  await page.locator('input[type=search]').fill('redis');
  await page.locator('.card:visible').click();
  await page.locator('#export').click();
  await page.locator('#copy').click();
  await page.getByText('복사했습니다.').waitFor();
  await page.evaluate(() => { document.execCommand = () => false; });
  await page.locator('#copy').click();
  await page.getByText('선택한 텍스트를 직접 복사하세요.').waitFor();
  assert.ok(await page.locator('textarea').evaluate(el =>
    el.value.length > 0 && el.selectionStart === 0 && el.selectionEnd === el.value.length));
}
