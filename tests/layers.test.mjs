import test from 'node:test';
import assert from 'node:assert/strict';
import { floorStyle, platformGeometry } from '../src/components/demos/iso-lesson/study-diagram/floor.ts';
import { layoutFloor, mapWidth } from '../src/components/demos/iso-lesson/study-diagram/detail-layout.ts';
import { buildLayout, dashArray } from '../src/components/demos/iso-lesson/study-diagram/isoflow.ts';
import product from '../src/examples/_lessons/product-query.isoflow.json' with { type: 'json' };
import library from '../src/examples/_lessons/library-login.isoflow.json' with { type: 'json' };

function grid(columns, rows) {
  return Array.from({ length: columns * rows }, (_, i) => ({
    id: String(i), name: '서비스 ' + i, point: { x: i % columns, y: Math.floor(i / columns) }
  }));
}

test('상품 조회와 도서관 로그인 모델을 내용 변경 없이 일반 층으로 사용한다', () => {
  for (const model of [product, library]) {
    const layout = buildLayout(model, model.views[0].id);
    const floor = layoutFloor(layout.nodes, {}, [], layout.routes);
    assert.equal(floor.nodes.length, model.views[0].items.length);
    for (const node of floor.nodes) {
      assert.ok(node.x >= node.extent && node.x + node.extent <= floor.width);
      assert.ok(node.y >= node.size && node.y + node.size <= floor.height);
    }
    for (const edge of floor.routes) {
      assert.ok(edge.arrow && Number.isFinite(edge.angle));
      const end = floor.nodes.find(n => n.id === edge.to);
      assert.ok(Math.abs(Math.hypot(end.x - edge.tip.x, end.y - edge.tip.y) - end.size/2 - 4) < 1e-6);
      assert.equal(edge.corners.length, ['storage', 'verify'].includes(edge.id) ? 3 : 2);
    }
  }
});

test('넓거나 긴 층과 밀집된 층에서 아이콘과 라벨 공간을 확보한다', () => {
  for (const [cols, rows] of [[32, 1], [1, 36], [12, 8]]) {
    const floor = layoutFloor(grid(cols, rows), { iconSizes: { 0: 132 }, labels: { 1: '긴 부가 설명이 있는 노드' } });
    if (cols > 1) assert.ok(floor.width > mapWidth);
    if (rows > 1) assert.ok(floor.depth > 1000);
    assert.equal(floor.nodes[0].size, 132);
    for (const [i, n] of floor.nodes.entries()) {
      const prev = floor.nodes[i - 1];
      if (i % cols) assert.ok(n.x - prev.x >= n.extent + prev.extent);
      if (i >= cols) assert.ok(n.y - floor.nodes[i - cols].y >= 132);
    }
  }
});

test('중간 아이콘을 지나는 연결선을 우회시키고 설명 공간을 확보한다', () => {
  const input = structuredClone(product);
  const view = input.views[0];
  view.items.forEach((item,i) => item.tile = { x:i, y:-i });
  const route = view.connectors.find(r => r.id === 'client');
  view.connectors = [route];
  function render() {
    const layout = buildLayout(input, view.id);
    return layoutFloor(layout.nodes, {}, [], layout.routes);
  }
  const diverted = render();
  assert.equal(diverted.routes[0].corners.length, 4);
  assert.ok(diverted.routes[0].corners[1].y > diverted.nodes[1].y + diverted.nodes[1].size/2);
  route.anchors[1].ref.item = view.items[1].id;
  assert.equal(render().routes[0].corners.length, 2);
  route.description = '긴 설명'.repeat(12);
  assert.ok(render().width > mapWidth);
  assert.throws(() => layoutFloor([...grid(1, 1), ...grid(1, 1)]), /Duplicate tile/);
});

test('Kubernetes에서 모든 층은 모바일 기본 폭에 들어간다', async () => {
  const { default: diagram } = await import('../src/examples/_lessons/k8s-web.diagram.json', { with: { type: 'json' } });
  for (const [id, options] of Object.entries(diagram.viewOptions)) {
    const { default: model } = await import(`../src/examples/_lessons/k8s-web/${id}.isoflow.json`, { with: { type: 'json' } });
    const layout = buildLayout(model, id);
    const targets = diagram.details.filter(d => d.parentView === id).map(d => d.target);
    const floor = layoutFloor(layout.nodes, options, targets, layout.routes);
    assert.equal(floor.width, mapWidth, id);
  }
});

test('상품 조회와 도서관 로그인의 대각선은 화면 폭이 달라도 원래 타일 기울기를 유지한다', () => {
  for (const model of [product, library]) {
    const layout = buildLayout(model, model.views[0].id);
    for (const minWidth of [820, 1480]) {
      const { nodes } = layoutFloor(layout.nodes, { minWidth }, [], layout.routes);
      for (const node of nodes) {
        for (const other of nodes) {
          const dx = node.point.x - other.point.x;
          const dy = node.point.y - other.point.y;
          if (!dx || !dy) continue;
          const slope = (node.y - other.y) / (node.x - other.x);
          assert.ok(Math.abs(slope - dy / dx) < 1e-6, node.id + '/' + other.id);
        }
      }
    }
  }
});

