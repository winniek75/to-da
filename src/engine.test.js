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
  assert.deepEqual(tb[0].inns[1], { p: 13, s: 7, b: 6, bf: 6, h: 2, k: 1, bb: 1, r: 1, sw: 2 });
  assert.equal(E.pc(1), 13);
  // 裏：相手投手
  E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] });
  assert.equal(E.pitchTable(E.G, 0)[0].inns[1].p, 3);
  // 2回表：投手交代（守備位置を入れ替え）→ 別の投手に付く
  const l = E.LINEUP.map((x) => ({ pid: x.pid, pos: x.pos })); l[0].pos = 5; l[4].pos = 1; E.setLineup(l);
  E.pitch('S'); E.pitch('F'); E.pitch('F'); E.pitch('S');
  tb = E.pitchTable(E.G, 1); assert.equal(tb.length, 2); assert.equal(tb[1].name, '選手5');
  assert.deepEqual(tb[1].inns[2], { p: 4, s: 4, b: 0, bf: 1, h: 0, k: 1, bb: 0, r: 0, sw: 2 }); assert.equal(tb[0].tot.p, 13);
  E.undo(); assert.equal(E.pitchTable(E.G, 1)[1].inns[2].p, 3);
  // 以前の形式（pin・pn なし）でも数えられる
  const old = JSON.parse(JSON.stringify(E.G)); delete old.pin; old.pa.forEach((x) => { delete x.pn; }); old.pcBy[1] = { '選手1': 13 };
  assert.equal(E.pitchTable(old, 1)[0].inns[1].p, 13);
});

test('打順からの交代：代打・代走・守備変更・相手の控え・取り消し', () => {
  E.setPlayers([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => ({ id: 'p' + n, name: '選手' + n, no: n, pos: [1], sk: [] })));
  E.setLineup([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => ({ pid: 'p' + n, pos: i + 1 })));
  E.newGame({ opp: '相手', first: 1 });
  // 1番がヒットで出塁 → 代走 p10 → 盗塁 → 2番の二塁打で生還
  E.play({ code: '1B', bt: 'G', seq: [7] });
  assert.equal(E.slotOnBase(1, 0), 0);
  assert.ok(E.subIn(1, 0, { pid: 'p10' }, 'PR'));
  assert.equal(E.LINEUP[0].pid, 'p10');
  assert.equal(E.runnerName(E.G.pa[0]), '選手10');
  E.runnerAdv(0, 'SB');
  // 2番に代打 p11
  assert.ok(E.subIn(1, 1, { pid: 'p11' }, 'PH'));
  E.play({ code: '2B', bt: 'L', seq: [8] });
  assert.equal(E.G.pa[1].pid, 'p11');
  assert.deepEqual(E.line('p1'), { pa: 1, ab: 1, h: 1, rbi: 0, run: 0, bb: 0, k: 0, sb: 0 });
  assert.deepEqual(E.line('p10'), { pa: 0, ab: 0, h: 0, rbi: 0, run: 1, bb: 0, k: 0, sb: 1 });
  assert.equal(E.line('p11').rbi, 1);
  assert.ok(E.allLines().some((l) => l.player_id === 'p10'));
  assert.equal(E.G.subs.length, 2);
  assert.match(E.subText(E.G.subs[0]), /^代走　1番　選手1 → 選手10$/);
  assert.match(E.subText(E.G.subs[1]), /^代打　2番/);
  // すでに打順にいる選手は入れられない
  assert.equal(E.subIn(1, 2, { pid: 'p10' }, ''), false);
  // 守備位置の入れ替え（3番=一塁 と 投手）
  assert.ok(E.swapPos(1, 2, 1));
  assert.equal(E.LINEUP[2].pos, 1); assert.equal(E.LINEUP[0].pos, 3);
  assert.equal(E.pitcherName(1), '選手3');
  // 取り消すと打順も戻る
  E.undo();
  assert.equal(E.LINEUP[2].pos, 3); assert.equal(E.G.subs.length, 2);
  // 相手：守備位置・控え・交代
  assert.equal(E.pitcherName(0), '相手投手');
  E.G.opl[3] = { n: '山田', no: '1', pos: 0 }; E.G.opb = [{ n: '佐藤', no: '10' }];
  assert.ok(E.swapPos(0, 3, 1));
  assert.equal(E.pitcherName(0), '山田');
  assert.ok(E.subIn(0, 3, { n: '佐藤', no: '10', b: 0 }, ''));
  assert.equal(E.pitcherName(0), '佐藤');
  assert.deepEqual(E.G.opb, [{ n: '山田', no: '1', used: 1 }]);
  const h = E.slotHistory(E.G, 0, 3, '佐藤');
  assert.equal(h[0].name, '山田'); assert.equal(h[1].move, true); assert.equal(h[2].name, '佐藤');
  E.undo();
  assert.equal(E.pitcherName(0), '山田'); assert.equal(E.G.opb.length, 1);
  const h1 = E.slotHistory(E.G, 1, 0, '選手10');
  assert.equal(h1[0].name, '選手1'); assert.equal(h1[1].role, 'PR');
});

