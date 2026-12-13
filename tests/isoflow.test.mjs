import test from 'node:test';
import assert from 'node:assert/strict';
import model from '../src/examples/_lessons/product-query.isoflow.json' with { type: 'json' };
import diagram from '../src/examples/_lessons/k8s-web.diagram.json' with { type: 'json' };
import { layoutDetail, mapWidth, toggleBranch, viewTree } from '../src/components/demos/iso-lesson/study-diagram/detail-layout.ts';
import { buildLayout } from '../src/components/demos/iso-lesson/study-diagram/isoflow.ts';

test('재생용 배치는 현재 뷰의 아이콘과 같은 좌표계의 경로를 사용한다', () => {
  const layout = buildLayout(model, 'product-query');
  assert.deepEqual(layout.nodes.map(n => n.id).sort(), ['browser', 'db', 'server']);
  assert.ok(layout.nodes.every(n => n.url === '/isopacks/' + model.items.find(i => i.id === n.id).icon + '.svg'));
  const client = layout.routes.find(r => r.id === 'client');
  assert.deepEqual(client.points[0], layout.nodes.find(n => n.id === 'browser').point);
  assert.deepEqual(client.points.at(-1), layout.nodes.find(n => n.id === 'server').point);
  const route = layout.routes.find(r => r.id === 'storage');
  assert.equal(route.description, '상품 DB 통신');
  assert.deepEqual(route.points[0], layout.nodes.find(n => n.id === 'server').point);
  assert.deepEqual(route.points.at(-1), layout.nodes.find(n => n.id === 'db').point);
  assert.ok(route.points.some(p => p.x === 0 && p.y === -81.9));
  const moved = structuredClone(model);
  moved.views[0].items[1].tile.y--;
  const updated = buildLayout(moved, 'product-query');
  assert.notDeepEqual(updated.routes[0].points, route.points);
  assert.deepEqual(updated.routes[0].points.at(-1), updated.nodes.find(n => n.id === 'db').point);
});

async function loadView(view) {
  const { default: model } = await import(`../src/examples/_lessons/k8s-web/${view}.isoflow.json`, { with: { type: 'json' } });
  assert.deepEqual(model.views.map(v => v.id), [view]);
  return buildLayout(model, view);
}

test('각 뷰의 표시 설정은 그 뷰 안의 노드와 연결선만 참조한다', async () => {
  for (const [view, options] of Object.entries(diagram.viewOptions)) {
    const { nodes, routes } = await loadView(view);
    for (const field of ['labels', 'badges', 'labelColors', 'labelPositions', 'iconSizes']) {
      for (const id of Object.keys(options[field] ?? {})) {
        assert.ok(nodes.some(n => n.id === id), `${view}.${field} references ${id}`);
      }
    }
    for (const id of [...Object.keys(options.routeLabels ?? {}), ...(options.dashedLinks ?? [])]) {
      assert.ok(routes.some(r => r.id === id), `${view} references ${id}`);
    }
  }
  for (const link of diagram.details) {
    assert.deepEqual(Object.keys(link).sort(), ['parentView', 'target', 'view']);
    const parent = await loadView(link.parentView);
    assert.ok(parent.nodes.some(n => n.id === link.target));
    await loadView(link.view);
  }
});

test('Kubernetes 요청이 도착한 워커의 상세 뷰에서 NodePort와 웹 Pod가 연결된다', async () => {
  const overview = await loadView(diagram.view);
  const detail = diagram.details.find(d => d.parentView === diagram.view && d.target === 'worker-1');
  assert.deepEqual(overview.nodes.map(n => n.id).sort(), ['client', 'control', 'worker-1', 'worker-2']);
  assert.equal(detail.target, 'worker-1');
  assert.deepEqual(overview.routes.map(r => [r.from, r.to]), [['client', detail.target]]);
  const inside = await loadView(detail.view);
  assert.deepEqual(inside.routes.map(r => [r.from, r.to]), [['nodeport', 'web']]);
});

