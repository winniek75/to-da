import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from './engine.js';
import * as F from './fielding.js';

// 自チームが先に守る試合。守備位置 n の選手は pn、控えは p10
const players = []; for (let i = 1; i <= 10; i++) players.push({ id: 'p' + i, no: i, name: '選手' + i, pos: [1] });
function start() { E.setPlayers(players); E.setLineup(players.slice(0, 9).map((p, i) => ({ pid: p.id, pos: i + 1 }))); const g = E.newGame({ first: 0 }); g.start = JSON.parse(JSON.stringify(E.LINEUP)); }
const P = (code, seq, o) => E.play(Object.assign({ code, bt: 'G', seq: seq || [] }, o));
const get = () => F.gameFielding(E.G, null, players);
const of = (n) => { const r = get().players['p' + n] || { po: 0, a: 0, e: 0 }; return [r.po, r.a, r.e]; };

test('流れとアウトの数から刺殺・捕殺を決める', () => {
  const c = (s, n, f) => { const r = F.playCredits(s, n, f); return [r.po, r.a]; };
  assert.deepEqual(c([6, 3], 1), [[3], [6]]);
  assert.deepEqual(c([3], 1), [[3], []]);
  assert.deepEqual(c([8], 1, true), [[8], []]);
  assert.deepEqual(c([6, 4, 3], 2), [[4, 3], [6, 4]]);
  assert.deepEqual(c([3, 6, 3], 2), [[6, 3], [3, 6]]);
  assert.deepEqual(c([8, 2], 2, true), [[8, 2], [8]]);      // フライのあと本塁でアウト
  assert.deepEqual(c([8, 6, 2], 2, true), [[8, 2], [8, 6]]);
  assert.deepEqual(c([6], 2, true), [[6, 6], []]);          // 1人で2つ
  assert.deepEqual(c([2, 5, 2, 5], 1), [[5], [2, 5]]);      // 挟殺：同じアウトでは1人1つ
  assert.deepEqual(c([5, 4, 3], 3), [[5, 4, 3], [5, 4]]);
  assert.deepEqual(c([], 1), [[], []]);
  assert.deepEqual(c([78, 6, 2], 1), [[2], [6]]);
});
test('ゴロ・フライ・三振・併殺・野選', () => {
  start(); P('OUT', [6, 3]); P('OUT', [8], { bt: 'F' }); ['S', 'S', 'S'].forEach(E.pitch);
  assert.deepEqual([of(6), of(3), of(8), of(2)], [[0, 1, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]]);
  start(); P('1B', [7]); P('DP', [6, 4, 3], { outs: [0, 'B'] }); P('1B', [9]); P('FC', [5, 4], { runners: { 0: 0 } });
  assert.deepEqual([of(6), of(4), of(3), of(5), of(7)], [[0, 1, 0], [2, 1, 0], [1, 0, 0], [0, 1, 0], [0, 0, 0]]);
  start(); P('1B', [7]); P('FC', [6, 4], { runners: { 0: 2 } }); // オールセーフは守備機会に入れない
  assert.deepEqual(get(), { players: {}, miss: { o: 0, e: 0 } });
});
test('失策：だれのエラーか。2人以上で選んでいなければ、だれにも付けない', () => {
  start(); P('E', [6]); P('E', [6, 3], { ef: 3 }); P('E', [5, 3], { ef: 5 }); P('E', [4, 3]); P('E');
  assert.deepEqual([of(6), of(3), of(5), of(4)], [[0, 1, 1], [0, 0, 1], [0, 0, 1], [0, 0, 0]]);
  assert.deepEqual(get().miss, { o: 0, e: 2 }); assert.equal(E.G.errs[1], 5);
  E.correctPa(E.G, 3, { ef: 4 }); assert.deepEqual(of(4), [0, 0, 1]);
  E.correctPa(E.G, 3, { code: '1B' }); assert.deepEqual(of(4), [0, 0, 0]); assert.equal(E.G.pa[3].ef, undefined);
});
test('走者のアウトとエラー：あとから付けた守備が入り、取り消しで一緒に消える', () => {
  start(); P('1B', [7]); E.runnerOut(0, 'CS'); assert.deepEqual(get().miss, { o: 1, e: 0 });
  assert.equal(E.setRunnerCredit(0, 'out', [2, 6]), true); assert.deepEqual([of(2), of(6), get().miss.o], [[0, 1, 0], [1, 0, 0], 0]);
  E.undo(); assert.equal(E.G.bases[0], 0); assert.equal(E.G.pa[0].rout, null);
  E.runnerAdv(0, 'ER'); assert.equal(get().miss.e, 1); E.setRunnerCredit(0, 'er', [9]); assert.deepEqual(of(9), [0, 0, 1]);
  E.runnerAdv(1, 'E2'); assert.deepEqual([of(9), get().miss.e], [[0, 0, 1], 0]);
  E.correctPa(E.G, 0, { advF: { 0: 2 } }); assert.deepEqual([of(9), of(2)], [[0, 0, 0], [0, 0, 1]]);
});
test('3アウト目が走者のアウトでも、あとから守備を付けられる', () => {
  start(); P('OUT', [6, 3]); P('OUT', [6, 3]); P('1B', [7]); E.runnerOut(0, 'PO'); assert.equal(E.batTeam(), 1);
  E.setRunnerCredit(2, 'out', [1, 3]); assert.deepEqual([of(1), of(3)], [[0, 1, 0], [3, 0, 0]]);
  P('OUT', [6, 3]); assert.deepEqual(of(6), [0, 2, 0]); // 相手の守備は数えない
});
test('ヒットで走者がアウト：送球の流れがあるときだけ付ける', () => {
  start(); P('2B', [7]); P('1B', [8], { runners: { 1: 0 } }); assert.deepEqual([get().miss.o, of(8)], [1, [0, 0, 0]]);
  E.undo(); P('1B', [8, 2], { runners: { 1: 0 } }); assert.deepEqual([get().miss.o, of(8), of(2)], [0, [0, 1, 0], [1, 0, 0]]);
});
test('交代・守備変更のあとは、そのとき守っていた選手に付く', () => {
  start(); P('OUT', [6, 3]); E.subIn(1, 5, { pid: 'p10' }, ''); P('OUT', [6, 3]); E.swapPos(1, 3, 6); P('E', [6]); P('OUT', [4], { bt: 'F' });
  assert.deepEqual([of(6), of(10), of(4)], [[0, 1, 0], [1, 1, 0], [0, 0, 1]]);
  const s = F.sumFielding([{ g: E.G, lineup: null }, { g: E.G, lineup: null }], players);
  assert.deepEqual([s.rows.p10.g, s.rows.p10.po, s.rows.p10.pos[4].po, s.rows.p10.pos[6].a], [2, 2, 2, 2]);
});
test('刺殺の合計＋不明＝アウトの数、失策の合計＋不明＝スコアボードのE', () => {
  start(); let rs = 5; const rnd = (n) => { rs = (rs * 16807) % 2147483647; return rs % n; };
  for (let i = 0; i < 400; i++) {
    const on = E.G.bases.map((x, b) => (x == null ? -1 : b)).filter((b) => b >= 0), z = rnd(12), s = [[6, 3], [5, 4, 3], [8], [], [1]][rnd(5)];
    if (z < 3) P('OUT', s, { bt: rnd(2) ? 'G' : 'F' }); else if (z < 5) P('1B', s); else if (z === 5) P('E', s); else if (z === 6 && on.length && E.G.outs < 2) P('DP', s, { outs: E.defaultDP() });
    else if (z === 7 && on.length) P('FC', s, { runners: E.defaultRunners('FC', '', on[0]) }); else if (z === 8 && on.length) E.runnerOut(on[0], 'CS'); else if (z === 9 && on.length) E.runnerAdv(on[on.length - 1], 'ER');
    else if (z === 10) P('SQZ', s, { bs: 'E' }); else ['S', 'S', 'S'].forEach(E.pitch);
  }
  const r = get(), sum = (k) => Object.values(r.players).reduce((t, x) => t + x[k], 0), outs = E.pitchTable(E.G, 1).reduce((t, x) => t + x.tot.o, 0);
  assert.ok(outs > 50); assert.equal(sum('po') + r.miss.o, outs); assert.equal(sum('e') + r.miss.e, E.G.errs[1]);
});
test('守備率の表示', () => {
  assert.equal(F.fpct({ po: 0, a: 0, e: 0 }), '---'); assert.equal(F.fpct({ po: 3, a: 1, e: 0 }), '1.000'); assert.equal(F.fpct({ po: 5, a: 4, e: 1 }), '.900'); assert.equal(F.fpct({ po: 0, a: 0, e: 1 }), '.000');
});
