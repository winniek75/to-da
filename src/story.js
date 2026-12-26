// 記録から「試合まとめ」「出場バランス」「卒団ブック」の中身を組み立てる。画面にもDBにも依存しない
import * as E from './engine.js';

export const POS9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const nonTb = (x) => x.code !== 'TB';
const defHalf = (g) => (g.first ? 1 : 0); // 相手が攻撃する（＝自チームが守る）表裏
const usHalf = (g) => (g.first ? 0 : 1);
const subsOf = (g) => (g.subs || []).filter((e) => (e.t == null ? 1 : e.t) === 1);

// その回の記録があるか（3アウトのあとに次の回の枠だけができた場合は数えない）
export const inningsPlayed = (g, t) => Array.from(new Set(g.pa.filter((x) => x.t === t && nonTb(x)).map((x) => x.inn))).sort((a, b) => a - b);

// 先発の並び L に、交代・守備変更の記録 evs を1つずつ反映していく（守備の成績でも使う）
export function tracker(g, start, players) {
  const byId = {}, idByName = {}; players.forEach((p) => { byId[p.id] = p; idByName[p.name] = p.id; });
  const L = (g.start || start || []).map((s) => ({ pid: s.pid, pos: s.pos, name: s.pid && byId[s.pid] ? byId[s.pid].name : '' }));
  const apply = (e) => {
    if (e.kind === 'dh') { if (L.length > 9) L.length = 9; return; }
    if (e.kind === 'sub') {
      const s = L.find((x) => e.out && x.name === e.out) || L[e.i]; if (!s) return;
      s.name = e.name; s.pid = e.pid || idByName[e.name] || null; if (e.pos) s.pos = e.pos; return;
    }
    const s = L.find((x) => x.name === e.name); if (s) s.pos = e.to;
  };
  return { L, evs: subsOf(g), apply, idByName };
}

/* ---------- 出場（守備についた回と位置） ----------
   先発の並びから交代・守備変更を順にたどって、守った回ごとに誰がどこにいたかを出す。
   start: 先発の LINEUP（10番目があれば打順に入らない投手）、players: [{id,name}] */
export function fielding(g, start, players) {
  const { L, evs, apply, idByName } = tracker(g, start, players), inns = inningsPlayed(g, 0), out = {};
  const rec = (pid) => out[pid] || (out[pid] = { inns: [], pos: {}, order: [] });
  const at = (pid, inn, pos) => {
    if (!pid || !(pos >= 1 && pos <= 9)) return; const r = rec(pid);
    if (r.inns.indexOf(inn) < 0) r.inns.push(inn);
    const a = r.pos[pos] || (r.pos[pos] = []); if (a.indexOf(inn) < 0) a.push(inn);
    if (r.order.indexOf(pos) < 0) r.order.push(pos);
  };
  let k = 0;
  const dh = defHalf(g);
  inns.forEach((inn) => {
    // この守備が始まる前の交代を反映
    const firstPa = g.pa.findIndex((x) => x.t === 0 && x.inn === inn && nonTb(x));
    const before = (e) => e.inn < inn || (e.inn === inn && (e.half < dh || (e.half === dh && (e.n == null || e.n <= firstPa))));
    while (k < evs.length && before(evs[k])) apply(evs[k++]);
    L.forEach((s) => at(s.pid, inn, s.pos));
    // 回の途中の交代：入った選手も、この回の出場に数える
    while (k < evs.length && evs[k].inn === inn && evs[k].half === dh) { apply(evs[k++]); L.forEach((s) => at(s.pid, inn, s.pos)); }
    g.pa.forEach((x) => { if (x.t === 0 && x.inn === inn && x.pn && idByName[x.pn]) at(idByName[x.pn], inn, 1); }); // 投げた投手
  });
  return { innings: inns.length, players: out };
}

// この試合に出た選手（先発・交代・打席・守備）
export function appeared(g, start, players) {
  const set = new Set(); const names = {}; players.forEach((p) => { names[p.name] = p.id; });
  (g.start || start || []).forEach((s) => { if (s.pid) set.add(s.pid); });
  subsOf(g).forEach((e) => { if (e.kind === 'sub') { const id = e.pid || names[e.name]; if (id) set.add(id); } });
  g.pa.forEach((x) => { if (x.t !== 1) return; if (x.pid) set.add(x.pid); if (x.pr && x.pr.pid) set.add(x.pr.pid); });
  Object.keys(fielding(g, start, players).players).forEach((id) => set.add(id));
  return players.filter((p) => set.has(p.id)).map((p) => p.id);
}

/* ---------- 回ごとの得点表 ---------- */
export function lineScore(g) {
  const n = Math.max(1, ...g.pa.map((x) => x.inn));
  const row = (t) => {
    const played = new Set(g.pa.filter((x) => x.t === t).map((x) => x.inn)), bottom = (t === 1 ? usHalf(g) : defHalf(g)) === 1, out = [];
    for (let i = 1; i <= n; i++) out.push(played.has(i) || (g.score[t][i - 1] || 0) > 0 ? String(g.score[t][i - 1] || 0) : (bottom ? '×' : ''));
    return out;
  };
  return { n, us: row(1), them: row(0), r: [E.total(1, g), E.total(0, g)], h: [g.hits[1], g.hits[0]], e: [g.errs[1], g.errs[0]] };
}

