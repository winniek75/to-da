// 守備の成績（刺殺・捕殺・失策・守備率）を、打席と走者の記録から集計する。画面にもDBにも依存しない
import { tracker, fielding } from './story.js';

const HITC = { '1B': 1, '2B': 1, '3B': 1, HR: 1 };
const real = (seq) => (seq || []).filter((q) => q >= 1 && q <= 9); // 左中間・右中間は打球方向だけなので除く
const isErr = (x) => x.code === 'E' || x.bs === 'E';

// 1つのプレーの守備の流れ（例 [6,4,3]）と、そこで取ったアウトの数から、だれに刺殺・捕殺がつくかを決める。
// caught：打球を直接とってバッターをアウトにしたとき（フライ・ライナー）。戻り値は守備位置の番号の並び
export function playCredits(seq, outs, caught) {
  const s = real(seq), n = s.length, po = [], a = []; if (!n || outs < 1) return { po, a };
  const at = []; // 刺殺がつく人の、流れの中での場所
  if (caught && outs > 1) at.push(0); // フライをとった人にまず1つ。残りは最後にさわった人から
  const rest = outs - at.length, from = caught && outs > 1 && n > 1 ? 1 : 0;
  for (let i = Math.max(from, n - rest); i < n; i++) at.push(i);
  while (at.length < outs) at.push(n - 1); // 1人で2つ取ったとき
  let prev = 0;
  at.forEach((i) => {
    po.push(s[i]);
    // そのアウトのために送球・中継した人に捕殺。同じアウトでは1人1つまで
    Array.from(new Set(s.slice(prev, i))).forEach((q) => a.push(q)); prev = Math.max(prev, i);
  });
  return { po, a };
}
// 失策した人の守備位置。流れが1人だけならその人、2人以上なら選ばれた人（ef）。わからなければ 0
export function errorPos(x) { if (x.ef) return x.ef; const u = Array.from(new Set(real(x.seq))); return u.length === 1 ? u[0] : 0; }

// 起きた順の記録から、走者の進塁・アウトが何人目の打者のときに起きたかと、打球のプレーでアウトになった走者を調べる
function timeline(g) {
  const adv = {}, out = {}, by = {}; let n = 0;
  (g.ev || []).forEach((e) => {
    if (e.a === 'p') { n = e.k + 1; (e.mv || []).forEach((m) => { if (m[2] === 0) by[m[0]] = e.k; }); }
    else if (e.a === 'tb') e.rs.forEach((v) => { n = Math.max(n, v[0] + 1); });
    else if (e.a === 'r') (adv[e.r] || (adv[e.r] = [])).push(n);
    else if (e.a === 'b') { if (adv[e.r]) adv[e.r].pop(); }
    else if (e.a === 'o') out[e.r] = n;
  });
  return { adv, out, by };
}
// 走者だけのプレー（盗塁死・けん制死・走塁死）でアウトになった走者か
export function soloOut(g, k, tl) { const x = g.pa[k]; return !!x.rout && ({ CS: 1, PO: 1, RO: 1 })[x.rout.why] === 1 && (tl || timeline(g)).by[k] == null; }

/* ---------- 1試合の集計 ----------
   戻り値 players: { pid: { po, a, e, pos: { 守備位置: { po, a, e } } } }
          miss: だれの守備か記録がなく、どの選手にも入れていないもの { o: アウト, e: 失策 } */
