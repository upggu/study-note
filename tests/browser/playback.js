import assert from 'node:assert/strict';

export async function playback(page) {
  const receiver = id => page.waitForSelector('[data-node="' + id + '"] [data-receipt][visibility="visible"]');
  const replay = '[data-action="replay"]';
  const toggle = '[data-action="toggle"]';
  await page.goto('playback/examples/product-query/#product-query-playback-rows');
  await page.waitForSelector('[data-select="query"][aria-current="step"]');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.step-number').length), 3);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.outline a[data-select]').length), 3);
  const motion = await page.evaluate(() => {
    document.querySelector('[data-action="replay"]').click();
    const icons = [...document.querySelectorAll('[data-icon]')];
    const lines = [...document.querySelectorAll('[data-connection], [data-trail], [data-route] polygon, [data-node-guide]')];
    const drop = document.querySelector('[data-node="db"] [data-icon]').getAnimations()[0];
    const frames = drop.effect.getKeyframes();
    return {
      behind: lines.every(line => icons.every(icon => line.compareDocumentPosition(icon) & Node.DOCUMENT_POSITION_FOLLOWING)),
      startY: new DOMMatrix(frames[0].transform).m42,
      duration: drop.effect.getTiming().duration
    };
  });
  assert.ok(motion.behind, '연결선과 화살표는 모든 아이콘 뒤에 그린다');
  assert.ok(motion.startY <= -80 && motion.duration >= 700, '등장할 때 충분한 높이에서 떨어진다');
  for (const [id, recipient, value] of [['request', 'server', 'GET /products'], ['response', 'browser', '상품 목록']]) {
    await page.click('[data-select="' + id + '"]');
    await receiver(recipient);
    const result = await page.evaluate(() => ({
      nodes: [...document.querySelectorAll('[data-node]')].filter(n => n.getClientRects().length).map(n => n.dataset.node).sort(),
      selected: document.querySelector('[aria-current="step"]').dataset.select,
      notes: document.querySelector('.notes').innerText,
    }));
    assert.deepEqual(result.nodes, id === 'request' ? ['browser', 'server'] : ['browser', 'db', 'server']);
    assert.equal(result.selected, id);
    assert.ok(result.notes.includes(value));
  }
  await page.click('[data-select="query"]');
  await page.click(replay);
  await page.waitForSelector('[data-route="query-2"] [data-packet][visibility="visible"]');
  const pausedAt = await page.evaluate(() => {
    document.querySelector('[data-action="toggle"]').click();
    return document.querySelector('[data-route="query-2"] [data-packet]').getAttribute('transform');
  });
  await page.waitForTimeout(1250);
  assert.equal(await page.evaluate(() => document.querySelector('[data-route="query-2"] [data-packet]').getAttribute('transform')), pausedAt);
  const handoffMs = await page.evaluate(() => new Promise(resolve => {
    const outbound = document.querySelector('[data-route="query-2"] [data-packet]');
    const inbound = document.querySelector('[data-route="rows"] [data-packet]');
    let arrived;
    const sample = now => {
      if (arrived === undefined && outbound.getAttribute('visibility') === 'hidden') arrived = now;
      if (inbound.getAttribute('visibility') === 'visible') resolve(now - arrived);
      else requestAnimationFrame(sample);
    };
    document.querySelector('[data-action="toggle"]').click();
    requestAnimationFrame(sample);
  }));
  assert.ok(handoffMs < 250, '같은 번호에서 응답이 바로 출발해야 한다 (' + handoffMs + 'ms)');
  await receiver('server');
  const summary = await page.evaluate(() => document.querySelector('.notes').innerText);
  assert.match(summary, /웹 서버 → 상품 DB/);
  assert.match(summary, /상품 조회 요청/);
  assert.match(summary, /상품 DB → 웹 서버/);
  assert.match(summary, /결과 행/);
  assert.match(summary, /원본 상품 데이터/);
  assert.doesNotMatch(summary, /기다립니다/);
  await page.evaluate(() => {
    const button = document.querySelector('[data-action="replay"]');
    button.click();
    button.click();
  });
  assert.equal(await page.evaluate(() => document.querySelector('[data-step="rows"]').hidden), true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await receiver('server');
  assert.equal(await page.evaluate(() => document.querySelector('[data-action="toggle"]').disabled), true);
  console.log('요청 중 정지·재개 → 응답 연속 재생, 왕복 요약·다시 보기·동작 줄이기 확인');
}
