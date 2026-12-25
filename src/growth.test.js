import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from './growth.js';

const r = (event, value, measured_on, player_id) => ({ player_id: player_id || 'a', event, value, measured_on });
const CATS = [['B', 'バッター'], ['R', 'ランナー'], ['F', '守備']];

test('測定：その年度の、その選手の記録だけを使う', () => {
  const s = G.series([r('run50', 9.5, '2026-03-31'), r('run50', 8.92, '2026-04-01'), r('run50', 8.46, '2027-03-31'), r('run50', 8, '2027-04-01'), r('run50', 7, '2026-08-01', 'b')], 'a', 2026);
  assert.deepEqual(s[0].pts.map((p) => p.v), [8.92, 8.46]);
  assert.equal(s[0].gain.text, '0.46秒速くなった');
});
test('測定：同じ日は一番良い記録だけ、遅くなったら伸びの言葉を出さない', () => {
  const s = G.series([r('run50', 8.5, '2026-05-01'), r('run50', 8.3, '2026-05-01'), r('run50', 8.4, '2026-09-01')], 'a', 2026);
  assert.deepEqual(s[0].pts.map((p) => p.v), [8.3, 8.4]);
  assert.equal(s[0].gain, null);
});
test('測定：2回以上測った種目を先に、最大4種目', () => {
  const two = (e) => [r(e, 10, '2026-05-01'), r(e, 20, '2026-06-01')];
  const s = G.series([r('run50', 9, '2026-05-01')].concat(two('throw'), two('pitch'), two('swing'), two('exit')), 'a', 2026);
  assert.deepEqual(s.map((x) => x.k), ['throw', 'pitch', 'swing', 'exit']);
  assert.equal(G.series([r('run50', 9, '2026-05-01')].concat(two('throw')), 'a', 2026)[1].k, 'run50');
});
test('測定の説明', () => {
  const s = G.series([r('throw', 38, '2026-04-10'), r('throw', 46, '2027-03-02'), r('run50', 9, '2026-04-10')], 'a', 2026);
  assert.equal(G.measNote(s), '4月から3月まで、2回の測定');
  assert.equal(G.measNote([]), '');
});
test('一文：伸びた測定、増えた安打、今年度の成績の順', () => {
  const m = G.series([r('run50', 8.92, '2026-04-10'), r('run50', 8.46, '2027-03-02'), r('throw', 38, '2026-04-10'), r('throw', 46, '2027-03-02')], 'a', 2026);
  assert.equal(G.headline(m, { g: 1, h: 0 }, null), '50m走が0.46秒速くなり、遠投は8mのびました。');
  assert.equal(G.headline(m.slice(1), { g: 1, h: 0 }, null), '遠投が8mのびました。');
  assert.equal(G.headline([], { g: 30, h: 25 }, { g: 19, h: 8 }), 'ヒットが、8本から25本にふえました。');
  assert.equal(G.headline([], { g: 30, h: 5 }, { g: 19, h: 8 }), '30試合に出て、5本のヒットを打ちました。');
  assert.equal(G.headline([], { g: 2, h: 0 }, null), '2試合に出場しました。');
  assert.equal(G.headline([], { g: 0, h: 0 }, null), '');
});
test('クイズ：得意な分野と次の分野', () => {
  assert.deepEqual(G.quiz({ all: [27, 78], cat: { B: [12, 28], R: [14, 24], F: [1, 26] } }, CATS), { done: 27, total: 78, best: 'ランナー', next: '守備' });
  assert.deepEqual(G.quiz({ all: [0, 78], cat: { B: [0, 28], F: [0, 26] } }, CATS), { done: 0, total: 78, best: '', next: '守備' });
  assert.equal(G.quiz({ all: [78, 78], cat: { B: [28, 28], F: [26, 26] } }, CATS).next, '');
  assert.equal(G.quiz(null, CATS), null);
});
test('学年と年度', () => {
  assert.equal(G.gradeAt('5年生', 2026, 2026), '5年生');
  assert.equal(G.gradeAt('5年生', 2026, 2025), '4年生');
  assert.equal(G.gradeAt('1年生', 2026, 2025), '');
  assert.equal(G.gradeAt('大人', 2026, 2025), '');
  assert.deepEqual(G.seasons([2026], [r('throw', 1, '2025-03-31')], 'a', 2026), [2026, 2024]);
});
