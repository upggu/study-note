import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexScenes, buildFloors } from '../src/components/demos/iso-lesson/study-diagram/diagram.ts';
import { buildLayout, playbackLayout } from '../src/components/demos/iso-lesson/study-diagram/isoflow.ts';
import { compileLesson } from '../src/components/demos/iso-lesson/study-diagram/lesson.ts';

function blocks(guide) {
  const doc = readFileSync('docs/' + guide + '-authoring.md', 'utf8');
  return [...doc.matchAll(/^```json\n([\s\S]*?)^```/gm)].map(match => JSON.parse(match[1]));
}
const [diagram, overview, storage, icons, connector, floors] = blocks('diagram');
const [roundtrip, lesson] = blocks('lesson');
const root = '/src/examples/_lessons/';
const example = name => JSON.parse(readFileSync('.' + root + name + '.json', 'utf8'));

test('가이드의 전체 파일로 도서 검색 두 층과 재생기를 만들고 공개 화면과 대조한다', () => {
  const files = { 'library.diagram': diagram, 'library/overview.isoflow': overview,
    'library/storage.isoflow': storage, 'library.lesson': lesson };
  const entries = {};
  for (const [name, data] of Object.entries(files)) {
    assert.deepEqual(data, example(name), name);
    entries[root + name + '.json'] = data;
  }
  const { diagrams, lessons } = indexScenes(entries);
  assert.equal(buildFloors(diagrams.get('examples/library')).length, 2);
  const { model } = lessons.get('examples/library');
  assert.equal(compileLesson(lesson, buildLayout(model, lesson.view)).steps[1].sender, 'search');
  entries[root + 'library.diagram.json'] = {...diagram, ...floors};
  assert.equal(buildFloors(indexScenes(entries).diagrams.get('examples/library'))[1].style, 'hidden');
});

test('가이드의 상품 왕복과 경유 타일, EC2 조각을 실제 모델에서 검증한다', () => {
  const product = example('product-query.isoflow');
  product.views[0].connectors[0] = connector;
  const layout = buildLayout(product, roundtrip.view);
  assert.equal(compileLesson(roundtrip, layout).steps.at(-1).receiver, 'server');
  const view = {id:'aws', name:'AWS', items:[{id:'web',tile:{x:0,y:0}}]};
  assert.equal(buildLayout({...icons,title:'AWS',colors:[],views:[view]}, 'aws').nodes[0].isIsometric, false);
});

test('재생기 기본 이름표가 입체와 평면 아이콘 위에 있고 명시한 높이를 보존한다', () => {
  const model = structuredClone(overview);
  model.icons[0].isIsometric = false;
  const nodes = () => playbackLayout(model, 'overview').nodes;
  assert.ok(nodes().find(n=>n.id==='reader').labelHeight > 104);
  assert.ok(nodes().find(n=>n.id==='search').labelHeight > 41);
  model.views[0].items[0].labelHeight = 120;
  assert.equal(nodes()[0].labelHeight, 120);
});
