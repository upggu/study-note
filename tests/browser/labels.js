import assert from 'node:assert/strict';

export async function labels(page) {
  await page.goto('playback/examples/library/');
  await page.locator('[data-node=reader]').waitFor();
  await assertLabels(page, 2);
}

export async function assertLabels(page, count) {
  const boxes = await page.locator('[data-node]').evaluateAll(nodes => nodes.map(node => {
    const svg = node.ownerSVGElement;
    const box = element => {
      const {top, bottom, left, right} = element.getBoundingClientRect();
      return {top, bottom, left, right};
    };
    return { svg: box(svg), icon: box(node.querySelector('image')), label: box(node.querySelector('.node-label')) };
  }));
  assert.equal(boxes.length, count);
  for (const {svg, icon, label} of boxes) {
    assert.ok(label.bottom < icon.top, JSON.stringify({label, icon}));
    for (const box of [icon, label]) {
      assert.ok(box.left >= svg.left && box.right <= svg.right && box.top >= svg.top && box.bottom <= svg.bottom,
        JSON.stringify({svg, box}));
    }
  }
}
