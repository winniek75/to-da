import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normName, nameLike, matchOne, rosterKeys, fixPositions, nineRows, ownRows, oppRows } from './ordersheet.js';

const P = [{ id: 'a', no: '10', name: '山田 太郎' }, { id: 'b', no: '0', name: 'サトウ ケン' }, { id: 'c', no: '00', name: '鈴木 一郎' }, { id: 'd', no: '7', name: '田中 陸' }];

test('名前は空白・カタカナ/ひらがな・全角を無視して比べる', () => {
  assert.equal(normName('サトウ　ケン'), normName('さとうけん'));
  assert.ok(nameLike('山田', '山田 太郎'));
  assert.ok(nameLike('原', '原 大和')); // 1文字の苗字も、苗字としてそのまま一致すればOK
  assert.ok(nameLike('ｻﾄｳ', 'サトウ ケン'));
  assert.ok(!nameLike('山', '山田 太郎'));
  assert.ok(!nameLike('田中', '山田 太郎'));
});

test('背番号で照合する。0 と 00 は別人', () => {
  const k = rosterKeys(P);
  assert.equal(matchOne({ no: '0', name: '' }, k, {}).pid, 'b');
  assert.equal(matchOne({ no: '00', name: '' }, k, {}).pid, 'c');
  assert.equal(matchOne({ no: '１０', name: '山田' }, k, {}).unsure, false);
});

test('背番号が同じでも名前が違えば要確認', () => {
  const m = matchOne({ no: '7', name: '山田' }, rosterKeys(P), {});
  assert.equal(m.pid, 'd'); assert.equal(m.unsure, true);
});

test('読み取り側が選んだ選手を優先し、使用済みの選手は選ばない', () => {
  const k = rosterKeys(P);
  assert.equal(matchOne({ no: '', name: 'たなか', roster: 'r4' }, k, {}).pid, 'd');
  assert.equal(matchOne({ no: '10', name: '山田', roster: '' }, k, { a: 1 }).pid, null);
});

test('見つからない選手は空欄で要確認', () => {
  const m = matchOne({ no: '99', name: '高橋' }, rosterKeys(P), {});
  assert.equal(m.pid, null); assert.equal(m.unsure, true);
});

test('守備位置の重なり・抜けを直す', () => {
  const r = fixPositions([{ pos: 1 }, { pos: 1 }, { pos: 0 }], false);
  assert.deepEqual(r.map((x) => x.pos), [1, 0, 0]);
  const f = fixPositions(Array.from({ length: 9 }, (_, i) => ({ pos: i < 7 ? i + 1 : 3 })), true);
  assert.deepEqual(f.map((x) => x.pos).slice().sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('打順順に9行へ並べる', () => {
  const r = nineRows([{ order: 2, name: 'B' }, { order: 1, name: 'A' }, { order: 0, name: 'C' }]);
  assert.equal(r.length, 9); assert.deepEqual(r.slice(0, 3).map((x) => x.name), ['A', 'B', 'C']);
});

test('自チームの確認用の行を作る', () => {
  const rows = ownRows({ starters: [{ order: 1, pos: 6, no: '10', name: '山田' }, { order: 2, pos: 4, no: '0', name: 'さとう' }, { order: 3, pos: 8, no: '55', name: '高橋' }] }, P);
  assert.equal(rows[0].pid, 'a'); assert.equal(rows[1].pid, 'b'); assert.equal(rows[2].pid, ''); assert.equal(rows[2].read.n, '高橋');
  assert.equal(new Set(rows.map((r) => r.pos)).size, 9);
});

test('相手チームはそのまま入れる', () => {
  const o = oppRows({ starters: [{ order: 1, pos: 8, no: '1', name: '木村' }, { order: 2, pos: 8, no: '2', name: '林', unsure: true }], bench: [{ no: '12', name: '森' }, { no: '', name: '' }] });
  assert.equal(o.opl[0].n, '木村'); assert.equal(o.opl[1].pos, 0); assert.deepEqual(o.opb, [{ n: '森', no: '12' }]);
  assert.ok(o.unsure.indexOf(2) >= 0);
});