test('컨트롤 플레인 내부는 워커와 별개이며 웹 요청 경로에 포함되지 않는다', async () => {
  const detail = diagram.details.find(d => d.parentView === diagram.view && d.target === 'control');
  const inside = await loadView(detail.view);
  assert.deepEqual(inside.routes.map(r => [r.from, r.to]), [
    ['scheduler', 'api'], ['api', 'etcd'], ['manager', 'api']
  ]);
  assert.deepEqual(inside.nodes.map(n => n.id).sort(), ['api', 'etcd', 'manager', 'scheduler']);
  const manager = diagram.details.find(d => d.parentView === detail.view && d.target === 'manager');
  const controllers = await loadView(manager.view);
  assert.deepEqual(controllers.nodes.map(n => n.id), ['deployment', 'replicaset', 'endpointslice']);
  assert.ok(layoutDetail(controllers.nodes, diagram.viewOptions[manager.view]).every(n => n.size === 84));
});

test('상세 뷰의 깊이는 선언 순서와 무관하며 순환 참조를 거부한다', () => {
  const tree = viewTree(diagram.view, diagram.details.toReversed());
  assert.equal(tree.find(v => v.id === 'manager-inside').level, 3);
  assert.equal(tree.find(v => v.id === 'worker-inside').level, 2);
  const last = { parentView: 'manager-inside', target: 'deployment', view: 'deployment-inside' };
  assert.equal(viewTree(diagram.view, [...diagram.details, last]).find(v => v.id === last.view).level, 4);
  assert.throws(() => viewTree(diagram.view, [...diagram.details, { ...last, view: diagram.view }]), /cyclic/);
});

test('상위 뷰를 접거나 형제 뷰로 전환하면 하위 선택을 지운다', () => {
  const root = ['cluster'];
  const control = toggleBranch(root, 'cluster', 'control-inside');
  const manager = toggleBranch(control, 'control-inside', 'manager-inside');
  assert.deepEqual(manager, ['cluster', 'control-inside', 'manager-inside']);
  assert.deepEqual(toggleBranch(manager, 'control-inside', 'manager-inside'), control);
  assert.deepEqual(toggleBranch(manager, 'cluster', 'control-inside'), root);
  assert.deepEqual(toggleBranch(manager, 'cluster', 'worker-inside'), ['cluster', 'worker-inside']);
});

test('상세 뷰는 상위 노드와 자체 좌표 원점에 관계없이 같은 폭을 사용한다', async () => {
  const ranges = await Promise.all(diagram.details.map(async ({ view }) => {
    const { nodes } = await loadView(view);
    const placed = layoutDetail(nodes);
    const xs = placed.map(n => n.x);
    const shifted = layoutDetail(nodes.map(n => ({
      ...n, point: { x: n.point.x + 200, y: n.point.y - 75 }
    })));
    assert.deepEqual(shifted.map(n => [n.x, n.y]), placed.map(n => [n.x, n.y]));
    assert.equal(Math.min(...xs) + Math.max(...xs), mapWidth);
    assert.equal(layoutDetail(nodes.slice(0, 1))[0].x, mapWidth / 2);
    return Math.max(...xs) - Math.min(...xs);
  }));
  assert.ok(ranges.every(width => width === ranges[0] && width > mapWidth / 2));
});

test('상세 뷰의 행을 분리하고 개별 아이콘 설정을 기본 크기보다 우선한다', async () => {
  const detail = diagram.details.find(d => d.target === 'control');
  const { nodes } = await loadView(detail.view);
  const placed = layoutDetail(nodes, diagram.viewOptions[detail.view]);
  assert.equal(new Set(placed.map(n => n.y)).size, 2);
  assert.equal(placed.find(n => n.id === 'api').size, 94);
  assert.equal(placed.find(n => n.id === 'manager').size, 76);
  assert.ok(layoutDetail(nodes)[0].size < layoutDetail(nodes.slice(0, 2))[0].size);
  const row = nodes.map((n, x) => ({ ...n, point: { x, y: 0 } }));
  const dense = layoutDetail(row, { iconSize: 118 });
  assert.ok(dense[0].size < dense[1].x - dense[0].x);
  assert.throws(() => layoutDetail(nodes, { iconSize: -1 }), /Invalid icon size/);
});
