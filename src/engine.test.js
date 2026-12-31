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
  assert.deepEqual(tb[0].inns[1], { p: 13, s: 7, b: 6, bf: 6, h: 2, k: 1, bb: 1, r: 1, sw: 2, o: 3, er: 1 });
  assert.equal(E.pc(1), 13);
  // 裏：相手投手
  E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] }); E.play({ code: 'OUT', bt: 'G', seq: [6, 3] });
  assert.equal(E.pitchTable(E.G, 0)[0].inns[1].p, 3);
  // 2回表：投手交代（守備位置を入れ替え）→ 別の投手に付く
  const l = E.LINEUP.map((x) => ({ pid: x.pid, pos: x.pos })); l[0].pos = 5; l[4].pos = 1; E.setLineup(l);
  E.pitch('S'); E.pitch('F'); E.pitch('F'); E.pitch('S');
  tb = E.pitchTable(E.G, 1); assert.equal(tb.length, 2); assert.equal(tb[1].name, '選手5');
  assert.deepEqual(tb[1].inns[2], { p: 4, s: 4, b: 0, bf: 1, h: 0, k: 1, bb: 0, r: 0, sw: 2, o: 1, er: 0 }); assert.equal(tb[0].tot.p, 13);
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

// ---- 自責点・投球回・防御率 ----
const ers = (g) => E.runInfo(g || E.G).sort((a, b) => a.k - b.k).map((x) => [x.k, x.er]);
const P = (code, o) => E.play(Object.assign({ code, bt: 'G', seq: [] }, o || {}));
const defend = () => { roster(); E.newGame({ first: 0 }); }; // 1回表：自チームが守る

