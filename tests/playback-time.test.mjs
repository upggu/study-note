import test from 'node:test';
import assert from 'node:assert/strict';
import { PlaybackTime } from '../src/components/demos/iso-lesson/study-diagram/playback-time.ts';

test('일시정지한 시간은 이동 시간에서 제외한다', () => {
  const time = new PlaybackTime();
  time.start(100);
  time.pause(450);
  assert.equal(time.elapsed(9000), 350);
  time.resume(9000);
  assert.equal(time.elapsed(9050), 400);
});

test('정지 중 다시 시작하거나 단계를 교체하면 이전 진행 시간이 사라진다', () => {
  const time = new PlaybackTime();
  time.start(100);
  time.pause(800);
  time.start(2000);
  assert.equal(time.elapsed(2000), 0);
  time.start(2100);
  assert.equal(time.elapsed(2105), 5);
});