export function gameFielding(g, start, players) {
  const names = {}, res = {}, miss = { o: 0, e: 0 }, tl = timeline(g), todo = []; players.forEach((p) => { names[p.name] = p.id; });
  g.pa.forEach((x, k) => {
    if (x.t !== 0) return;
    x.adv.forEach((v, i) => { if (v.why === 'ER') todo.push({ n: ((tl.adv[k] || [])[i] || k + 1), e: v.f || 0 }); });
    if (soloOut(g, k, tl) && x.rout.no <= 3) todo.push({ n: tl.out[k] || k + 1, seq: x.rout.seq || [], outs: 1 });
    if (x.code === 'TB') return;
    if (isErr(x)) {
      const f = errorPos(x), s = real(x.seq), i = s.indexOf(f);
      todo.push({ n: k, e: f, pn: x.pn, a: i > 0 ? Array.from(new Set(s.slice(0, i))) : [] }); // 失策がなければアウトだった送球にも捕殺がつく
    }
    // このプレーで取ったアウト：打者と、打球の間にアウトになった走者
    const bat = x.outNo >= 1 && x.outNo <= 3 ? 1 : 0; let run = 0;
    if (g.ev && g.ev.some((e) => e.a === 'p' && e.k === k)) g.pa.forEach((r, j) => { if (tl.by[j] === k && r.rout && r.rout.no <= 3) run++; });
    else run = x.code === 'DP' ? 2 - bat : x.code === 'FC' && g.pa.some((r) => r.t === 0 && r.inn === x.inn && r.rout && r.rout.why === 'FC') ? 1 : 0; // 起きた順の記録がない古い試合
    const outs = bat + run; if (!outs) return;
    let seq = real(x.seq);
    if (x.code === 'K' && !seq.length) seq = [2]; // 三振は捕手の刺殺
    if ((HITC[x.code] || isErr(x)) && seq.length < 2) seq = []; // 打球方向だけの記録では、走者をアウトにした人がわからない
    todo.push({ n: k, pn: x.pn, seq, outs, caught: !!bat && (x.bt === 'F' || x.bt === 'L' || x.code === 'SF') });
  });
  todo.sort((u, v) => u.n - v.n);
  const T = tracker(g, start, players), evs = T.evs; let i = 0;
  const add = (pos, key, pn) => {
    const s = T.L.find((x) => x.pos === pos), pid = pos === 1 && pn && names[pn] ? names[pn] : s && s.pid; if (!pid) return false;
    const r = res[pid] || (res[pid] = { po: 0, a: 0, e: 0, pos: {} }), q = r.pos[pos] || (r.pos[pos] = { po: 0, a: 0, e: 0 }); r[key]++; q[key]++; return true;
  };
  todo.forEach((d) => {
    const x = g.pa[Math.min(d.n, g.pa.length - 1)];
    const before = (e) => (e.n != null ? e.n <= d.n : e.inn < x.inn || (e.inn === x.inn && e.half <= (g.first ? 1 : 0)));
    while (i < evs.length && before(evs[i])) T.apply(evs[i++]);
    if (d.e != null) { (d.a || []).forEach((q) => add(q, 'a', d.pn)); if (!d.e || !add(d.e, 'e', d.pn)) miss.e++; return; }
    const c = playCredits(d.seq, d.outs, d.caught); c.a.forEach((q) => add(q, 'a', d.pn));
    if (!c.po.length) miss.o += d.outs; c.po.forEach((q) => { if (!add(q, 'po', d.pn)) miss.o++; });
  });
  return { players: res, miss };
}

/* ---------- 何試合かの合計 ----------
   list: [{ g, lineup }]。g は守備についた試合の数 */
export function sumFielding(list, players) {
  const rows = {}, miss = { o: 0, e: 0 }, row = (pid) => rows[pid] || (rows[pid] = { g: 0, po: 0, a: 0, e: 0, pos: {} });
  list.forEach((it) => {
    const f = gameFielding(it.g, it.lineup, players), seen = Object.assign({}, fielding(it.g, it.lineup, players).players, f.players);
    Object.keys(seen).forEach((pid) => { row(pid).g++; });
    Object.keys(f.players).forEach((pid) => {
      const r = row(pid), x = f.players[pid]; ['po', 'a', 'e'].forEach((k) => { r[k] += x[k]; });
      Object.keys(x.pos).forEach((q) => { const p = r.pos[q] || (r.pos[q] = { po: 0, a: 0, e: 0 }); ['po', 'a', 'e'].forEach((k) => { p[k] += x.pos[q][k]; }); });
    });
    miss.o += f.miss.o; miss.e += f.miss.e;
  });
  return { rows, miss };
}
export const chances = (r) => r.po + r.a + r.e;
// 守備率＝（刺殺＋捕殺）÷守備機会。守備機会がなければ ---
export function fpct(r) { const n = chances(r); return n ? ((r.po + r.a) / n).toFixed(3).replace(/^0/, '') : '---'; }