test('自責点：ヒットで入った点は自責点。投球回と防御率', () => {
  defend(); P('2B'); P('1B', { runners: { 1: 4 } }); P('OUT'); P('OUT'); P('OUT');
  assert.deepEqual(ers(), [[0, 1]]);
  const t = E.pitchTable(E.G, 1)[0].tot; assert.deepEqual([t.o, t.r, t.er], [3, 1, 1]);
  assert.equal(E.ipText(16), '5 1/3'); assert.equal(E.ipText(2), '2/3'); assert.equal(E.ipText(0), '0');
  assert.equal(E.era(1, 3, 7), '7.00'); assert.equal(E.era(2, 18, 9), '3.00'); assert.equal(E.era(1, 0, 7), '---');
});
test('自責点：エラーで出た走者の得点は、自責点にならない', () => {
  defend(); P('E'); P('HR'); assert.deepEqual(ers(), [[0, 0], [1, 1]]);
});
test('自責点：二死からのエラーのあとは、本塁打でも自責点にならない', () => {
  defend(); P('OUT'); P('OUT'); P('E'); P('HR'); P('1B'); P('HR');
  assert.deepEqual(ers(), [[2, 0], [3, 0], [4, 0], [5, 0]]);
});
test('自責点：エラーのあとに代わった投手は、その恩恵を受けない', () => {
  defend(); P('OUT'); P('OUT'); P('E'); E.swapPos(1, 4, 1); P('HR');
  assert.deepEqual(ers(), [[2, 0], [3, 1]]);
  const tb = E.pitchTable(E.G, 1); assert.deepEqual(tb.map((x) => [x.name, x.tot.o, x.tot.r, x.tot.er]), [['選手1', 2, 1, 0], ['選手5', 0, 1, 1]]);
});
test('自責点：パスボールで生還しても、あとのヒットで入っていた点なら自責点', () => {
  defend(); P('3B'); E.runnerAdv(2, 'PB'); assert.deepEqual(ers(), [[0, 0]]);
  P('1B'); assert.deepEqual(ers(), [[0, 1]]);
  defend(); P('3B'); E.runnerAdv(2, 'PB'); P('OUT'); P('OUT'); P('OUT'); assert.deepEqual(ers(), [[0, 0]]);
  assert.match(E.runInfo(E.G)[0].why, /パスボール/);
});
test('自責点：暴投・盗塁・ボークで進んだ分は自責点', () => {
  defend(); P('1B'); E.runnerAdv(0, 'SB'); E.runnerAdv(1, 'WP'); E.runnerAdv(2, 'BK'); assert.deepEqual(ers(), [[0, 1]]);
});
test('自責点：エラーの走者と野選で入れ替わった打者も自責点にならない', () => {
  defend(); P('E'); P('FC', { outs: [0] }); P('HR'); assert.deepEqual(ers(), [[1, 0], [2, 1]]);
});
test('自責点：エラーで出た走者が盗塁死しても、アウトを二重に数えない', () => {
  defend(); P('E'); E.runnerOut(0, 'CS'); P('OUT'); P('HR'); assert.deepEqual(ers(), [[3 - 1, 1]]);
});
test('失点の責任：残した走者は前の投手、野選で入れ替わった走者も前の投手', () => {
  defend(); P('1B'); E.swapPos(1, 4, 1); P('FC', { outs: [0] }); P('HR');
  assert.deepEqual(E.pitchTable(E.G, 1).map((x) => [x.name, x.tot.r, x.tot.er]), [['選手1', 1, 1], ['選手5', 1, 1]]);
  // 3-0 から代わった投手の四球は、前の投手の責任。0-2 からなら新しい投手
  defend(); ['B', 'B', 'B'].forEach(E.pitch); E.swapPos(1, 4, 1); E.pitch('B'); assert.equal(E.G.pa[0].pn, '選手1');
  defend(); ['C', 'C'].forEach(E.pitch); E.swapPos(1, 4, 1); ['B', 'B', 'B', 'B'].forEach(E.pitch); assert.equal(E.G.pa[0].pn, '選手5');
});
test('走者のエラー進塁：失策に数え、自責点の計算に入る。手で決めた値が優先', () => {
  defend(); P('1B'); E.runnerAdv(0, 'ER'); assert.equal(E.G.errs[1], 1); E.runnerBack(1); assert.equal(E.G.errs[1], 0);
  E.runnerAdv(0, 'ER'); E.runnerAdv(1, 'ER'); P('1B'); P('OUT'); P('OUT'); P('OUT');
  assert.deepEqual(ers(), [[0, 0]]); assert.equal(E.runInfo(E.G)[0].chk, true);
  E.correctPa(E.G, 0, { er: 1 }); assert.deepEqual(ers(), [[0, 1]]); assert.equal(E.G.errs[1], 2); assert.equal(E.runInfo(E.G)[0].chk, false);
  E.correctPa(E.G, 0, { er: null }); assert.deepEqual(ers(), [[0, 0]]);
});
test('自責点：ヒットをエラーに直すと、自責点も計算し直される', () => {
  defend(); P('1B'); P('HR'); assert.deepEqual(ers(), [[0, 1], [1, 1]]);
  E.correctLive(0, { code: 'E' }); assert.deepEqual(ers(), [[0, 0], [1, 1]]);
});
test('自責点：起きた順の記録がない古い試合でも見積もれる', () => {
  defend(); P('OUT'); P('OUT'); P('E'); P('HR'); const g = JSON.parse(JSON.stringify(E.G)); delete g.ev; g.pa.forEach((x) => { if (x.rout) delete x.rout.pn; });
  assert.deepEqual(ers(g), [[2, 0], [3, 0]]); assert.equal(E.pitchTable(g, 1)[0].tot.o, 2);
});

