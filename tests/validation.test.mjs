import test from 'node:test';
import assert from 'node:assert/strict';
import product from '../src/examples/_lessons/product-query.isoflow.json' with { type: 'json' };
import lesson from '../src/examples/_lessons/product-query.lesson.json' with { type: 'json' };
import { buildFloors, indexScenes, loadDiagram } from '../src/components/demos/iso-lesson/study-diagram/diagram.ts';
import { buildLayout } from '../src/components/demos/iso-lesson/study-diagram/isoflow.ts';
import { layoutFloor } from '../src/components/demos/iso-lesson/study-diagram/detail-layout.ts';

const path = '/src/content/docs/shop/_lessons/lookup';
const view = 'product-query';

function check({ model = product, diagram = { view }, script = lesson }) {
  return indexScenes({
    [path + '.isoflow.json']: model,
    [path + '.diagram.json']: diagram,
    [path + '.lesson.json']: script
  });
}

function rejects(run, ...fields) {
  assert.throws(run, error => {
    for (const field of ['shop/lookup', view, ...fields]) {
      assert.ok(error.message.includes(field), `missing ${field} in ${error.message}`);
    }
    return true;
  });
}

test('중복 연결선 ID로 첫 경로를 재사용하기 전에 거부한다', () => {
  const model = structuredClone(product);
  model.views[0].connectors[1].id = 'storage';
  assert.throws(() => buildLayout(model, view), /connector.*storage/i);
  rejects(() => check({ model }), 'connector', 'storage');
});

for (const [field, id, change] of [
  ['views', view, m => m.views.push(m.views[0])],
  ['items', 'server', m => m.items.push(m.items[0])],
  ['icons', 'laptop', m => m.icons.push(m.icons[0])],
  ['colors', 'query-path', m => m.colors.push(m.colors[0])],
  ['items', 'db', (_, v) => v.items[0].id = 'db'],
  ['tile', 'db', (_, v) => v.items[1].tile = v.items[0].tile],
  ['tile', 'server', (_, v) => v.items[0].tile.y = 1.5],
  ['icon', 'missing', m => m.items[0].icon = 'missing'],
  ['color', 'missing', (_, v) => v.connectors[0].color = 'missing'],
  ['anchors', 'bend', (_, v) => v.connectors[1].anchors[0].id = 'bend'],
  ['tile', 'bend', (_, v, a) => a[1].ref.tile.x = 0.25],
  ['item', 'absent', (_, v, a) => a[1].ref = { item: 'absent' }],
  ['anchor', 'missing', (_, v, a) => a[1].ref = { anchor: 'missing' }],
  ['anchor', 'bend', (_, v, a) => a[1].ref = { anchor: 'bend' }],
  ['ref', 'bend', (_, v, a) => a[1].ref.item = 'server'],
  ['item', 'server', (_, v, a) => a[2].ref.item = 'server'],
  ['item', 'storage', (_, v, a) => a[0].ref = { tile: { x: 0, y: 1 } }]
]) {
  test(`장면 수집 중 잘못된 배치의 뷰와 필드를 알린다 (${field}, ${id})`, () => {
    const model = structuredClone(product);
    const layer = model.views[0];
    change(model, layer, layer.connectors[0].anchors);
    rejects(() => check({ model }), field, id);
  });
}

test('다른 뷰에서는 같은 항목, 타일, 연결선과 앵커 ID를 재사용할 수 있다', () => {
  const model = structuredClone(product);
  model.views.push({ ...model.views[0], id: 'second' });
  assert.equal(buildLayout(model, 'second').routes.length, 2);
});

for (const [field, value] of Object.entries({
  badges: { missing: 'server' }, labels: { missing: 'text' }, iconSizes: { missing: 60 },
  labelPositions: { missing: 'above' }, labelColors: { missing: 'blue' },
  buttonPositions: { missing: 'left' }, routeLabels: { missing: 'text' },
  routeOffsets: { missing: { y: 1 } }, dashedLinks: ['missing']
})) {
  test(`${field}의 대상은 현재 뷰에 있어야 한다`, () => {
    rejects(() => check({ diagram: { view, viewOptions: { [view]: { [field]: value } } } }), field, 'missing');
  });
}