test('위쪽 이름표가 Isoflow 높이를 따르고 상품 조회의 대각선 설명이 이름표를 피한다', () => {
  const layout = buildLayout(product, product.views[0].id);
  const { nodes } = layoutFloor(layout.nodes, {}, [], layout.routes);
  for (const node of nodes) {
    assert.equal(node.labelPosition, 'above');
    assert.equal(node.lift, node.labelHeight);
    assert.ok(node.lift > -node.iconY);
  }
  const { caption } = layoutFloor(layout.nodes, {}, [], layout.routes).routes.find(r => r.id === 'client');
  const browser = nodes.find(n => n.id === 'browser');
  assert.ok(caption.x > browser.x + browser.labelWidth / 2);
});

test('회원 확인 경유점은 독자 브라우저 위를 지나며 가상의 직선 때문에 이름표를 들어 올리지 않는다', () => {
  const layout = buildLayout(library, library.views[0].id);
  const { nodes, routes } = layoutFloor(layout.nodes, { labelPositions: { reader: 'above' } }, [], layout.routes);
  const reader = nodes.find(n => n.id === 'reader');
  const portal = nodes.find(n => n.id === 'portal');
  assert.equal(reader.lift, reader.labelHeight);
  const verify = routes.find(r => r.id === 'verify');
  assert.ok(verify.corners[1].y < portal.y);
  assert.equal(verify.corners[1].x, reader.x);
  assert.ok(verify.angle > 0 && verify.angle < 90);
});

test('행 간격 보정과 수동 투영에서 경유점, 경로 방향과 설명 경계를 유지한다', () => {
  const input = structuredClone(product);
  const view = input.views[0];
  view.items[0].tile = { x:0, y:0 };
  view.items[1].tile = { x:4, y:4 };
  view.items[2].tile = { x:-1, y:5 };
  const link = view.connectors[0];
  view.connectors = [link];
  link.anchors[1].ref.tile = { x:6, y:0 };
  link.description = '긴 연결 설명'.repeat(15);
  const layout = buildLayout(input, view.id);
  for (const options of [{ rowGap: 600 }, { projection: { x: 40, y: 10, tileX: 70, tileY: 45 } }]) {
    const floor = layoutFloor(layout.nodes, options, [], layout.routes);
    const edge = floor.routes[0];
    const bend = edge.corners.find(p => p.x === Math.max(...edge.corners.map(c => c.x)));
    const [top, middle] = floor.nodes;
    assert.equal(bend.y, (top.y + middle.y)/2);
    assert.ok(bend.x < floor.width && bend.y > 0);
    assert.ok(edge.caption.x > 520 && floor.width - edge.caption.x > 520);
    assert.ok(edge.caption.y > floor.headingY && edge.caption.y < floor.height);
  }
});

test('Isoflow 선 스타일과 재생용 정규화가 같은 점선 간격을 사용한다', () => {
  for (const [style, dash] of [['SOLID', undefined], ['DASHED', '20 20'], ['DOTTED', '0 18']]) {
    const input = structuredClone(product);
    Object.assign(input.views[0].connectors[0], { style, width: 10 });
    const layout = buildLayout(input, input.views[0].id);
    const edge = layoutFloor(layout.nodes, {}, [], layout.routes).routes[0];
    assert.equal(dashArray(edge), dash);
    assert.equal(dashArray(edge, [{ x:0, y:0 }, { x:3, y:4 }]), dash?.split(' ').map(Number).map(x => x/5).join(' '));
  }
});

test('세로 한 열은 화면 가로폭을 늘려도 행 간격을 유지한다', () => {
  const nodes = grid(1, 36).map((node, i) => ({ ...node, point: { x: 0, y: i * 81.9 } }));
  const floor = layoutFloor(nodes);
  assert.equal(floor.depth, layoutFloor(nodes, { minWidth: 1800 }).depth);
  assert.ok(floor.depth < 10000);
});

test('바닥 기본값은 첫 층에 격자, 모든 하위 층에 반투명 바닥을 사용한다', () => {
  assert.equal(floorStyle(1), 'grid');
  assert.equal(floorStyle(2), 'platform');
  assert.equal(floorStyle(12, 'auto'), 'platform');
  for (const style of ['grid', 'platform', 'hidden']) {
    assert.equal(floorStyle(1, style), style);
    assert.equal(floorStyle(3, style), style);
  }
  assert.throws(() => floorStyle(2, 'unknown'), /Unknown floor style/);
});

test('바닥 윗변과 계층 점선 끝점은 층의 폭과 높이가 달라도 일치한다', () => {
  for (const [width, height] of [[820, 440], [3400, 480], [820, 5000]]) {
    const { anchor, path } = platformGeometry(width, height, 111);
    const left = anchor.x - anchor.radius;
    const right = anchor.x + anchor.radius;
    assert.equal(left + right, width);
    assert.ok(path.startsWith(`M${left} ${anchor.y} H${right} `));
    assert.ok(right - left > width * .7);
  }
});
