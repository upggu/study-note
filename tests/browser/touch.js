import assert from 'node:assert/strict';

// CDP uses top-level viewport coordinates, including for gestures inside frames.
async function gesture(page, from, to) {
  const session = await page.context().newCDPSession(page);
  const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  try {
    await send('touchStart', from.map((point, id) => ({ id, ...point })));
    for (let i = 1; i <= 5; i++) {
      await send('touchMove', from.map(({ x, y }, id) => ({
        id, x: x + (to[id].x - x) * i / 5, y: y + (to[id].y - y) * i / 5
      })));
    }
    // Pause before release so momentum cannot carry into the next assertion.
    await page.waitForTimeout(120);
    await send('touchEnd', []);
  } finally {
    await session.detach();
  }
}

async function pinchAndPan(page, root) {
  const canvas = root.locator('[data-canvas]');
  const drawing = canvas.locator('svg').first();
  const before = await drawing.boundingBox();
  const x = before.x + before.width / 2, y = before.y + before.height / 2;
  const pinch = d => [{ x, y: y - d }, { x, y: y + d }];
  await gesture(page, pinch(30), pinch(75));
  assert.ok((await drawing.boundingBox()).width > before.width * 2, '두 손가락으로 그림 확대');
  const left = await canvas.evaluate(el => el.scrollLeft);
  await gesture(page, [{ x, y }], [{ x: x - 65, y }]);
  assert.ok(await canvas.evaluate(el => el.scrollLeft) > left, '확대 후 한 손가락으로 그림 이동');
  await gesture(page, pinch(60), pinch(40));
  const smaller = (await drawing.boundingBox()).width;
  assert.ok(smaller > before.width && smaller < before.width * 2, '두 손가락으로 그림 축소');
  await root.locator('[data-map-zoom], [data-fit]').click();
  assert.ok(Math.abs((await drawing.boundingBox()).width - before.width) < 1, '전체 보기 복원');
}

export async function frameSwipes(page, frame) {
  await frame.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const canvas = frame.contentFrame().locator('[data-canvas]');
  await canvas.waitFor();
  for (const dy of [100, -100]) {
    const before = await frame.evaluate(el => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      return scrollY;
    });
    await canvas.evaluate((_, dy) => scrollTo(0, dy > 0 ? 0 : document.documentElement.scrollHeight), dy);
    const box = await canvas.boundingBox();
    const frameBox = await frame.boundingBox();
    const x = box.x + box.width / 2;
    const y = (Math.max(frameBox.y, box.y) + Math.min(frameBox.y + frameBox.height, box.y + box.height)) / 2;
    assert.ok(y > frameBox.y && y < frameBox.y + frameBox.height, 'iframe 안의 그림에서 스와이프 시작');
    await gesture(page, [{ x, y }], [{ x, y: y + dy }]);
    const after = await page.evaluate(() => scrollY);
    assert.ok((before - after) * Math.sign(dy) > 20,
      'iframe ' + (dy > 0 ? '위' : '아래') + ' 끝에서 본문 스크롤 ' + before + ' → ' + after);
  }
}

export async function touch(page) {
  for (const path of ['diagram/examples/k8s-web/', 'playback/examples/product-query/']) {
    await page.goto(path);
    // Give short standalone examples enough content below the canvas to scroll.
    await page.evaluate(() => { document.body.style.paddingBottom = '80vh'; });
    await pinchAndPan(page, page);
    const { x, y, width, height } = await page.locator('[data-canvas]').boundingBox();
    const start = { x: x + width / 2, y: y + height / 2 };
    const top = await page.evaluate(() => scrollY);
    await gesture(page, [start], [{ ...start, y: start.y - 100 }]);
    assert.ok(await page.evaluate(() => scrollY) > top + 20, '독립 화면에서 문서 스크롤');

    await page.mouse.move(start.x, start.y - 80);
    await page.mouse.wheel(0, -100);
    await page.waitForFunction(y => scrollY < y + 20, top);
    const drawing = page.locator('[data-canvas] svg').first();
    const original = (await drawing.boundingBox()).width;
    for (const key of ['Control', 'Meta']) {
      await drawing.hover();
      await page.keyboard.down(key);
      await page.mouse.wheel(0, -120);
      await page.keyboard.up(key);
      await page.waitForFunction(w => document.querySelector('[data-canvas] svg').clientWidth > w, original + 10);
      await page.locator('[data-map-zoom], [data-fit]').click();
    }

    await page.evaluate(() => {
      const frame = document.createElement('iframe');
      frame.src = location.href;
      frame.style.cssText = 'display:block; width:100%; height:480px; border:0; margin-block:100vh';
      document.body.append(frame);
      frame.scrollIntoView({ block: 'center' });
    });
    const frame = page.locator('iframe').last();
    await pinchAndPan(page, frame.contentFrame());
    await frameSwipes(page, frame);
  }
}
