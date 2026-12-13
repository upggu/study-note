import test from 'node:test';
import assert from 'node:assert/strict';
import { indexScenes, buildFloors } from '../src/components/demos/iso-lesson/study-diagram/diagram.ts';
import product from '../src/examples/_lessons/product-query.isoflow.json' with { type: 'json' };
import sso from '../src/examples/_lessons/keycloak-sso.isoflow.json' with { type: 'json' };
import lesson from '../src/examples/_lessons/keycloak-sso.lesson.json' with { type: 'json' };
import { compileLesson } from '../src/components/demos/iso-lesson/study-diagram/lesson.ts';
import { buildLayout } from '../src/components/demos/iso-lesson/study-diagram/isoflow.ts';

test('동명 장면과 별도 수업, 중첩 base, 원본 보존', () => {
  const { diagrams, lessons, packIds } = indexScenes({
    '/src/content/docs/a/_lessons/login.isoflow.json': product,
    '/src/content/docs/b/_lessons/login.isoflow.json': sso,
    '/src/content/docs/b/_lessons/login.lesson.json': lesson,
  }, '/team/notes/');
  assert.equal(diagrams.size, 2);
  assert.equal(lessons.size, 1);
  assert.equal(lessons.get('b/login').model, diagrams.get('b/login').models[0].model);
  assert.ok(packIds.has('server'));
  const server = buildFloors(diagrams.get('a/login'))[0].nodes.find(node => node.id === 'server');
  assert.equal(server.url, '/team/notes/isopacks/server.svg');
  assert.ok(product.icons.every(icon => icon.url.startsWith('/isopacks/')));
  const model = lessons.get('b/login').model;
  assert.ok(model.icons.every(icon => icon.url.startsWith('data:')));
  const compiled = compileLesson(lesson, buildLayout(model, lesson.view));
  assert.equal(compiled.lessonSteps.length, 7);
  assert.equal(compiled.steps.at(-1).after.browser, lesson.steps.at(-1).events.at(-1).knowledge.browser);
});

test('층 파일은 단독 장면을 만들지 않고 수업과 배지, 설명에서 재사용한다', () => {
  const { diagrams, lessons } = indexScenes({
    '/src/examples/_lessons/x.diagram.json': { view: 'product-query',
      viewOptions: { 'product-query': { badges: { server: 'laptop' } } },
      notes: { 'product-query': { text:'본문', href:'/auth/', label:'인증' } } },
    '/src/examples/_lessons/x/product-query.isoflow.json': product,
    '/src/examples/_lessons/x.lesson.json': { view:'product-query' },
  }, '/site/');
  assert.equal(diagrams.size, 1);
  const source = diagrams.get('examples/x');
  assert.equal(source.diagram.notes['product-query'].href, '/site/auth/');
  assert.equal(buildFloors(source)[0].badges.get('server'), '/site/isopacks/laptop.svg');
  assert.equal(lessons.get('examples/x').model, source.models[0].model);
});

test('누락된 수업 배치와 잘못된 하위 뷰를 빌드 전에 거부한다', () => {
  const path = '/src/content/docs/auth/_lessons/x';
  assert.throws(() => indexScenes({ [path+'.lesson.json']: lesson }), /Missing Isoflow/);
  const files = { [path+'.isoflow.json']: product,
    [path+'.diagram.json']: { view:'product-query', details: [{parentView:'product-query',target:'bad',view:'child'}] } };
  assert.throws(() => indexScenes(files), /Unknown detail target/);
  files[path+'.diagram.json'].details[0].target = 'server';
  assert.throws(() => indexScenes(files), /single view named child/);
});

test('작성 가이드의 도서 검색 JSON으로 두 층과 왕복 수업을 만든다', async () => {
  const { readFile } = await import('node:fs/promises');
  async function examples(name) {
    const text = await readFile('docs/' + name + '-authoring.md', 'utf8');
    return Array.from(text.matchAll(/```json\n([\s\S]+?)\n```/g), match => JSON.parse(match[1]));
  }
  const [manifest, overview, storage] = await examples('diagram');
  const [, lookup] = await examples('lesson');
  const key = '/src/content/docs/books/_lessons/library';
  const { diagrams, lessons } = indexScenes({
    [key+'.diagram.json']:manifest,
    [key+'/overview.isoflow.json']:overview,
    [key+'/storage.isoflow.json']:storage,
    [key+'.lesson.json']:lookup
  });
  const floors = buildFloors(diagrams.get('books/library'));
  assert.deepEqual(floors.map(f => f.id), ['overview', 'storage']);
  const { lesson, model } = lessons.get('books/library');
  const { steps } = compileLesson(lesson, buildLayout(model, lesson.view));
  assert.deepEqual(steps.map(s => s.receiver), ['search', 'reader']);
});
