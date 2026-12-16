import { clipboardFallback } from './clipboard.js';
import { labels } from './labels.js';
import { touch } from './touch.js';
import assert from 'node:assert/strict';
import { baseURL, browser, errors, open, url } from './session.js';
import { playback } from './playback.js';

const visibleViews = root => root.locator('[data-view][aria-hidden=false]').evaluateAll(nodes => nodes.map(n => n.dataset.view));

async function assertSceneFits(root) {
  const sizes = await root.locator('main').evaluate(async main => {
    // 단계나 층을 바꾼 뒤 ResizeObserver가 iframe 높이를 반영할 때까지 기다린다.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const embedded = window !== window.top;
    const panels = [...main.querySelectorAll('.perspectives, .details, layered-diagram [data-canvas]')];
    if (embedded) panels.push(document.documentElement);
    return {
      gap: embedded ? innerHeight - Math.ceil(main.getBoundingClientRect().height) : 0,
      overflow: panels.filter(el => el.scrollHeight > el.clientHeight).map(el => el.className || el.tagName)
    };
  });
  assert.deepEqual(sizes, { gap: 0, overflow: [] }, '그림과 설명에 별도 세로 스크롤이 없어야 한다');
}

async function libraryLogin(page, dark) {
  await page.goto('compare/#library-login');
  const frame = page.locator('#lesson iframe');
  await frame.scrollIntoViewIfNeeded();
  assert.equal(await page.locator('[data-capture]:visible').count(), 0);
  assert.equal(await page.locator('#full').evaluate(a => a.href), url('diagram/examples/library-login/'));
  const lesson = frame.contentFrame();
  const path = 'playback/examples/library-login/';
  assert.equal(await frame.getAttribute('src'), new URL(url(path)).pathname);
  assert.equal(await page.locator('#lesson a').evaluate(a => a.href), url(path));
  await lesson.locator('[data-select="roles"][aria-current=step]').waitFor();
  assert.equal(await lesson.locator('[data-select]').count(), 4);
  assert.equal(await lesson.locator('[data-speech]:visible').count(), 2);
  assert.equal(await lesson.locator('html').evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), dark);
  assert.ok((await lesson.locator('[data-canvas]').boundingBox()).height > 210);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await assertSceneFits(lesson);
  await lesson.locator('[data-select="submit"]').click();
  await lesson.locator('[data-packet][visibility="visible"]').first().waitFor();
  await assertSceneFits(lesson);
  await lesson.locator('[data-map-zoom]').click();
  await lesson.locator('.minimap').waitFor();
  await lesson.locator('[data-map-zoom]').click();
  assert.equal(page.url(), url('compare/#library-login'));
  assert.ok(!await page.evaluate(() => performance.getEntriesByType('resource').some(r => r.name.includes('isoflow.astro'))));
  await page.goto(path + '#library-login-playback-verify');
  await page.locator('[data-select=verify][aria-current=step]').waitFor();
  await assertSceneFits(page);
  await page.locator('[data-select=session]').click();
  await page.locator('[data-node=reader] [data-receipt][visibility=visible]').waitFor();
  assert.match(await page.locator('[data-knowledge=reader]').innerText(), /세션 쿠키/);
  assert.equal(page.url(), url(path + '#library-login-playback-session'));
}

