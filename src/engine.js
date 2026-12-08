// 記録エンジン：画面にもデータベースにも依存しない、試合の状態計算だけを行う
export const POS = { 1: '投', 2: '捕', 3: '一', 4: '二', 5: '三', 6: '遊', 7: '左', 8: '中', 9: '右' };
export const POSL = { 1: 'ピッチャー', 2: 'キャッチャー', 3: 'ファースト', 4: 'セカンド', 5: 'サード', 6: 'ショート', 7: 'レフト', 8: 'センター', 9: 'ライト' };
export const BT = { G: ['ゴ', 'ゴロ'], F: ['飛', 'フライ'], L: ['直', 'ライナー'], B: ['バ', 'バント'] };
export const CODE = { '1B': ['安', 'ヒット'], '2B': ['二', '二塁打'], '3B': ['三', '三塁打'], 'HR': ['本', 'ホームラン'], 'E': ['失', 'エラーで出塁'], 'FC': ['野選', '野選'], 'BB': ['四', 'フォアボール'], 'IBB': ['敬遠', '敬遠'], 'HBP': ['死', 'デッドボール'], 'KWP': ['振逃', '振り逃げ'], 'CI': ['打妨', '打撃妨害'], 'K': ['K', '三振'], 'OUT': ['ア', 'アウト'], 'SAC': ['犠打', '送りバント'], 'SF': ['犠飛', '犠牲フライ'], 'DP': ['併殺', 'ダブルプレー'], 'OTHR': ['他', 'その他（出塁）'], 'OTHO': ['他', 'その他（アウト）'] };
export const WHY = { SB: ['盗', '盗塁'], WP: ['暴', '暴投'], PB: ['逸', 'パスボール'], BK: ['ボ', 'ボーク'], ADV: ['', '進塁'], CS: ['盗死', '盗塁死'], PO: ['牽', 'けん制死'], RO: ['走死', '走塁死'], FC: ['封', '封殺'], DP: ['併', '併殺'] };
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
  LINEUP = out;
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
  return { pid: null, name: '相手' + (i + 1) + '番' };
}
export function pitcherName(t) {
  if (t === 1) { const s = LINEUP.find((x) => x.pos === 1); const p = s && byId(s.pid); return p ? p.name : '投手（未設定）'; }
  return '相手投手';
}