// ---- タイブレーク ----
test('タイブレーク：継続打順で走者を置き、次の攻撃も自動で続く', () => {
  roster(); E.newGame({ first: 0 }); P('OUT'); P('OUT'); P('OUT'); P('1B'); P('OUT'); P('OUT'); P('OUT'); // 自チームは次が5番
  P('OUT'); assert.equal(E.tbReady(), false); P('OUT'); P('OUT'); // 2回表おわり → 2回裏
  assert.equal(E.tbReady(), true); assert.equal(E.setTb({ bases: 12, outs: 0 }), true);
  assert.deepEqual(E.G.bases.map((r) => (r == null ? null : E.G.pa[r].name)), ['選手4', '選手3', null]);
  assert.equal(E.line('p4').pa, 1); // 打席には数えない
  P('SAC'); P('1B', { runners: { 1: 3, 2: 4 } }); assert.equal(E.total(1), 1); assert.equal(E.line('p3').run, 1); assert.equal(E.line('p6').rbi, 1);
  P('OUT'); P('OUT'); // 3回表：相手も自動でタイブレーク
  assert.deepEqual([E.G.inn, E.G.half, E.G.bases.map((r) => r != null)], [3, 0, [true, true, false]]);
  P('HR'); assert.deepEqual(E.runInfo(E.G).filter((x) => x.t === 0).map((x) => x.er), [0, 0, 1]);
  const c = E.pitchTable(E.G, 1)[0].inns[3]; assert.deepEqual([c.bf, c.r, c.er], [1, 3, 1]);
  E.undo(); assert.deepEqual(E.G.bases.map((r) => r != null), [true, true, false]); assert.equal(E.total(0), 0);
});
test('タイブレーク：一死満塁・先頭打者を選ぶ・やり直し・取りやめ', () => {
  roster(); E.newGame({ first: 1 }); E.setTb({ bases: 12, outs: 0 }); assert.equal(E.G.pa.length, 2);
  assert.equal(E.setTb({ bases: 123, outs: 1, lead: 3 }), true); assert.equal(E.G.pa.length, 3); assert.equal(E.G.outs, 1); assert.equal(E.G.bat[1], 3);
  assert.deepEqual(E.G.bases.map((r) => E.G.pa[r].name), ['選手3', '選手2', '選手1']);
  P('DP', { outs: [2, 'B'] }); assert.equal(E.pitchTable(E.G, 0)[0].tot.o, 2); // 置かれた一死は投球回に入れない
  assert.equal(E.G.outs, 1); assert.equal(E.endTb(), true); assert.equal(E.G.outs, 0); assert.deepEqual(E.G.bases, [null, null, null]); assert.equal(E.G.tb, null);
  const g = JSON.parse(JSON.stringify(E.G)); E.recount(g); assert.deepEqual(g.score, E.G.score);
});

