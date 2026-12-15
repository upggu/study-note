import assert from 'node:assert/strict';
import test from 'node:test';
import { commonIcons, packIcon, packIconIds } from '../src/components/demos/iso-lesson/study-diagram/icon-packs.ts';
import { groundTransform, tileSlope } from '../src/components/demos/iso-lesson/study-diagram/iso-tile.ts';
import { buildLayout } from '../src/components/demos/iso-lesson/study-diagram/isoflow.ts';
import { layoutFloor } from '../src/components/demos/iso-lesson/study-diagram/detail-layout.ts';
import control from '../src/examples/_lessons/k8s-web/control-inside.isoflow.json' with { type: 'json' };
import cluster from '../src/examples/_lessons/k8s-web/cluster.isoflow.json' with { type: 'json' };

test('추천 팩의 모든 아이콘을 Isoflow JSON에 그대로 사용할 수 있다', () => {
  const ids = commonIcons.map(icon => icon.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(commonIcons.every(icon => icon.collection));
  const layout = buildLayout({
    title: 'icons', icons: commonIcons, colors: [],
    items: ids.map(id => ({ id, name: id, icon: id })),
    views: [{ id: 'all', name: 'All', items: ids.map((id, x) => ({ id, tile: { x, y: -x } })) }]
  }, 'all');
  for (const node of layout.nodes) {
    const icon = packIcon(node.id);
    assert.equal(node.isIsometric, icon.isIsometric);
    assert.equal(node.url, '/isopacks/' + node.id + '.svg');
    assert.match(atob(icon.url.split(',')[1]), /<svg\b/);
  }
  assert.throws(() => packIcon('unknown-icon'), /Missing SVG/);
});

test('평면 아이콘의 두 축을 바닥 격자에 맞추고 타일 중심을 고정한다', () => {
  const [a,b,c,d,x,y] = groundTransform.slice(7,-1).split(' ').map(Number);
  assert.equal(b/a, -tileSlope);
  assert.equal(d/c, tileSlope);
  assert.deepEqual([x,y,a+c,d-b], [0,0,1,tileSlope]);
  const {nodes, routes} = buildLayout(control, 'control-inside');
  const floor = layoutFloor(nodes, {}, ['manager'], routes);
  const api = floor.nodes.find(n => n.id === 'api');
  assert.equal(api.isIsometric, false);
  assert.equal(api.iconHeight, api.size * tileSlope);
  assert.equal(api.iconY, -api.iconHeight / 2);
  const vertical = floor.routes.find(r => r.id === 'reconcile');
  assert.equal(vertical.tip.y, api.y + api.iconHeight / 2 + 4);
  assert.ok(floor.routes.find(r => r.id === 'bind').caption.y < api.y - 10);
});

test('서버 아이콘은 원래 크기와 높이로 두고 같은 파일의 평면 배지와 구별한다', () => {
  const { nodes } = buildLayout(cluster, 'cluster');
  const floor = layoutFloor(nodes, { iconSize: 118, badges: { control: 'k8s-control-plane' } });
  const server = floor.nodes.find(n => n.id === 'control');
  assert.equal(server.isIsometric, true);
  assert.equal(server.iconHeight, 118);
  assert.equal(server.iconY, -8 - 118/2);
  assert.equal(packIcon('k8s-control-plane').isIsometric, false);
});

test('기술 아이콘 네 개 중 입체로 그려진 Redis만 원본 방향을 유지한다', () => {
  const icons = commonIcons.filter(icon => icon.collection === 'Technology');
  const expected = { keycloak: false, postgresql: false, redis: true, nginx: false };
  for (const [id, isIsometric] of Object.entries(expected)) {
    const icon = icons.find(icon => icon.id === id);
    assert.equal(icon?.isIsometric, isIsometric, id);
    assert.equal(icon.url, `/isopacks/${id}.svg`);
  }
});

import { indexScenes } from '../src/components/demos/iso-lesson/study-diagram/diagram.ts';

test('AWS & 아이콘도 하위 경로 빌드에 수집한다', () => {
  const id = 'aws-elemental-appliances-&-software';
  const url = '/isopacks/' + id + '.svg';
  const model = { ...cluster, icons: [...cluster.icons, { id, name: packIcon(id).name, url }] };
  const {packIds, diagrams} = indexScenes({'/src/examples/_lessons/aws.isoflow.json':model}, '/team/notes/');
  assert.ok(packIds.has(id));
  assert.equal(diagrams.get('examples/aws').models[0].model.icons.at(-1).url, '/team/notes' + url);
});

test('설치한 모든 팩의 고유 ID로 SVG를 생성하고 장면에서 수집한다', () => {
  assert.equal(new Set(packIconIds).size, packIconIds.length);
  const icons = packIconIds.map(id => {
    const icon = packIcon(id);
    assert.match(atob(icon.url.split(',')[1]), /<svg\b/, id);
    return { id, name: icon.name, url: '/isopacks/' + id + '.svg', isIsometric: icon.isIsometric };
  });
  const {packIds} = indexScenes({'/src/examples/_lessons/all.isoflow.json': {...cluster, icons}});
  assert.deepEqual(packIds, new Set(packIconIds));
});
