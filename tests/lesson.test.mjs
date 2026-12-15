import test from 'node:test';
import assert from 'node:assert/strict';
import { compileLesson } from '../src/components/demos/iso-lesson/study-diagram/lesson.ts';

const layout = {
  nodes: [{ id: 'reader', name: '독자' }, { id: 'cache', name: '캐시' }],
  routes: [{ id: 'lookup', from: 'reader', to: 'cache', points: [{ x: 0, y: 0 }, { x: 80, y: 0 }] }]
};
const lesson = { title: '캐시', view: 'map', steps: [
  { id: 'intro', title: '시작', events: [{ type: 'focus', target: 'reader' }] },
  { id: 'hit', title: '적중', events: [
    { type: 'reveal', target: 'cache' },
    { type: 'transfer', link: 'lookup', direction: 'reverse', label: '캐시 값' }
  ] }
] };
test('다른 자료의 등장 상태와 역방향 전달을 JSON만으로 계산한다', () => {
  const { steps } = compileLesson(lesson, layout);
  assert.deepEqual(steps[0].visible, ['reader']);
  assert.deepEqual(steps[2].visible, ['reader', 'cache']);
  assert.equal(steps[2].receiver, 'reader');
  assert.equal(steps[2].from, '캐시');
});
test('존재하지 않는 연결선은 빌드 전에 거부한다', () => {
  const invalid = structuredClone(lesson);
  invalid.steps[1].events[1].link = 'missing';
  assert.throws(() => compileLesson(invalid, layout), /missing/);
});

test('등장 전 대상 강조나 연결선 전달은 해당 사건에서 거부한다', () => {
  const invalid = structuredClone(lesson);
  invalid.steps[0].events[0].target = 'cache';
  assert.throws(() => compileLesson(invalid, layout), /intro: hidden target cache/);
  invalid.steps[0].events[0] = { type: 'transfer', link: 'lookup', label: '조회' };
  assert.throws(() => compileLesson(invalid, layout), /intro: hidden connector endpoint/);
});

test('도착 전후 관점은 누적되며 중간 단계 선택 시에도 복원된다', () => {
  const source = structuredClone(lesson);
  source.perspectives = { reader: '대기', cache: '비어 있음' };
  source.steps[0].events[0].knowledge = { reader: '조회 중' };
  source.steps[1].events[1].knowledge = { cache: '값 반환' };
  const { steps } = compileLesson(source, layout);
  assert.deepEqual(steps[0].before, source.perspectives);
  assert.deepEqual(steps[2].before, { reader: '조회 중', cache: '비어 있음' });
  assert.deepEqual(steps[2].after, { reader: '조회 중', cache: '값 반환' });
});

test('사건의 질문은 등록된 참여자를 참조하고 도착 전 상태와 함께 복원된다', () => {
  const source = structuredClone(lesson);
  source.perspectives = { reader: '대기', cache: '조회 전' };
  const event = source.steps[1].events[1];
  event.questions = { reader: '누구의 응답을 기다리나?' };
  event.knowledge = { reader: '값 수신' };
  const last = compileLesson(source, layout).steps.at(-1);
  assert.deepEqual(last.questions, event.questions);
  assert.equal(last.before.reader, '대기');
  assert.equal(last.after.reader, '값 수신');
  event.questions = { unknown: '누구인가?' };
  assert.throws(() => compileLesson(source, layout), /unknown perspective unknown/);
});

test('정지 단계는 두 대상의 설정을 한 장면에 모으고 전달 사건은 거부한다', () => {
  const source = structuredClone(lesson);
  source.perspectives = { reader: '대기', cache: '대기' };
  source.steps = [{
    id: 'setup', title: '설정', summary: '두 참여자를 등록한다.', presentation: 'static',
    events: [
      { type: 'focus', target: 'reader', questions: { reader: '어디로?' }, knowledge: { reader: '목적지 등록' } },
      { type: 'reveal', target: 'cache', questions: { cache: '누구에게?' }, knowledge: { cache: '독자 등록' } }
    ]
  }];
  const { steps, lessonSteps: [setup] } = compileLesson(source, layout);
  assert.deepEqual(setup.staticTargets, ['reader', 'cache']);
  assert.deepEqual(setup.staticQuestions, { reader: '어디로?', cache: '누구에게?' });
  assert.deepEqual(steps.at(-1).after, { reader: '목적지 등록', cache: '독자 등록' });
  source.steps[0].events[1] = { type: 'transfer', link: 'lookup', label: '조회' };
  assert.throws(() => compileLesson(source, layout), /static steps require focus or reveal events/);
});

test('전체 구조를 표시하면 나중에 등장 효과를 줄 노드와 연결선 양 끝도 처음부터 보인다', () => {
  const { steps } = compileLesson({ ...lesson, showAllNodes: true }, layout);
  for (const step of steps) assert.deepEqual(step.visible, ['reader', 'cache']);
  assert.equal(steps[1].type, 'reveal');
  assert.equal(steps[1].target, 'cache');
});
