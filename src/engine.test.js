import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from './engine.js';

function roster() {
  const ps = []; for (let i = 1; i <= 9; i++) ps.push({ id: 'p' + i, no: i, name: '選手' + i, pos: [i] });
  E.setPlayers(ps); E.setLineup(ps.map((p, i) => ({ pid: p.id, pos: i + 1 })));
}

test('後攻：1回の流れ・得点・球数', () => {
  roster(); E.newGame({ opp: '相手', first: 0 });
  ['C', 'S', 'B', 'S'].forEach(E.pitch); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.pitch('B'); E.play({ code: '1B', bt: 'L', seq: [8] }); E.play({ code: 'OUT', bt: 'F', seq: [8] });
  assert.deepEqual([E.G.inn, E.G.half, E.batTeam()], [1, 1, 1]);
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.runnerAdv(0, 'SB'); ['B', 'B', 'B', 'B'].forEach(E.pitch); E.pitch('C'); E.play({ code: '2B', bt: 'L', seq: [7] });
  ['C', 'F', 'S'].forEach(E.pitch); E.play({ code: 'OUT', bt: 'G', seq: [4, 3] }); E.play({ code: 'OUT', bt: 'F', seq: [9] });
  E.play({ code: 'OUT', bt: 'G', seq: [5, 3] }); E.pitch('B'); E.pitch('C');
  assert.deepEqual(E.G.score, [[0, 0], [1]]); assert.deepEqual(E.G.hits, [1, 2]);
  assert.deepEqual([E.G.inn, E.G.half, E.G.outs, E.G.b, E.G.s], [2, 0, 1, 1, 1]);
  assert.equal(E.pc(1), 11); assert.equal(E.pc(0), 12);
  assert.equal(E.G.pa[4].sb, 1); assert.equal(E.G.pa[0].kk, 'S');
  assert.equal(E.line('p1').h, 1); assert.equal(E.line('p1').run, 1); assert.equal(E.line('p3').rbi, 1);
  assert.equal(E.allLines().length, 6);
});

test('先攻：表に自チームが攻撃する', () => {
  roster(); E.newGame({ opp: '相手', first: 1 });
  assert.equal(E.batTeam(), 1); assert.deepEqual(E.G.score, [[], [0]]);
  E.play({ code: 'HR', bt: 'F', seq: [8] }); assert.equal(E.total(1), 1); assert.equal(E.G.pa[0].pid, 'p1');
  E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] });
  assert.deepEqual([E.G.inn, E.G.half, E.batTeam()], [1, 1, 0]); assert.deepEqual(E.G.score, [[0], [1]]);
  E.pitch('B'); assert.equal(E.pc(1), 1);
  E.play({ code: 'E', bt: 'G', seq: [6] }); assert.deepEqual(E.G.errs, [0, 1]);
});