/* ---------- 勝ち越し ---------- */
// そのまま勝ちにつながった勝ち越しの回と打席
export function goAhead(g) {
  if (E.total(1, g) <= E.total(0, g)) return null;
  const n = Math.max(g.score[0].length, g.score[1].length), cum = [0, 0]; let hit = null, trailed = false;
  for (let inn = 1; inn <= n; inn++) for (let half = 0; half < 2; half++) {
    const t = g.first ? 1 - half : half, runs = g.score[t][inn - 1] || 0, lead = cum[1] - cum[0];
    cum[t] += runs; const now = cum[1] - cum[0];
    if (now < 0) trailed = true;
    if (lead <= 0 && now > 0) hit = { inn, half, tied: lead === 0, deficit: -lead, opp: cum[0], usBefore: cum[1] - runs };
    else if (now <= 0) hit = null;
  }
  if (!hit) return null;
  let us = hit.usBefore, pa = null;
  g.pa.forEach((x) => { if (x.t !== 1 || x.inn !== hit.inn || pa || !x.rbi) return; us += x.rbi; if (us > hit.opp) pa = x; });
  return Object.assign(hit, { pa, trailed });
}

export function headline(g) {
  const us = E.total(1, g), them = E.total(0, g);
  if (us === them) return us + '対' + them + '、引き分け';
  if (us < them) return '最後まで戦いました';
  const a = goAhead(g);
  if (a && a.trailed) return a.inn + '回に逆転して、勝利';
  if (a && a.inn > 1) return a.inn + '回に勝ち越して、勝利';
  return them === 0 ? us + '対0、無失点で勝利' : us + '対' + them + 'で勝利';
}

const innL = (g, x) => x.inn + '回' + (usHalf(g) ? '裏' : '表');
const HITW = { '1B': 'タイムリーヒット', '2B': 'タイムリー二塁打', '3B': 'タイムリー三塁打', 'SF': '犠牲フライ', 'SQZ': 'スクイズ', 'BB': '押し出しのフォアボール', 'HBP': '押し出しのデッドボール' };
const playWord = (x) => (x.code === 'HR' ? (x.rbi > 1 ? x.rbi + '点ホームラン' : 'ソロホームラン') : x.rbi ? HITW[x.code] || (x.rbi + '打点') : E.CODE[x.code][1]);

// 投手の成績（自チーム）。o=アウト数
export function pitchers(g, players) {
  const names = {}; players.forEach((p) => { names[p.name] = p.id; });
  return E.pitchTable(g, 1).map((t, i) => ({ pid: names[t.name] || null, name: t.name, start: i === 0, first: Math.min(...Object.keys(t.inns).map(Number)), o: t.tot.o, r: t.tot.r, p: t.tot.p })).filter((x) => x.p || x.o);
}

/* ---------- 今日の3つの場面 ----------
   prior: これより前の試合だけを合計した { pid: {g, h, hr} }（はじめてのヒットの判定に使う。hr は分かる場合だけ） */
export function highlights(g, players, prior) {
  const byId = {}; players.forEach((p) => { byId[p.id] = p; });
  const c = [];
  const a = goAhead(g);
  if (a && a.pa && byId[a.pa.pid]) c.push({ rank: 100, pid: a.pa.pid, mark: a.pa.code, title: a.trailed ? '逆転の一打' : '勝ち越しの一打', text: (a.tied ? '同点の' : a.deficit ? a.deficit + '点を追う' : '') + innL(g, a.pa) + '、' + playWord(a.pa) + '。' });
  const mine = g.pa.filter((x) => x.t === 1 && byId[x.pid] && nonTb(x));
  const ids = Array.from(new Set(mine.map((x) => x.pid)));
  ids.forEach((pid) => {
    const list = mine.filter((x) => x.pid === pid), hits = list.filter((x) => E.HITN[x.code]), before = prior && prior[pid];
    const rbi = list.reduce((s, x) => s + x.rbi, 0), hr = list.find((x) => x.code === 'HR');
    if (hits.length && before && before.g > 0 && !before.h) c.push({ rank: 90, pid, mark: hits[0].code, title: 'はじめてのヒット', text: innL(g, hits[0]) + 'の' + (hits[0].rbi ? playWord(hits[0]) : E.CODE[hits[0].code][1]) + '。TO-DAの記録では、最初の1本です。' });
    if (hr) c.push({ rank: 80, pid, mark: 'HR', title: 'ホームラン', text: innL(g, hr) + '、' + playWord(hr) + '。' });
    if (hits.length >= 2) c.push({ rank: 50 + hits.length * 3 + rbi, pid, mark: hits[hits.length - 1].code, title: hits.length + '安打の活躍', text: hits.length + '本のヒットを打ちました' + (rbi ? '（' + rbi + '打点）' : '') + '。' });
    if (rbi >= 1) { const x = list.slice().sort((p, q) => q.rbi - p.rbi)[0]; c.push({ rank: 40 + rbi * 4, pid, mark: x.code, title: x.rbi >= 2 ? rbi + '打点' : '打点をあげる', text: innL(g, x) + '、' + playWord(x) + '。' }); }
    const sb = E.line(pid, g).sb; if (sb >= 2) c.push({ rank: 35 + sb, pid, mark: 'SB', title: '足で魅せる', text: '盗塁を' + sb + 'つ決めました。' });
    if (hits.length === 1) c.push({ rank: 20, pid, mark: hits[0].code, title: E.CODE[hits[0].code][1], text: innL(g, hits[0]) + 'に' + E.CODE[hits[0].code][1] + '。' });
  });
  pitchers(g, players).forEach((p) => {
    if (!p.pid) return; const ip = E.ipText(p.o);
    if (!p.start && p.o >= 3 && !p.r) c.push({ rank: 70, pid: p.pid, mark: 'P', title: '無失点リリーフ', text: p.first + '回から投げて、' + ip + '回を' + p.p + '球で0点におさえました。' });
    else if (p.start && p.o >= 9 && p.r <= 1) c.push({ rank: 75, pid: p.pid, mark: 'P', title: '先発の好投', text: '先発で' + ip + '回を投げて、' + (p.r ? '1点' : '無失点') + 'におさえました。' });
  });
  c.sort((x, y) => y.rank - x.rank);
  const out = [], used = new Set(); c.forEach((x) => { if (out.length < 3 && !used.has(x.pid)) { used.add(x.pid); out.push(x); } });
  return out;
}

