import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleRegion, minimapScroll } from '../src/components/demos/iso-lesson/study-diagram/minimap.ts';

const screen = { left: 0, top: 0, width: 1000, height: 600 };
const map = { left: 100, top: -400, width: 800, height: 2000 };
const preview = { left: 850, top: 150, width: 120, height: 300 };

test('미니맵은 전체 문서가 아닌 다이어그램에서 화면과 겹치는 영역을 표시한다', () => {
  assert.deepEqual(visibleRegion(map, screen), { left: 0, top: .2, width: 1, height: .3 });
  const small = { ...map, top: 120, height: 400 };
  assert.deepEqual(visibleRegion(small, screen), { left: 0, top: 0, width: 1, height: 1 });
  assert.equal(visibleRegion({ ...small, top: 400 }, screen).height, .5);
  assert.equal(visibleRegion({ ...small, top: 700 }, screen).height, 0);
  assert.equal(visibleRegion({ ...small, left: -200 }, screen).width, .75);
});

test('드래그 시작점과 미리보기 축척을 유지하고 양 끝을 넘지 않는다', () => {
  const move = y => minimapScroll(map, screen, preview, { x: 910, y }, { x: 500, y: 100 });
  assert.deepEqual(move(225), { left: 0, top: 0 });
  assert.deepEqual(move(255), { left: 0, top: 200 });
  assert.equal(move(0).top, -400);
  assert.equal(move(700).top, 1000);
});

test('클릭한 위치를 화면 가운데에 놓고 화면에 맞는 축은 움직이지 않는다', () => {
  const click = bounds => minimapScroll(bounds, screen, preview, { x: 866, y: 300 }, { x: 500, y: 300 });
  assert.deepEqual(click(map), { left: 0, top: 300 });
  assert.equal(click({ ...map, top: 100, height: 450 }).top, 0);
  assert.equal(click({ ...map, top: 210, height: 450 }).top, 60);
});

test('가로로 긴 캔버스에서 미니맵 클릭과 드래그는 컨테이너 원점을 반영한다', () => {
  const canvas = { left: -350, top: 80, width: 2000, height: 300 };
  const container = { left: 50, top: 80, width: 400, height: 300 };
  const mini = { left: 70, top: 270, width: 100, height: 54 };
  const move = (x, grab) => minimapScroll(canvas, container, mini, { x, y: 297 }, { x: grab, y: 150 });
  assert.equal(visibleRegion(canvas, container).left, .2);
  assert.deepEqual(move(120, 200), { left: 400, top: 0 });
  assert.deepEqual(move(95, 100), { left: 0, top: 0 });
  assert.deepEqual(move(175, 100), { left: 1200, top: 0 });
});