test('배지 아이콘과 notes, viewOptions의 뷰 참조를 확인한다', () => {
  for (const extra of [{ notes: { other: { text: '보기' } } }, { viewOptions: { other: {} } }]) {
    rejects(() => check({ diagram: { view, ...extra } }), 'other');
  }
  rejects(() => check({ diagram: { view, viewOptions: { [view]: { badges: { server: 'absent' } } } } }), 'badges', 'absent');
});

test('일부만 지정한 투영에서 NaN 좌표를 만들지 않는다', () => {
  const { nodes } = buildLayout(product, view);
  assert.throws(() => layoutFloor(nodes, { projection: { x: 10, y: 10 } }), /projection.*tileX/);
});

for (const [field, value] of [
  ['projection', { x: 0, tileX: 40 }], ['projection', { x: Infinity, y: 10, tileX: 40 }],
  ['projection', { x: 0, y: 0, tileX: 0 }], ['rowGap', -1], ['iconSize', 0],
  ['iconSizes', { server: -10 }], ['minWidth', NaN], ['routeOffsets', { storage: { x: Infinity } }],
  ['buttonPositions', { server: 'right' }], ['labelPositions', { server: 'up' }], ['floor', { style: 'water' }]
]) {
  test(`잘못된 표시 옵션을 거부한다 (${field}, ${JSON.stringify(value)})`, () => {
    rejects(() => check({ diagram: { view, viewOptions: { [view]: { [field]: value } } } }), field);
  });
}

test('구조도와 수업 모두 미니맵 모드와 위치를 확인한다', () => {
  for (const minimap of [{ mode: 'on' }, { position: 'top' }]) {
    rejects(() => check({ diagram: { view, minimap } }), 'minimap');
    rejects(() => check({ script: { ...lesson, minimap } }), 'minimap');
  }
});

for (const [field, change] of [
  ['title', l => l.title = ' '], ['events', l => delete l.steps[0].events],
  ['presentation', l => l.steps[1].presentation = 'auto'],
  ['direction', (l, e) => e[1].direction = 'up'], ['target', (l, e) => delete e[0].target],
  ['label', (l, e) => delete e[1].label], ['link', (l, e) => delete e[1].link],
  ['request', l => l.steps[1].id = 'request'], ['rows', (l, e) => e[0].id = 'rows'],
  ['query-2', (l, e) => e[1].id = 'query-2'], ['absent', (l, e) => e[1].link = 'absent']
]) {
  test(`수업의 필수값과 ID를 확인한다 (${field})`, () => {
    const script = structuredClone(lesson);
    change(script, script.steps[0].events);
    rejects(() => check({ script }), field);
  });
}

test('다른 연결선의 앵커와 항목을 각각 경유점으로 해석하고 음수 labelHeight를 유지한다', () => {
  const model = structuredClone(product);
  model.views[0].items[0].labelHeight = -5;
  for (const ref of [{ anchor: 'from-browser' }, { item: 'browser' }]) {
    model.views[0].connectors[0].anchors[1].ref = ref;
    const { nodes, routes } = buildLayout(model, view);
    assert.equal(nodes.find(n => n.id === 'server').labelHeight, -5);
    const browser = nodes.find(n => n.id === 'browser').point;
    assert.ok(routes[0].points.some(p => p.x === browser.x && p.y === browser.y));
  }
});

test('이미 수집한 구조도의 표시 옵션이 바뀌어도 층을 그리기 전에 확인한다', () => {
  const source = check({}).diagrams.get('shop/lookup');
  for (const options of [{ badges: { absent: 'server' } }, { rowGap: -1 }, { routeLabels: { absent: '설명' } }]) {
    source.diagram.viewOptions = { [view]: options };
    assert.throws(() => buildFloors(source), new RegExp(Object.keys(options)[0]));
  }
});

test('직접 불러온 구조도의 미니맵과 투영의 선택값을 검사한다', () => {
  const files = new Map([['shop/lookup', product]]);
  rejects(() => loadDiagram('shop/lookup', { view, minimap: { mode: 'on' } }, files), 'minimap');
  const { nodes } = buildLayout(product, view);
  for (const extra of [{ tileY: -1 }, { planeX: Infinity }, { radius: 0 }]) {
    assert.throws(() => layoutFloor(nodes, { projection: { x: 0, y: 0, tileX: 40, ...extra } }), /projection/);
  }
});