test('満塁の押し出し・本塁打・取り消し・併殺・暴投・修正', () => {
  roster(); E.newGame({ first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.play({ code: '1B', bt: 'G', seq: [7] }); E.play({ code: '1B', bt: 'L', seq: [9] });
  ['B', 'B', 'B', 'B'].forEach(E.pitch); assert.equal(E.total(1), 1);
  E.play({ code: 'HR', bt: 'F', seq: [8] }); assert.equal(E.total(1), 5); assert.equal(E.G.pa[4].rbi, 4);
  assert.equal(E.undo(), true); assert.equal(E.total(1), 1);
  E.play({ code: 'DP', bt: 'G', seq: [5, 4, 3], outs: E.defaultDP() }); assert.equal(E.G.outs, 2);
  assert.deepEqual(E.G.bases.map((x) => x != null), [false, true, true]);
  E.allAdv('WP'); assert.equal(E.total(1), 2); E.runnerBack(2);
  assert.deepEqual(E.G.bases.map((x) => x != null), [false, true, false]);
  E.runnerOut(1, 'PO'); assert.deepEqual([E.G.inn, E.G.half], [1, 1]);
});

test('野選・犠飛・振り逃げ・自由記入', () => {
  roster(); E.newGame({ first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [9] }); E.play({ code: 'FC', bt: 'G', seq: [6, 4], outs: [0] });
  assert.equal(E.G.outs, 1); assert.deepEqual(E.G.bases.map((x) => x != null), [true, false, false]);
  E.runnerAdv(0, 'SB'); E.runnerAdv(1, 'BK'); E.play({ code: 'SF', seq: [8] }); assert.equal(E.total(1), 1); assert.equal(E.G.outs, 2);
  E.play({ code: 'KWP' }); assert.equal(E.G.bases[0] != null, true); assert.equal(E.line('p4').k, 1);
  E.play({ code: 'OTHO', note: '反則打球' }); assert.deepEqual([E.G.inn, E.G.half], [1, 1]);
  assert.match(E.G.log[0][1], /反則打球/);
});

test('打順が空の枠でも記録できる・年度は4月始まり', () => {
  E.setPlayers([]); E.setLineup([]); E.newGame({ first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [8] }); assert.equal(E.G.pa[0].pid, null); assert.equal(E.allLines().length, 0);
  assert.equal(E.seasonOf('2026-03-31'), 2025); assert.equal(E.seasonOf('2026-04-01'), 2026);
});

test('保存した状態から再開できる', () => {
  roster(); E.newGame({ first: 0 }); E.pitch('B'); E.play({ code: '2B', bt: 'L', seq: [7] });
  const saved = JSON.parse(JSON.stringify(E.G)); E.newGame({}); E.setG(saved);
  E.play({ code: '2B', bt: 'G', seq: [9] }); assert.equal(E.total(0), 1); assert.equal(E.G.pa.length, 2);
});

test('走者の行き先を指定：二塁走者は生還、一塁走者は三塁で止まる', () => {
  roster(); E.newGame({ first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.play({ code: '1B', bt: 'G', seq: [7] });
  assert.deepEqual(E.defaultRunners('1B'), { 0: 2, 1: 3 });
  assert.equal(E.checkRunners('1B', { 0: 2, 1: 4 }), null);
  assert.match(E.checkRunners('1B', { 0: 3, 1: 3 }), /同じ塁/);
  assert.match(E.checkRunners('1B', { 0: 4, 1: 3 }), /追い越/);
  assert.match(E.checkRunners('2B', { 0: 2, 1: 4 }), /打者/);
  E.play({ code: '1B', bt: 'L', seq: [89], runners: { 0: 3, 1: 4 } });
  assert.equal(E.total(1), 1); assert.deepEqual(E.G.bases.map((x) => x != null), [true, false, true]);
  assert.equal(E.G.pa[2].rbi, 1); assert.equal(E.G.pa[0].reached, 4); assert.equal(E.G.pa[1].reached, 3);
  assert.match(E.G.log[0][1], /右中間/); assert.equal(E.seqText([89]), '右中'); assert.equal(E.seqText([6, 4, 3]), '6-4-3');
  // 外野フライで三塁走者だけ生還（タッチアップ）、一塁走者はそのまま
  E.play({ code: 'OUT', bt: 'F', seq: [9], runners: { 0: 1, 2: 4 } });
  assert.equal(E.total(1), 2); assert.equal(E.G.outs, 1); assert.deepEqual(E.G.bases.map((x) => x != null), [true, false, false]);
  // ヒットで一塁走者が三塁を狙ってアウト
  E.play({ code: '1B', bt: 'G', seq: [9], runners: { 0: 0 } });
  assert.equal(E.G.outs, 2); assert.equal(E.G.pa[2].rout.why, 'RO'); assert.deepEqual(E.G.bases.map((x) => x != null), [true, false, false]);
});

test('相手選手の名前・選手交代の記録', () => {
  roster(); E.newGame({ first: 0, opl: [{ n: '田所', no: '6' }] });
  assert.equal(E.batter(0, 0).name, '田所'); assert.equal(E.batter(0, 1).name, '相手2番');
  E.play({ code: '1B', bt: 'G', seq: [78] }); assert.equal(E.G.pa[0].name, '田所');
  E.G.opP = '佐伯'; assert.equal(E.pitcherName(0), '佐伯');
  E.recordSub({ kind: 'sub', t: 1, i: 6, out: '選手7', name: '選手10', pid: 'p10', pos: 7 });
  E.recordSub({ kind: 'pos', t: 1, name: '選手1', from: 1, to: 5 });
  assert.equal(E.G.subs.length, 2); assert.match(E.G.log[1][1], /選手交代　7番　選手7 → 選手10（レフト）/); assert.match(E.G.log[0][1], /守備変更　選手1（ピッチャー→サード）/);
});

test('投球の集計：投手ごと・回ごと', () => {
  roster(); E.newGame({ first: 0 });
  ['C', 'S', 'B', 'S'].forEach(E.pitch);                       // 三振 4球
  E.pitch('B'); E.play({ code: '1B', bt: 'L', seq: [8] });      // 安打 2球
  ['B', 'B', 'B', 'B'].forEach(E.pitch);                       // 四球 4球
  E.play({ code: '2B', bt: 'L', seq: [7] });                   // 二塁打 1球、1点
  E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'F', seq: [8] });
  let tb = E.pitchTable(E.G, 1); assert.equal(tb.length, 1); assert.equal(tb[0].name, '選手1');
  assert.deepEqual(tb[0].inns[1], { p: 13, s: 7, b: 6, bf: 6, h: 2, k: 1, bb: 1, r: 1 });
  assert.equal(E.pc(1), 13);
  // 裏：相手投手
  E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] });
  assert.equal(E.pitchTable(E.G, 0)[0].inns[1].p, 3);
  // 2回表：投手交代（守備位置を入れ替え）→ 別の投手に付く
  const l = E.LINEUP.map((x) => ({ pid: x.pid, pos: x.pos })); l[0].pos = 5; l[4].pos = 1; E.setLineup(l);
  E.pitch('S'); E.pitch('F'); E.pitch('F'); E.pitch('S');
  tb = E.pitchTable(E.G, 1); assert.equal(tb.length, 2); assert.equal(tb[1].name, '選手5');
  assert.deepEqual(tb[1].inns[2], { p: 4, s: 4, b: 0, bf: 1, h: 0, k: 1, bb: 0, r: 0 }); assert.equal(tb[0].tot.p, 13);
  E.undo(); assert.equal(E.pitchTable(E.G, 1)[1].inns[2].p, 3);
  // 以前の形式（pin・pn なし）でも数えられる
  const old = JSON.parse(JSON.stringify(E.G)); delete old.pin; old.pa.forEach((x) => { delete x.pn; }); old.pcBy[1] = { '選手1': 13 };
  assert.equal(E.pitchTable(old, 1)[0].inns[1].p, 13);
});
