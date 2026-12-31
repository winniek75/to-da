// 記録エンジン：画面にもデータベースにも依存しない、試合の状態計算だけを行う
// 78=左中間、89=右中間（打球方向だけに使う。守備位置としては使わない）。10=DH（打順だけ。守備にはつかない）
export const POS = { 1: '投', 2: '捕', 3: '一', 4: '二', 5: '三', 6: '遊', 7: '左', 8: '中', 9: '右', 10: '指', 78: '左中', 89: '右中' };
export const POSL = { 1: 'ピッチャー', 2: 'キャッチャー', 3: 'ファースト', 4: 'セカンド', 5: 'サード', 6: 'ショート', 7: 'レフト', 8: 'センター', 9: 'ライト', 10: 'DH', 78: '左中間', 89: '右中間' };
export const seqText = (seq) => seq.map((q) => (q > 9 ? POS[q] : q)).join('-');
export const BT = { G: ['ゴ', 'ゴロ'], F: ['飛', 'フライ'], L: ['直', 'ライナー'], B: ['バ', 'バント'] };
export const CODE = { '1B': ['安', 'ヒット'], '2B': ['二', '二塁打'], '3B': ['三', '三塁打'], 'HR': ['本', 'ホームラン'], 'E': ['失', 'エラーで出塁'], 'FC': ['野選', '野選'], 'BB': ['四', 'フォアボール'], 'IBB': ['敬遠', '敬遠'], 'HBP': ['死', 'デッドボール'], 'KWP': ['振逃', '振り逃げ'], 'CI': ['打妨', '打撃妨害'], 'K': ['K', '三振'], 'OUT': ['ア', 'アウト'], 'SAC': ['犠打', '送りバント'], 'SQZ': ['スク', 'スクイズ'], 'SF': ['犠飛', '犠牲フライ'], 'DP': ['併殺', 'ダブルプレー'], 'OTHR': ['他', 'その他（出塁）'], 'OTHO': ['他', 'その他（アウト）'], 'TB': ['TB', 'タイブレークの走者'] };
export const WHY = { SB: ['盗', '盗塁'], WP: ['暴', '暴投'], PB: ['逸', 'パスボール'], BK: ['ボ', 'ボーク'], ADV: ['', '進塁'], ER: ['失', 'エラー'], E2: ['失', '同じエラー'], CS: ['盗死', '盗塁死'], PO: ['牽', 'けん制死'], RO: ['走死', '走塁死'], FC: ['封', '封殺'], DP: ['併', '併殺'] };
export const PIT = { B: 'ボール', C: '見逃しストライク', S: '空振り', F: 'ファウル', X: '打った', D: 'デッドボール' };
export const HITN = { '1B': 1, '2B': 2, '3B': 3, 'HR': 4 };
export const DEFAULT_POS = [6, 4, 8, 3, 5, 7, 9, 2, 1];

// 共有する状態。G=記録中の試合、H=取り消し用の履歴、LINEUP=打順9枠、PLAYERS=選手
export let G = null;
export let H = [];
export let LINEUP = DEFAULT_POS.map((pos) => ({ pid: null, pos }));
export let PLAYERS = [];
export let TEAM_NAME = '自チーム';

export function setG(g) { G = g; H = []; }
export function setPlayers(p) { PLAYERS = p; }
export function setTeamName(n) { TEAM_NAME = n || '自チーム'; }
export function setLineup(l) {
  const out = [];
  for (let i = 0; i < 9; i++) {
    const s = l && l[i];
    out.push({ pid: s && s.pid ? s.pid : null, pos: s && s.pos ? s.pos : DEFAULT_POS[i] });
  }
  // DHを使うときは、10番目に「打順に入らない投手」を持つ
  if (out.some((x) => x.pos === 10)) out.push({ pid: l[9] && l[9].pid ? l[9].pid : null, pos: 1 });
  LINEUP = out;
}
// 打順の呼び方（9 は、DHを使うときの「打順に入らない投手」）
export const ordLab = (i) => (i === 9 ? '投手' : (i + 1) + '番');
export function dhOn(t, g) { return t === 1 ? !!LINEUP[9] : !!((g || G) && (g || G).opl || []).some((x) => x.pos === 10); }
// 試合前のオーダーで、DHを使う・使わないを切り替える（外れた選手はベンチへ）
export function setDH(on) {
  if (!!LINEUP[9] === !!on) return false; const l = LINEUP.map((x) => Object.assign({}, x));
  if (on) { const s = l.find((x) => x.pos === 1); if (!s) return false; l.push({ pid: s.pid, pos: 1 }); s.pid = null; s.pos = 10; }
  else { const d = l.find((x) => x.pos === 10), pt = l.pop(); d.pid = pt.pid; d.pos = 1; }
  setLineup(l); return true;
}
// 試合前のオーダーで、選手 pid を位置 pos に入れる（もう入っている選手なら入れ替え）
export function place(pos, pid) {
  const s = LINEUP.find((x) => x.pos === pos), o = LINEUP.find((x) => x.pid === pid); if (!s || s === o) return;
  if (!o) s.pid = pid;
  else if (s === LINEUP[9] || o === LINEUP[9]) { o.pid = s.pid; s.pid = pid; } // 打順に入らない投手とは、人だけを入れ替える
  else { s.pos = o.pos; o.pos = pos; }
}

// 試合前のオーダーで、打順 i の選手の守備位置を pos にする（そこを守っていた選手と入れ替え。打順は変えない）
// DHを使っていて、打順に入らない投手と入れ替えるときは、人を入れ替える
export function swapSeat(i, pos) {
  const s = LINEUP[i], o = LINEUP.find((x) => x.pos === pos); if (!s || !o || s === o) return false;
  if (s === LINEUP[9] || o === LINEUP[9]) { const p = s.pid; s.pid = o.pid; o.pid = p; } else { o.pos = s.pos; s.pos = pos; }
  return true;
}
export function byId(id) { return PLAYERS.find((p) => p.id === id); }
export function teamNames(g) { g = g || G; return [(g && g.opp) || '相手チーム', TEAM_NAME]; }
// 攻撃中のチーム（0=相手, 1=自チーム）。first は表に攻撃するチーム
export function batTeam(g) { g = g || G; return g.first ? 1 - g.half : g.half; }
export function batter(t, i, lineup) {
  if (t === 1) {
    const p = byId((lineup || LINEUP)[i].pid);
    return { pid: p ? p.id : null, name: p ? p.name : (i + 1) + '番（未設定）' };
  }
  const o = G && G.opl && G.opl[i];
  return { pid: null, name: o && o.n ? o.n : '相手' + (i + 1) + '番' };
}
export function pitcherName(t) {
  if (t === 1) { const s = LINEUP.find((x) => x.pos === 1); const p = s && byId(s.pid); return p ? p.name : '投手（未設定）'; }
  const o = G && G.opl && G.opl.find((x) => x.pos === 1 && x.n);
  return o ? o.n : (G && G.opP) || '相手投手';
}

