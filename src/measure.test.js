import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from './measure.js';

const R = (pid, ev, value, on, c) => ({ id: pid + ev + on + (c || ''), player_id: pid, event: ev, value, measured_on: on, created_at: on + 'T00:00:0' + (c || 0) });

test('タイムは小さいほど、距離・速さは大きいほど良い', () => {
  assert.equal(M.better('run50', 7.9, 8.1), true);
  assert.equal(M.better('throw', 45, 40), true);
  assert.equal(M.better('throw', 40, 45), false);
});

test('自己ベスト更新の印：最初の記録は「初」、前より良いときだけ更新', () => {
  const rows = [R('a', 'run50', 8.5, '2026-06-01'), R('a', 'run50', 8.7, '2026-07-01'), R('a', 'run50', 8.3, '2026-08-01'), R('a', 'run50', 8.3, '2026-09-01')];
  const h = M.history(rows, 'a', 'run50');
  assert.deepEqual(h.map((x) => [x.first, x.pb]), [[true, false], [false, false], [false, true], [false, false]]);
  const s = M.summary(rows, 'a', 'run50');
  assert.equal(s.best.value, 8.3); assert.equal(s.isBest, true); assert.equal(s.diff.same, true);
});

test('前回との差', () => {
  const s = M.summary([R('a', 'pitch', 90, '2026-05-01'), R('a', 'pitch', 97, '2026-06-01')], 'a', 'pitch');
  assert.deepEqual(s.diff, { up: true, same: false, abs: 7 });
  const t = M.summary([R('a', 'run50', 8.0, '2026-05-01'), R('a', 'run50', 8.2, '2026-06-01')], 'a', 'run50');
  assert.equal(t.diff.up, false); assert.equal(t.diff.abs, 0.2); assert.equal(t.isBest, false);
});

test('トップ3：選手ごとの一番良い記録で並べ、同じ記録は同じ順位', () => {
  const rows = [R('a', 'throw', 40, '2026-05-01'), R('a', 'throw', 48, '2026-06-01'), R('b', 'throw', 45, '2026-05-01'), R('c', 'throw', 45, '2026-05-02'), R('d', 'throw', 30, '2026-05-01'), R('e', 'run50', 7, '2026-05-01')];
  const t = M.top(rows, 'throw', 3);
  assert.deepEqual(t.map((x) => [x.player_id, x.rank, x.value]), [['a', 1, 48], ['b', 2, 45], ['c', 2, 45]]);
  const t2 = M.top([R('a', 'run50', 8, '2026-05-01'), R('b', 'run50', 7.5, '2026-05-01')], 'run50', 3);
  assert.equal(t2[0].player_id, 'b');
});

test('チーム平均は選手ごとの最新の記録で出す', () => {
  const rows = [R('a', 'pitch', 80, '2026-05-01'), R('a', 'pitch', 90, '2026-06-01'), R('b', 'pitch', 70, '2026-05-01')];
  assert.deepEqual(M.teamAvg(rows, 'pitch'), { n: 2, avg: 80 });
  assert.equal(M.teamAvg(rows, 'run50'), null);
});

test('期間内の自己ベスト更新', () => {
  const rows = [R('a', 'pitch', 80, '2026-05-01'), R('a', 'pitch', 85, '2026-12-02'), R('a', 'pitch', 90, '2026-12-03'), R('b', 'pitch', 70, '2026-12-02')];
  const p = M.recentPBs(rows, '2026-12-01');
  assert.deepEqual(p.map((x) => [x.player_id, x.value]), [['a', 90]]); // 同じ選手・種目は最新の更新だけ
});

test('入力値の読み取り（全角・読点も受け付ける）', () => {
  assert.equal(M.parseVal('８．２５'), 8.25);
  assert.equal(M.parseVal('8、3'), 8.3);
  assert.equal(M.parseVal('45'), 45);
  assert.equal(M.parseVal(''), null);
  assert.equal(M.parseVal('abc'), null);
  assert.equal(M.parseVal('0'), null);
});

test('グラフ：点の数だけ丸を描き、自己ベストは赤', () => {
  const h = M.history([R('a', 'run50', 8.5, '2026-06-01'), R('a', 'run50', 8.2, '2026-07-01')], 'a', 'run50');
  const svg = M.chart(h, 'run50');
  assert.equal((svg.match(/<circle/g) || []).length, 2);
  assert.ok(svg.includes('#cc3a2b'));
  assert.ok(M.chart(h.slice(0, 1), 'run50').includes('<circle'));
  assert.equal(M.monthsAgo('2026-12-16', 3), '2026-09-16');
});

test('捕手の二塁・三塁送球タイムは小さいほど良い', () => {
  assert.equal(M.EV.c2b.unit, '秒'); assert.equal(M.better('c2b', 2.0, 2.2), true);
  assert.equal(M.better('c3b', 1.9, 1.8), false);
  assert.ok(M.EV.c2b.k.length <= 20 && M.EV.c3b.k.length <= 20); // データベースの長さ制限
});
