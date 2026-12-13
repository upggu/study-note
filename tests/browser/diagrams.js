import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { playback } from './playback.js';

const baseURL = process.env.STUDY_URL ?? 'http://localhost:4321/';
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL });
const errors = [];
const url = path => new URL(path, baseURL).href;
const visibleViews = root => root.locator('[data-view][aria-hidden=false]').evaluateAll(nodes => nodes.map(n => n.dataset.view));

async function open(options) {
  const page = await browser.newPage({ baseURL, ...options });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => {
    if (r.url().startsWith(baseURL) && r.status() >= 400) errors.push(r.url());
  });
  return page;
}

async function sso(page, dark) {
  await page.goto('compare/');
  await page.locator('#lesson summary').click();
  const frame = page.locator('iframe[title*=SSO]');
  await frame.scrollIntoViewIfNeeded();
  const lesson = frame.contentFrame();
  const path = 'playback/examples/keycloak-sso/';
  assert.equal(await frame.getAttribute('src'), new URL(url(path)).pathname);
  assert.equal(await page.locator('#lesson .lesson-page a').evaluate(a => a.href), url(path));
  await lesson.locator('[data-select="trust"][aria-current=step]').waitFor();
  assert.equal(await lesson.locator('[data-select]').count(), 7);
  assert.equal(await lesson.locator('[data-speech]:visible').count(), 2);
  assert.equal(await lesson.locator('html').evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), dark);
  assert.ok((await lesson.locator('[data-canvas]').boundingBox()).height > 210);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await lesson.locator('[data-select="open"]').click();
  await lesson.locator('[data-packet][visibility="visible"]').first().waitFor();
  await lesson.locator('[data-map-zoom]').click();
  await lesson.locator('.minimap').waitFor();
  await lesson.locator('[data-map-zoom]').click();
  assert.equal(page.url(), url('compare/'));
  assert.ok(!await page.evaluate(() => performance.getEntriesByType('resource').some(r => r.name.includes('isoflow.astro'))));
  await page.goto(path + '#keycloak-sso-playback-callback');
  await page.locator('[data-select=callback][aria-current=step]').waitFor();
  await page.locator('[data-select=session]').click();
  await page.locator('[data-node=browser] [data-receipt][visibility=visible]').waitFor();
  assert.match(await page.locator('[data-knowledge=browser]').innerText(), /서비스 세션 쿠키/);
  assert.equal(page.url(), url(path + '#keycloak-sso-playback-session'));
}

async function layers(page) {
  await page.goto('diagram/examples/k8s-web/');
  const control = page.locator('[data-view=cluster] [role=button]').first();
  await control.press('Enter');
  await page.locator('[data-view=control-inside] [role=button]').click();
  assert.deepEqual(await visibleViews(page), ['cluster','control-inside','manager-inside']);
  await page.locator('[data-note=manager-inside]').waitFor();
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

async function touch(page) {
  const session = await page.context().newCDPSession(page);
  const canvas = page.locator('[data-canvas]');
  const drawing = page.locator('[data-drawing]');
  const before = await drawing.boundingBox();
  const y = before.y + before.height / 2;
  const send = (type, xs) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: xs.map((x, id) => ({ id, x, y }))
  });
  await send('touchStart', [155, 235]);
  await send('touchMove', [105, 285]);
  await send('touchEnd', []);
  await page.waitForFunction(w => document.querySelector('[data-drawing]').clientWidth > w * 1.5, before.width);
  const left = await canvas.evaluate(c => c.scrollLeft);
  await send('touchStart', [205]);
  await send('touchMove', [135]);
  await send('touchEnd', []);
  await page.waitForFunction(x => document.querySelector('[data-canvas]').scrollLeft > x, left);
  await session.detach();
}

async function tools(page) {
  await page.goto('icons/#technology');
  assert.equal(await page.locator('.card').count(), 64);
  assert.equal(await page.locator('.card:visible').count(), 4);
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
  assert.equal((await (await page.request.get(download)).json()).length, 64);
  await page.goto('compare/#control-inside');
  await page.waitForFunction(() => [...document.images].every(i => i.naturalWidth > 0));
  assert.equal(await page.locator('#full').evaluate(a=>a.href), url('diagram/examples/k8s-web/'));
  await page.locator('details:not(#lesson) summary').click();
  const frames = page.locator('details:not(#lesson) iframe');
  const first = frames.first().contentFrame(), second = frames.last().contentFrame();
  await second.locator('[data-canvas]').waitFor();
  const width = (await second.locator('[data-drawing]').boundingBox()).width;
  await first.locator('[data-in]').click();
  await first.locator('[role=button]').first().click();
  assert.equal((await visibleViews(first)).length, 2);
  assert.deepEqual(await visibleViews(second), ['cluster']);
  assert.equal((await second.locator('[data-drawing]').boundingBox()).width, width);
  await page.goto('isoflow/');
  await page.locator('#editor svg').first().waitFor();
}

try {
  const desktop = await open({viewport: {width:1440,height:960}, colorScheme:'light'});
  await sso(desktop, false);
  await layers(desktop);
  await tools(desktop);
  await playback(desktop);
  const mobile = await open({viewport: {width:390,height:844}, hasTouch:true, isMobile:true, colorScheme:'dark'});
  await sso(mobile, true);
  await layers(mobile);
  await touch(mobile);
  assert.deepEqual(errors, []);
  console.log('SSO 삽입과 독립 화면, 계층 전환, 미니맵, 반복 삽입, 아이콘, 편집기 확인', baseURL);
} finally {
  await browser.close();
}