/* ---------- 出場した選手の一覧 ---------- */
export function gameRows(g, start, players) {
  const ids = appeared(g, start, players), f = fielding(g, start, players), pit = pitchers(g, players), lu = g.start || start || [];
  const startIds = lu.map((s) => s.pid).filter(Boolean);
  const order = startIds.concat(ids.filter((id) => startIds.indexOf(id) < 0));
  return order.filter((id) => ids.indexOf(id) >= 0).map((pid) => {
    const p = players.find((x) => x.id === pid), l = E.line(pid, g), fr = f.players[pid], parts = [];
    const hr = g.pa.filter((x) => x.t === 1 && x.pid === pid && x.code === 'HR').length;
    if (l.pa) {
      const a = [l.ab ? l.ab + '打数' + l.h + '安打' : '']; if (l.rbi) a.push(l.rbi + '打点'); if (hr) a.push('本塁打' + hr); if (l.bb) a.push('四死球' + l.bb); if (l.sb) a.push('盗塁' + l.sb); if (l.run) a.push(l.run + '得点');
      parts.push(a.filter(Boolean).join(' '));
    } else if (l.run || l.sb) parts.push('代走' + (l.sb ? ' 盗塁' + l.sb : '') + (l.run ? ' ' + l.run + '得点' : ''));
    const pt = pit.find((x) => x.pid === pid);
    if (pt) { const ip = E.ipText(pt.o); parts.push(pt.start ? '先発で' + ip + '回' : pt.first + '回から登板・' + ip + '回' + (pt.r ? '' : '無失点')); }
    if (!parts.join('') && fr) parts.push(fr.inns[0] > 1 ? fr.inns[0] + '回から守備' : '守備で出場');
    return { pid, no: p.no, name: p.name, pos: fr ? fr.order.map((q) => E.POS[q]).join('・') : '', text: parts.filter(Boolean).join('・') || '出場' };
  });
}

/* ---------- 出場バランス ----------
   list: [{ game:{id,played_on,kind}, g: state, lineup }]（終わった試合） */
export function usage(list, players) {
  const rows = {}; players.forEach((p) => { rows[p.id] = { pid: p.id, innings: 0, games: 0, pos: {}, posGames: {}, recent: 0 }; });
  let innings = 0;
  const sorted = list.slice().sort((a, b) => String(a.game.played_on).localeCompare(String(b.game.played_on)));
  sorted.forEach((it, i) => {
    const f = fielding(it.g, it.lineup, players), app = appeared(it.g, it.lineup, players), isRecent = i >= sorted.length - 3; innings += f.innings;
    app.forEach((id) => { if (rows[id]) rows[id].games++; });
    Object.keys(f.players).forEach((id) => {
      const r = rows[id]; if (!r) return; const x = f.players[id]; r.innings += x.inns.length; if (isRecent) r.recent += x.inns.length;
      Object.keys(x.pos).forEach((q) => { r.pos[q] = (r.pos[q] || 0) + x.pos[q].length; r.posGames[q] = (r.posGames[q] || 0) + 1; });
    });
  });
  return { games: sorted.length, innings, rows: players.map((p) => rows[p.id]) };
}

/* ---------- 名前の出し方 ---------- */
export function shortName(p, mode) {
  if (mode === 'no') return '#' + p.no;
  if (mode === 'family') return String(p.name).trim().split(/[\s　]+/)[0];
  return p.name;
}