export function newGame(opt) {
  opt = opt || {};
  G = { v: 1, rev: 0, opp: opt.opp || '', first: opt.first ? 1 : 0, inn: 1, half: 0, outs: 0, b: 0, s: 0, bases: [null, null, null], score: [[], []], hits: [0, 0], errs: [0, 0], bat: [0, 0], pa: [], pcBy: [{}, {}], seq: [], log: [] };
  G.score[batTeam()][0] = 0;
  H = [];
  return G;
}
function save() { H.push(JSON.stringify(G)); if (H.length > 300) H.shift(); }
export function undo() { if (H.length) { G = JSON.parse(H.pop()); return true; } return false; }
export function innLabel() { return G.inn + '回' + (G.half ? '裏' : '表'); }
export function pc(t) { return G.pcBy[t][pitcherName(t)] || 0; }
function addPitch(k) { const ft = 1 - batTeam(), n = pitcherName(ft); G.pcBy[ft][n] = (G.pcBy[ft][n] || 0) + 1; G.seq.push(k); }
function change() {
  G.outs = 0; G.b = 0; G.s = 0; G.seq = []; G.bases = [null, null, null];
  if (G.half === 0) G.half = 1; else { G.half = 0; G.inn++; }
  G.score[batTeam()][G.inn - 1] = 0;
}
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
  else s = CODE[x.code][1] + (x.bt && x.code !== 'SAC' && x.code !== 'SF' ? '・' + BT[x.bt][1] : '');
  if (x.seq.length === 1) s += '（' + POSL[x.seq[0]] + '）'; else if (x.seq.length) s += '（' + x.seq.join('-') + '）';
  if (x.note) s += '　※' + x.note;
  return s;
}
function finish(o) {
  const t = batTeam(), i = G.bat[t], who = batter(t, i), lab = innLabel(), code = o.code;
  const rec = { t, i, pid: who.pid, name: who.name, inn: G.inn, code, bt: o.bt || '', seq: o.seq || [], note: o.note || '', pit: G.seq.slice(), kk: o.kk || '', reached: 0, scored: false, rbi: 0, sb: 0, adv: [], outNo: 0, rout: null };
  const k = G.pa.push(rec) - 1;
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
  const rOut = (b) => { const r = G.bases[b]; if (r == null) return; G.bases[b] = null; G.outs++; G.pa[r].rout = { why: code, no: G.outs }; };
  if (HITN[code]) { G.hits[t]++; adv(HITN[code], true); put(HITN[code]); }
  else if (code === 'E') { G.errs[1 - t]++; adv(1, false); put(1); }
  else if (code === 'BB' || code === 'IBB' || code === 'HBP' || code === 'CI' || code === 'KWP' || code === 'OTHR') { force(); put(1); }
  else if (code === 'FC') { const fo = o.outs && o.outs.length ? o.outs : defaultDP(); if (fo[0] !== 'B') rOut(fo[0]); force(); put(1); }
  else if (code === 'SAC') { if (G.outs < 2) adv(1, true); out1(); }
  else if (code === 'SF') { if (G.outs < 2 && G.bases[2] != null) { const r3 = G.bases[2]; G.bases[2] = null; run(r3, true); } out1(); }
  else if (code === 'DP') { const os = o.outs && o.outs.length ? o.outs : defaultDP(); let bo = false; os.forEach((x) => { if (x === 'B') bo = true; else rOut(x); }); if (bo) out1(); else { force(); put(1); } }
  else out1();
  G.log.unshift([lab, who.name + '　' + desc(rec) + (runs ? '　' + runs + '点' : '')]);
  if (G.log.length > 60) G.log.length = 60;
  G.bat[t] = (i + 1) % 9; G.b = 0; G.s = 0; G.seq = [];
  if (G.outs >= 3) change();
}
function move(b, why) {
  const r = G.bases[b]; if (r == null) return false; if (b < 2 && G.bases[b + 1] != null) return false;
  const x = G.pa[r];
  if (why === 'SB') x.sb++;
  G.bases[b] = null;
  if (b === 2) { x.reached = 4; x.scored = true; G.score[batTeam()][G.inn - 1]++; } else { G.bases[b + 1] = r; x.reached = b + 2; }
  x.adv.push({ to: b + 2, why });
  G.log.unshift([innLabel(), x.name + '　' + WHY[why][1] + (b === 2 ? 'でホームイン　1点' : 'で' + (b + 2) + '塁へ')]);
  return true;
}
export function runnerAdv(b, why) { if (G.bases[b] == null || (b < 2 && G.bases[b + 1] != null)) return; save(); move(b, why); }
export function allAdv(why) { save(); for (let b = 2; b >= 0; b--) move(b, why); }
export function runnerOut(b, why) {
  const r = G.bases[b]; if (r == null) return; save();
  G.bases[b] = null; G.outs++; G.pa[r].rout = { why, no: G.outs };
  G.log.unshift([innLabel(), G.pa[r].name + '　' + WHY[why][1]]);
  if (G.outs >= 3) change();
}
export function runnerBack(b) {
  const r = G.bases[b]; if (r == null || b === 0 || G.bases[b - 1] != null) return; save();
  G.bases[b] = null; G.bases[b - 1] = r; G.pa[r].reached = b; G.pa[r].adv.pop();
  G.log.unshift([innLabel(), G.pa[r].name + '　' + b + '塁に戻す（修正）']);
}
export function total(t, g) { g = g || G; let s = 0; for (let i = 0; i < g.score[t].length; i++) s += g.score[t][i] || 0; return s; }
export function zeroLine() { return { pa: 0, ab: 0, h: 0, rbi: 0, run: 0, bb: 0, k: 0, sb: 0 }; }
export function line(pid, g) {
  const r = zeroLine();
  (g || G).pa.forEach((x) => {
    if (x.t !== 1 || x.pid !== pid) return; r.pa++;
    if (!{ BB: 1, IBB: 1, HBP: 1, SAC: 1, SF: 1, CI: 1 }[x.code]) r.ab++;
    if (HITN[x.code]) r.h++;
    if ({ BB: 1, IBB: 1, HBP: 1 }[x.code]) r.bb++;
    if (x.code === 'K' || x.code === 'KWP') r.k++;
    r.rbi += x.rbi; r.sb += x.sb; if (x.scored) r.run++;
  });
  return r;
}
// その試合に出た自チーム選手の成績（保存用）
export function allLines(g) {
  g = g || G; const ids = {};
  g.pa.forEach((x) => { if (x.t === 1 && x.pid) ids[x.pid] = 1; });
  return Object.keys(ids).map((pid) => Object.assign({ player_id: pid }, line(pid, g)));
}
// 年度（4月始まり）
export function seasonOf(dateStr) { const d = new Date(dateStr + 'T00:00:00'); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; }
export function avg(r) { return r.ab ? (r.h / r.ab).toFixed(3).replace(/^0/, '') : '---'; }