// ---- DH ----
const withDH = () => { const ps = []; for (let i = 1; i <= 12; i++) ps.push({ id: 'p' + i, no: i, name: '選手' + i, pos: [i] }); E.setPlayers(ps); E.setLineup([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ pid: 'p' + n, pos: n }))); E.setDH(true); E.place(10, 'p10'); };
const lu = () => E.LINEUP.map((x) => x.pid + ':' + x.pos).join(' ');
test('DH：投手は打順に入らず、DHが打つ', () => {
  withDH(); assert.equal(lu(), 'p10:10 p2:2 p3:3 p4:4 p5:5 p6:6 p7:7 p8:8 p9:9 p1:1'); assert.equal(E.dhOn(1), true);
  E.setLineup(JSON.parse(JSON.stringify(E.LINEUP))); assert.equal(E.LINEUP.length, 10); // 保存して読み直しても残る
  E.newGame({ first: 1 }); assert.equal(E.pitcherName(1), '選手1'); for (let k = 0; k < 9; k++) P('1B'); assert.equal(E.batter(1, E.G.bat[1]).name, '選手10'); assert.equal(E.line('p1').pa, 0); assert.equal(E.line('p10').h, 1);
  // 投手だけの交代・DHの代打（そのままDH）
  E.subIn(1, 9, { pid: 'p11' }, ''); assert.equal(E.pitcherName(1), '選手11'); assert.equal(E.dhOn(1), true); assert.match(E.subText(E.G.subs[0]), /投手　選手1 → 選手11/);
  E.subIn(1, 0, { pid: 'p12' }, 'PH'); assert.equal(E.LINEUP[0].pos, 10); assert.deepEqual(E.pendList(1), []);
});
test('DH：試合前の入れ替えと解除', () => {
  withDH(); E.place(1, 'p4'); assert.equal(E.LINEUP[9].pid, 'p4'); assert.equal(E.LINEUP[3].pid, 'p1'); assert.equal(E.LINEUP[9].pos, 1);
  E.place(10, 'p2'); assert.equal(E.LINEUP[1].pos, 10); assert.equal(E.LINEUP[0].pos, 2);
  E.setDH(false); assert.equal(E.LINEUP.length, 9); assert.equal(E.LINEUP[1].pid + E.LINEUP[1].pos, 'p41');
});
test('DH：守備の変更で解除され、投手が打順に入る（取り消しもできる）', () => {
  withDH(); E.newGame({ first: 0 }); const l0 = lu();
  assert.ok(E.swapPos(1, 0, 3)); assert.equal(lu(), 'p10:3 p2:2 p1:1 p4:4 p5:5 p6:6 p7:7 p8:8 p9:9'); assert.equal(E.slotHistory(E.G, 1, 2, '').pop().name, '選手1'); E.undo(); assert.equal(lu(), l0);
  assert.ok(E.swapPos(1, 9, 5)); assert.equal(lu(), 'p1:5 p2:2 p3:3 p4:4 p5:1 p6:6 p7:7 p8:8 p9:9'); E.undo();
  assert.ok(E.swapPos(1, 4, 1)); assert.equal(lu(), 'p1:5 p2:2 p3:3 p4:4 p5:1 p6:6 p7:7 p8:8 p9:9'); assert.equal(E.pitcherName(1), '選手5'); E.undo();
  assert.ok(E.swapPos(1, 0, 1)); assert.equal(E.pitcherName(1), '選手10'); assert.equal(E.LINEUP.length, 9); E.undo();
  assert.ok(E.endDH(1)); assert.equal(lu(), 'p1:1 p2:2 p3:3 p4:4 p5:5 p6:6 p7:7 p8:8 p9:9'); E.undo(); assert.equal(lu(), l0);
});
test('DH：相手チーム', () => {
  roster(); E.newGame({ first: 1, opP: '佐伯', opl: F9n.map((n) => ({ n: '相' + n, no: '', pos: n === 1 ? 10 : n })) });
  assert.equal(E.dhOn(0), true); assert.equal(E.pitcherName(0), '佐伯');
  E.swapPos(0, 0, 3); assert.equal(E.dhOn(0), false); assert.deepEqual([E.G.opl[0].pos, E.G.opl[2].n, E.G.opl[2].pos], [3, '佐伯', 1]); assert.equal(E.pitcherName(0), '佐伯');
});
const F9n = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// ---- スクイズ・バントで打者もセーフ ----
test('スクイズ：三塁走者が生還して打点1、打数に数えない', () => {
  roster(); E.newGame({ first: 1 });
  E.play({ code: '3B', bt: 'L', seq: [8] });
  E.play({ code: 'SQZ', bt: 'B', seq: [1, 3] });
  assert.equal(E.total(1), 1); assert.equal(E.G.outs, 1); assert.equal(E.G.pa[1].rbi, 1);
  const l = E.line('p2'); assert.deepEqual([l.pa, l.ab, l.rbi], [1, 0, 1]);
  assert.equal(E.desc(E.G.pa[1]), 'スクイズ（1-3）');
  assert.deepEqual(E.runInfo(E.G).map((x) => x.er), [1]);
});
test('送りバント：打者走者が野選でセーフ（アウトなし・打数なし・自責点のまま）', () => {
  roster(); E.newGame({ first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [8] });
  assert.deepEqual(E.defaultRunners('SAC', 'FC'), { 0: 2 });
  assert.equal(E.checkRunners('SAC', { 0: 1 }, 'FC') != null, true); // 打者が一塁なら、走者は一塁に残れない
  E.play({ code: 'SAC', bt: 'B', seq: [1], bs: 'FC', runners: { 0: 2 } });
  assert.equal(E.G.outs, 0); assert.deepEqual(E.G.bases.map((r) => r != null), [true, true, false]);
  assert.equal(E.G.pa[1].reached, 1); assert.equal(E.G.pa[1].bs, 'FC'); assert.equal(E.G.pa[1].outNo, 0);
  assert.equal(E.line('p2').ab, 0); assert.deepEqual(E.G.errs, [0, 0]);
  assert.equal(E.desc(E.G.pa[1]), '送りバント・打者セーフ（野選）（ピッチャー）');
  E.play({ code: 'HR', bt: 'F', seq: [8] }); assert.deepEqual(E.runInfo(E.G).map((x) => x.er), [1, 1, 1]);
});
test('スクイズ：打者走者がエラーでセーフ（失策がつき、その打者の得点は自責点にならない）', () => {
  roster(); E.newGame({ first: 1 });
  E.play({ code: '3B', bt: 'L', seq: [8] });
  E.play({ code: 'SQZ', bt: 'B', seq: [5], bs: 'E' });
  assert.equal(E.total(1), 1); assert.equal(E.G.outs, 0); assert.deepEqual(E.G.errs, [1, 0]); assert.equal(E.G.pa[1].rbi, 1);
  E.play({ code: 'HR', bt: 'F', seq: [8] });
  assert.deepEqual(E.runInfo(E.G).map((x) => [x.k, x.er]), [[0, 1], [1, 0], [2, 1]]);
  // 試合後の訂正で「アウト」に戻すと失策も消える
  const g = JSON.parse(JSON.stringify(E.G)); E.correctPa(g, 1, { code: 'SQZ', bs: '', reached: 0, outNo: 1 });
  assert.deepEqual(g.errs, [0, 0]); assert.equal(g.pa[1].bs, '');
  E.correctPa(g, 1, { code: 'OUT' }); assert.equal('bs' in g.pa[1], false);
});