export function newGame(opt) {
  opt = opt || {};
  G = { v: 1, rev: 0, opp: opt.opp || '', first: opt.first ? 1 : 0, inn: 1, half: 0, outs: 0, b: 0, s: 0, bases: [null, null, null], score: [[], []], hits: [0, 0], errs: [0, 0], bat: [0, 0], pa: [], pcBy: [{}, {}], seq: [], log: [], subs: [], ev: [], opP: opt.opP || '', opl: opt.opl || [0, 1, 2, 3, 4, 5, 6, 7, 8].map(() => ({ n: '', no: '', pos: 0 })), opb: opt.opb || [] };
  G.score[batTeam()][0] = 0;
  H = [];
  return G;
}
// 取り消し用の控え。自チームの打順も一緒に残す（選手交代を取り消せるように）
function save(withLineup) { H.push(JSON.stringify(withLineup ? { g: G, l: LINEUP } : { g: G })); if (H.length > 300) H.shift(); }
export function undo() { if (!H.length) return false; const o = JSON.parse(H.pop()); G = o.g; if (o.l) LINEUP = o.l; return true; }
// 走者の名前（代走が出ていればその選手）
export function runnerName(x) { return x.pr ? x.pr.name : x.name; }
export function innLabel() { return G.inn + '回' + (G.half ? '裏' : '表'); }
export function pc(t) { return G.pcBy[t][pitcherName(t)] || 0; }
function addPitch(k) {
  const ft = 1 - batTeam(), n = pitcherName(ft);
  // 打席の途中で投手が代わったときは、代わる前のカウントを残す（四球の責任を決めるため）
  if (!G.seq.length) G.mid = null; else if (G.lastP && G.lastP !== n) G.mid = { n: G.lastP, b: G.b, s: G.s };
  G.lastP = n; G.pcBy[ft][n] = (G.pcBy[ft][n] || 0) + 1; G.seq.push(k);
  // 回ごとの球数 [球数, ストライク, ボール]。ファウルと打った球はストライクに数える
  if (!G.pin) G.pin = [{}, {}];
  const byP = G.pin[ft][n] || (G.pin[ft][n] = {}), c = byP[G.inn] || (byP[G.inn] = [0, 0, 0]);
  c[0]++; if (k === 'B' || k === 'D') c[2]++; else c[1]++;
}
function change() {
  G.outs = 0; G.b = 0; G.s = 0; G.seq = []; G.bases = [null, null, null];
  if (G.half === 0) G.half = 1; else { G.half = 0; G.inn++; }
  G.score[batTeam()][G.inn - 1] = 0;
  if (G.tb && G.inn >= G.tb.inn) placeTb();
}
// ---- タイブレーク ----
// 攻撃の始まりに、決めた塁へ走者を置く。走者は先頭打者の前の打順から（一塁＝1つ前、二塁＝2つ前、三塁＝3つ前）
export const TBB = { 2: [1], 12: [0, 1], 123: [0, 1, 2] };
export const TBL = { 2: '二塁', 12: '一・二塁', 123: '満塁' };
export const tbText = (tb) => (tb.outs ? '一死' : '無死') + TBL[tb.bases];
const halfPas = () => { const t = batTeam(); return G.pa.filter((x) => x.t === t && x.inn === G.inn); };
// いま、タイブレークの設定・変更ができるか（その回の攻撃がまだ始まっていないとき）
export function tbReady() { return !!G && !G.seq.length && G.outs === (G.tb && G.inn >= G.tb.inn ? G.tb.outs : 0) && halfPas().every((x) => x.code === 'TB' && !x.adv.length && !x.pr) && G.bases.filter((r) => r != null).length === halfPas().length; }
function clearTb() { // この回の攻撃に置いた分だけを消す
  const t = batTeam(), last = (l) => (l && l.length ? l[l.length - 1] : null); let x;
  while ((x = last(G.pa)) && x.code === 'TB' && x.t === t && x.inn === G.inn) G.pa.pop();
  while ((x = last(G.ev)) && x.a === 'tb' && x.half === G.half && x.inn === G.inn) G.ev.pop();
  G.bases = [null, null, null]; G.outs = 0; }