async function layers(page) {
  await page.goto('diagram/examples/k8s-web/');
  const control = page.locator('[data-view=cluster] [role=button]').first();
  await control.press('Enter');
  await page.locator('[data-view=control-inside] [role=button]').click();
  assert.deepEqual(await visibleViews(page), ['cluster','control-inside','manager-inside']);
  await page.locator('[data-note=manager-inside]').waitFor();
  await assertSceneFits(page);
  assert.equal(await page.locator('[data-view=cluster] [data-connector]').first().evaluate(n => getComputedStyle(n).opacity), '0.45');
  await page.locator('[data-view=cluster] [role=button]').last().press('Space');
  assert.deepEqual(await visibleViews(page), ['cluster','worker-inside']);
  await control.click();
  assert.deepEqual(await visibleViews(page), ['cluster','control-inside']);
  await control.click();
  assert.deepEqual(await visibleViews(page), ['cluster']);
  await page.locator('[data-fit]').click();
  const drawing = page.locator('[data-drawing]');
  const width = (await drawing.boundingBox()).width;
  for (let i = 0; i < 3; i++) await page.locator('[data-in]').click();
  const zoomed = (await drawing.boundingBox()).width;
  assert.ok(zoomed > width);
  const preview = page.locator('.preview');
  await preview.waitFor();
  await preview.press('Home');
  const scroll = () => page.locator('[data-canvas]').evaluate(el => el.scrollLeft);
  assert.equal(await scroll(), 0);
  await page.waitForFunction(() => document.querySelector('.preview').ariaValueNow === '0');
  const mini = await preview.boundingBox();
  await preview.click({position:{x:mini.width - 5,y:mini.height/2}});
  const right = await scroll();
  assert.ok(right > 0);
  await page.waitForFunction(() => parseFloat(document.querySelector('.viewport').style.left) > 0);
  const frame = await page.locator('.viewport').boundingBox();
  await page.mouse.move(frame.x + frame.width/2, frame.y + frame.height/2);
  await page.mouse.down();
  await page.mouse.move(frame.x - mini.width / 2, frame.y + 5, {steps:8});
  await page.mouse.up();
  assert.ok(await scroll() < right);
  await page.locator('[data-out]').click();
  assert.ok((await drawing.boundingBox()).width < zoomed);
  await page.locator('[data-fit]').click();
  assert.ok(Math.abs((await drawing.boundingBox()).width - width) < 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function tools(page) {
  await page.goto('icons/#technology');
  const catalog = await (await page.request.get(url('icons.json'))).json();
  assert.equal(await page.locator('.card').count(), catalog.length);
  assert.equal(await page.locator('.card:visible').count(), catalog.filter(icon => icon.collection === 'Technology').length);
  await page.locator('input[type=search]').fill('redis');
  await page.locator('.card:visible').click();
  await page.locator('input[type=search]').fill('keycloak');
  await page.locator('.card:visible').click();
  await page.locator('#original').check();
  await page.locator('#export').click();
  const selected = JSON.parse(await page.locator('textarea').inputValue());
  assert.deepEqual(selected.map(i=>i.url).sort(), ['/isopacks/keycloak.svg','/isopacks/redis.svg']);
  await page.locator('#copy').click();
  await page.getByText('복사했습니다.').waitFor();
  const download = await page.locator('[download]').evaluate(a => a.href);
  assert.equal(download, url('icons.json'));
  await clipboardFallback(page);
  await page.goto('compare/#control-inside');
  await page.waitForFunction(() => [...document.images].every(i => i.naturalWidth > 0));
  assert.equal(await page.locator('#full').evaluate(a=>a.href), url('diagram/examples/k8s-web/'));
  await page.locator('summary').click();
  const frames = page.locator('details iframe');
  const first = frames.first().contentFrame(), second = frames.last().contentFrame();
  await second.locator('[data-canvas]').waitFor();
  const width = (await second.locator('[data-drawing]').boundingBox()).width;
  await assertSceneFits(first);
  await first.locator('[data-in]').click();
  await first.locator('[role=button]').first().click();
  assert.equal((await visibleViews(first)).length, 2);
  await assertSceneFits(first);
  await first.locator('[aria-expanded=true]').first().click();
  await assertSceneFits(first);
  assert.deepEqual(await visibleViews(second), ['cluster']);
  assert.equal((await second.locator('[data-drawing]').boundingBox()).width, width);
  await page.goto('isoflow/');
  await page.locator('#editor svg').first().waitFor();
}

try {
  const desktop = await open({viewport: {width:1440,height:960}, colorScheme:'light'});
  await libraryLogin(desktop, false);
  await labels(desktop);
  await layers(desktop);
  await tools(desktop);
  await playback(desktop);
  const mobile = await open({viewport: {width:390,height:844}, hasTouch:true, isMobile:true, colorScheme:'dark'});
  await libraryLogin(mobile, true);
  await labels(mobile);
  await layers(mobile);
  await touch(mobile);
  assert.deepEqual(errors, []);
  console.log('도서관 로그인 재생기와 독립 화면, 계층 전환, 미니맵, 반복 삽입, 아이콘, 편집기 확인', baseURL);
} finally {
  await browser.close();
}
