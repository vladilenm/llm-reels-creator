import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCaption, checkVideo } from '../scripts/publish/prepare.mjs';

test('caption: counts hashtags and mentions, flags empty and long text', () => {
  const ok = checkCaption('Первая строка\nтекст @someone #ии #агенты #claude');
  assert.equal(ok.hashtags, 3);
  assert.equal(ok.mentions, 1);
  assert.deepEqual(ok.problems, []);
  assert.match(checkCaption('   ').problems[0], /пустая/);
  assert.match(checkCaption('а'.repeat(2201)).problems[0], /2201/);
  assert.equal(checkCaption('x #a #b #c #d #e #f').problems.length, 1);
});

test('video: requires 9:16 h264/hevc within duration limits', () => {
  assert.deepEqual(checkVideo({ codec: 'h264', width: 1080, height: 1920, seconds: 53.5 }), []);
  assert.equal(checkVideo({ codec: 'prores', width: 1920, height: 1080, seconds: 200 }).length, 3);
});