function placeTb() {
  const t = batTeam(), lead = G.bat[t], on = TBB[G.tb.bases], rs = [];
  on.slice().reverse().forEach((b) => { // 三塁走者から順に置く
    const i = (lead - 1 - on.indexOf(b) + 18) % 9, w = batter(t, i);
    G.bases[b] = G.pa.push({ t, i, pid: w.pid, name: w.name, inn: G.inn, code: 'TB', pn: pitcherName(1 - t), bt: '', seq: [], note: '', pit: [], kk: '', reached: b + 1, scored: false, rbi: 0, sb: 0, adv: [], outNo: 0, rout: null }) - 1; rs.push([G.bases[b], b + 1]);
  });
  G.outs = G.tb.outs; addEv('tb', { rs, o: G.tb.outs });
  G.log.unshift([innLabel(), 'タイブレーク　' + tbText(G.tb) + 'から']);
}
// o: {bases: 2|12|123, outs: 0|1, lead: 先頭打者の打順 0〜8（省くと続きの打順）}。次の攻撃からは自動で続く
export function setTb(o) {
  if (!tbReady() || !TBB[o.bases]) return false; save();
  const from = G.tb && G.inn >= G.tb.inn ? G.tb.inn : G.inn; clearTb(); if (o.lead != null) G.bat[batTeam()] = +o.lead;
  G.tb = { inn: from, bases: +o.bases, outs: o.outs ? 1 : 0 }; placeTb(); return true;
}
export function endTb() { if (!G || !G.tb || !tbReady()) return false; save(); clearTb(); G.tb = null; G.log.unshift([innLabel(), 'タイブレークを取りやめ']); return true; }
// 起きた順の記録（自責点の計算に使う）。a: p=打席 r=進塁 o=走者アウト b=塁に戻す tb=タイブレーク開始
function addEv(a, o) { if (!G.ev) G.ev = []; G.ev.push(Object.assign({ a, inn: G.inn, half: G.half, pn: pitcherName(1 - batTeam()) }, o)); }
export function pitch(k) {
  save(); addPitch(k);
  if (k === 'B') { if (++G.b >= 4) finish({ code: 'BB' }); }
  else if (k === 'C' || k === 'S') { if (++G.s >= 3) finish({ code: 'K', kk: k }); }
  else if (G.s < 2) G.s++;
}
export function play(o) {
  save();
  if (o.code === 'KWP') { addPitch('S'); o.kk = 'S'; } else if (o.code !== 'IBB') addPitch(o.code === 'HBP' ? 'D' : 'X');
  finish(o);
}
export function defaultDP() { for (let b = 0; b < 3; b++) if (G.bases[b] != null) return [b, 'B']; return ['B']; }
export function desc(x) {
  let s;
  if (x.code === 'OUT') s = (x.bt ? BT[x.bt][1] : '') + 'アウト';
  else if (x.code === 'K') s = '三振（' + (x.kk === 'C' ? '見逃し' : '空振り') + '）';
  else s = CODE[x.code][1] + (x.bt && !BUNT[x.code] && x.code !== 'SF' ? '・' + BT[x.bt][1] : '') + (BS[x.bs] ? '・打者セーフ（' + BS[x.bs] + '）' : '');
  if (x.seq.length === 1) s += '（' + POSL[x.seq[0]] + '）'; else if (x.seq.length) s += '（' + seqText(x.seq) + '）';
  if (x.ef && x.seq.length !== 1) s += '　失策：' + POSL[x.ef];
  if (x.note) s += '　※' + x.note;
  return s;
}
// 打球のときの走者の動き。map は {塁(0=一塁): 行き先}。行き先は 1〜3=その塁、4=ホームイン、0=アウト
export const RUNC = { '1B': 1, '2B': 1, '3B': 1, E: 1, FC: 1, OUT: 1, SAC: 1, SQZ: 1, SF: 1 };
// 送りバント・スクイズ。打者走者がセーフになったとき（bs）は 'FC'=野選 'E'=エラー。犠打なので打数には数えない
export const BUNT = { SAC: 1, SQZ: 1 };
export const BS = { FC: '野選', E: 'エラー' };
// 野選で out（塁の番号）の走者がアウトになったとき。ほかの走者は、押し出される分だけ進む
function fcRunners(out) {
  const m = {}; let push = true; // 打者が一塁に入るので、一塁から続いている走者は1つずつ進む
  for (let b = 0; b < 3; b++) { if (G.bases[b] == null) { push = false; continue; } if (b === out) { m[b] = 0; push = false; } else m[b] = push ? b + 2 : b + 1; }
  return m;
}
// 野選の out は、アウトになった走者の塁（0=一塁）。省くとオールセーフ
export function defaultRunners(code, bs, out) {
  if (code === 'FC' && out != null) return fcRunners(out);
  const m = {};
  for (let b = 0; b < 3; b++) {
    if (G.bases[b] == null) continue; let d = b + 1;
    if (HITN[code]) d = Math.min(4, b + 1 + HITN[code]);
    else if (code === 'E' || code === 'FC' || (BUNT[code] && (G.outs < 2 || BS[bs]))) d = Math.min(4, b + 2);
    else if (code === 'SF' && G.outs < 2 && b === 2) d = 4;
    m[b] = d;
  }
  return m;
}
export function checkRunners(code, map, bs) {
  const bb = HITN[code] ? HITN[code] : code === 'E' || code === 'FC' || (BUNT[code] && BS[bs]) ? 1 : 0, ahead = [];
  if (code === 'FC' && [0, 1, 2].filter((b) => G.bases[b] != null && map[b] != null && +map[b] === 0).length > 1) return '野選でアウトになる走者は1人までです。2人アウトなら「ダブルプレー」を選んでください。';
  for (let b = 2; b >= 0; b--) {
    if (G.bases[b] == null) continue; const d = map[b] == null ? b + 1 : +map[b];
    if (d !== 0 && d < b + 1) return '走者は元の塁より前には戻れません。';
    for (const a of ahead) { if (a >= 1 && a <= 3 && (d === 4 || (d >= 1 && d >= a))) return '前の走者を追い越すか、同じ塁に2人いる形になっています。'; }
    ahead.push(d);
  }
  if (bb >= 1 && bb <= 3) for (const a of ahead) if (a >= 1 && a <= 3 && bb >= a) return '打者と走者が同じ塁、または追い越す形になっています。';
  return null;
}
function finish(o) {
  const t = batTeam(), i = G.bat[t], who = batter(t, i), lab = innLabel(), code = o.code;
  const rec = { t, i, pid: who.pid, name: who.name, inn: G.inn, code, pn: pitcherName(1 - t), bt: o.bt || '', seq: o.seq || [], note: o.note || '', pit: G.seq.slice(), kk: o.kk || '', bs: BUNT[code] && BS[o.bs] ? o.bs : '', reached: 0, scored: false, rbi: 0, sb: 0, adv: [], outNo: 0, rout: null };
  if (o.ef && fieldPos(o.ef) && (code === 'E' || rec.bs === 'E')) rec.ef = +o.ef; // エラーをした人の守備位置
  // 打者有利のカウントで代わった投手が四球を出したときは、前の投手の責任（2-0, 2-1, 3-0, 3-1, 3-2）
  if (code === 'BB' && G.mid && ({ '2-0': 1, '2-1': 1, '3-0': 1, '3-1': 1, '3-2': 1 })[G.mid.b + '-' + G.mid.s]) rec.pn = G.mid.n;
  const k = G.pa.push(rec) - 1, b0 = G.bases.slice(), o0 = G.outs, nowP = pitcherName(1 - t);
  let runs = 0;
  const run = (r, credit) => { G.pa[r].reached = 4; G.pa[r].scored = true; G.score[t][G.inn - 1]++; runs++; if (credit) rec.rbi++; };
  const adv = (n, credit) => { for (let b = 2; b >= 0; b--) { const r = G.bases[b]; if (r == null) continue; G.bases[b] = null; if (b + n >= 3) run(r, credit); else { G.bases[b + n] = r; G.pa[r].reached = b + n + 1; } } };
  const put = (n) => { if (n >= 4) run(k, true); else { G.bases[n - 1] = k; rec.reached = n; } };
  const force = () => {
    if (G.bases[0] != null) {
      if (G.bases[1] != null) { if (G.bases[2] != null) run(G.bases[2], code !== 'OTHR'); G.bases[2] = G.bases[1]; G.pa[G.bases[2]].reached = 3; }
      G.bases[1] = G.bases[0]; G.pa[G.bases[1]].reached = 2; G.bases[0] = null;
    }
  };
  const out1 = () => { G.outs++; rec.outNo = G.outs; };
  const rOut = (b) => { const r = G.bases[b]; if (r == null) return; G.bases[b] = null; G.outs++; G.pa[r].rout = { why: code, no: G.outs, pn: nowP }; };
  const custom = RUNC[code] && o.runners ? o.runners : null;
  const moveAll = (credit) => { // 入力された行き先どおりに走者を動かす（先の走者から）
    for (let b = 2; b >= 0; b--) {
      const r = G.bases[b]; if (r == null) continue; const d = custom[b] == null ? b + 1 : +custom[b];
      if (d === b + 1) continue; G.bases[b] = null;
      if (d === 4) run(r, credit); else if (d === 0) { G.outs++; G.pa[r].rout = { why: code === 'FC' ? 'FC' : 'RO', no: G.outs, pn: nowP }; } else { G.bases[d - 1] = r; G.pa[r].reached = d; }
    }
  };
  if (HITN[code]) { G.hits[t]++; if (custom) moveAll(true); else adv(HITN[code], true); put(HITN[code]); }
  else if (code === 'E') { G.errs[1 - t]++; if (custom) moveAll(false); else adv(1, false); put(1); }
  else if (code === 'BB' || code === 'IBB' || code === 'HBP' || code === 'CI' || code === 'KWP' || code === 'OTHR') { force(); put(1); }
  else if (code === 'FC' && custom) { moveAll(true); put(1); }
  else if (code === 'FC') { const fo = o.outs && o.outs.length ? o.outs : defaultDP(); if (fo[0] !== 'B') rOut(fo[0]); force(); put(1); }
  else if (rec.bs) { if (rec.bs === 'E') G.errs[1 - t]++; if (custom) moveAll(true); else adv(1, true); put(1); } // バントで打者もセーフ
  else if (custom && (code === 'OUT' || BUNT[code] || code === 'SF')) { if (G.outs < 2) moveAll(true); out1(); }
  else if (BUNT[code]) { if (G.outs < 2) adv(1, true); out1(); }
  else if (code === 'SF') { if (G.outs < 2 && G.bases[2] != null) { const r3 = G.bases[2]; G.bases[2] = null; run(r3, true); } out1(); }
  else if (code === 'DP') { const os = o.outs && o.outs.length ? o.outs : defaultDP(); let bo = false; os.forEach((x) => { if (x === 'B') bo = true; else rOut(x); }); if (bo) out1(); else { force(); put(1); } }
  else out1();
  // 前の投手が残した走者が野選などで入れ替わったら、代わりに出た打者も前の投手の責任
  if ((code === 'FC' || code === 'DP') && rec.reached) { const old = b0.find((q) => q != null && G.pa[q].rout && (G.pa[q].rp || G.pa[q].pn) !== nowP); if (old != null) rec.rp = G.pa[old].rp || G.pa[old].pn; }
  addEv('p', { k, o: G.outs - o0, mv: b0.map((q, b) => (q == null ? null : [q, b + 1, G.pa[q].scored ? 4 : G.pa[q].rout ? 0 : G.bases.indexOf(q) + 1])).filter(Boolean) });
  G.log.unshift([lab, who.name + '　' + desc(rec) + (code === 'FC' && custom && G.outs === o0 ? '　オールセーフ' : '') + (runs ? '　' + runs + '点' : '')]);
  if (G.log.length > 60) G.log.length = 60;
  G.bat[t] = (i + 1) % 9; G.b = 0; G.s = 0; G.seq = []; G.mid = null;
  if (G.outs >= 3) change();
}
const fieldPos = (q) => +q >= 1 && +q <= 9;
// 走者のプレーに、守備の選手を付ける（守備の成績に使う）。直前の操作の続きなので「1つ戻す」では一緒に取り消される
//  what: 'out'=走者のアウト（seq は送球の順番）、'er'=エラーで進塁（最後のエラー。seq[0] がエラーをした人）
export function setRunnerCredit(r, what, seq) {
  const x = G && G.pa[r]; if (!x || !seq.length || !seq.every(fieldPos)) return false;
  if (what === 'out') { if (!x.rout) return false; x.rout.seq = seq.slice(); return true; }
  const a = x.adv.filter((v) => v.why === 'ER').pop(); if (!a) return false; a.f = +seq[0]; return true;
}
function move(b, why) {
  const r = G.bases[b]; if (r == null) return false; if (b < 2 && G.bases[b + 1] != null) return false;
  const x = G.pa[r];
  if (why === 'SB') x.sb++;
  G.bases[b] = null;
  if (b === 2) { x.reached = 4; x.scored = true; G.score[batTeam()][G.inn - 1]++; } else { G.bases[b + 1] = r; x.reached = b + 2; }
  x.adv.push({ to: b + 2, why }); if (why === 'ER') G.errs[1 - x.t]++;
  addEv('r', { r, why, to: b + 2 });
  G.log.unshift([innLabel(), runnerName(x) + '　' + WHY[why][1] + (b === 2 ? 'でホームイン　1点' : 'で' + (b + 2) + '塁へ')]);
  return true;
}
export function runnerAdv(b, why) { if (G.bases[b] == null || (b < 2 && G.bases[b + 1] != null)) return; save(); move(b, why); }
export function allAdv(why) { save(); for (let b = 2; b >= 0; b--) move(b, why); }
export function runnerOut(b, why) {
  const r = G.bases[b]; if (r == null) return; save();
  G.bases[b] = null; G.outs++; G.pa[r].rout = { why, no: G.outs, pn: pitcherName(1 - batTeam()) }; addEv('o', { r, o: 1 });
  G.log.unshift([innLabel(), runnerName(G.pa[r]) + '　' + WHY[why][1]]);
  if (G.outs >= 3) change();
}
// 取り消した盗塁を数から引く（代走が出る前の数 sb0 も、合計を超えないようにする）
function dropSB(x, n) { x.sb = Math.max(0, x.sb - n); if (x.pr) x.pr.sb0 = Math.min(x.pr.sb0, x.sb); }
export function runnerBack(b) {
  const r = G.bases[b]; if (r == null || b === 0 || G.bases[b - 1] != null) return; save();
  G.bases[b] = null; G.bases[b - 1] = r; G.pa[r].reached = b; const u = G.pa[r].adv.pop(); if (u && u.why === 'ER') G.errs[1 - G.pa[r].t]--; if (u && u.why === 'SB') dropSB(G.pa[r], 1); addEv('b', { r, to: b });
  G.log.unshift([innLabel(), runnerName(G.pa[r]) + '　' + b + '塁に戻す（修正）']);
}
// 選手交代・守備変更の記録
export function recordSub(ev) {
  if (!G) return; if (!G.subs) G.subs = [];
  const e = Object.assign({ inn: G.inn, half: G.half, n: G.pa.length }, ev); G.subs.push(e); // n：その時点までの打席の数（出場の集計に使う）
  G.log.unshift([innLabel(), subText(e)]);
}
export const ROLE = { PH: '代打', PR: '代走' };
export const posLabel = (v) => ROLE[v] || POSL[v] || '未設定';
// 代打・代走で出て、まだ守備位置が決まっていない打順（守備につくときに決める）
export function pendRole(g, t, i) { g = g || G; return (g && g.ph && g.ph[t] && g.ph[t][i]) || ''; }
export function pendList(t) { const m = (G && G.ph && G.ph[t]) || {}; return Object.keys(m).map(Number).sort((a, b) => a - b); }
function setPend(t, i, role) { if (!G.ph) G.ph = [{}, {}]; if (role) G.ph[t][i] = role; else delete G.ph[t][i]; }
export function subText(e) {
  if (e.kind === 'dh') return (e.t === 0 ? '相手　' : '') + 'DHを解除（投手も打順に入る）';
  const who = e.t === 0 ? '相手　' : '';
  if (e.kind === 'pos') return who + (ROLE[e.from] ? '守備につく　' : '守備変更　') + e.name + '（' + posLabel(e.from) + '→' + posLabel(e.to) + '）';
  return who + (ROLE[e.role] || '選手交代') + '　' + ordLab(e.i) + '　' + (e.out || '—') + ' → ' + e.name + (e.pos && !e.role ? '（' + POSL[e.pos] + '）' : '');
}
// いま塁にいる、その打順の走者（いなければ -1）
export function slotOnBase(t, i) {
  if (!G || batTeam() !== t) return -1;
  for (let b = 0; b < 3; b++) { const r = G.bases[b]; if (r != null && G.pa[r].t === t && G.pa[r].i === i) return b; }
  return -1;
}
// 打順 i の選手を交代する。t: 0=相手 1=自チーム。who: 自チームは {pid}、相手は {n, no, b(控えの番号・任意)}。role: 'PH'=代打 'PR'=代走 ''=守備から
export function subIn(t, i, who, role) {
  if (!G) return false; let out = '', name = '', pid = null, pos = 0;
  if (t === 1) {
    const s = LINEUP[i], np = byId(who.pid); if (!s || !np || LINEUP.some((x) => x.pid === np.id)) return false;
    save(true); const op = byId(s.pid); out = op ? op.name : ''; s.pid = np.id; name = np.name; pid = np.id; pos = s.pos;
  } else {
    name = (who.n || '').trim(); if (!name || !G.opl[i]) return false;
    save(true); if (!G.opb) G.opb = [];
    const cur = G.opl[i]; out = cur.n || ''; pos = cur.pos || 0;
    if (who.b != null && G.opb[who.b]) G.opb.splice(who.b, 1);
    if (cur.n) G.opb.push({ n: cur.n, no: cur.no || '', used: 1 });
    G.opl[i] = { n: name, no: (who.no || '').trim(), pos };
  }
  setPend(t, i, ROLE[role] && pos !== 10 && i !== 9 ? role : ''); // DHの代打・代走は、そのままDHになる
  if (role === 'PR') { const b = slotOnBase(t, i); if (b >= 0) { const x = G.pa[G.bases[b]]; x.pr = { pid, name, sb0: x.sb }; } }
  recordSub({ kind: 'sub', role: role || '', t, i, out, name, pid, pos });
  return true;
}
// 打順 i の選手の守備位置を pos にする。そこを守っていた選手とは入れ替える。
// 代打・代走で出た選手は、同じ位置を選んでも「守備につく」として記録する
export function swapPos(t, i, pos) {
  if (!G || !(pos >= 1 && pos <= 9)) return false;
  if (dhOn(t)) { const cur = t === 1 ? LINEUP[i] : G.opl[i]; if (cur && (cur.pos === 10 || i === 9 || pos === 1)) return moveDH(t, i, pos); }
  const pr = pendRole(G, t, i);
  if (t === 1) {
    const s = LINEUP[i], o = LINEUP.find((x) => x.pos === pos); if (!s || !o || (o === s && !pr)) return false;
    save(true); const from = s.pos, a = byId(s.pid), c = byId(o.pid); s.pos = pos; if (o !== s) o.pos = from; setPend(1, i, '');
    if (a) recordSub({ kind: 'pos', t: 1, name: a.name, from: pr || from, to: pos });
    if (c && o !== s) recordSub({ kind: 'pos', t: 1, name: c.name, from: pendRole(G, 1, LINEUP.indexOf(o)) || pos, to: from });
  } else {
    const s = G.opl[i], o = G.opl.find((x) => x.pos === pos); if (!s || (o === s && !pr)) return false;
    save(true); const from = s.pos || 0; s.pos = pos; if (o && o !== s) o.pos = from; setPend(0, i, '');
    const nm = (x) => x.n || '相手' + (G.opl.indexOf(x) + 1) + '番';
    recordSub({ kind: 'pos', t: 0, name: nm(s), from: pr || from, to: pos });
    if (o && o !== s) recordSub({ kind: 'pos', t: 0, name: nm(o), from: pendRole(G, 0, G.opl.indexOf(o)) || pos, to: from });
  }
  return true;
}
// 試合中に、何人かの守備位置をまとめて変える。pos は打順ごとの新しい守備位置、touched は位置を決め直した打順。
// 記録には、変わった選手ごとに「元の位置→最後の位置」を1回だけ残す（途中の入れ替えは残さない）。DHが関係する変更はしない
export function setSeats(t, pos, touched) {
  if (!G) return false; const L = t === 1 ? LINEUP : G.opl, n = t === 1 ? 9 : L.length; touched = touched || [];
  if (!L || pos.length < n) return false; const seen = {};
  for (let k = 0; k < n; k++) { const q = +pos[k]; if (q) { if (!(q >= 1 && q <= 9) || seen[q]) return false; seen[q] = 1; } if (L[k].pos === 10 && q !== 10) return false; }
  if (dhOn(t) && (seen[1] && !L.slice(0, n).some((x) => x.pos === 1))) return false;
  const ch = []; for (let k = 0; k < n; k++) if (+pos[k] !== L[k].pos || (touched.indexOf(k) >= 0 && pendRole(G, t, k) && +pos[k])) ch.push(k);
  if (!ch.length) return false; save(true);
  const nm = (k) => (t === 1 ? (byId(L[k].pid) || {}).name || '（未設定）' : L[k].n || '相手' + (k + 1) + '番');
  ch.forEach((k) => { const from = pendRole(G, t, k) || L[k].pos; L[k].pos = +pos[k]; setPend(t, k, ''); recordSub({ kind: 'pos', t, name: nm(k), from, to: +pos[k] }); });
  return true;
}
// DHがなくなる守備の変更。i の選手が pos につき、投手も打順に入る
//  DHが守備につく → 退いた選手の打順に投手が入る／投手とほかの守備が入れ替わる → DHの打順に元の投手が入る
function moveDH(t, i, pos) {
  const L = t === 1 ? LINEUP : G.opl, D = L.find((x) => x.pos === 10), s = L[i], di = L.indexOf(D);
  if (i === 9 && pos === 1) return false;
  const nm = (x) => (t === 1 ? (byId(x.pid) || {}).name || '（未設定）' : x.n || '相手' + (L.indexOf(x) + 1) + '番');
  const oldP = t === 1 ? L[9] : { n: G.opP || '', no: '' }, pName = t === 1 ? nm(oldP) : oldP.n || '相手投手';
  const setWho = (x) => { if (t === 1) x.pid = oldP.pid; else { if (x.n) (G.opb || (G.opb = [])).push({ n: x.n, no: x.no || '', used: 1 }); x.n = oldP.n; x.no = ''; } };
  const enter = (j, p) => { const x = L[j], out = nm(x); setWho(x); x.pos = p; setPend(t, j, ''); recordSub({ kind: 'sub', role: '', t, i: j, out, name: pName, pid: t === 1 ? oldP.pid : null, pos: p }); };
  let o = null;
  if (s === D) { if (pos !== 1) { o = L.find((x) => x.pos === pos); if (!o) return false; } }
  else { o = i === 9 ? L.find((x) => x.pos === pos) : s; if (!o) return false; } // o = 新しく投手になる野手
  save(true); recordSub({ kind: 'dh', t });
  if (s === D) { const a = nm(s); s.pos = pos; recordSub({ kind: 'pos', t, name: a, from: 10, to: pos }); if (o) enter(L.indexOf(o), 1); }
  else { const p = o.pos; o.pos = 1; setPend(t, L.indexOf(o), ''); recordSub({ kind: 'pos', t, name: nm(o), from: p, to: 1 }); enter(di, p); }
  if (t === 1) L.splice(9, 1); return true;
}
// DHを解除して、投手をDHの打順に入れる
export function endDH(t) {
  if (!G || !dhOn(t)) return false; const L = t === 1 ? LINEUP : G.opl, i = L.findIndex((x) => x.pos === 10), x = L[i];
  save(true); recordSub({ kind: 'dh', t }); let out, name, pid = null;
  if (t === 1) { out = (byId(x.pid) || {}).name || ''; pid = L[9].pid; name = (byId(pid) || {}).name || '（未設定）'; x.pid = pid; L.splice(9, 1); }
  else { out = x.n || ''; name = G.opP || '相手投手'; if (x.n) (G.opb || (G.opb = [])).push({ n: x.n, no: x.no || '', used: 1 }); x.n = G.opP || ''; x.no = ''; }
  x.pos = 1; setPend(t, i, ''); recordSub({ kind: 'sub', role: '', t, i, out, name, pid, pos: 1 }); return true;
}
// その打順の出場の流れ：[{inn, half, role, name, pos}]。先頭は先発
export function slotHistory(g, t, i, startName) {
  g = g || G; const subs = (g.subs || []).filter((e) => (e.t == null ? 1 : e.t) === t), mine = subs.filter((e) => e.kind === 'sub' && e.i === i);
  const names = {}, out = [{ start: true, name: mine.length && mine[0].out ? mine[0].out : startName }]; names[out[0].name] = 1;
  subs.forEach((e) => {
    if (e.kind === 'sub' && e.i === i) { names[e.name] = 1; out.push({ inn: e.inn, half: e.half, role: e.role || '', name: e.name, pos: e.pos }); }
    else if (e.kind === 'pos' && names[e.name]) out.push({ inn: e.inn, half: e.half, move: true, name: e.name, from: e.from, to: e.to });
  });
  return out;
}
// 投手ごと・回ごとの投球の集計。team は守っている側（0=相手, 1=自チーム）
export function pitchTable(g, team) {
  g = g || G; const out = {}, order = [];
  const row = (name) => { if (!out[name]) { out[name] = {}; order.push(name); } return out[name]; };
  const cell = (name, inn) => { const r = row(name); return r[inn] || (r[inn] = { p: 0, s: 0, b: 0, bf: 0, h: 0, k: 0, bb: 0, r: 0, sw: 0, o: 0, er: 0 }); };
  const pc = (g.pcBy && g.pcBy[team]) || {}, names = Object.keys(pc), pin = (g.pin && g.pin[team]) || {}, fallback = names.length === 1 ? names[0] : (team === 1 ? '投手' : '相手投手');
  // 回ごとの球数が残っていない分（以前の形式や、試合の途中でアプリが新しくなった場合）は、投手ごとの合計との差から割り当てる
  const rest = {}; names.forEach((n) => { let used = 0; Object.keys(pin[n] || {}).forEach((k) => { used += pin[n][k][0]; }); rest[n] = pc[n] - used; });
  const oldName = () => names.find((n) => rest[n] > 0) || fallback;
  Object.keys(pin).forEach((n) => { Object.keys(pin[n]).forEach((inn) => { const c = cell(n, +inn), v = pin[n][inn]; c.p += v[0]; c.s += v[1]; c.b += v[2]; }); });
  const er = {}; runInfo(g).forEach((v) => { er[v.k] = v.er; });
  g.pa.forEach((x, k) => {
    if (x.t !== 1 - team) return; let name = x.pn;
    if (!name) { name = oldName(); const c0 = cell(name, x.inn); c0.p += x.pit.length; x.pit.forEach((k) => { if (k === 'B' || k === 'D') c0.b++; else c0.s++; }); if (rest[name] != null) rest[name] -= x.pit.length; }
    const c = cell(name, x.inn);
    x.pit.forEach((k) => { if (k === 'S') c.sw++; }); // 空振り（三振・振り逃げの最後の1球も含む）
    if (x.outNo >= 1 && x.outNo <= 3) c.o++;
    if (x.rout && x.rout.no <= 3) cell(x.rout.pn || name, x.inn).o++;
    if (x.scored) { const rc = cell(x.rp || name, x.inn); rc.r++; if (er[k]) rc.er++; }
    if (x.code === 'TB') return; // タイブレークの走者は対戦した打者ではない
    c.bf++; if (HITN[x.code]) c.h++; if (x.code === 'K' || x.code === 'KWP') c.k++; if ({ BB: 1, IBB: 1, HBP: 1 }[x.code]) c.bb++;
  });
  // 記録中の打席の空振り（打席が終わる前の分）
  if (g === G && g.seq && g.seq.length && team === 1 - batTeam(g)) { const c = cell(pitcherName(team), g.inn); g.seq.forEach((k) => { if (k === 'S') c.sw++; }); }
  const first = (n) => Math.min(...Object.keys(out[n]).map(Number));
  return order.map((name, ix) => ({ name, ix })).sort((u, v) => first(u.name) - first(v.name) || u.ix - v.ix).map(({ name }) => {
    const inns = out[name], tot = { p: 0, s: 0, b: 0, bf: 0, h: 0, k: 0, bb: 0, r: 0, sw: 0, o: 0, er: 0 };
    Object.keys(inns).forEach((i) => { Object.keys(tot).forEach((k) => { tot[k] += inns[i][k]; }); });
    return { name, inns, tot };
  });
}
// ---- 自責点 ----
// 公認野球規則9.16の考え方で、失策・捕逸がなかったものとして攻撃を組み立て直し、その得点が入っていたかを調べる。
// 迷うときは投手に有利（自責点にしない）。手で決めた値（x.er）があれば、そちらを使う。
// 戻り値：得点ごとの [{k:打席の番号, t, inn, pn:責任のある投手, er:0|1, auto:0|1, set:手で決めたか, chk:確認したほうがよいか, why}]
export function runInfo(g) {
  g = g || G; const res = [], halves = {};
  g.pa.forEach((x, k) => { const h = x.t + ':' + x.inn; (halves[h] || (halves[h] = [])).push(k); });
  Object.keys(halves).forEach((h) => {
    const ks = halves[h], scored = ks.filter((k) => g.pa[k].scored); if (!scored.length) return;
    const t = g.pa[ks[0]].t, inn = g.pa[ks[0]].inn, half = g.first ? 1 - t : t, evs = (g.ev || []).filter((e) => e.inn === inn && e.half === half);
    const seen = {}; evs.forEach((e) => { if (e.a === 'p') seen[e.k] = 1; if (e.a === 'tb') e.rs.forEach((v) => { seen[v[0]] = 1; }); });
    const full = ks.every((k) => seen[k]), m = full ? simHalf(g, evs) : roughHalf(g, ks);
    scored.forEach((k) => { const x = g.pa[k], v = m[k] || { e: 0, why: '', chk: 1 }, set = x.er === 0 || x.er === 1; res.push({ k, t, inn, pn: x.rp || x.pn || '', auto: v.e, er: set ? x.er : v.e, set, chk: !set && !!v.chk, why: v.why }); });
  });
  return res;
}
const UNR = { E: 'エラーで出塁', CI: '打撃妨害で出塁', TB: 'タイブレークの走者' };
// 起きた順の記録がある回：v=失策・捕逸がなかったときにいるはずの塁、eo=投手ごとの「取れていたはずのアウト数」
function simHalf(g, evs) {
  const R = {}, eo = {}, out = {}; let act = 0, dirty = false, odd = false;
  const resp = (k) => g.pa[k].rp || g.pa[k].pn;
  const see = (n) => { if (n && eo[n] == null) eo[n] = act; }; // 途中から投げた投手は、それまでの失策の恩恵を受けない
  const outAll = (skip) => Object.keys(eo).forEach((n) => { if (!skip || !skip[n]) eo[n]++; });
  const score = (r, before) => { const q = R[r], n = resp(r); if (q.un || q.e || q.v < 4) return; const a = eo[n] == null ? act : eo[n], b = before[n] == null ? a : before[n]; if (b < 3 && (a < 3 || a === act)) q.e = 1; else q.late = 1; };
  evs.forEach((e) => {
    see(e.pn); const before = Object.assign({}, eo); let skip = null;
    if (e.a === 'tb') { act = e.o; Object.keys(eo).forEach((n) => { eo[n] = e.o; }); e.rs.forEach((v) => { R[v[0]] = { v: v[1], a: v[1], un: UNR.TB }; }); return; }
    if (e.a === 'b') { const q = R[e.r]; if (q) { q.a = e.to; q.v = Math.min(q.v, e.to); } return; }
    if (e.a === 'o') { const q = R[e.r] || {}; act++; outAll(q.vo); q.gone = 1; return; }
    if (e.a === 'r') {
      const q = R[e.r]; if (!q) return; q.a = e.to;
      if (e.why === 'PB' || e.why === 'ER' || e.why === 'E2') { dirty = true; q.help = e.why === 'PB' ? 'パスボール' : 'エラー'; return; }
      q.v = Math.min(4, q.v + 1); if (q.a === 4) score(e.r, before);
      // 先に生還した走者も、暴投・ボークなら同じように進んでいたはず
      if (e.why === 'WP' || e.why === 'BK') ghosts().forEach((r) => { if (r !== e.r && R[r].wp !== e) { R[r].v = Math.min(4, R[r].v + 1); score(r, before); } });
      return;
    }
    const x = g.pa[e.k], c = x.code, n = HITN[c] || 0, b = { v: n || 1, a: x.outNo ? 0 : n || 1 }; R[e.k] = b;
    if (c === 'E' || x.bs === 'E') { dirty = true; b.un = UNR.E; b.vo = {}; Object.keys(eo).forEach((p) => { b.vo[p] = 1; }); outAll(); } // 取れていたはずのアウト
    if (c === 'CI') { dirty = true; b.un = UNR.CI; } if (c === 'KWP' || c === 'OTHR') odd = true;
    const gh = ghosts().filter((r) => +r !== e.k); // すでに生還したが、失策などがなければまだ塁にいた走者
    e.mv.forEach((m) => {
      const q = R[m[0]]; if (!q) return; q.a = m[2];
      if (m[2] === 0) { act++; if (c === 'FC' || (c === 'DP' && !x.outNo)) { outAll(); if (q.un) { b.un = q.un + 'と入れ替わり'; b.vo = q.vo; } } else outAll(q.vo); q.gone = 1; return; }
      if (c === 'E' || c === 'CI' || c === 'BB' || c === 'IBB' || c === 'HBP' || c === 'KWP' || c === 'OTHR') return;
      const d = Math.max(m[2] - m[1], m[2] > m[1] ? n : 0); q.v = Math.min(4, q.v + d);
    });
    if (x.outNo) { act++; outAll(); b.gone = 1; }
    if (c === 'BB' || c === 'IBB' || c === 'HBP' || c === 'KWP' || c === 'OTHR') { // 押し出されるときだけ進む
      const live = Object.keys(R).filter((r) => +r !== e.k && !R[r].gone && !R[r].un && !R[r].e && R[r].v < 4); let p = 1, f;
      const mv = []; while (p < 4 && (f = live.find((r) => R[r].v === p && mv.indexOf(r) < 0))) { mv.push(f); p++; } mv.forEach((r) => { R[r].v++; });
    }
    if (n) { gh.forEach((r) => { R[r].v = Math.min(4, R[r].v + n); }); }
    Object.keys(R).forEach((r) => { if (R[r].a === 4 && !R[r].gone) score(r, before); });
  });
  function ghosts() { return Object.keys(R).filter((r) => R[r].a === 4 && !R[r].un && !R[r].e && !R[r].gone && R[r].v < 4); }
  Object.keys(R).forEach((r) => {
    const q = R[r]; if (!g.pa[r].scored) return; let fix = false;
    if (q.a !== 4 && !q.un) { fix = true; q.e = dirty ? 0 : 1; } // 試合後に得点へ直した走者
    out[r] = { e: q.e ? 1 : 0, why: q.e ? '' : q.un || (q.late ? 'エラーがなければ3アウトのあと' : q.help ? q.help + 'で進んだため' : 'エラーなどがなければ生還していない'), chk: (q.un !== UNR.TB && dirty) || odd || fix };
  });
  return out;
}
// 起きた順の記録がない古い試合：出塁のしかたと、取れていたはずのアウト数だけで見積もる
function roughHalf(g, ks) {
  const out = {}; let eo = 0; const dirty = ks.some((k) => UNR[g.pa[k].code] || g.pa[k].bs === 'E' || g.pa[k].adv.some((a) => a.why === 'PB'));
  ks.forEach((k) => {
    const x = g.pa[k], pb = x.adv.some((a) => a.why === 'PB'), why = UNR[x.code] || (x.bs === 'E' ? UNR.E : '') || (eo >= 3 ? 'エラーがなければ3アウトのあと' : pb ? 'パスボールで進んだため' : '');
    out[k] = { e: why ? 0 : 1, why, chk: dirty || x.code === 'KWP' || x.code === 'OTHR' };
    if (x.outNo || x.code === 'E' || x.bs === 'E') eo++; if (x.rout && x.code !== 'E') eo++;
  });
  return out;
}
// 投球回（アウト数から）と防御率（n 回で計算。学童6・中高生7・一般9 など）
export function ipText(o) { const a = Math.floor(o / 3), b = o % 3; return b ? (a ? a + ' ' : '') + b + '/3' : String(a); }
export function era(er, o, n) { return o ? (er * n * 3 / o).toFixed(2) : '---'; }
export function total(t, g) { g = g || G; let s = 0; for (let i = 0; i < g.score[t].length; i++) s += g.score[t][i] || 0; return s; }
export function zeroLine() { return { pa: 0, ab: 0, h: 0, rbi: 0, run: 0, bb: 0, k: 0, sb: 0 }; }
export function line(pid, g) {
  const r = zeroLine();
  (g || G).pa.forEach((x) => {
    if (x.t !== 1) return;
    if (x.pr && x.pr.pid === pid) { r.sb += x.sb - x.pr.sb0; if (x.scored) r.run++; } // 代走で出た分
    if (x.pid !== pid) return;
    if (x.code === 'TB') { r.sb += x.pr ? x.pr.sb0 : x.sb; if (x.scored && !x.pr) r.run++; return; } // 打席には数えない
    r.pa++;
    if (!{ BB: 1, IBB: 1, HBP: 1, SAC: 1, SQZ: 1, SF: 1, CI: 1 }[x.code]) r.ab++;
    if (HITN[x.code]) r.h++;
    if ({ BB: 1, IBB: 1, HBP: 1 }[x.code]) r.bb++;
    if (x.code === 'K' || x.code === 'KWP') r.k++;
    r.rbi += x.rbi; r.sb += x.pr ? x.pr.sb0 : x.sb; if (x.scored && !x.pr) r.run++;
  });
  return r;
}
// 出塁率と盗塁率に使う、犠飛（sf）と盗塁死（cs）の数。game_lines に列がないので line() には入れず、試合の記録から数える
export function lineExtra(pid, g) {
  const r = { sf: 0, cs: 0 };
  (g || G).pa.forEach((x) => {
    if (x.t !== 1) return;
    if (x.pid === pid && x.code === 'SF') r.sf++;
    if (x.rout && x.rout.why === 'CS' && (x.pr ? x.pr.pid : x.pid) === pid) r.cs++; // 代走が出ていれば代走の選手
  });
  return r;
}
// その試合に出た自チーム選手の成績（保存用）
export function allLines(g) {
  g = g || G; const ids = {};
  g.pa.forEach((x) => { if (x.t !== 1) return; if (x.pid) ids[x.pid] = 1; if (x.pr && x.pr.pid) ids[x.pr.pid] = 1; });
  return Object.keys(ids).map((pid) => Object.assign({ player_id: pid }, line(pid, g)));
}
// 年度（4月始まり）
export function seasonOf(dateStr) { const d = new Date(dateStr + 'T00:00:00'); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; }
export function avg(r) { return r.ab ? (r.h / r.ab).toFixed(3).replace(/^0/, '') : '---'; }
const rate3 = (a, n) => (n ? (a / n).toFixed(3).replace(/^0/, '') : '---');
// 出塁率＝（安打＋四死球）÷（打数＋四死球＋犠飛）。犠打・打撃妨害は分母に入れない
export function obp(r) { return rate3(r.h + r.bb, r.ab + r.bb + r.sf); }
// 盗塁機会＝盗塁を試みた数（成功＋盗塁死）、盗塁率＝盗塁÷盗塁機会
export const sbTry = (r) => r.sb + r.cs;
export function sbRate(r) { return rate3(r.sb, sbTry(r)); }
// 投球の率（%・整数）。ストライク率＝ストライク÷球数（ファウル・打った球を含む）、ボール率＝ボール÷球数、空振り率＝空振り÷球数
export function pitchRates(c) {
  const p = c && c.p ? c.p : 0, f = (v) => (p ? Math.round(v / p * 100) : null);
  return { strike: f(c ? c.s : 0), ball: f(c ? c.b : 0), swing: f(c ? c.sw || 0 : 0) };
}