test('代打・代走で出た選手の守備位置', () => {
  E.setPlayers([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => ({ id: 'p' + n, name: '選手' + n, no: n, pos: [1], sk: [] })));
  E.setLineup([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => ({ pid: 'p' + n, pos: i + 1 })));
  E.newGame({ opp: '相手', first: 1 });
  E.subIn(1, 5, { pid: 'p10' }, 'PH');           // 6番（遊撃）に代打
  assert.equal(E.pendRole(E.G, 1, 5), 'PH'); assert.deepEqual(E.pendList(1), [5]);
  assert.ok(E.swapPos(1, 5, 6));                  // そのまま遊撃に入る
  assert.equal(E.pendRole(E.G, 1, 5), ''); assert.equal(E.LINEUP[5].pos, 6);
  assert.equal(E.subText(E.G.subs[1]), '守備につく　選手10（代打→ショート）');
  E.undo(); assert.equal(E.pendRole(E.G, 1, 5), 'PH');
  assert.ok(E.swapPos(1, 5, 7));                  // 左翼に入り、左翼の選手が遊撃へ
  assert.equal(E.LINEUP[5].pos, 7); assert.equal(E.LINEUP[6].pos, 6); assert.equal(E.G.subs.length, 3);
  E.subIn(1, 0, { pid: 'p11' }, 'PR'); assert.equal(E.pendRole(E.G, 1, 0), 'PR');
  E.subIn(1, 0, { pid: 'p1' }, '');               // 守備から別の選手が入ると未定は消える
  assert.equal(E.pendRole(E.G, 1, 0), '');
  E.G.opl[2] = { n: '田中', no: '', pos: 4 }; E.subIn(0, 2, { n: '鈴木' }, 'PH');
  assert.deepEqual(E.pendList(0), [2]); assert.ok(E.swapPos(0, 2, 4)); assert.deepEqual(E.pendList(0), []);
});

test('投球の集計：試合の途中から回ごとの記録が始まった試合でも、先に投げた投手が出る', () => {
  const pa = (inn, pit, pn, code) => ({ t: 0, i: 0, inn, code: code || 'OUT', pit: pit.split(''), pn, scored: false });
  const g = { pcBy: [{}, { B投手: 18, A投手: 13 }], pin: [{}, { B投手: { 2: [9, 9, 0], 3: [9, 9, 0] } }],
    pa: [pa(1, 'BSSX'), pa(1, 'SSS', undefined, 'K'), pa(1, 'BBSSFX'), pa(2, 'SSS', 'B投手', 'K'), pa(2, 'SSS', 'B投手', 'K'), pa(2, 'SSS', 'B投手', 'K'), pa(3, 'SSSSSSSSS', 'B投手', 'K')] };
  const tb = E.pitchTable(g, 1);
  assert.deepEqual(tb.map((x) => x.name), ['A投手', 'B投手']);
  assert.equal(tb[0].tot.p, 13); assert.equal(tb[0].tot.bf, 3); assert.equal(tb[0].tot.k, 1); assert.equal(tb[0].inns[1].b, 3);
  assert.equal(tb[1].tot.p, 18); assert.equal(tb[1].tot.bf, 4);
});

test('投手の率：ストライク率・ボール率・空振り率', () => {
  assert.deepEqual(E.pitchRates({ p: 13, s: 7, b: 6, sw: 2 }), { strike: 54, ball: 46, swing: 15 });
  assert.deepEqual(E.pitchRates({ p: 0, s: 0, b: 0, sw: 0 }), { strike: null, ball: null, swing: null });
  // 記録中の打席の空振りも数える
  roster(); E.newGame({ first: 0 }); E.pitch('S'); E.pitch('B');
  assert.equal(E.pitchTable(E.G, 1)[0].tot.sw, 1);
});