test('試合前：打順はそのままで守備位置だけ入れ替える', () => {
  roster(); assert.equal(E.swapSeat(0, 3), true); // 1番(投) と 3番(一)
  assert.deepEqual(E.LINEUP.slice(0, 3).map((x) => [x.pid, x.pos]), [['p1', 3], ['p2', 2], ['p3', 1]]);
  assert.equal(E.swapSeat(0, 3), false);
  E.setDH(true); const d = E.LINEUP.findIndex((x) => x.pos === 10); // DHの打順の選手を投手に → 打順に入らない投手と人が入れ替わる
  const pt = E.LINEUP[9].pid, dh = E.LINEUP[d].pid; assert.equal(E.swapSeat(d, 1), true);
  assert.deepEqual([E.LINEUP[9].pid, E.LINEUP[d].pid, E.LINEUP[d].pos], [dh, pt, 10]);
});

test('試合中：守備位置をまとめて変えると、選手ごとに最後の位置だけ記録する', () => {
  roster(); E.newGame({ first: 1 }); // 1番=投 3番=一 5番=三 9番=右
  const pos = E.LINEUP.slice(0, 9).map((x) => x.pos); pos[0] = 3; pos[2] = 5; pos[4] = 9; pos[8] = 1;
  assert.equal(E.setSeats(1, pos, [0, 2, 4, 8]), true);
  assert.deepEqual(E.LINEUP.slice(0, 9).map((x) => x.pos), [3, 2, 5, 4, 9, 6, 7, 8, 1]);
  assert.deepEqual(E.G.subs.map((e) => [e.name, e.from, e.to]), [['選手1', 1, 3], ['選手3', 3, 5], ['選手5', 5, 9], ['選手9', 9, 1]]);
  assert.equal(E.pitcherName(1), '選手9');
  assert.equal(E.setSeats(1, pos, []), false); // 変わっていない
  const bad = pos.slice(); bad[1] = 3; assert.equal(E.setSeats(1, bad, [1]), false); // 同じ位置に2人
  E.undo(); assert.deepEqual(E.LINEUP.slice(0, 9).map((x) => x.pos), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});
test('試合中：代打で出た選手は、同じ位置でも「守備につく」として記録する', () => {
  roster(); E.setPlayers(E.PLAYERS.concat([{ id: 'p10', no: 10, name: '選手10', pos: [7] }])); E.newGame({ first: 1 });
  E.subIn(1, 0, { pid: 'p10' }, 'PH'); assert.equal(E.pendRole(E.G, 1, 0), 'PH');
  const pos = E.LINEUP.slice(0, 9).map((x) => x.pos); assert.equal(E.setSeats(1, pos, [0]), true);
  assert.equal(E.pendRole(E.G, 1, 0), ''); const e = E.G.subs[E.G.subs.length - 1]; assert.deepEqual([e.name, e.from, e.to], ['選手10', 'PH', 1]);
});

test('野選：オールセーフ・走者アウト・満塁の本塁封殺', () => {
  const on = () => E.G.bases.map((r) => r != null);
  roster(); E.newGame({ first: 1 }); E.play({ code: '1B', bt: 'G', seq: [8] });
  assert.deepEqual(E.defaultRunners('FC'), { 0: 2 }); assert.deepEqual(E.defaultRunners('FC', '', 0), { 0: 0 });
  assert.equal(E.checkRunners('FC', { 0: 1 }) != null, true); // 打者が一塁なら、走者は一塁に残れない
  E.play({ code: 'FC', bt: 'G', seq: [6, 4], runners: { 0: 2 } });
  assert.equal(E.G.outs, 0); assert.deepEqual(on(), [true, true, false]); assert.match(E.G.log[0][1], /オールセーフ/);
  const l = E.line('p2'); assert.deepEqual([l.ab, l.h], [1, 0]); assert.deepEqual(E.G.errs, [0, 0]); assert.equal(E.G.hits[1], 1);
  assert.deepEqual(E.defaultRunners('FC', '', 1), { 0: 2, 1: 0 }); // 三塁で封殺、一塁走者は二塁へ
  E.play({ code: 'FC', bt: 'B', seq: [1], runners: E.defaultRunners('FC') }); assert.deepEqual(on(), [true, true, true]);
  // 満塁：本塁で封殺なら得点なし。ほかの走者は1つずつ進む
  assert.deepEqual(E.defaultRunners('FC', '', 2), { 0: 2, 1: 3, 2: 0 });
  assert.equal(E.checkRunners('FC', { 0: 0, 1: 3, 2: 0 }) != null, true); // アウトは1人まで
  E.play({ code: 'FC', bt: 'G', seq: [5, 2], runners: { 0: 2, 1: 3, 2: 0 } });
  assert.equal(E.G.outs, 1); assert.equal(E.total(1), 0); assert.deepEqual(on(), [true, true, true]); assert.equal(E.G.pa[0].rout.why, 'FC');
  // 満塁でオールセーフ：1点・打点1
  E.play({ code: 'FC', bt: 'G', seq: [6, 2], runners: E.defaultRunners('FC') });
  assert.equal(E.total(1), 1); assert.equal(E.G.outs, 1); assert.equal(E.G.pa[4].rbi, 1); assert.deepEqual(on(), [true, true, true]);
  assert.deepEqual(E.runInfo(E.G).map((x) => x.er), [1]);
  E.undo(); assert.equal(E.total(1), 0);
});
test('野選：投手交代後のオールセーフは、残した走者だけ前の投手の責任', () => {
  defend(); P('1B'); E.swapPos(1, 4, 1); P('FC', { runners: { 0: 2 } }); P('HR');
  assert.deepEqual(E.pitchTable(E.G, 1).map((x) => [x.name, x.tot.r]), [['選手1', 1], ['選手5', 2]]);
});

test('出塁率：四死球は足し、犠飛は分母だけ、犠打・打撃妨害は入れない', () => {
  roster(); E.newGame({ opp: '相手', first: 1 });
  E.play({ code: '3B', bt: 'F', seq: [8] }); E.play({ code: 'SF', bt: 'F', seq: [8] });
  assert.deepEqual(E.lineExtra('p2'), { sf: 1, cs: 0 });
  assert.equal(E.obp(Object.assign(E.line('p2'), E.lineExtra('p2'))), '.000');
  // 10打席：安打3・四死球2・犠飛1・犠打1・凡打3 → 打率 3/6、出塁率 5/9
  const r = { pa: 10, ab: 6, h: 3, bb: 2, sf: 1, sb: 0, cs: 0 };
  assert.deepEqual([E.avg(r), E.obp(r)], ['.500', '.556']);
  assert.equal(E.obp({ ab: 0, h: 0, bb: 0, sf: 0 }), '---'); assert.equal(E.obp({ ab: 0, h: 0, bb: 1, sf: 0 }), '1.000');
});

test('盗塁機会・盗塁率：盗塁死だけを失敗に数え、けん制死は入れない。代走の分は代走の選手', () => {
  roster(); E.setPlayers(E.PLAYERS.concat([{ id: 'p10', no: 10, name: '選手10', pos: [7] }])); E.newGame({ opp: '相手', first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.runnerAdv(0, 'SB'); E.runnerOut(1, 'CS');
  const a = Object.assign(E.line('p1'), E.lineExtra('p1')); assert.deepEqual([a.sb, E.sbTry(a), E.sbRate(a)], [1, 2, '.500']);
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.runnerOut(0, 'PO'); assert.equal(E.lineExtra('p2').cs, 0);
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.subIn(1, 2, { pid: 'p10' }, 'PR'); E.runnerOut(0, 'CS');
  assert.deepEqual([E.lineExtra('p3').cs, E.lineExtra('p10').cs], [0, 1]);
  assert.equal(E.sbRate({ sb: 0, cs: 0 }), '---');
});

test('盗塁を「戻す」や記録の訂正で取り消したら、盗塁の数からも引く', () => {
  roster(); E.newGame({ opp: '相手', first: 1 });
  E.play({ code: '1B', bt: 'G', seq: [8] }); E.runnerAdv(0, 'SB'); E.runnerBack(1); assert.equal(E.line('p1').sb, 0);
  E.runnerAdv(0, 'SB'); E.runnerAdv(1, 'SB'); assert.equal(E.line('p1').sb, 2);
  const g = JSON.parse(JSON.stringify(E.G)); E.correctPa(g, 0, { reached: 2 }); assert.equal(E.line('p1', g).sb, 1);
});
