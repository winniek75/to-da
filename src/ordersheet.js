// オーダー表の写真から読み取った結果を、アプリの打順にあてはめるための計算（画面にもDBにも依存しない）
// 読み取り結果の形：{ team, starters: [{ order, pos, no, name, roster, unsure }], bench: [{ no, name, roster, unsure }], note }
// roster は、送った登録選手の一覧の中で「この人だと思う」番号（'r1' など）。わからなければ ''

const F9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const DEFAULT_POS = [6, 4, 8, 3, 5, 7, 9, 2, 1];

// 名前の比べ方：全角半角・空白・カタカナ/ひらがなの違いを無視する
export function normName(s) {
  return String(s == null ? '' : s).normalize('NFKC').replace(/[\s・･.,、。]/g, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).toLowerCase();
}
// 背番号は文字のまま比べる（0 と 00 は別の番号）
export const normNo = (s) => String(s == null ? '' : s).normalize('NFKC').replace(/[^0-9]/g, '');
// 苗字だけ・名前だけで書かれていても同じ人とみなせるか
export function nameLike(a, b) {
  const x = normName(a), y = normName(b); if (!x || !y) return false;
  if (x === y) return true;
  const parts = (s) => String(s).normalize('NFKC').trim().split(/[\s　]+/).map(normName).filter(Boolean);
  const pa = parts(a), pb = parts(b);
  return (pa.length > 1 && pa.indexOf(y) >= 0) || (pb.length > 1 && pb.indexOf(x) >= 0) || (x.length >= 2 && y.startsWith(x)) || (y.length >= 2 && x.startsWith(y));
}

// 読み取りのときに一緒に送る、登録選手の短い一覧（id は送らず r1, r2… の番号で呼ぶ）
export function rosterKeys(players) { return players.map((p, i) => ({ k: 'r' + (i + 1), no: String(p.no == null ? '' : p.no), name: p.name, id: p.id })); }

// 読み取った1人を登録選手に結びつける。返り値 { pid, unsure, why }
export function matchOne(row, keys, used) {
  const free = keys.filter((k) => !used[k.id]), no = normNo(row.no);
  const byKey = row.roster && free.find((k) => k.k === row.roster);
  if (byKey) { // 読み取り側が選んだ選手。背番号も名前も合わないときは確認してもらう
    const okNo = no && no === normNo(byKey.no), okName = nameLike(row.name, byKey.name);
    return { pid: byKey.id, unsure: !!row.unsure || (!okNo && !okName), why: okNo || okName ? '' : '背番号も名前も一致しません' };
  }
  const sameNo = no ? free.filter((k) => normNo(k.no) === no) : [];
  if (sameNo.length === 1) { const ok = !row.name || nameLike(row.name, sameNo[0].name); return { pid: sameNo[0].id, unsure: !!row.unsure || !ok, why: ok ? '' : '背番号は同じですが、名前が違います' }; }
  const sameName = row.name ? free.filter((k) => nameLike(row.name, k.name)) : [];
  if (sameName.length === 1) return { pid: sameName[0].id, unsure: true, why: no ? '名前は同じですが、背番号が違います' : '' };
  return { pid: null, unsure: true, why: row.name || no ? '登録選手の中に見つかりません' : '読み取れませんでした' };
}

// 守備位置を 1〜9 で重ならないようにする。fill=true なら空いた守備位置で埋める（自チームの打順は9つ全部必要）
export function fixPositions(list, fill) {
  const seen = {}; const out = list.map((r) => { const p = +r.pos; if (F9.indexOf(p) >= 0 && !seen[p]) { seen[p] = 1; return Object.assign({}, r, { pos: p }); } return Object.assign({}, r, { pos: 0, unsure: true }); });
  if (fill) { const rest = DEFAULT_POS.filter((p) => !seen[p]); out.forEach((r) => { if (!r.pos) r.pos = rest.shift(); }); }
  return out;
}

// 打順順に9人へ並べる（order が抜けていたら、書かれていた順に詰める）
export function nineRows(starters) {
  const rows = Array.from({ length: 9 }, () => null), rest = [];
  (starters || []).forEach((s) => { const o = +s.order; if (o >= 1 && o <= 9 && !rows[o - 1]) rows[o - 1] = s; else rest.push(s); });
  for (let i = 0; i < 9; i++) if (!rows[i] && rest.length) rows[i] = rest.shift();
  return rows.map((s) => s || { order: 0, pos: 0, no: '', name: '', roster: '', unsure: true });
}

// 自チーム：確認画面に出す9行を作る
export function ownRows(res, players) {
  const keys = rosterKeys(players), used = {};
  const rows = fixPositions(nineRows(res.starters), true).map((s) => {
    const m = matchOne(s, keys, used); if (m.pid) used[m.pid] = 1;
    return { pos: s.pos, pid: m.pid || '', unsure: !!(m.unsure || s.unsure), why: m.why, read: { n: (s.name || '').trim(), no: normNo(s.no) } };
  });
  return rows;
}

// 相手チーム：そのまま名前・背番号・守備位置として使う
export function oppRows(res) {
  const opl = fixPositions(nineRows(res.starters), false).map((s) => ({ n: String(s.name || '').trim().slice(0, 20), no: normNo(s.no).slice(0, 3), pos: s.pos, unsure: !!s.unsure }));
  const opb = (res.bench || []).map((s) => ({ n: String(s.name || '').trim().slice(0, 20), no: normNo(s.no).slice(0, 3) })).filter((s) => s.n);
  return { opl, opb, unsure: opl.map((o, i) => (o.unsure || (!o.n && !o.no) ? i + 1 : 0)).filter(Boolean) };
}