test('背番号：0 と 00 は別の番号', () => {
  assert.equal(E.normNo('00'), '00'); assert.equal(E.normNo(' 7 '), '7'); assert.equal(E.normNo('０７'), '07'); assert.equal(E.normNo('1000'), null); assert.equal(E.normNo('a'), null); assert.equal(E.normNo(''), null);
  const ps = [{ id: 'a', no: '10' }, { id: 'b', no: '00' }, { id: 'c', no: '0' }, { id: 'd', no: '1' }];
  assert.deepEqual(ps.slice().sort(E.noCmp).map((p) => p.no), ['0', '00', '1', '10']);
  assert.equal(E.sameNo(ps, '00', 'x').id, 'b'); assert.equal(E.sameNo(ps, '0', 'x').id, 'c');
  assert.equal(E.sameNo(ps, '00', 'b'), null); assert.equal(E.sameNo(ps, '000', 'x'), null);
});

test('試合後の訂正：結果を直すと安打・失策・得点・成績が数え直される', () => {
  roster(); E.newGame({ opp: '相手', first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.play({ code: '1B', bt: 'G', seq: [7] }); E.play({ code: 'OUT', bt: 'F', seq: [8] });
  E.play({ code: '2B', bt: 'L', seq: [9] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'K', kk: 'C' });
  const g = JSON.parse(JSON.stringify(E.G));
  assert.deepEqual(g.score[1], [1]); assert.equal(g.hits[1], 3);
  // 1番のヒットは、本当はエラーだった
  assert.equal(E.correctPa(g, 0, { code: 'E', bt: 'G', seq: [6] }), true);
  assert.deepEqual([g.hits[1], g.errs[0], g.errs[1]], [2, 1, 0]);
  assert.equal(E.line('p1', g).h, 0); assert.equal(E.line('p1', g).ab, 1);
  // 2番は本当はホームインしていた → 戻す
  E.correctPa(g, 1, { reached: 4 }); assert.deepEqual(g.score[1], [2]); assert.equal(E.line('p2', g).run, 1);
  E.correctPa(g, 1, { reached: 3 }); assert.deepEqual(g.score[1], [1]); assert.equal(E.line('p2', g).run, 0);
  // 4番の打点を直す・三振を空振りに
  E.correctPa(g, 3, { rbi: 1 }); assert.equal(E.line('p4', g).rbi, 1);
  E.correctPa(g, 5, { code: 'K', kk: 'S' }); assert.equal(g.pa[5].kk, 'S'); assert.equal(g.pa[5].outNo, 3);
  // アウトをヒットに直すとアウトの順は消える
  E.correctPa(g, 2, { code: '1B', reached: 1 }); assert.equal(g.pa[2].outNo, 0); assert.equal(g.hits[1], 3);
  // 打者の取り違え
  E.correctPa(g, 0, { pid: 'p9', name: '選手9' }); assert.equal(E.line('p9', g).pa, 1); assert.equal(E.line('p1', g).pa, 0);
  assert.equal(E.total(1, g), 1);
  assert.equal(E.correctPa(g, 99, { code: '1B' }), false);
});

test('試合中の訂正：直して、1つ戻すで取り消せる。塁にいる走者の位置は変えない', () => {
  roster(); E.newGame({ opp: '相手', first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.play({ code: 'OUT', bt: 'F', seq: [8] });
  assert.equal(E.onBase(0), true); assert.equal(E.onBase(1), false);
  assert.equal(E.correctLive(0, { code: 'E', seq: [6], reached: 0 }), true);
  assert.deepEqual([E.G.hits[1], E.G.errs[0], E.G.pa[0].reached, E.G.bases[0], E.G.outs], [0, 1, 1, 0, 1]);
  assert.equal(E.line('p1').h, 0);
  assert.equal(E.undo(), true); assert.deepEqual([E.G.hits[1], E.G.errs[0], E.G.pa[0].code], [1, 0, '1B']);
  const n = E.H.length; assert.equal(E.correctLive(9, { code: '1B' }), false); assert.equal(E.H.length, n);
});