// ---- 背番号（"0" と "00" は別の番号として扱うため、文字列で比べる） ----
// 0〜999 の数字、または "00"〜"09" のような先頭0つきの番号。空は番号なし
export function normNo(v) { const s = String(v == null ? '' : v).trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); return /^[0-9]{1,3}$/.test(s) ? s : null; }
// 並べる順：数の小さい順。同じ数なら "0" → "00" のように短いほうが先
export function noCmp(a, b) { const x = String(a.no == null ? '' : a.no), y = String(b.no == null ? '' : b.no); return (parseInt(x, 10) || 0) - (parseInt(y, 10) || 0) || x.length - y.length || x.localeCompare(y); }
// 同じ背番号の選手（自分以外）。"0" と "00" は別
export function sameNo(players, no, exceptId) { const s = String(no); return players.find((p) => p.id !== exceptId && String(p.no) === s) || null; }

// ---- 試合後の訂正 ----
// 打席の記録から、安打数・失策数・回ごとの得点を数え直す（得点はその打席の走者がホームインした回に入る）
export function recount(g) {
  g.hits = [0, 0]; g.errs = [0, 0]; const runs = [{}, {}];
  g.pa.forEach((x) => { if (HITN[x.code]) g.hits[x.t]++; if (x.code === 'E' || x.bs === 'E') g.errs[1 - x.t]++; g.errs[1 - x.t] += x.adv.filter((a) => a.why === 'ER').length; if (x.scored) runs[x.t][x.inn] = (runs[x.t][x.inn] || 0) + 1; });
  for (let t = 0; t < 2; t++) {
    const sc = g.score[t], n = Math.max(sc.length, ...Object.keys(runs[t]).map(Number));
    for (let k = 1; k <= n; k++) { const v = runs[t][k] || 0; if (sc[k - 1] != null || v) sc[k - 1] = v; }
  }
  return g;
}
// 打席 k の記録を直す。c: {code, kk, bt, seq, note, rbi, reached(0〜4), outNo, pid, name}（省いた項目はそのまま）
export const OUTC = { K: 1, OUT: 1, SAC: 1, SQZ: 1, SF: 1, DP: 1, OTHO: 1 };
// 記録中の試合で打席 k を直す（「1つ戻す」で取り消せる）。いま塁にいる走者の位置は変えない
export function onBase(k, g) { g = g || G; return !!g && g.bases.indexOf(k) >= 0; }
export function correctLive(k, c) {
  if (!G || !G.pa[k]) return false; c = Object.assign({}, c); if (onBase(k)) delete c.reached;
  save(); if (correctPa(G, k, c)) return true; H.pop(); return false;
}
export function correctPa(g, k, c) {
  const x = g.pa[k]; if (!x || !CODE[c.code || x.code]) return false;
  if (c.advF) Object.keys(c.advF).forEach((i) => { const a = x.adv[i]; if (a && a.why === 'ER') { if (fieldPos(c.advF[i])) a.f = +c.advF[i]; else delete a.f; } });
  if (c.routSeq && x.rout) x.rout.seq = c.routSeq.filter(fieldPos);
  ['code', 'bt', 'note', 'pid', 'name'].forEach((f) => { if (c[f] !== undefined) x[f] = c[f]; });
  if (c.seq) x.seq = c.seq.filter((q) => POS[q] && q !== 10);
  if (c.rbi != null) x.rbi = Math.max(0, Math.min(4, +c.rbi || 0));
  x.kk = x.code === 'K' ? (c.kk || x.kk || 'S') : '';
  if (c.reached != null) {
    x.reached = Math.max(0, Math.min(4, +c.reached || 0)); x.scored = x.reached === 4;
    dropSB(x, x.adv.filter((a) => a.to > x.reached && a.why === 'SB').length);
    x.adv = x.adv.filter((a) => a.to <= x.reached); if (x.scored) x.rout = null;
  }
  if (c.bs !== undefined) x.bs = BS[c.bs] ? c.bs : '';
  if (!BUNT[x.code]) delete x.bs;
  if (c.ef !== undefined) { if (fieldPos(c.ef)) x.ef = +c.ef; else delete x.ef; }
  if (x.code !== 'E' && x.bs !== 'E') delete x.ef;
  if (c.er !== undefined) { if (c.er === 0 || c.er === 1) x.er = c.er; else delete x.er; }
  if (c.outNo != null) x.outNo = OUTC[x.code] ? Math.max(0, Math.min(3, +c.outNo || 0)) : 0;
  else if (!OUTC[x.code]) x.outNo = 0;
  recount(g); return true;
}
