import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from './engine.js';
import * as S from './story.js';

const players = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, name: '姓' + i + ' 名' + i, no: String(i + 1), pos: [] }));
function start() {
  E.setPlayers(players); E.setTeamName('テスト');
  E.setLineup([6, 4, 8, 3, 5, 7, 9, 2, 1].map((pos, i) => ({ pid: 'p' + i, pos })));
  const g = E.newGame({ opp: '相手', first: false }); g.start = JSON.parse(JSON.stringify(E.LINEUP)); return g;
}
const play = (code) => E.play({ code });
const out3 = () => { play('OUT'); play('OUT'); play('OUT'); };

test('守備についた回と位置：回の間の交代は次の回から数える', () => {
  start(); out3(); out3(); // 1回
  E.subIn(1, 6, { pid: 'p9' }, ''); // 2回の守備の前に右翼を交代
  out3(); out3();
  const f = S.fielding(E.G, null, players);
  assert.equal(f.innings, 2);
  assert.deepEqual(f.players.p6.inns, [1]);
  assert.deepEqual(f.players.p9.inns, [2]);
  assert.deepEqual(f.players.p9.order, [9]);
  assert.deepEqual(f.players.p0.pos[6], [1, 2]);
});

test('回の途中の守備変更は、両方の位置に数える', () => {
  start(); play('OUT'); E.swapPos(1, 0, 1); play('OUT'); play('OUT'); out3();
  const f = S.fielding(E.G, null, players);
  assert.deepEqual(f.players.p0.order, [6, 1]);
  assert.deepEqual(f.players.p8.order, [1, 6]);
  assert.equal(f.players.p0.inns.length, 1);
});

test('勝ち越しの一打と見出し・得点表', () => {
  start(); play('HR'); out3(); // 相手1点、こちら0点
  out3(); out3(); play('HR'); out3(); // 2回：同点
  out3(); play('1B'); play('HR'); out3(); // 3回：2点で勝ち越し
  const a = S.goAhead(E.G);
  assert.equal(a.inn, 3); assert.equal(a.pa.code, 'HR');
  assert.equal(S.headline(E.G), '3回に逆転して、勝利');
  const ls = S.lineScore(E.G);
  assert.deepEqual(ls.them, ['1', '0', '0']); assert.deepEqual(ls.us, ['0', '1', '2']);
  const hi = S.highlights(E.G, players, {});
  assert.equal(hi.length, 3); assert.equal(hi[0].title, '逆転の一打');
  assert.equal(new Set(hi.map((x) => x.pid)).size, 3);
});

test('はじめてのヒットは、前の試合がある選手だけ', () => {
  start(); out3(); play('1B'); out3();
  const first = (prior) => S.highlights(E.G, players, prior).some((x) => x.title === 'はじめてのヒット');
  const pid = E.G.pa.find((x) => x.code === '1B').pid;
  assert.equal(first({}), false);
  assert.equal(first({ [pid]: { g: 3, h: 0 } }), true);
  assert.equal(first({ [pid]: { g: 3, h: 2 } }), false);
});

test('出場した選手と一覧・出場バランス', () => {
  start(); out3(); out3(); E.subIn(1, 6, { pid: 'p10' }, ''); out3(); out3();
  const rows = S.gameRows(E.G, null, players);
  assert.equal(rows.length, 10);
  assert.equal(rows.find((r) => r.pid === 'p10').text, '2回から守備');
  const u = S.usage([{ game: { id: 'a', played_on: '2026-04-01' }, g: E.G, lineup: null }], players);
  assert.equal(u.innings, 2);
  assert.equal(u.rows.find((r) => r.pid === 'p10').innings, 1);
  assert.equal(u.rows.find((r) => r.pid === 'p11').innings, 0);
});

test('名前の出し方', () => {
  const p = { name: '北川　律', no: '9' };
  assert.equal(S.shortName(p, 'family'), '北川');
  assert.equal(S.shortName(p, 'no'), '#9');
  assert.equal(S.shortName(p, 'full'), '北川　律');
});
