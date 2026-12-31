// 画面。状態 A（ログイン・チーム・試合一覧など）とエンジンの状態から HTML を組み立てる
import * as E from './engine.js';
import { POS, POSL, BT, CODE, WHY, PIT, HITN } from './engine.js';
import * as M from './measure.js';
import * as F from './fielding.js';
import qrcode from 'qrcode-generator';
import { createExtras, PAY } from './extras.js';

/* ---------- 招待リンク（?join=コード） ----------
   招待リンクやQRから開かれたら、登録・ログインのあとは「招待コードで参加する」だけを出し、コードも入れておく。
   確認メールのリンクで別のタブが開いても続くよう、コードは端末にも覚えておく（参加したら消す） */
const normCode = (s) => String(s || '').replace(/[\s\-ー－]/g, '').toUpperCase();
const inviteUrl = (code) => location.origin + '/?join=' + encodeURIComponent(code);
let INV = '';
try { INV = localStorage.getItem('toda:invite') || ''; } catch (_) { /* 無視 */ }
// 印刷物のQRなどコードの入っていない招待リンク（?join だけ）は '-'：参加の画面は出し、コードは本人が入れる
const SP = new URLSearchParams(location.search), JOIN_RAW = normCode(SP.get('join'));
const INV_FROM_URL = SP.has('join') ? (/^[A-Z0-9]{6,20}$/.test(JOIN_RAW) ? JOIN_RAW : '-') : '';
if (INV_FROM_URL && !(INV_FROM_URL === '-' && INV)) INV = INV_FROM_URL;
const invCode = () => (INV === '-' ? '' : INV);
function setInv(c) { INV = c || ''; try { if (INV) localStorage.setItem('toda:invite', INV); else localStorage.removeItem('toda:invite'); } catch (_) { /* 無視 */ } }
setInv(INV);

let db, X2; // X2：試合まとめ・出場バランス・卒団ブック
const A = { screen: 'loading', user: null, teams: [], team: null, role: 'viewer', me: null, preview: false, members: [], invites: [], games: [], lines: [], states: {}, live: null, saving: 'ok', authMode: INV_FROM_URL ? 'up' : 'in', msg: '', msgOk: false, busy: false };
let qa = null; // Q&A の学習記録（成績 → ルール学習）。null=未読み込み
let XL = []; // ほかのチームにいる同じ選手（複数チーム）
let imp = null; // ほかのチームから選手を写すシートの状態
let view = 'board', bookTeam = 1, bookGame = null, pending = null, YEAR = 0, statSub = 'season', cardYear = 0, curCard = null, form = null, boardTeam = 1;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const isEd = () => A.role !== 'viewer' && !A.preview;
const PERM = () => A.team.perm;
const meId = () => (A.preview ? (E.LINEUP[0] && E.LINEUP[0].pid) : A.me);
const can = (pid) => isEd() || PERM().stats === 'all' || (PERM().stats === 'self' && pid === meId());
const seeLive = () => isEd() || PERM().live;
const locked = (w) => '<div class="lock">' + w + 'は、編集者の設定により閲覧アカウントには公開されていません。</div>';
const XY = { 1: [50, 64], 2: [50, 90], 3: [77, 58], 4: [63, 41], 5: [23, 58], 6: [37, 41], 7: [17, 23], 8: [50, 11], 9: [83, 23], 78: [33.5, 12], 89: [66.5, 12], 10: [86, 84] };
const PICK = [1, 2, 3, 4, 5, 6, 7, 8, 9, 78, 89];
const SAMPLE = [
  ['青木 陽太', 1, '6年', '右投右打', [1, 6], [4, 3, 4, 5, 4, 5]], ['森 蓮', 2, '6年', '右投右打', [2, 3], [3, 4, 2, 4, 4, 5]], ['岡田 湊', 3, '5年', '左投左打', [3, 7, 9], [4, 4, 3, 3, 3, 3]],
  ['西村 颯', 4, '6年', '右投左打', [4, 6, 8], [5, 2, 5, 3, 5, 4]], ['原 大和', 5, '6年', '右投右打', [5, 1, 3], [3, 5, 3, 4, 3, 3]], ['柴田 悠真', 6, '5年', '右投右打', [6, 4, 5], [4, 3, 4, 4, 5, 4]],
  ['今井 樹', 7, '5年', '右投右打', [7, 9], [3, 3, 4, 3, 3, 3]], ['関 朝陽', 8, '6年', '右投右打', [8, 7, 9, 1], [4, 3, 5, 5, 4, 3]], ['北川 律', 9, '4年', '右投左打', [9, 7], [3, 2, 4, 2, 3, 3]],
  ['大野 蒼', 10, '5年', '左投左打', [1, 3, 9], [3, 3, 3, 4, 3, 4]], ['星 新', 11, '4年', '右投右打', [4, 9], [2, 2, 3, 2, 3, 3]], ['谷口 陸', 12, '5年', '右投右打', [2, 5, 7], [3, 4, 2, 3, 3, 3]],
];

/* ---------- 共通の部品 ---------- */
function toast(t) { const o = document.querySelector('.toast'); if (o) o.remove(); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3200); }
let sheetKey = '';
function openSheet(html, key) {
  const el = $('#sheetBody'), same = key && key === sheetKey && sheetOpen(), y = el.scrollTop;
  el.innerHTML = html; $('#sheet').classList.add('open'); sheetKey = key || ''; el.scrollTop = same ? y : 0;
}
function closeSheet() { $('#sheet').classList.remove('open'); form = null; sheetKey = ''; }
const sheetOpen = () => $('#sheet').classList.contains('open');
const X = '<button data-close aria-label="閉じる">✕</button>';
function av(p, cls) {
  cls = 'av ' + (cls || '');
  if (p && p.photo && (isEd() || PERM().photo)) return '<img class="' + cls + '" src="' + esc(p.photo) + '" alt="">';
  return '<span class="' + cls + ' ph"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="9" r="4.2"/><path d="M3.5 22c.6-5 4-7.5 8.5-7.5s7.9 2.5 8.5 7.5z"/></svg></span>';
}
function fieldSvg(extra) { return '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M50 96 L0 46 A70 70 0 0 1 100 46 Z" fill="#2c6a50"/><path d="M50 92 L24 66 L50 40 L76 66 Z" fill="#c9a67e"/><path d="M50 84 L32 66 L50 48 L68 66 Z" fill="#2c6a50"/><path d="M50 92 L0 42 M50 92 L100 42" stroke="#f4f2ea" stroke-width=".4" opacity=".8"/><circle cx="50" cy="66" r="3" fill="#c9a67e"/><g fill="#f4f2ea"><path d="M48.5 90.5h3v1.6l-1.5 1.5-1.5-1.5z"/><rect x="74.8" y="64.8" width="2.4" height="2.4" transform="rotate(45 76 66)"/><rect x="48.8" y="38.8" width="2.4" height="2.4" transform="rotate(45 50 40)"/><rect x="22.8" y="64.8" width="2.4" height="2.4" transform="rotate(45 24 66)"/></g>' + (extra || '') + '</svg>'; }
function mark(k, x, y, r) {
  const c = '#17191a';
  if (k === 'B') return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>';
  if (k === 'C') return '<circle cx="' + x + '" cy="' + y + '" r="' + (r - .5) + '" fill="none" stroke="' + c + '" stroke-width="1"/>';
  if (k === 'S') return '<circle cx="' + x + '" cy="' + y + '" r="' + (r - .5) + '" fill="none" stroke="' + c + '" stroke-width="1"/><circle cx="' + x + '" cy="' + y + '" r="' + (r * .35) + '" fill="' + c + '"/>';
  if (k === 'F') return '<path d="M' + x + ' ' + (y - r) + ' L' + (x + r) + ' ' + (y + r * .8) + ' L' + (x - r) + ' ' + (y + r * .8) + 'Z" fill="none" stroke="' + c + '" stroke-width="1"/>';
  if (k === 'D') return '<path d="M' + (x - r) + ' ' + (y - r) + 'L' + (x + r) + ' ' + (y + r) + 'M' + (x + r) + ' ' + (y - r) + 'L' + (x - r) + ' ' + (y + r) + '" stroke="' + c + '" stroke-width="1.2"/>';
  return '<path d="M' + (x - r) + ' ' + y + 'H' + (x + r) + '" stroke="#cc3a2b" stroke-width="1.6"/>';
}
const mk = (k) => '<svg viewBox="0 0 12 12">' + mark(k, 6, 6, 4.5) + '</svg>';
const fmtDate = (d) => { const a = String(d).split('-'); return +a[1] + '/' + +a[2]; };

/* ---------- 総合値（スキル6項目の平均を100点満点に換算） ---------- */
const seeSkill = () => isEd() || PERM().skill;
const ov = (p) => (p && p.sk && p.sk.length === 6 && seeSkill() ? Math.round(p.sk.reduce((a, b) => a + b, 0) / 30 * 100) : null);
const otherTeams = (p) => (p && p.link ? XL.filter((x) => x.link === p.link) : []);
function teamOv() {
  const ps = E.LINEUP.map((s) => E.byId(s.pid)).filter((p) => ov(p) != null); if (!ps.length) return null;
  const sk = [0, 0, 0, 0, 0, 0]; ps.forEach((p) => p.sk.forEach((v, i) => { sk[i] += v; }));
  return { n: ps.length, ov: Math.round(ps.reduce((a, p) => a + ov(p), 0) / ps.length), sk: sk.map((v) => (v / ps.length).toFixed(1)) };
}

/* ---------- データの集計 ---------- */
const finals = () => A.games.filter((g) => g.status === 'final');
function years() { const s = {}; s[E.seasonOf(today())] = 1; A.games.forEach((g) => { s[g.season] = 1; }); return Object.keys(s).map(Number).sort((a, b) => b - a); }
function gameLine(g, pid) {
  if (A.live && g.id === A.live.id && A.role !== 'viewer' && E.G) return E.line(pid);
  const r = A.lines.find((l) => l.game_id === g.id && l.player_id === pid);
  return r || E.zeroLine();
}
function seasonLine(pid, y) {
  const r = Object.assign({ g: 0 }, E.zeroLine());
  A.games.forEach((g) => { if (g.season !== y) return; const l = gameLine(g, pid); if (!l.pa && !l.run && !l.sb) return; r.g++; ['pa', 'ab', 'h', 'rbi', 'run', 'bb', 'k', 'sb'].forEach((k) => { r[k] += l[k]; }); });
  return r;
}
// 犠飛と盗塁死は試合の記録から数える。wait：読み込み中の試合あり。sf・cs が null：この画面では記録を見られず、わからない
function gameExtra(g, pid, l) {
  const st = A.live && g.id === A.live.id && E.G ? { state: E.G } : A.states[g.id];
  if (seeLive() && st && st.state) return E.lineExtra(pid, st.state);
  const sf = l.pa === l.ab + l.bb ? 0 : null; // 打数と四死球だけなら、犠飛はない
  if (!seeLive() || st === false) return { sf, cs: null };
  needState(g.id); return { sf, cs: null, wait: true };
}
function seasonBat(pid, y) {
  const r = Object.assign(seasonLine(pid, y), { sf: 0, cs: 0, wait: false });
  A.games.forEach((g) => {
    if (g.season !== y) return; const x = gameExtra(g, pid, gameLine(g, pid)); if (x.wait) r.wait = true;
    ['sf', 'cs'].forEach((k) => { r[k] = r[k] == null || x[k] == null ? null : r[k] + x[k]; });
  });
  return r;
}
const batTxt = (r) => { const no = r.wait ? '…' : '—', cs = r.cs == null; return { obp: r.sf == null ? no : E.obp(r), sbTry: cs ? no : E.sbTry(r), sbRate: cs ? no : E.sbRate(r) }; };
const liveScore = () => (E.G ? [E.total(1), E.total(0)] : [A.live.us, A.live.them]);

/* ---------- 防御率（何回で計算するかはチームごとに決める） ---------- */
const eraN = () => +(PERM().era || 7);
const eraOf = (t) => E.era(t.er, t.o, eraN());
const ERA_NOTE = () => '防御率＝自責点×' + eraN() + '÷投球回。自責点は、エラー・パスボール・タイブレークの走者などを除いて自動で計算した目安です。公式記録員の判断と違うときは、スコアブックの「失点の内訳」から直せます。';

/* ---------- 保存 ---------- */
let saveT = null, savingNow = false, dirty = false, lineupT = null;
function badge() { const b = $('.sv'); if (b) { b.className = 'sv ' + (A.saving === 'ok' ? '' : A.saving); b.title = A.saving === 'ok' ? '保存済み' : A.saving === 'pending' ? '保存中' : '未保存（再試行します）'; } }
function touch() {
  if (!A.live || !E.G) return;
  E.G.rev = (E.G.rev || 0) + 1; dirty = true; A.saving = 'pending';
  try { localStorage.setItem('toda:g:' + A.live.id, JSON.stringify(E.G)); } catch (_) { /* 容量不足などは無視 */ }
  clearTimeout(saveT); saveT = setTimeout(flush, 700);
}
async function flush(patchExtra) {
  if (savingNow) { if (patchExtra) setTimeout(() => flush(patchExtra), 300); return; }
  if ((!dirty && !patchExtra) || !A.live || !E.G) return;
  savingNow = true; dirty = false; const game = A.live;
  try {
    const patch = Object.assign({ us: E.total(1), them: E.total(0), pitch: E.G.pcBy[1] }, patchExtra || {});
    const res = await db.saveGame(game, E.G, E.allLines(), patch, A.lines.filter((l) => l.game_id === game.id).map((l) => l.player_id));
    const i = A.games.findIndex((g) => g.id === game.id); if (i >= 0) A.games[i] = res.game;
    if (A.live && A.live.id === game.id) A.live = res.game.status === 'live' ? res.game : null;
    A.lines = A.lines.filter((l) => l.game_id !== game.id).concat(res.lines);
    A.states[game.id] = { state: JSON.parse(JSON.stringify(E.G)), lineup: (A.states[game.id] || {}).lineup || E.LINEUP };
    A.saving = dirty ? 'pending' : 'ok';
    if (!dirty) { try { localStorage.removeItem('toda:g:' + game.id); } catch (_) { /* 無視 */ } }
  } catch (e) { dirty = true; A.saving = 'error'; setTimeout(flush, 5000); if (patchExtra) throw e; }
  finally { savingNow = false; badge(); }
  if (dirty) { clearTimeout(saveT); saveT = setTimeout(flush, 700); }
}
function saveLineup() {
  A.team.lineup = E.LINEUP; clearTimeout(lineupT);
  lineupT = setTimeout(() => { db.updateTeam(A.team.id, { lineup: E.LINEUP }).catch((e) => toast(e.message)); }, 600);
}
async function act(fn, okMsg) { // ボタンからの非同期処理の共通ラッパー
  if (A.busy) return; A.busy = true;
  try { await fn(); if (okMsg) toast(okMsg); } catch (e) { toast(e.message || 'エラーが発生しました'); }
  finally { A.busy = false; render(); }
}

/* ---------- 起動・チームの読み込み ---------- */
export async function start(backend) {
  db = backend;
  X2 = createExtras({ A, db, openSheet, sheetOpen, sheetKey: () => sheetKey, toast, esc, X, isEd, finals, render, years, seasonLine, SKL, QA_CAT, POSL });
  db.onAuth((ev, user) => {
    if (ev === 'SIGNED_OUT') { A.user = null; A.team = null; A.screen = 'auth'; E.setG(null); render(); }
    else if (ev === 'PASSWORD_RECOVERY' && A.authMode !== 'recover') { A.user = user; A.authMode = 'recover'; A.msg = ''; A.screen = 'auth'; render(); }
  });
  try { A.user = await db.init(); } catch (_) { A.user = null; }
  // 招待リンクの ?join= は覚えたので、アドレスからは消す（ログイン情報の #… は残す）
  if (INV_FROM_URL && !/error_code=/.test(location.search)) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (_) { /* 無視 */ } }
  // 再設定メールのリンクから開かれたときは、まず新しいパスワードを決めてもらう
  if (db.isRecovery()) { A.authMode = 'recover'; A.msg = ''; A.screen = 'auth'; render(); return; }
  if (!A.user) {
    if (db.linkError && db.linkError()) { A.msg = 'メールのリンクの有効期限が切れているか、すでに使われています。もう一度お試しください（パスワードの再設定は「パスワードを忘れた方」から）。'; A.msgOk = false; try { history.replaceState(null, '', location.pathname); } catch (_) { /* 無視 */ } }
    A.screen = 'auth'; render(); return;
  }
  await enter();
}
async function enter(teamId) {
  A.screen = 'loading'; render();
  try {
    A.teams = await db.myTeams(A.user.id);
    try { A.made = await db.myTeamCount(A.user.id); } catch (_) { A.made = 0; } // 自分が作ったチームの数（上限の案内用）
    if (db.isOperator) db.isOperator().then((v) => { A.op = v; }, () => { A.op = false; }); // 運営アカウントだけメニューに「運営ダッシュボード」
    if (INV || !A.teams.length) { A.screen = 'onboard'; A.showCreate = false; render(); return; } // 招待リンクから来た人は、参加の画面だけ
    let saved = null; try { saved = localStorage.getItem('toda:team'); } catch (_) { /* 無視 */ }
    const pick = A.teams.find((t) => t.team.id === (teamId || saved)) || A.teams[0];
    await openTeam(pick);
  } catch (e) { A.screen = 'auth'; A.msg = e.message; A.msgOk = false; render(); }
}
async function openTeam(m) {
  const d = await db.loadTeam(m.team.id);
  A.team = d.team; A.role = m.role; A.me = m.player_id; A.preview = false;
  A.members = d.members; A.invites = d.invites; A.games = d.games; A.lines = d.lines; A.states = {};
  try { localStorage.setItem('toda:team', A.team.id); } catch (_) { /* 無視 */ }
  E.setPlayers(d.players.slice().sort(E.noCmp)); E.setTeamName(A.team.name); E.setLineup(A.team.lineup); E.setG(null);
  A.live = A.games.find((g) => g.status === 'live') || null;
  YEAR = cardYear = E.seasonOf(today()); bookGame = null; pending = null; statSub = 'season'; bookTeam = 1; form = null; qa = null; imp = null; XL = []; ms = null; msCur = null; msOpen = null; msDelAsk = null; loadLinked();
  if (A.live) await loadLive();
  view = A.role === 'viewer' ? 'board' : (A.live ? 'input' : 'board');
  const h = (location.hash || '').slice(1); if ({ board: 1, input: 1, book: 1, stats: 1 }[h]) view = h;
  A.screen = 'app'; render();
}
// ひも付いた選手がほかのチームでどう登録されているかを、あとから読み込む（選手カード用）
function loadLinked() {
  const tid = A.team.id, links = E.PLAYERS.map((p) => p.link).filter(Boolean);
  if (!links.length) return;
  db.linkedPlayers(links.filter((v, i) => links.indexOf(v) === i), tid).then((d) => { if (A.team && A.team.id === tid) { XL = d; if (A.screen === 'app' && !sheetOpen()) render(); } }, () => { /* 読めなくても、このチームの分だけで動く */ });
}
async function loadLive() {
  let st = null;
  try { st = await db.loadState(A.live.id); } catch (_) { st = null; }
  let g = st ? st.state : null;
  if (A.role !== 'viewer') { // 端末に残っている未保存の記録があれば、新しいほうを使う
    try { const loc = JSON.parse(localStorage.getItem('toda:g:' + A.live.id) || 'null'); if (loc && (!g || (loc.rev || 0) > (g.rev || 0))) { g = loc; dirty = true; setTimeout(flush, 500); } } catch (_) { /* 無視 */ }
  }
  if (st) A.states[A.live.id] = st;
  E.setG(g || null);
}
// 閲覧者：10秒ごとに最新を読み直す
setInterval(async () => {
  if (A.screen !== 'app' || A.role !== 'viewer' || document.visibilityState !== 'visible' || A.busy) return;
  try {
    const d = await db.refresh(A.team.id);
    A.team = d.team; A.games = d.games; A.lines = d.lines; E.setLineup(A.team.lineup);
    A.live = A.games.find((g) => g.status === 'live') || null;
    if (A.live && PERM().live) await loadLive(); else E.setG(null);
    if (!sheetOpen()) render();
  } catch (_) { /* 次回に再試行 */ }
}, 10000);
window.addEventListener('beforeunload', (e) => { if (dirty) { flush(); e.preventDefault(); e.returnValue = ''; } });

/* ---------- ログイン・チーム作成 ---------- */
// 利用規約・プライバシーポリシー（public/ の静的ページ。ログインしなくても読める）
const TERMS_A = '<a href="/terms.html" target="_blank" rel="noopener">利用規約</a>';
const PRIVACY_A = '<a href="/privacy.html" target="_blank" rel="noopener">プライバシーポリシー</a>';
const CONTACT = 'to-da@leapxwise.com';
// 使い方ガイド（public/guide/ の静的ページ。ログインしなくても読め、PDFの保存もそこからできる）。/guide/index.html は役割を選ぶ入口
const GUIDE = { staff: ['/guide/staff.html', '管理者・記録担当用', '準備・スコア入力・成績・保護者の招待'], viewer: ['/guide/viewer.html', '閲覧者用（保護者・選手）', '速報・スコアブック・成績の見かた'] };
const GUIDE_A = '<a href="/guide/index.html" target="_blank" rel="noopener">使い方ガイド</a>';
const guideKey = (role) => (role === 'viewer' ? 'viewer' : 'staff');
const guideLink = (k, cls) => '<a class="qa' + (cls || '') + '" href="' + GUIDE[k][0] + '" target="_blank" rel="noopener"><span class="qi" aria-hidden="true">📖</span><span class="info"><b>' + GUIDE[k][1] + '</b><small>' + GUIDE[k][2] + '</small></span><span class="go" aria-hidden="true">↗</span></a>';
// はじめての方向けの案内。自分の役割に合うガイドを画面の上に出し、✕で閉じたら出さない（あとからはメニューで開ける）
const guideSeen = (k) => { try { return localStorage.getItem('toda:guide:' + k) === '1'; } catch (_) { return false; } };
function guideCard() {
  const k = guideKey(A.role); if (A.preview || guideSeen(k)) return '';
  return '<section class="gcard" aria-label="使い方ガイド"><div class="gh"><b>はじめての方へ</b><button data-guideclose="' + k + '" aria-label="この案内を閉じる">✕</button></div><a class="btn" href="' + GUIDE[k][0] + '" target="_blank" rel="noopener">📖 使い方ガイドを見る</a><p class="hint">' + GUIDE[k][1] + '。写真つきで、PDFでも保存できます。閉じたあとも、右上の「≡」からいつでも見られます。</p></section>';
}
function vAuth() {
  const mode = A.authMode, up = mode === 'up';
  const head = '<div class="center"><form class="box" data-form="auth"><h1>TO-DA<small>投打｜野球スコア＆オーダー</small></h1>';
  const msg = A.msg ? '<div class="msg' + (A.msgOk ? ' ok' : '') + '">' + esc(A.msg) + '</div>' : '';
  const dis = A.busy ? ' disabled' : '';
  if (mode === 'forgot') {
    return head + '<p>登録したメールアドレスに、パスワードを決め直すためのリンクを送ります。</p>' +
      '<label class="fld2">メールアドレス<input type="email" id="f-email" autocomplete="email" required></label>' +
      '<button class="btn" type="submit"' + dis + '>再設定のメールを送る</button>' + msg +
      '<button type="button" class="lnk" data-authmode="in">ログインにもどる</button></form></div>';
  }
  if (mode === 'recover') {
    return head + '<p>新しいパスワードを決めてください。保存すると、そのままログインした状態になります。</p>' +
      '<label class="fld2">新しいパスワード（6文字以上）<input type="password" id="f-pw" autocomplete="new-password" minlength="6" required></label>' +
      '<label class="fld2">もう一度入力<input type="password" id="f-pw2" autocomplete="new-password" minlength="6" required></label>' +
      '<button class="btn" type="submit"' + dis + '>新しいパスワードを保存</button>' + msg +
      '<button type="button" class="lnk" data-authmode="in">ログインにもどる</button></form></div>';
  }
  const inv = INV ? '<div class="msg ok invnote"><b>チームに招待されています</b>' + (up ? 'アカウントを作ってログインすると、' : 'ログインすると、') + 'そのまま参加できます。' + (invCode() ? '招待コードは自動で入ります。<small>招待コード：' + esc(INV) + '</small>' : '次の画面で、受け取った招待コードを入れてください。') + '</div>' : '';
  return head + (inv || '<p>オーダーボード、スコアブック、成績、保護者への共有をひとつに。</p>') +
    '<label class="fld2">メールアドレス<input type="email" id="f-email" autocomplete="email" required></label>' +
    '<label class="fld2">パスワード' + (up ? '（6文字以上）' : '') + '<input type="password" id="f-pw" autocomplete="' + (up ? 'new-password' : 'current-password') + '" minlength="6" required></label>' +
    '<button class="btn" type="submit"' + dis + '>' + (up ? 'アカウントを作る' : 'ログイン') + '</button>' + msg +
    (up ? '' : '<button type="button" class="lnk" data-authmode="forgot">パスワードを忘れた方</button>') +
    '<button type="button" class="lnk" data-authmode="' + (up ? 'in' : 'up') + '">' + (up ? 'アカウントをお持ちの方はログイン' : 'はじめての方はアカウントを作る') + '</button>' +
    '<p class="legal">' + (up ? 'アカウントを作ると、' + TERMS_A + 'と' + PRIVACY_A + 'に同意したことになります。' : TERMS_A + '・' + PRIVACY_A) + '<br>' + GUIDE_A + '</p></form></div>';
}
function vOnboard() {
  const dis = A.busy ? ' disabled' : '', top = ' style="border:0;margin-top:22px;padding-top:0"';
  const join = (first) => '<form data-form="join"><div class="or"' + (first ? top : '') + '>招待コードで参加する</div><label class="fld2">招待コード<input id="f-code" autocapitalize="characters" autocomplete="off" required value="' + esc(invCode()) + '"></label><label class="fld2">表示名<input id="f-dn" maxlength="40" placeholder="例：関（保護者）"></label><button class="btn' + (first ? '' : ' ghost') + '" type="submit"' + dis + '>参加する</button></form>';
  const create = (A.made || 0) >= db.TEAM_MAX
    ? '<div class="or"' + top + '>新しいチームを作る</div><p class="hint" style="margin:0">1つのアカウントで作れるチームは' + db.TEAM_MAX + 'つまでです（作成済み：' + A.made + 'つ）。3つ目からは、別のアカウントで作ってください。招待コードでの参加は、いくつでもできます。</p>'
    : '<form data-form="newteam"><div class="or"' + top + '>新しいチームを作る</div><label class="fld2">チーム名<input id="f-team" maxlength="60" required placeholder="例：〇〇ファルコンズ"></label>' +
    '<label class="chk"><input type="checkbox" id="f-sample">サンプル選手12人を入れて試す（あとで消せます）</label><button class="btn" type="submit"' + dis + '>チームを作る</button><p class="hint">1つのアカウントで作れるチームは' + db.TEAM_MAX + 'つまでです（高学年・低学年など）。2つ目のチームは ' + PAY() + '</p></form>';
  const msg = A.msg ? '<div class="msg">' + esc(A.msg) + '</div>' : '';
  const foot = A.team ? '<button class="lnk" data-backapp>もどる</button>' : '<button class="lnk" data-logout>ログアウト</button>';
  const box = (sub, body) => '<div class="center"><div class="box"><h1>TO-DA<small>' + sub + '</small></h1>' + body + '<p class="legal">はじめての方は ' + GUIDE_A + ' をご覧ください</p></div></div>';
  // 招待リンク・QRから来た人：参加だけ（チームを作る欄は出さない）
  if (INV) return box('チームに参加する', '<p>招待されたチームに参加します。' + (invCode() ? '' : '受け取った招待コードと、') + '表示名（例：関（保護者））を入れて「参加する」を押してください。</p>' + join(true) + msg + (A.teams.length ? '<button class="lnk" data-invskip>参加しないで、もどる</button>' : foot + '<p class="hint" style="text-align:center">招待されていない方（自分でチームを作る指導者の方）は<button class="lnk" style="display:inline;margin:0;padding:0" data-invskip>こちら</button></p>'));
  // 見るだけで参加しているアカウント（保護者など）：参加を先に。チームを作るのは指導者向けの小さなリンクから
  if (viewerOnly() && !A.showCreate) return box('チームに参加する', join(true) + '<button class="lnk" data-showcreate>指導者の方：自分のチームを作る</button>' + msg + foot);
  return box('チームをえらぶ', create + join(false) + msg + foot);
}
// 自分ではチームを作っておらず、どのチームにも「閲覧」で入っているアカウント
const viewerOnly = () => A.teams.length > 0 && !A.made && A.teams.every((m) => m.role === 'viewer');

/* ---------- スコアボード ---------- */
function scoreboard(g, names, fin) {
  g = g || E.G; names = names || E.teamNames(g);
  const ord = g.first ? [1, 0] : [0, 1], n = fin ? Math.max(g.score[0].length, g.score[1].length, 1) : Math.max(7, g.inn);
  let h = '<tr><th></th>'; for (let i = 1; i <= n; i++) h += '<th>' + i + '</th>'; h += '<th>R</th><th>H</th><th>E</th></tr>';
  const bt = E.batTeam(g);
  ord.forEach((t) => {
    h += '<tr class="' + (!fin && bt === t ? 'on' : '') + '"><td class="tm"><i></i>' + esc(names[t]) + '</td>';
    for (let i = 0; i < n; i++) { const v = g.score[t][i]; h += '<td class="' + (!fin && bt === t && g.inn === i + 1 ? 'cur' : '') + '">' + (v == null ? '' : v) + '</td>'; }
    h += '<td class="r">' + E.total(t, g) + '</td><td class="he">' + g.hits[t] + '</td><td class="he">' + g.errs[t] + '</td></tr>';
  });
  if (fin) return '<section class="sb" aria-label="スコアボード"><table>' + h + '</table></section>';
  const lamps = (c, k, m) => { let s = ''; for (let i = 0; i < m; i++) s += '<span class="' + (i < k ? 'on' : '') + '"></span>'; return '<div class="' + c + '"><b>' + c + '</b>' + s + '</div>'; };
  const bn = E.batter(bt, g.bat[bt]);
  return '<section class="sb" aria-label="スコアボード"><table>' + h + '</table><div class="sbx"><div class="inn">' + g.inn + '<small>回' + (g.half ? '裏' : '表') + '</small></div>' +
    '<div class="bso">' + lamps('B', g.b, 3) + lamps('S', g.s, 2) + lamps('O', g.outs, 2) + '</div>' +
    '<div class="dia">' + [1, 2, 3].map((b) => '<button class="b' + b + (g.bases[b - 1] != null ? ' on' : '') + '" data-base="' + (b - 1) + '" aria-label="' + b + '塁' + (g.bases[b - 1] != null ? ' ランナーあり' : '') + '"></button>').join('') + '<span class="hm"></span></div>' +
    '<div class="now">バッター<b>' + (g.bat[bt] + 1) + '番 ' + esc(bn.name) + '</b></div></div></section>';
}

/* ---------- スコア入力 ---------- */
const NEEDBT = { '1B': 1, '2B': 1, '3B': 1, 'HR': 1, E: 1, FC: 1, OUT: 1, DP: 1 };
function compose() {
  const p = pending, c = p.code, hit = HITN[c]; let n = 1, h = '<div class="cmp"><h3>' + CODE[c][1] + 'を記録</h3>';
  if (E.BUNT[c]) h += '<div class="step"><i>' + (n++) + '</i>バッターは？<small>' + (c === 'SQZ' ? '三塁走者がかえったかは下で選ぶ' : 'ふつうはアウト') + '</small></div><div class="chips">' + [['', 'アウト'], ['FC', 'セーフ（野選）'], ['E', 'セーフ（エラー）']].map((o) => '<button data-bs="' + o[0] + '" aria-pressed="' + ((p.bs || '') === o[0]) + '">' + o[1] + '</button>').join('') + '</div>' + (p.bs ? '<p class="hint" style="margin:6px 0 0">' + (p.bs === 'FC' ? '走者をアウトにしようとして間に合わず、バッターも一塁セーフ。犠打のまま（打数に数えない）で、アウトは増えません。' : '守備のエラーでバッターも一塁セーフ。犠打のまま（打数に数えない）で、相手にエラーが1つつきます。') + 'バントヒットのときは「ヒット」を選び、打球を「バント」にしてください。</p>' : '');
  if (NEEDBT[c]) h += '<div class="step"><i>' + (n++) + '</i>打球の種類</div><div class="chips">' + ['G', 'F', 'L', 'B'].map((b) => '<button data-bt="' + b + '" aria-pressed="' + (p.bt === b) + '">' + BT[b][1] + '</button>').join('') + '</div>';
  h += '<div class="step"><i>' + (n++) + '</i>' + (hit ? '打球が飛んだ方向' : 'ボールにさわった人を順番に') + '<small>' + (hit ? '守備位置を押す' : '例：ショート→ファーストで 6-3') + '</small></div>' +
    '<div class="chain">' + (p.seq.length ? '<b>' + p.seq.map((q) => (q > 9 ? POS[q] : q)).join(' - ') + '</b><span>' + p.seq.map((q) => POSL[q]).join('→') + '</span><button data-back>1つ消す</button>' : '<span>まだ選んでいません（省略もできます）</span>') + '</div><div class="pick">' + fieldSvg();
  PICK.forEach((q) => { h += '<button data-pos="' + q + '" class="' + (p.seq.indexOf(q) >= 0 ? 'sel' : '') + (q > 9 ? ' gap' : '') + '" style="left:' + XY[q][0] + '%;top:' + XY[q][1] + '%">' + POS[q] + '<small>' + (q > 9 ? '間' : q) + '</small></button>'; });
  h += '</div>';
  const ds = Array.from(new Set(p.seq.filter((q) => q <= 9)));
  if ((c === 'E' || p.bs === 'E') && E.batTeam() === 0 && ds.length > 1) h += '<div class="step"><i>' + (n++) + '</i>だれのエラー？<small>守備の成績に使う・わからなければ選ばなくてOK</small></div><div class="chips">' + ds.map((q) => '<button data-ef="' + q + '" aria-pressed="' + (p.ef === q) + '">' + POSL[q] + '</button>').join('') + '</div>';
  let rerr = null;
  if (c === 'FC' && p.runners) {
    const on = [0, 1, 2].filter((b) => E.G.bases[b] != null), safe = on.every((b) => p.runners[b] !== 0);
    h += '<div class="step"><i>' + (n++) + '</i>アウトになった人は？</div><div class="chips"><button data-fc="S" aria-pressed="' + safe + '">いない（オールセーフ）</button>' + on.map((b) => '<button data-fc="' + b + '" aria-pressed="' + (p.runners[b] === 0) + '">' + (b + 1) + '塁走者 ' + esc(E.runnerName(E.G.pa[E.G.bases[b]])) + '</button>').join('') + (E.G.outs < 2 ? '<button data-fc="B" aria-pressed="false">バッター（走者はセーフ）</button>' : '') + '</div>' + (safe ? '<p class="hint" style="margin:6px 0 0">走者もバッターもセーフ。アウトは増えません。</p>' : '');
  }
  if (p.runners) {
    rerr = E.checkRunners(c, p.runners, p.bs);
    h += '<div class="step"><i>' + (n++) + '</i>ランナーはどこまで進んだ？<small>ちがうときだけ押し直す</small></div>';
    for (let b = 2; b >= 0; b--) {
      if (E.G.bases[b] == null) continue; const cur = b + 1, d = p.runners[b];
      const opts = [[cur, cur + '塁のまま']]; for (let k = cur + 1; k <= 3; k++) opts.push([k, k + '塁で止まる']); opts.push([4, 'ホームイン'], [0, 'アウト']);
      h += '<div class="rn"><b>' + cur + '塁走者　' + esc(E.runnerName(E.G.pa[E.G.bases[b]])) + '</b><div class="chips">' + opts.map((o) => '<button data-rn="' + b + ',' + o[0] + '" aria-pressed="' + (d === o[0]) + '">' + o[1] + '</button>').join('') + '</div></div>';
    }
    if (hit && E.batTeam() === 0 && [0, 1, 2].some((b) => p.runners[b] === 0)) h += '<p class="hint" style="margin:6px 0 0">走者をアウトにした送球も、上の図で続けて押すと守備の成績に入ります（例：センター→キャッチャーで 8-2）。</p>';
    if (rerr) h += '<div class="alert">' + rerr + '</div>';
  }
  if (c === 'DP') {
    const cand = []; for (let b = 0; b < 3; b++) if (E.G.bases[b] != null) cand.push([b, (b + 1) + '塁走者 ' + E.runnerName(E.G.pa[E.G.bases[b]])]); cand.push(['B', '打者']);
    h += '<div class="step"><i>' + (n++) + '</i>アウトになった人<small>2人選ぶ</small></div><div class="chips">' + cand.map((x) => '<button data-o="' + x[0] + '" aria-pressed="' + (p.outs.indexOf(x[0]) >= 0) + '">' + esc(x[1]) + '</button>').join('') + '</div>';
  }
  const need = (NEEDBT[c] && !p.bt) || !!rerr;
  h += '<div class="step"><i>' + (n++) + '</i>' + (c === 'OTHR' || c === 'OTHO' ? '内容を記入' : 'メモ') + '<small>' + (c === 'OTHR' || c === 'OTHO' ? '' : 'なくてもOK') + '</small></div><input class="memo" id="memo" maxlength="40" value="' + esc(p.note) + '" placeholder="例：反則打球、インフィールドフライ、守備妨害">' +
    '<div class="g2" style="margin-top:16px"><button class="k" data-cancel>やめる</button><button class="k pri" data-ok ' + (need ? 'disabled' : '') + '>この内容で記録' + (NEEDBT[c] && !p.bt ? '<small>打球の種類を選んでください</small>' : rerr ? '<small>ランナーの行き先を直してください</small>' : '') + '</button></div></div>';
  return h;
}
const F9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const blankOpl = () => F9.map(() => ({ n: '', no: '', pos: 0 }));
function oplRows(opl, opb) {
  const sel = (o, i) => '<select data-fo="' + i + ',pos" aria-label="' + (i + 1) + '番の守備位置"><option value="0">守備</option>' + F9.map((q) => '<option value="' + q + '"' + (+o.pos === q ? ' selected' : '') + '>' + POS[q] + '</option>').join('') + '<option value="10"' + (+o.pos === 10 ? ' selected' : '') + '>DH</option></select>';
  return '<div class="opl">' + opl.map((o, i) => '<div><i>' + (i + 1) + '</i>' + sel(o, i) + '<input data-fo="' + i + ',n" maxlength="20" value="' + esc(o.n) + '" placeholder="名前"><input data-fo="' + i + ',no" inputmode="numeric" maxlength="3" value="' + esc(o.no) + '" placeholder="背番号"></div>').join('') + '</div>' +
    '<div class="sl">控えの選手</div><div class="opl ob">' + opb.map((o, i) => '<div><i>控</i><input data-fb="' + i + ',n" maxlength="20" value="' + esc(o.n) + '" placeholder="名前"><input data-fb="' + i + ',no" inputmode="numeric" maxlength="3" value="' + esc(o.no) + '" placeholder="背番号"></div>').join('') + '</div><button class="btn ghost" style="margin-top:8px" data-opbadd>＋ 控えを追加</button>';
}
function oppSheet() {
  if (!form || form.kind !== 'opp') form = { kind: 'opp', opP: E.G.opP || '', opl: (E.G.opl || []).concat(blankOpl()).slice(0, 9).map((o) => ({ n: o.n || '', no: o.no || '', pos: o.pos || 0 })), opb: (E.G.opb || []).map((o) => ({ n: o.n || '', no: o.no || '', used: o.used || 0 })) };
  const hasP = form.opl.some((o) => +o.pos === 1 && (o.n || '').trim());
  openSheet('<h3>相手チームの選手' + X + '</h3><p class="hint" style="margin:0 0 8px">わかる範囲で大丈夫です。ここは名前・背番号・守備位置の登録と訂正用です。試合中の選手交代は、打順の行を押して行ってください。</p><div class="sl">打順</div>' + oplRows(form.opl, form.opb) +
    (hasP ? '' : '<label class="fld2">ピッチャーの名前<small style="font-weight:500;color:var(--mute)">　相手がDHを使うとき・打順がわからないとき。投手が代わったら、ここの名前を書き換えます</small><input data-f="opP" maxlength="20" value="' + esc(form.opP) + '" placeholder="名前"></label>') + '<button class="btn" data-saveopp>保存する</button>', 'opp');
}
// 試合前に、DHを使うかどうかを選ぶ（ボードと、新しい試合の画面で使う）
function dhBox() {
  const on = E.dhOn(1), pt = on ? E.byId(E.LINEUP[9].pid) : null, d = on ? E.byId(E.LINEUP.find((x) => x.pos === 10).pid) : null;
  return '<div class="step" style="margin-top:16px">DH（指名打者）<small>大会の決まりに合わせて選ぶ</small></div><div class="seg"><button data-dh="0" aria-pressed="' + !on + '">使わない</button><button data-dh="1" aria-pressed="' + on + '">使う</button></div>' +
    (on ? '<p class="hint">投手は' + (pt ? esc(pt.name) : '未設定') + '（打順には入りません）。DHは' + (d ? esc(d.name) + 'です。' : '<b>まだ決まっていません。「ボード」の「DH」を押して選んでください。</b>') + '</p>' : '');
}
function newGameForm() {
  if (!form || form.kind !== 'game') form = { kind: 'game', opp: '', date: today(), type: '練習試合', tour: '', venue: '', first: 0, showOpl: false, opP: '', opl: blankOpl(), opb: [] };
  const empty = E.LINEUP.filter((s) => !s.pid).length;
  return '<h2>新しい試合<small>記録を始める準備</small></h2>' + (empty ? '<div class="alert">打順に空きが' + empty + '枠あります。「ボード」で選手を入れてから始めると、成績が正しく残ります。</div>' : '') +
    '<label class="fld2">相手チーム名<input data-f="opp" maxlength="40" value="' + esc(form.opp) + '" placeholder="例：北町スターズ"></label>' +
    '<div class="row2"><label class="fld2">試合日<input type="date" data-f="date" value="' + esc(form.date) + '"></label><label class="fld2">種類<select data-f="type">' + ['練習試合', '公式戦', '大会', '紅白戦'].map((k) => '<option' + (form.type === k ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label></div>' +
    metaFields(form) +
    '<div class="step" style="margin-top:16px">自チームの攻撃</div><div class="seg"><button data-gfirst="1" aria-pressed="' + (form.first === 1) + '">先攻（表）</button><button data-gfirst="0" aria-pressed="' + (form.first === 0) + '">後攻（裏）</button></div>' + dhBox() +
    '<div class="step" style="margin-top:18px">相手チームの選手<small>あとからでも入力できます。同じ相手と前に対戦していれば、自動で引き継ぎます</small></div>' + (form.showOpl ? oplRows(form.opl, form.opb) + '<label class="fld2">相手ピッチャーの名前<small style="font-weight:500;color:var(--mute)">　相手がDHを使うとき・打順がわからないとき</small><input data-f="opP" maxlength="20" value="' + esc(form.opP) + '" placeholder="名前"></label>' : '<button class="btn ghost" style="margin-top:4px" data-showopl>相手の打順・守備・控えを入力する</button>') +
    '<button class="btn" data-startgame>この内容で試合を始める</button>';
}
// 大会名と会場の入力欄（新しい試合・試合の情報を直す、の両方で使う）
const metaFields = (f) => '<label class="fld2">大会・公式戦の名前<small style="font-weight:500;color:var(--mute)">　なくてもOK</small><input data-f="tour" maxlength="60" value="' + esc(f.tour) + '" placeholder="例：市長杯 少年野球大会 1回戦"></label>' +
  '<label class="fld2">試合会場<small style="font-weight:500;color:var(--mute)">　なくてもOK</small><input data-f="venue" maxlength="60" value="' + esc(f.venue) + '" placeholder="例：市民球場 Bグラウンド"></label>';
// 試合の種類・大会名・会場をつなげた短い説明（一覧や見出しに使う）
const gameSub = (g, withVenue) => [g.kind, g.tournament, withVenue ? g.venue : ''].filter(Boolean).join('・');
const ordN = (i) => (i === 9 ? '投' : i + 1);
const liveG = () => (A.live && E.G ? E.G : null);
const posAt = (g, t, i) => (t === 1 ? E.LINEUP[i].pos : (g.opl && g.opl[i] && g.opl[i].pos) || 0);
const pIdx = (g, t) => (t === 1 ? E.LINEUP.findIndex((x) => x.pos === 1 && x.pid) : (g.opl || []).findIndex((x) => x.pos === 1));
const PCH = { PH: '打', PR: '走' };
const posTxt = (g, t, i) => PCH[E.pendRole(g, t, i)] || (posAt(g, t, i) ? POS[posAt(g, t, i)] : '—');
const innOf = (e) => e.inn + '回' + (e.half ? '裏' : '表');
const roleL = (e) => E.ROLE[e.role] || '交代';
// 打順のシート（選手交代の入口）
function orderSheet(t) {
  const g = liveG(); if (!g) return; const names = E.teamNames(g);
  if (t == null || isNaN(t)) t = form && form.kind === 'order' ? form.t : E.batTeam();
  form = { kind: 'order', t };
  let h = '<h3>選手交代・守備変更' + X + '</h3><div class="seg">' + [1, 0].map((k) => '<button data-subsheet="' + k + '" aria-pressed="' + (t === k) + '">' + esc(names[k]) + '</button>').join('') + '</div><p class="hint">交代する選手の打順を押してください。</p>';
  F9.forEach((_, i) => {
    const hs = E.slotHistory(g, t, i, slotStart(g, t, i, E.LINEUP)), last = hs.filter((e) => !e.move).pop(), pos = posAt(g, t, i), no = t === 0 ? (g.opl[i] || {}).no : (E.byId(E.LINEUP[i].pid) || {}).no;
    h += '<button class="rrow" data-slotsheet="' + t + ',' + i + '"><span class="on">' + (i + 1) + '</span><span class="pp' + (E.pendRole(g, t, i) ? ' pd' : '') + '">' + posTxt(g, t, i) + '</span><span class="info"><b>' + esc(last.name) + '</b><small>' + (last.start ? '先発' : roleL(last) + '・' + innOf(last) + 'から') + (no !== '' && no != null ? '・背番号' + esc(no) : '') + '</small></span><span class="fit">交代</span></button>';
  });
  if (t === 1 && E.dhOn(1)) { const p = E.byId(E.LINEUP[9].pid); h += '<button class="rrow" data-slotsheet="1,9"><span class="on">投</span><span class="pp">投</span><span class="info"><b>' + esc(p ? p.name : '未設定') + '</b><small>打順には入らない投手（DHを使用中）</small></span><span class="fit">交代</span></button>'; }
  if (t === 0 && E.dhOn(0)) h += '<button class="rrow" data-oppsheet><span class="on">投</span><span class="pp">投</span><span class="info"><b>' + esc(E.pitcherName(0)) + '</b><small>打順には入らない投手（DHを使用中）</small></span><span class="fit">名前を変更</span></button>';
  if (t === 0) h += '<div class="tools"><button data-oppsheet>名前・背番号・控えをまとめて編集</button></div>';
  openSheet(h, 'order');
}
// 1つの打順のシート：出場の流れ・交代・守備位置
function slotCtx() {
  if (view === 'book') { const c = bookCtx(); return c && c.g ? { g: c.g, live: c.live, lu: !c.live && c.lu && c.lu.length >= 9 ? c.lu : E.LINEUP } : null; }
  const g = liveG(); return g ? { g, live: true, lu: E.LINEUP } : null;
}
function slotStart(g, t, i, lu) {
  if (i === 9) return (E.byId((lu[9] || {}).pid) || {}).name || '投手（未設定）';
  const first = g.pa.find((x) => x.t === t && x.i === i);
  if (t === 1) return (E.byId(lu[i].pid) || {}).name || (first ? first.name : (i + 1) + '番（未設定）');
  return g.opl && g.opl[i] && g.opl[i].n ? g.opl[i].n : (first ? first.name : '相手' + (i + 1) + '番');
}
function slotSheet(t, i, role) {
  const c = slotCtx(); if (!c) return; const g = c.g, ed = isEd() && c.live && g === E.G, names = [g.opp || '相手チーム', A.team.name];
  const hist = E.slotHistory(g, t, i, slotStart(g, t, i, c.lu)), cur = hist.filter((e) => !e.move).pop().name, o = t === 0 ? (g.opl && g.opl[i]) || {} : null;
  const cs = t === 1 ? (c.live ? E.LINEUP : c.lu)[i] || {} : o, pos = cs.pos || 0, pid = t === 1 && c.live ? cs.pid : null, dh = E.dhOn(t, g) && c.live, offP = i === 9; // offP=打順に入らない投手
  if (!form || form.kind !== 'slot' || form.t !== t || form.i !== i) form = { kind: 'slot', t, i, role: null, n: '', no: '', cn: o ? o.n || '' : '', cno: o ? o.no || '' : '' };
  if (role) form.role = role; const f = form, pr = c.live ? E.pendRole(g, t, i) : '';
  let h = '<h3>' + E.ordLab(i) + '　' + esc(cur) + X + '</h3><p class="hint" style="margin:0">' + esc(names[t]) + (pr ? '・' + E.ROLE[pr] + 'で出場（守備はまだ決まっていません）' : pos ? '・' + (c.live ? 'いま' : '先発') + POSL[pos] : '') + (o && o.no ? '・背番号' + esc(o.no) : '') + '</p>' +
    '<div class="sl">この打順の出場</div><ul class="log hs">' + hist.map((e) => (e.start ? '<li><span>先発</span>' + esc(e.name) + '</li>' : e.move ? '<li><span>' + innOf(e) + '</span>' + (E.ROLE[e.from] ? '守備につく' : '守備変更') + '　' + esc(e.name) + '（' + E.posLabel(e.from) + '→' + E.posLabel(e.to) + '）</li>' : '<li><span>' + innOf(e) + '</span><b class="rl' + (e.role ? ' ' + e.role : '') + '">' + roleL(e) + '</b>' + esc(e.name) + '</li>')).join('') + '</ul>';
  if (ed) {
    const onB = offP ? -1 : E.slotOnBase(t, i), bat = !offP && E.batTeam() === t;
    const posBox = '<div class="sl">' + (pr ? '守備につく位置を選ぶ' : '守備位置を変える') + '</div><div class="chips p9">' + F9.map((q) => '<button data-slotpos="' + q + '" aria-pressed="' + (!pr && pos === q) + '"' + (pr && pos === q ? ' class="was"' : '') + '>' + POS[q] + '</button>').join('') + '</div><p class="hint">' + (pr ? (pos ? '前の選手の位置は' + POSL[pos] + '（点線）です。' : '') + '選んだ位置で守備につきます。別の選手が守るときは「' + (bat ? '守備から交代' : '選手交代') + '」で入れ替えてください。' : pos === 10 ? 'DHが守備につくと、<b>DHは解除</b>されます。退いた選手の打順に、いまの投手が入ります。' : offP ? '投手がほかの守備につくと、<b>DHは解除</b>されます。投手はDHの打順に入り、そこを守っていた選手が投手になります。' : 'そこを守っている選手とは入れ替わります。投手を選ぶと、ピッチャーの交代になります。' + (dh ? '<b>投手を選ぶとDHは解除</b>され、いまの投手がDHの打順に入ります。' : '')) + '</p>' + (dh && (pos === 10 || offP) ? '<button class="btn ghost" style="margin-top:8px" data-enddh="' + t + '">DHを解除して、投手をDHの打順に入れる</button>' : '');
    if (pr) h += posBox;
    h += '<div class="sl">交代する</div><div class="chips">' + (bat ? '<button data-slotrole="PH" aria-pressed="' + (f.role === 'PH') + '">代打</button>' : '') + (onB >= 0 ? '<button data-slotrole="PR" aria-pressed="' + (f.role === 'PR') + '">代走（' + (onB + 1) + '塁）</button>' : '') + '<button data-slotrole="DEF" aria-pressed="' + (f.role === 'DEF') + '">' + (bat ? '守備から交代' : '選手交代') + '</button></div>';
    if (f.role && t === 1) {
      const bench = E.PLAYERS.filter((p) => !E.LINEUP.some((x) => x.pid === p.id));
      h += '<p class="hint">' + (f.role === 'DEF' ? '代わりに入る' : E.ROLE[f.role] + 'に出す') + '選手を選んでください。</p>' + (bench.length ? bench.map((p) => '<button class="rrow" data-subin="' + p.id + '">' + av(p) + '<span class="info"><b>' + esc(p.name) + '</b><small>背番号' + p.no + '・守れる：' + (p.pos.map((q) => POS[q]).join(' ') || '未登録') + '</small></span><span class="fit">出す</span></button>').join('') : '<div class="empty" style="margin-top:8px">ベンチに選手がいません。「ボード」のベンチから選手を追加できます。</div>');
    } else if (f.role) {
      const ob = g.opb || [];
      h += '<p class="hint">' + (f.role === 'DEF' ? '代わりに入る' : E.ROLE[f.role] + 'に出す') + '選手を選ぶか、名前を入力してください。</p>' + ob.map((x, b) => '<button class="rrow" data-subin="b' + b + '"><span class="info"><b>' + esc(x.n) + '</b><small>' + (x.no ? '背番号' + esc(x.no) : '控え') + (x.used ? '・出場済み' : '') + '</small></span><span class="fit">出す</span></button>').join('') +
        '<div class="opl ob" style="margin-top:10px"><div><i>新</i><input data-f="n" maxlength="20" value="' + esc(f.n) + '" placeholder="控えにいない選手の名前"><input data-f="no" inputmode="numeric" maxlength="3" value="' + esc(f.no) + '" placeholder="背番号"></div></div><button class="btn" style="margin-top:8px" data-subin="new">この選手を出す</button>';
    }
    if (!pr) h += posBox;
    if (t === 0) h += '<div class="sl">名前・背番号の訂正</div><div class="opl ob"><div><i></i><input data-f="cn" maxlength="20" value="' + esc(f.cn) + '" placeholder="名前"><input data-f="cno" inputmode="numeric" maxlength="3" value="' + esc(f.cno) + '" placeholder="背番号"></div></div><button class="btn ghost" style="margin-top:8px" data-slotsave>訂正を保存</button>';
  }
  if (pid && can(pid)) h += '<div class="tools"><button data-player="' + pid + '">選手カードを見る</button></div>';
  openSheet(h, 'slot' + t + i);
}
// タイブレークの案内（攻撃の始まりだけ、設定を変えられる）
function tbBox() {
  const g = E.G, on = g.tb && g.inn >= g.tb.inn, ready = E.tbReady();
  if (on) return '<div class="tbx"><b>タイブレーク</b><span>' + g.tb.inn + '回から・' + E.tbText(g.tb) + '</span>' + (ready ? '<button data-tbsheet>変更</button>' : '') + '</div>';
  return ready && g.inn >= 2 ? '<div class="tools" style="margin-top:12px"><button data-tbsheet>この回からタイブレークにする</button></div>' : '';
}
function tbSheet() {
  const g = E.G, t = E.batTeam(); if (!E.tbReady()) return;
  if (!form || form.kind !== 'tb') form = { kind: 'tb', bases: g.tb ? g.tb.bases : 12, outs: g.tb ? g.tb.outs : 0, lead: g.bat[t] };
  const f = form, seg = (k, list) => '<div class="seg">' + list.map((x) => '<button data-tbset="' + k + ',' + x[0] + '" aria-pressed="' + (f[k] === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
  const who = (d) => { const i = (f.lead - d + 18) % 9; return (i + 1) + '番 ' + E.batter(t, i).name; };
  openSheet('<h3>タイブレーク' + X + '</h3><p class="hint" style="margin:0 0 8px">' + E.innLabel() + '（' + esc(E.teamNames(g)[t]) + 'の攻撃）から始めます。次の攻撃からも、同じ条件で自動で走者を置きます。</p>' +
    '<div class="sl">走者</div>' + seg('bases', [[12, '一・二塁'], [2, '二塁だけ'], [123, '満塁']]) + '<div class="sl">アウト</div>' + seg('outs', [[0, '無死'], [1, '一死']]) +
    '<label class="fld2">先頭打者<select data-f="lead">' + F9.map((_, i) => '<option value="' + i + '"' + (f.lead === i ? ' selected' : '') + '>' + (i + 1) + '番 ' + esc(E.batter(t, i).name) + (i === g.bat[t] ? '（続きの打順）' : '') + '</option>').join('') + '</select></label>' +
    '<p class="hint">置かれる走者：' + (f.bases !== 2 ? '一塁 ' + esc(who(1)) + '、' : '') + '二塁 ' + esc(who(f.bases === 2 ? 1 : 2)) + (f.bases === 123 ? '、三塁 ' + esc(who(3)) : '') + '</p><p class="hint">この走者の得点は、投手の失点になりますが自責点にはなりません。代走は、設定したあと塁を押して出せます。</p>' +
    '<button class="btn" data-tbgo>' + (g.tb ? 'この内容に変える' : 'タイブレークを始める') + '</button>' + (g.tb ? '<button class="btn ghost" data-tbend>タイブレークを取りやめる</button>' : ''), 'tb');
}
// 今の打者の下に出す、次打者と次々打者（9番の次は1番にもどる）
const onDeck = (g, t) => '<dl class="deck">' + ['次打者', '次々打者'].map((lab, k) => { const i = (g.bat[t] + k + 1) % 9; return '<div><dt>' + lab + '</dt><dd>' + (i + 1) + '番 ' + esc(E.batter(t, i).name) + '</dd></div>'; }).join('') + '</dl>';
function vInput() {
  if (!A.live || !E.G) return newGameForm();
  const g = E.G, t = E.batTeam(), bn = E.batter(t, g.bat[t]), ft = 1 - t, n = E.pc(ft), LIMIT = A.team.pitch_limit, pct = Math.min(100, n / LIMIT * 100), on = g.bases.some((x) => x != null);
  const l = t === 1 && bn.pid ? E.line(bn.pid) : null;
  let h = scoreboard() + '<div class="duel"><div><div class="eye">Batter</div><b><button data-slotsheet="' + t + ',' + g.bat[t] + '">' + (g.bat[t] + 1) + '番 ' + (posTxt(g, t, g.bat[t]) !== '—' ? posTxt(g, t, g.bat[t]) + ' ' : '') + esc(bn.name) + '</button></b><small>' + (l ? (l.pa ? '今日 ' + l.ab + '打数' + l.h + '安打' : '今日 初打席') : '') + '</small><div class="flow">' + g.seq.map(mk).join('').replace(/<svg/g, '<svg width="13" height="13"') + '</div>' + onDeck(g, t) + '</div>' +
    '<div><div class="eye">Pitcher</div><b><button ' + (pIdx(g, ft) >= 0 ? 'data-slotsheet="' + ft + ',' + pIdx(g, ft) + '"' : 'data-subsheet="' + ft + '"') + '>' + esc(E.pitcherName(ft)) + '</button></b><small><span class="num">' + n + '</span>球／目安<span class="num">' + LIMIT + '</span>球</small><div class="bar ' + (pct >= 100 ? 'x' : pct >= 80 ? 'w' : '') + '"><i style="width:' + pct + '%"></i></div></div></div>';
  const pl = E.pendList(ft);
  if (pl.length && !pending) h += '<div class="alert pdg"><b>守備を決めてください</b>代打・代走で出た選手がいます。名前を押して、守備位置を選ぶか、別の選手と交代してください。<div class="chips">' + pl.map((i) => '<button data-slotsheet="' + ft + ',' + i + '">' + (i + 1) + '番 ' + esc(E.batter(ft, i).name) + '（' + E.ROLE[E.pendRole(g, ft, i)] + '）</button>').join('') + '</div></div>';
  if (!pending) h += tbBox();
  if (pending) h += compose();
  else {
    const dis = on ? '' : 'disabled';
    h += '<div class="q">投球<small>四球と三振は自動で判定</small></div><div class="g4"><button class="k b" data-pitch="B">ボール</button><button class="k s" data-pitch="C">見逃し<small>ストライク</small></button><button class="k s" data-pitch="S">空振り<small>ストライク</small></button><button class="k" data-pitch="F">ファウル</button></div>' +
      '<div class="q">打った<small>次の画面で種類と方向を選びます</small></div><div class="g4"><button class="k hit" data-play="1B">ヒット</button><button class="k hit" data-play="2B">二塁打</button><button class="k hit" data-play="3B">三塁打</button><button class="k hit" data-play="HR">ホームラン</button>' +
      '<button class="k" data-play="OUT">アウト<small>ゴロ・フライ・ライナー</small></button><button class="k" data-play="DP">ダブルプレー<small>6-4-3 など</small></button><button class="k" data-play="E">エラー<small>で出塁</small></button><button class="k" data-play="FC">野選<small>オールセーフも</small></button>' +
      '<button class="k" data-play="SAC">送りバント</button><button class="k" data-play="SQZ">スクイズ</button><button class="k" data-play="SF">犠牲フライ</button><button class="k" data-play="OTHO">自由記入<small>アウトにする</small></button><button class="k" data-play="OTHR">自由記入<small>出塁にする</small></button></div>' +
      '<div class="q">打たずに決着</div><div class="g4"><button class="k" data-now="HBP">デッドボール</button><button class="k" data-now="IBB">敬遠</button><button class="k" data-now="KWP">振り逃げ</button><button class="k" data-now="CI">打撃妨害</button></div>' +
      '<div class="q">ランナー<small>' + (on ? 'けん制死・盗塁死は上の塁（ひし形）を押す' : 'ランナーが出ると使えます') + '</small></div><div class="g4"><button class="k" data-steal ' + dis + '>盗塁</button><button class="k" data-all="WP" ' + dis + '>暴投<small>ワイルドピッチ</small></button><button class="k" data-all="PB" ' + dis + '>パスボール</button><button class="k" data-all="BK" ' + dis + '>ボーク</button></div>' +
      '<div class="tools"><button data-undo ' + (E.H.length ? '' : 'disabled') + '>1つ戻す</button><button data-subsheet>選手交代</button><button data-endgame>試合を終了する</button></div>' +
      '<p class="hint">ヒットのときランナーは自動で進みます。実際と違うときは、上の塁を押して進める・戻す・アウトにできます。代打・代走・守備の交代は「選手交代」か、上のバッター名・ピッチャー名を押して行えます。</p><button class="lnk" data-delgame="' + A.live.id + '">この試合の記録を取りやめて削除する</button>';
  }
  h += '<h2>記録の流れ<small>直近8件</small></h2><ul class="log">' + g.log.slice(0, 8).map((x) => '<li><span>' + x[0] + '</span>' + esc(x[1]) + '</li>').join('') + '</ul>';
  return h;
}

/* ---------- 試合状況（閲覧者用。スコア入力の上半分と同じ表示で、操作はできない） ---------- */
// 塁を押しても何も起きないので、読み上げでもボタンとして扱わせない
const flatDia = (h) => h.replace(/<button (class="b\d[^"]*") data-base="\d" (aria-label="[^"]*")><\/button>/g, '<span role="img" $1 $2></span>');
// 「6-4-3」のような守備番号は、スコアを読まない人にも分かるように「ショート→セカンド→ファースト」に直す
const plainSeq = (s) => String(s).replace(/（((?:[1-9]|左中|右中)(?:-(?:[1-9]|左中|右中))+)）/g, (_, q) => '（' + q.split('-').map((n) => POSL[n === '左中' ? 78 : n === '右中' ? 89 : n]).join('→') + '）');
const flowList = (g) => '<h2>試合の流れ<small>新しい順</small></h2>' + (g.log && g.log.length ? '<ul class="log">' + g.log.map((x) => '<li><span>' + esc(x[0]) + '</span>' + esc(plainSeq(x[1])) + '</li>').join('') + '</ul>' : '<p class="hint">まだ記録がありません。</p>');
function vWatch() {
  if (!seeLive()) return locked('試合状況');
  if (A.live) {
    if (!E.G) return '<div class="empty">読み込み中…</div>';
    const g = E.G, t = E.batTeam(), i = g.bat[t], bn = E.batter(t, i), ft = 1 - t, n = E.pc(ft), LIMIT = A.team.pitch_limit, pct = Math.min(100, n / LIMIT * 100), ps = posTxt(g, t, i);
    const l = t === 1 && bn.pid && can(bn.pid) ? E.line(bn.pid) : null;
    return '<h2>試合状況<small>記録中・自動で新しくなります</small></h2>' + metaNote(A.live) + flatDia(scoreboard()) +
      '<div class="duel"><div><div class="eye">Batter</div><b>' + (i + 1) + '番 ' + (ps !== '—' ? ps + ' ' : '') + esc(bn.name) + '</b><small>' + (l ? (l.pa ? '今日 ' + l.ab + '打数' + l.h + '安打' : '今日 初打席') : '') + '</small><div class="flow">' + g.seq.map(mk).join('').replace(/<svg/g, '<svg width="13" height="13"') + '</div></div>' +
      '<div><div class="eye">Pitcher</div><b>' + esc(E.pitcherName(ft)) + '</b><small><span class="num">' + n + '</span>球／目安<span class="num">' + LIMIT + '</span>球</small><div class="bar ' + (pct >= 100 ? 'x' : pct >= 80 ? 'w' : '') + '"><i style="width:' + pct + '%"></i></div></div></div>' + flowList(g);
  }
  const last = finals()[0];
  if (!last) return '<h2>試合状況</h2><div class="empty">まだ試合の記録がありません。試合が始まると、ここに得点やランナーが出ます。</div>';
  const st = A.states[last.id]; if (st == null) needState(last.id);
  const g = st ? st.state : null;
  return '<h2>試合状況</h2><p class="hint">いま記録中の試合はありません。試合が始まると、ここに得点やランナーが出ます。</p><h2>前回の試合<small>' + fmtDate(last.played_on) + '　対 ' + esc(last.opponent || '相手チーム') + '</small></h2>' + metaNote(last) +
    (g ? scoreboard(g, [last.opponent || '相手チーム', A.team.name], true) + flowList(g) : '<div class="empty">' + (st === false ? 'この試合のくわしい記録は保存されていません。' : '読み込み中…') + '</div>');
}

/* ---------- スコアブック ---------- */
const ROM = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'];
const mainLab = (x) => (E.BUNT[x.code] && x.bs ? (x.code === 'SQZ' ? 'スク' : '犠') + (x.bs === 'E' ? '失' : '野') : x.code === 'OUT' ? (x.bt ? BT[x.bt][0] : 'ア') : (x.code === 'OTHR' || x.code === 'OTHO') ? (x.note ? x.note.slice(0, 3) : '他') : CODE[x.code][0]);
const subLab = (x) => (x.seq.length ? (x.code !== 'OUT' && x.bt && !E.BUNT[x.code] && x.code !== 'SF' ? BT[x.bt][0] : '') + E.seqText(x.seq) : x.code === 'K' ? (x.kk === 'C' ? '見逃し' : '空振り') : '');
function cell(x, chg, end, er) {
  const red = '#cc3a2b', ink = '#17191a', hit = HITN[x.code], P = [[47, 66], [71, 42], [47, 18], [23, 42], [47, 66]];
  let s = '<path d="M47 66 71 42 47 18 23 42Z" fill="' + (x.scored ? '#cc3a2b1f' : 'none') + '" stroke="#dad6c9" stroke-width="1"/>';
  for (let i = 0; i < x.reached; i++) s += '<path d="M' + P[i][0] + ' ' + P[i][1] + ' L' + P[i + 1][0] + ' ' + P[i + 1][1] + '" stroke="' + (x.scored ? red : ink) + '" stroke-width="2" stroke-linecap="round"/>';
  const m = mainLab(x), sub = subLab(x);
  s += '<text x="47" y="' + (sub ? 43 : 47) + '" text-anchor="middle" font-family="Zen Kaku Gothic New,sans-serif" font-weight="900" font-size="' + (m.length > 2 ? 10 : m.length > 1 ? 11 : 14) + '" fill="' + (hit ? red : ink) + '">' + esc(m) + '</text>';
  if (sub) s += '<text x="47" y="53" text-anchor="middle" font-family="Archivo,Zen Kaku Gothic New,sans-serif" font-weight="600" font-size="8.5" fill="' + ink + '">' + sub + '</text>';
  x.pit.slice(0, 9).forEach((k, j) => { s += mark(k, 8, 8 + j * 7.6, 2.7); });
  if (x.pit.length > 9) s += '<text x="14" y="74" font-size="6" fill="#74797a">+' + (x.pit.length - 9) + '</text>';
  const AP = { 2: [64, 26], 3: [30, 26], 4: [28, 62] };
  x.adv.forEach((a) => { if (WHY[a.why][0] && AP[a.to]) s += '<text x="' + AP[a.to][0] + '" y="' + AP[a.to][1] + '" text-anchor="middle" font-size="7.5" font-weight="700" fill="#74797a">' + WHY[a.why][0] + '</text>'; });
  const on = x.outNo || (x.rout && x.rout.no);
  if (on) s += '<text x="72" y="13" text-anchor="end" font-size="11" font-weight="700" fill="' + red + '">' + ROM[Math.min(3, on)] + '</text>';
  if (x.rout) s += '<text x="72" y="22" text-anchor="end" font-size="7" font-weight="700" fill="' + red + '">' + WHY[x.rout.why][0] + '</text>';
  if (chg) s += '<text x="4" y="74" font-size="7.5" font-weight="700" fill="#1d4636">交代</text>';
  if (x.rbi) s += '<text x="' + (end ? 60 : 74) + '" y="73" text-anchor="end" font-size="8" font-weight="700" fill="' + red + '">打点' + x.rbi + '</text>';
  if (x.scored && er != null) s += '<circle cx="47" cy="27.5" r="3" fill="' + (er ? red : 'none') + '" stroke="' + red + '" stroke-width="1.2"/>'; // 得点の●＝自責点、○＝自責点ではない
  if (end) s += '<path d="M63 75 L70 63 M68 75 L75 63" stroke="' + ink + '" stroke-width="1.6" stroke-linecap="round"/>'; // その回の最後の打者
  return '<svg viewBox="0 0 78 78">' + s + '</svg>';
}
// いま表示する試合：{meta, g(状態), lu(打順), live}
// 投球の率（ストライク率・ボール率・空振り率）。どれも「÷ 球数」
const pctOf = (v) => (v == null ? '－' : v + '%');
const RATE_NOTE = 'ストライク率・ボール率・空振り率は、どれも球数に対する割合です。';
function rateLine(c) { const r = E.pitchRates(c); return '<div class="rates"><span><small>ストライク率</small><b>' + pctOf(r.strike) + '</b></span><span><small>ボール率</small><b>' + pctOf(r.ball) + '</b></span><span><small>空振り率</small><b>' + pctOf(r.swing) + '</b></span></div>'; }
// 投球の集計（選んだチームの投手・回ごと）
function pitchSection(g, team, names, live) {
  const tb = E.pitchTable(g, team); if (!tb.length) return '';
  const n = Math.max(1, ...tb.map((pt) => Math.max(...Object.keys(pt.inns).map(Number)))), LIMIT = A.team.pitch_limit;
  let h = '<h2>投球の集計<small>' + esc(names[team]) + 'の投手・回ごと</small></h2>';
  tb.forEach((pt) => {
    let cum = 0; const cols = []; for (let i = 1; i <= n; i++) cols.push(pt.inns[i] || null);
    const rowOf = (label, f, cls) => '<tr><td>' + label + '</td>' + cols.map((c) => '<td' + (cls && c ? cls(c) : '') + '>' + (c ? f(c) : '') + '</td>').join('') + '<td class="tt">' + f(pt.tot) + '</td></tr>';
    const cums = cols.map((c) => { if (!c) return null; cum += c.p; return cum; });
    h += '<div class="pth"><b>' + esc(pt.name) + '</b><span>' + pt.tot.p + '球（ストライク' + pt.tot.s + '・ボール' + pt.tot.b + '・空振り' + pt.tot.sw + '）</span></div><div class="rates"><span><small>投球回</small><b>' + E.ipText(pt.tot.o) + '</b></span><span><small>失点 / 自責点</small><b>' + pt.tot.r + ' / ' + pt.tot.er + '</b></span><span><small>防御率（' + eraN() + '回）</small><b>' + eraOf(pt.tot) + '</b></span></div>' + rateLine(pt.tot) + '<div class="tw"><table class="st pt"><tr><th>回</th>' + cols.map((_, i) => '<th>' + (i + 1) + '</th>').join('') + '<th>計</th></tr>' +
      rowOf('球数', (c) => c.p) +
      '<tr><td>累計</td>' + cums.map((v) => '<td' + (team === 1 && v != null && v >= LIMIT ? ' style="color:var(--red);font-weight:800"' : '') + '>' + (v == null ? '' : v) + '</td>').join('') + '<td class="tt"></td></tr>' +
      rowOf('ストライク', (c) => c.s) + rowOf('ボール', (c) => c.b) + rowOf('空振り', (c) => c.sw) + rowOf('ストライク率', (c) => pctOf(E.pitchRates(c).strike)) + rowOf('ボール率', (c) => pctOf(E.pitchRates(c).ball)) + rowOf('空振り率', (c) => pctOf(E.pitchRates(c).swing)) + rowOf('打者', (c) => c.bf) + rowOf('被安打', (c) => c.h) + rowOf('奪三振', (c) => c.k) + rowOf('与四死球', (c) => c.bb) + rowOf('失点', (c) => c.r) + rowOf('自責点', (c) => c.er) + rowOf('投球回', (c) => E.ipText(c.o)) + '</table></div>';
  });
  return h + '<p class="hint">ストライク率・空振り率などの投手の分析は ' + PAY() + '（球数はずっと無料です）</p><p class="hint">ファウルと打った球はストライクに数えています。' + RATE_NOTE + '失点は、その投手が出した走者が生還した数です。' + ERA_NOTE() + (team === 1 ? '累計が目安の' + LIMIT + '球以上になると赤で表示します。' : '') + '</p>';
}
// 失点の内訳：1点ごとに、自責点かどうかと理由を出す（編集者はここから直せる）
function runSection(g, team) {
  const rs = E.runInfo(g).filter((v) => v.t === 1 - team).sort((a, b) => a.k - b.k); if (!rs.length) return '';
  const n = rs.filter((v) => v.chk).length, ed = isEd();
  return '<h2>失点の内訳<small>' + rs.length + '点のうち自責点' + rs.filter((v) => v.er).length + (ed ? '・押すと直せます' : '') + '</small></h2>' + (n && ed ? '<div class="alert">エラーなどがからんだ点が' + n + '点あります。「確認」の点は、自責点かどうかを見てください。</div>' : '') +
    '<div class="glist">' + rs.map((v) => { const x = g.pa[v.k]; return '<button class="grow" ' + (ed ? 'data-ersheet="' + v.k + '"' : 'data-cell="' + v.k + '"') + '><span class="d">' + x.inn + '回</span><span class="info"><b>' + esc(E.runnerName(x)) + '</b><small>投手 ' + esc(v.pn || '—') + (v.set ? '・手で決めた値' : v.why ? '・' + esc(v.why) : '') + '</small></span>' + (v.chk && ed ? '<span class="ck">確認</span>' : '') + '<span class="rs ' + (v.er ? 'w' : '') + '" style="width:auto;white-space:nowrap">' + (v.er ? '自責' : '自責でない') + '</span></button>'; }).join('') + '</div>';
}
function erSheet(k) {
  const c = bookCtx(); if (!c || !c.g) return; const v = E.runInfo(c.g).find((q) => q.k === k), x = c.g.pa[k]; if (!v) return;
  openSheet('<h3>' + x.inn + '回の失点　' + esc(E.runnerName(x)) + X + '</h3><div class="note">' + esc(E.desc(x)) + '</div><p class="hint">投手：' + esc(v.pn || '—') + '<br>自動の計算：' + (v.auto ? '自責点' : '自責点ではない') + (v.why ? '（' + esc(v.why) + '）' : '') + '</p><div class="sl">この点は</div><div class="chips">' +
    [['', '自動の計算どおり'], ['1', '自責点にする'], ['0', '自責点にしない']].map((o) => '<button data-erset="' + k + ',' + o[0] + '" aria-pressed="' + ((v.set ? String(v.er) : '') === o[0]) + '">' + o[1] + '</button>').join('') + '</div><p class="hint">エラーやパスボールがなくても入っていた点なら「自責点にする」、なければ入らなかった点なら「自責点にしない」です。</p><div class="tools"><button data-cell="' + k + '">このマスの記録を見る</button></div>', 'er' + k);
}
const oppName = (g, i) => (g.opl && g.opl[i] && g.opl[i].n ? g.opl[i].n : '相手' + (i + 1) + '番');
function bookCtx() {
  if (bookGame) { const meta = A.games.find((x) => x.id === bookGame); if (meta && meta.status === 'final') { const st = A.states[bookGame]; return { meta, g: st ? st.state : null, lu: st ? st.lineup : null, live: false }; } bookGame = null; }
  if (A.live) return { meta: A.live, g: E.G, lu: (A.states[A.live.id] || {}).lineup || E.LINEUP, live: true };
  return null;
}
function needState(id) { if (A.states[id] || A.states[id] === null) return; A.states[id] = null; db.loadState(id).then((st) => { A.states[id] = st || false; if (!sheetOpen()) render(); else sheetLoaded(id); }).catch(() => { delete A.states[id]; }); }
// 選手カード・試合の画面を開いたまま記録を読み込んだとき、守備の成績を出し直す
function sheetLoaded(id) {
  if (sheetKey === 'game' + id) gameSheet(id);
  else if (curCard && sheetKey === 'card' + curCard + cardYear && !A.games.some((g) => A.states[g.id] === null)) playerSheet(curCard);
}
function vBook() {
  if (!seeLive()) return locked('試合の速報とスコアブック');
  const c = bookCtx();
  const sel = (label) => '<button class="gsel" data-pickgame><span><small>表示中の試合</small><b>' + label + '</b></span><i>試合を選ぶ</i></button>';
  if (!c) return sel('試合を選んでください') + '<div class="empty">' + (finals().length ? '上の「試合を選ぶ」から、見返したい試合を選んでください。' : 'まだ試合の記録がありません。' + (isEd() ? '「スコア入力」から始められます。' : '')) + '</div>';
  const label = (c.live ? '記録中' : fmtDate(c.meta.played_on)) + '　対 ' + esc(c.meta.opponent || '相手チーム');
  if (!c.g) { if (!c.live) needState(c.meta.id); return sel(label) + '<div class="empty">' + (A.states[c.meta.id] === false ? 'この試合のスコアブックは保存されていません。' : '読み込み中…') + '</div>'; }
  const g = c.g, lu = c.lu && c.lu.length >= 9 ? c.lu : E.LINEUP, names = [c.meta.opponent || '相手チーム', A.team.name], t = bookTeam, rows = [];
  // 列は回ごと。打者一巡で同じ回に2度打った選手がいれば、その回だけ列を増やす
  const bt = E.batTeam(g), nInn = Math.max(3, c.live ? g.inn : Math.max(g.score[0].length, g.score[1].length), ...g.pa.map((x) => x.inn)), wid = [], prevName = {};
  for (let k = 1; k <= nInn; k++) wid[k] = 1;
  for (let i = 0; i < 9; i++) { rows[i] = {}; g.pa.forEach((x, k) => { if (x.t !== t || x.i !== i) return; (rows[i][x.inn] || (rows[i][x.inn] = [])).push(k); }); for (let k = 1; k <= nInn; k++) wid[k] = Math.max(wid[k], (rows[i][k] || []).length + (c.live && bt === t && g.inn === k && g.bat[t] === i ? 1 : 0)); }
  const endIx = {}; g.pa.forEach((x, k) => { if (x.t === t && !(g.inn === x.inn && bt === t && c.live)) endIx[x.inn] = k; }); const ends = {}; Object.keys(endIx).forEach((k) => { ends[endIx[k]] = 1; });
  const firstPa = (i) => { for (let k = 1; k <= nInn; k++) if (rows[i][k]) return g.pa[rows[i][k][0]]; return null; };
  const fix = isEd(), erOf = {}; E.runInfo(g).forEach((v) => { erOf[v.k] = v.er; });
  let h = sel(label) + metaNote(c.meta) + scoreboard(g, names, !c.live) + '<h2>スコアブック<small>マスを押すと一球ごとの流れ' + (fix ? '（記録の訂正もここから）' : '') + '、名前を押すと代打・代走などの出場の流れが見られます</small></h2><div class="seg">' + [1, 0].map((k) => '<button data-team="' + k + '" aria-pressed="' + (t === k) + '">' + esc(names[k]) + '</button>').join('') + '</div><div class="scroll"><table class="bk"><tr><th>打順</th>';
  for (let k = 1; k <= nInn; k++) h += '<th colspan="' + wid[k] + '"' + (c.live && g.inn === k ? ' class="cur"' : '') + '>' + k + '回</th>'; h += '</tr>';
  for (let i = 0; i < 9; i++) {
    const subs = (g.subs || []).filter((e) => e.kind === 'sub' && (e.t == null ? 1 : e.t) === t && e.i === i);
    const start = subs.length && subs[0].out ? subs[0].out : (t === 1 ? ((E.byId(lu[i].pid) || {}).name || (firstPa(i) ? firstPa(i).name : (i + 1) + '番（未設定）')) : (firstPa(i) ? firstPa(i).name : oppName(g, i)));
    const oi = (t === 0 && g.opl && g.opl[i]) || {}, no = oi.pos || oi.no ? '<small>' + (oi.pos ? POS[oi.pos] : '') + (oi.no ? ' #' + esc(oi.no) : '') + '</small>' : '';
    h += '<tr><td class="nm"><button class="nb" data-slotsheet="' + t + ',' + i + '"><i>' + (i + 1) + '</i>' + esc(subs.length ? start : (t === 1 ? start : oppName(g, i))) + (t === 1 ? '<small>' + POS[lu[i].pos] + '</small>' : no) + subs.map((e) => '<div class="sb2">↳ ' + esc(e.name) + '<small>' + roleL(e) + '・' + innOf(e) + 'から</small></div>').join('') + '</button></td>';
    for (let k = 1; k <= nInn; k++) {
      const list = rows[i][k] || [];
      for (let j = 0; j < wid[k]; j++) {
        const ix = list[j], x = ix != null ? g.pa[ix] : null, ch = x && prevName[i] != null && prevName[i] !== x.name; if (x) prevName[i] = x.name;
        h += '<td class="c' + (c.live && !x && bt === t && g.inn === k && g.bat[t] === i && j === list.length ? ' nx' : '') + (j === wid[k] - 1 ? ' ie' : '') + '">' + (x ? '<button data-cell="' + ix + '" aria-label="' + k + '回 ' + esc(E.desc(x)) + '">' + cell(x, ch, ends[ix], erOf[ix]) + '</button>' : '') + '</td>';
      }
    }
    h += '</tr>';
  }
  h += '</table></div>';
  if (t === 1 && lu[9]) h += '<div class="tools"><button data-slotsheet="1,9">投手（打順に入らない）　' + esc(E.slotHistory(g, 1, 9, slotStart(g, 1, 9, lu)).filter((e) => !e.move).map((e) => e.name).join(' → ')) + '</button></div>';
  if (g.tb) h += '<p class="hint">' + g.tb.inn + '回からタイブレーク（' + E.tbText(g.tb) + '）。「TB」のマスは、置かれた走者です。打席には数えません。</p>';
  const sl = (g.subs || []); if (sl.length) h += '<h2>選手交代・守備変更<small>' + sl.length + '件</small></h2><ul class="log">' + sl.map((e) => '<li><span>' + e.inn + '回' + (e.half ? '裏' : '表') + '</span>' + esc(E.subText(e)) + '</li>').join('') + '</ul>';
  h += pitchSection(g, t, names, c.live) + runSection(g, t);
  const delBtn = isEd() ? '<button class="btn ghost" data-editgame="' + c.meta.id + '">試合の情報を直す（相手・日付・大会名・会場）</button><button class="btn ghost del" data-delgame="' + c.meta.id + '">この試合を削除する</button>' : '';
  return h + (isEd() && !c.live ? '<button class="btn" data-x="summary" data-xv="' + c.meta.id + '">試合まとめの画像を作る（LINEで送れます）</button>' : '') + '<div class="legend"><span>' + mk('B') + 'ボール</span><span>' + mk('C') + '見逃し</span><span>' + mk('S') + '空振り</span><span>' + mk('F') + 'ファウル</span><span>' + mk('X') + '打った</span><span>ゴ6-3＝ショートゴロ</span><span>直7＝レフトへのライナー</span><span>盗・暴・逸・ボ＝進塁の理由</span><span>Ⅰ Ⅱ Ⅲ＝アウトの順</span><span>右下の ⁄⁄ ＝その回の最後の打者</span><span>赤＝ヒットと得点</span><span>ひし形の中の●＝自責点</span><span>○＝自責点ではない得点</span></div>' + delBtn;
}
function cellSheet(k) {
  const c = bookCtx(); if (!c || !c.g) return; const x = c.g.pa[k]; let b = 0, s = 0, ex = '';
  if (x.seq.length) {
    const a = XY[x.seq[0]]; ex += '<path d="M50 90 L' + a[0] + ' ' + a[1] + '" stroke="#fffefb" stroke-width="1.2"/>';
    for (let i = 1; i < x.seq.length; i++) { const p = XY[x.seq[i - 1]], q = XY[x.seq[i]]; ex += '<path d="M' + p[0] + ' ' + p[1] + ' L' + q[0] + ' ' + q[1] + '" stroke="#fffefb" stroke-width=".9" stroke-dasharray="2 1.6"/>'; }
    x.seq.forEach((q, i) => { ex += '<circle cx="' + XY[q][0] + '" cy="' + XY[q][1] + '" r="4.6" fill="' + (i ? '#17191a' : '#cc3a2b') + '"/><text x="' + XY[q][0] + '" y="' + (XY[q][1] + 2.2) + '" text-anchor="middle" font-size="' + (q > 9 ? 3.6 : 6) + '" font-weight="700" fill="#fff">' + (q > 9 ? POS[q] : q) + '</text>'; });
  }
  let h = '<h3>' + (x.i + 1) + '番 ' + esc(x.name) + '　' + x.inn + '回' + X + '</h3><div class="note">' + esc(E.desc(x)) + (x.rbi ? '　打点' + x.rbi : '') + '</div><div class="sl">一球ごとの流れ（' + x.pit.length + '球）</div><ol class="pf">' +
    (x.pit.length ? x.pit.map((p, i) => { if (p === 'B') b++; else if (p === 'C' || p === 'S') s++; else if (p === 'F' && s < 2) s++; return '<li><i>' + (i + 1) + '</i>' + mk(p) + PIT[p] + '<span>' + (p === 'X' || p === 'D' || b > 3 || s > 2 ? '' : b + '-' + s) + '</span></li>'; }).join('') : '<li>投球なし</li>') + '</ol>';
  h += '<div class="sl">打球方向と守備の流れ</div>' + (x.seq.length ? '<div class="pick" style="max-width:240px">' + fieldSvg(ex) + '</div><p class="hint">赤い丸が最初に処理した守備位置、点線が送球です。</p>' : '<p class="hint">記録なし</p>');
  const ev = x.adv.map((a) => WHY[a.why][1] + (a.f ? '（' + POSL[a.f] + '）' : '') + 'で' + (a.to === 4 ? 'ホームイン' : a.to + '塁へ')); if (x.rout) ev.push((WHY[x.rout.why] || CODE[x.rout.why])[1] + 'でアウト' + (x.rout.seq && x.rout.seq.length ? '（' + x.rout.seq.join('-') + '）' : '')); if (x.scored && !ev.length) ev.push('ホームイン');
  if (ev.length || x.reached) h += '<div class="sl">塁に出たあと</div><div class="note">' + (ev.length ? ev.join(' → ') : (x.reached + '塁まで')) + '</div>';
  if (isEd()) h += '<button class="btn" data-fixpa="' + k + '">この打席の記録を直す</button>';
  openSheet(h);
}
// ---- 試合後の訂正：打席の記録を直す ----
const FIXC = ['1B', '2B', '3B', 'HR', 'E', 'FC', 'BB', 'IBB', 'HBP', 'KWP', 'CI', 'K:S', 'K:C', 'OUT', 'SAC', 'SQZ', 'SF', 'DP', 'OTHR', 'OTHO'];
const fixLabel = (v) => (v === 'K:S' ? '三振（空振り）' : v === 'K:C' ? '三振（見逃し）' : CODE[v][1]);
const REACH = ['塁に出ていない・アウト', '1塁まで', '2塁まで', '3塁まで', 'ホームイン（得点）'];
function fixPaSheet(k) {
  const c = bookCtx(); if (!c || !c.g || !c.g.pa[k]) return; const x = c.g.pa[k], onB = c.live && E.onBase(k, c.g), nowHalf = c.live && x.inn === c.g.inn && x.t === E.batTeam(c.g);
  if (!form || form.kind !== 'fixpa' || form.k !== k) form = { kind: 'fixpa', k, code: x.code === 'K' ? 'K:' + (x.kk === 'C' ? 'C' : 'S') : x.code, bt: x.bt || '', seq: E.seqText(x.seq).replace(/左中/g, '78').replace(/右中/g, '89'), rbi: String(x.rbi || 0), reached: String(x.scored ? 4 : x.reached || 0), outNo: String(x.outNo || 0), pid: x.pid || '', note: x.note || '', bs: x.bs || '', ef: String(x.ef || ''), rs: x.rout && x.rout.seq ? x.rout.seq.join('-') : '', af: x.adv.map((a) => String(a.f || '')) };
  const f = form, opt = (list, cur, lab) => list.map((v) => '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(lab(v)) + '</option>').join('');
  let h = '<h3>' + (x.i + 1) + '番 ' + esc(x.name) + '　' + x.inn + '回の記録を直す' + X + '</h3><div class="note">いまの記録：' + esc(E.desc(x)) + (x.rbi ? '　打点' + x.rbi : '') + '</div>';
  if (x.t === 1 && E.PLAYERS.length) h += '<label class="fld2">打った選手<select data-f="pid">' + (x.pid && !E.byId(x.pid) ? '<option value="' + esc(x.pid) + '" selected>' + esc(x.name) + '</option>' : '') + (x.pid ? '' : '<option value="" selected>' + esc(x.name) + '</option>') + opt(E.PLAYERS.map((p) => p.id), f.pid, (id) => { const p = E.byId(id); return p.no + '　' + p.name; }) + '</select></label>';
  h += '<div class="row2"><label class="fld2">結果<select data-f="code">' + opt(x.code === 'TB' ? ['TB'] : FIXC, f.code, fixLabel) + '</select></label><label class="fld2">打球<select data-f="bt">' + opt(['', 'G', 'F', 'L', 'B'], f.bt, (v) => (v ? BT[v][1] : 'なし')) + '</select></label></div>' +
    (E.BUNT[f.code] ? '<label class="fld2">バッター<select data-f="bs">' + opt(['', 'FC', 'E'], f.bs || '', (v) => (v ? 'セーフ（' + E.BS[v] + '）' : 'アウト')) + '</select></label>' : '') +
    '<div class="row2"><label class="fld2">守備の流れ<input data-f="seq" inputmode="numeric" maxlength="20" value="' + esc(f.seq) + '" placeholder="例：6-3"></label><label class="fld2">打点<select data-f="rbi">' + opt([0, 1, 2, 3, 4], f.rbi, String) + '</select></label></div>' +
    '<div class="row2"><label class="fld2">この走者が進んだところ<select data-f="reached"' + (onB ? ' disabled' : '') + '>' + opt([0, 1, 2, 3, 4], f.reached, (v) => REACH[v]) + '</select></label><label class="fld2">何アウト目か<select data-f="outNo">' + opt([0, 1, 2, 3], f.outNo, (v) => (v ? v + 'アウト目' : 'アウトではない')) + '</select></label></div>' +
    (x.t === 0 ? fixField(c.g, k, f, opt) : '') +
    '<label class="fld2">メモ<input data-f="note" maxlength="40" value="' + esc(f.note) + '" placeholder="なくてもOK"></label>' +
    '<p class="hint">直すと、この試合の得点・安打数・選手の成績が数え直されます。ほかの走者の動きは自動では変わらないので、必要なら前後の打席も直してください。' + (onB ? '<br>この走者はいま塁にいます。塁の位置は「スコア入力」の走者の操作で動かしてください。' : '') + (nowHalf ? '<br>いまの回のアウトカウントと塁の走者は、ここで直しても変わりません。合わないときは「スコア入力」の「1つ戻す」で入れ直してください。' : '') + (c.live ? '<br>訂正は「1つ戻す」で取り消せます。' : '') + '</p><button class="btn" data-savepa>訂正を保存する</button><button class="btn ghost" data-cell="' + k + '">やめる</button>';
  openSheet(h, 'fixpa' + k);
}
// だれの守備だったか（失策・走者のアウト）を、あとから付ける・直す欄
function fixField(g, k, f, opt) {
  const x = g.pa[k], who = (cur, name, none) => '<select data-f="' + name + '">' + opt(['', 1, 2, 3, 4, 5, 6, 7, 8, 9], cur, (v) => (v ? POSL[v] : none)) + '</select>';
  let h = f.code === 'E' || (E.BUNT[f.code] && f.bs === 'E') ? '<label class="fld2">エラーをした人' + who(f.ef, 'ef', '守備の流れの人（1人のとき）') + '</label>' : '';
  x.adv.forEach((a, i) => { if (a.why === 'ER') h += '<label class="fld2">' + (a.to === 4 ? 'ホーム' : a.to + '塁') + 'へ進んだときのエラーをした人' + who(f['af' + i] != null ? f['af' + i] : f.af[i], 'af' + i, 'わからない') + '</label>'; });
  if (F.soloOut(g, k)) h += '<label class="fld2">' + WHY[x.rout.why][1] + 'の守備の流れ<input data-f="rs" inputmode="numeric" maxlength="20" value="' + esc(f.rs) + '" placeholder="例：2-6"></label>';
  return h;
}
function fixFieldPatch(f, x) {
  const advF = {}; x.adv.forEach((a, i) => { if (a.why === 'ER') advF[i] = f['af' + i] != null ? f['af' + i] : f.af[i]; });
  return { ef: f.ef || '', advF, routSeq: x.rout ? parseSeq(f.rs) || [] : null };
}
// 守備の流れの入力（"6-3"・"6 4 3"・"643"）を守備位置の配列にする。78=左中間 89=右中間
function parseSeq(v) {
  v = String(v || '').replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).trim(); if (!v) return [];
  const parts = /[^0-9]/.test(v) ? v.split(/[^0-9]+/).filter(Boolean) : (v === '78' || v === '89' ? [v] : v.split(''));
  const out = parts.map(Number); return out.every((q) => POS[q] && q !== 10) ? out : null;
}
// 試合の情報（相手・日付・種類・大会名・会場）を直す
function editGameSheet(id) {
  const g = A.games.find((x) => x.id === id); if (!g) return;
  if (!form || form.kind !== 'editgame' || form.id !== id) form = { kind: 'editgame', id, opp: g.opponent || '', date: g.played_on, type: g.kind || '練習試合', tour: g.tournament || '', venue: g.venue || '' };
  const f = form, kinds = ['練習試合', '公式戦', '大会', '紅白戦']; if (kinds.indexOf(f.type) < 0) kinds.push(f.type);
  openSheet('<h3>試合の情報を直す' + X + '</h3><label class="fld2">相手チーム名<input data-f="opp" maxlength="40" value="' + esc(f.opp) + '" placeholder="例：北町スターズ"></label>' +
    '<div class="row2"><label class="fld2">試合日<input type="date" data-f="date" value="' + esc(f.date) + '"></label><label class="fld2">種類<select data-f="type">' + kinds.map((k) => '<option' + (f.type === k ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select></label></div>' +
    metaFields(f) + '<button class="btn" data-savemeta>保存する</button><button class="btn ghost" data-close>やめる</button>', 'editgame' + id);
}
function gRow(g, attr) {
  const live = g.status === 'live', sc = live && E.G ? liveScore() : [g.us, g.them], w = live ? '中' : sc[0] > sc[1] ? '勝' : sc[0] < sc[1] ? '負' : '分';
  return '<button class="grow" ' + attr + '><span class="d">' + (live ? '記録中' : fmtDate(g.played_on)) + '</span><span class="info"><b>' + esc(g.opponent || '相手チーム') + '</b><small>' + esc(gameSub(g)) + '</small></span><span class="sc">' + sc[0] + ' - ' + sc[1] + '</span><span class="rs ' + (w === '勝' ? 'w' : '') + '">' + w + '</span></button>';
}
function pickSheet() {
  let h = '<h3>試合を選ぶ' + X + '</h3>';
  if (A.live) h += '<div class="glist">' + gRow(A.live, 'data-bookgame="live"') + '</div>';
  years().forEach((y) => { const gs = finals().filter((g) => g.season === y); if (gs.length) h += '<div class="sl">' + y + '年度</div><div class="glist" style="border-top:0">' + gs.map((g) => gRow(g, 'data-bookgame="' + g.id + '"')).join('') + '</div>'; });
  if (!A.live && !finals().length) h += '<p class="hint">まだ試合の記録がありません。</p>';
  openSheet(h);
}

/* ---------- 成績 ---------- */
const STH = '<th>試合</th><th>打席</th><th>打数</th><th>安打</th><th>打率</th><th>出塁率</th><th>打点</th><th>得点</th><th>四死球</th><th>三振</th><th>盗塁機会</th><th>盗塁数</th><th>盗塁率</th>';
const BNOTE = '<p class="hint">打席は打数に、四死球・犠打・犠飛などを足した数。打率＝安打÷打数、出塁率＝（安打＋四死球）÷（打数＋四死球＋犠飛）。盗塁機会は盗塁を試みた数（成功＋盗塁死）、盗塁数は成功した数で、盗塁率＝盗塁数÷盗塁機会です。</p>';
const GTH = '<tr><th>選手</th><th>打席</th><th>打数</th><th>安打</th><th>打点</th><th>得点</th><th>四死球</th><th>三振</th><th>盗塁機会</th><th>盗塁数</th></tr>';
const gTd = (l, x) => '<td>' + [l.pa, l.ab, l.h, l.rbi, l.run, l.bb, l.k, batTxt(Object.assign({}, l, x)).sbTry, l.sb].join('</td><td>') + '</td>';
const stRow = (name, r, attr, b = batTxt(r)) => '<tr><td>' + (attr ? '<button ' + attr + '>' + name + '</button>' : name) + '</td><td>' + [r.g, r.pa, r.ab, r.h, E.avg(r), b.obp, r.rbi, r.run, r.bb, r.k, b.sbTry, r.sb, b.sbRate].join('</td><td>') + '</td></tr>';
function vLive() {
  const g = E.G, LIMIT = A.team.pitch_limit;
  let h = '<h2>投手の球数<small>目安 ' + (isEd() ? '<span class="stp"><button data-lim="-5" aria-label="5球減らす">−</button><b class="num">' + LIMIT + '</b><button data-lim="5" aria-label="5球増やす">＋</button></span>' : '<b class="num">' + LIMIT + '</b>') + ' 球</small></h2><div class="tw"><table class="st"><tr><th>投手</th><th>球数</th><th>目安まで</th><th>ストライク率</th><th>ボール率</th><th>空振り率</th></tr>';
  let ks = Object.keys(g.pcBy[1]); if (!ks.length) ks = [E.pitcherName(1)];
  const ptb = E.pitchTable(g, 1);
  ks.forEach((n) => { const v = g.pcBy[1][n] || 0, pt = ptb.find((x) => x.name === n), r = E.pitchRates(pt && pt.tot); h += '<tr><td>' + esc(n) + (n === E.pitcherName(1) ? '（登板中）' : '') + '</td><td>' + v + '</td><td style="color:' + (v >= LIMIT ? 'var(--red)' : 'inherit') + '">' + Math.max(0, LIMIT - v) + '</td><td>' + pctOf(r.strike) + '</td><td>' + pctOf(r.ball) + '</td><td>' + pctOf(r.swing) + '</td></tr>'; });
  h += '</table></div><h2>この試合の打撃成績<small>自動集計</small></h2><div class="tw"><table class="st stk">' + GTH;
  E.LINEUP.forEach((s, i) => { const p = E.byId(s.pid); if (!p || !can(p.id)) return; const l = E.line(p.id, g); h += '<tr><td><button data-player="' + p.id + '">' + ordN(i) + '　' + esc(p.name) + '</button></td>' + gTd(l, E.lineExtra(p.id, g)) + '</tr>'; });
  let ex = '', k = 0;
  g.pa.forEach((x) => { if (x.t !== 1 || !x.seq.length || !can(x.pid)) return; const q = XY[x.seq[0]]; k++; const cx = q[0] + ((k * 7) % 9 - 4), cy = q[1] + ((k * 5) % 7 - 3); ex += '<path d="M50 90 L' + cx + ' ' + cy + '" stroke="' + (HITN[x.code] ? '#ffb4a8' : '#fffefb') + '" stroke-width=".5" opacity=".7"/><circle cx="' + cx + '" cy="' + cy + '" r="2" fill="' + (HITN[x.code] ? '#cc3a2b' : '#fffefb') + '" stroke="#17191a" stroke-width=".4"/>'; });
  return h + '</table></div>' + gameField(g, (A.states[A.live.id] || {}).lineup || E.LINEUP, '<h2>この試合の守備成績<small>自動集計</small></h2>') + '<h2>打球方向<small>自チーム</small></h2><div class="pick" style="max-width:300px;margin:0">' + fieldSvg(ex) + '</div><div class="legend"><span><svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="#cc3a2b"/></svg>ヒット</span><span><svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4" fill="#fffefb" stroke="#17191a"/></svg>アウト・その他</span></div>';
}
function vStats() {
  const noStats = !isEd() && PERM().stats === 'none';
  if (noStats && !seeMeas()) return locked('成績');
  const ys = years(); if (ys.indexOf(YEAR) < 0) YEAR = ys[0];
  const hasLive = A.live && E.G && A.live.season === YEAR && seeLive();
  const subs = noStats ? [] : [['season', '個人成績'], ['games', '試合ごと']]; if (hasLive && !noStats) subs.push(['live', '記録中の試合']); if (seeMeas()) subs.push(['meas', '測定記録']); if (isEd() && !noStats) subs.push(['usage', '出場バランス']); if (isEd()) subs.push(['qa', 'ルール学習']);
  if (statSub === 'usage' && !isEd() || statSub === 'live' && !hasLive || statSub === 'qa' && !isEd() || statSub === 'meas' && !seeMeas()) statSub = 'season';
  if (noStats) statSub = 'meas';
  if (statSub === 'meas') return '<div class="bar2"><div class="seg">' + subs.map((x) => '<button data-sub="' + x[0] + '" aria-pressed="' + (statSub === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' + (noStats ? '<p class="hint">個人成績は、編集者の設定により閲覧アカウントには公開されていません。</p>' : '') + vMeas();
  if (statSub === 'qa') return '<div class="bar2"><div class="seg">' + subs.map((x) => '<button data-sub="' + x[0] + '" aria-pressed="' + (statSub === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' + vQa();
  let h = '<div class="bar2"><div class="seg">' + ys.map((y) => '<button data-year="' + y + '" aria-pressed="' + (YEAR === y) + '">' + y + '年度</button>').join('') + '</div><div class="seg">' + subs.map((x) => '<button data-sub="' + x[0] + '" aria-pressed="' + (statSub === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>';
  if (statSub === 'live') return h + vLive();
  if (statSub === 'usage') return h + X2.vUsage(YEAR);
  if (statSub === 'games') {
    const gs = finals().filter((g) => g.season === YEAR); let w = 0, l = 0; gs.forEach((g) => { if (g.us > g.them) w++; else if (g.us < g.them) l++; });
    h += '<h2>' + YEAR + '年度の試合<small>' + gs.length + '試合　' + w + '勝' + l + '敗' + (gs.length - w - l) + '分・押すとその試合の成績</small></h2><div class="glist">';
    if (hasLive) h += gRow(A.live, 'data-sub="live"');
    if (!gs.length && !hasLive) return h + '</div><div class="empty">この年度の試合はまだありません。</div>';
    return h + gs.map((g) => gRow(g, 'data-game="' + g.id + '"')).join('') + '</div>';
  }
  h += '<h2>' + YEAR + '年度の個人成績<small>' + (hasLive ? '記録中の試合を含む・' : '') + '名前を押すと試合ごとの内訳</small></h2><p class="hint" style="margin:0 0 8px">今年度の成績はずっと無料です。過去の年度の成績と年度の比較は ' + PAY() + '</p>';
  if (!isEd() && PERM().stats === 'self') { const me = E.byId(meId()); h += '<p class="hint" style="margin:0 0 8px">' + (me ? 'この閲覧アカウントは ' + esc(me.name) + ' さんの成績だけ見られます。' : 'このアカウントは選手とひも付いていません。編集者に、お子さんとのひも付けを依頼してください。') + '</p>'; }
  const ps = E.PLAYERS.filter((p) => can(p.id));
  if (!E.PLAYERS.length) return h + '<div class="empty">選手がまだ登録されていません。</div>';
  return h + '<h3 class="sub">打撃成績</h3><div class="tw"><table class="st stk"><tr><th>選手</th>' + STH + '</tr>' + ps.map((p) => stRow(esc(p.name), seasonBat(p.id, YEAR), 'data-player="' + p.id + '" data-py="' + YEAR + '"')).join('') + '</table></div>' + BNOTE + (seeLive() ? '' : '<p class="hint">「—」は、試合の記録が閲覧アカウントに公開されていないため、計算できないところです。</p>') + vPitchStats() + vFieldStats();
}
// ---- 守備成績 ----
const FTH = '<th>守備機会</th><th>刺殺</th><th>捕殺</th><th>失策</th><th>守備率</th>';
const fTd = (r) => '<td>' + F.chances(r) + '</td><td>' + r.po + '</td><td>' + r.a + '</td><td>' + r.e + '</td><td><b>' + F.fpct(r) + '</b></td>';
const F0 = { g: 0, po: 0, a: 0, e: 0, pos: {} };
const FNOTE = '<p class="hint">刺殺＝捕球やタッチでアウトにした数（三振は捕手）、捕殺＝送球などでアウトを助けた数。守備機会は刺殺・捕殺・失策の合計で、守備率は（刺殺＋捕殺）÷守備機会です。</p>';
const fMiss = (m) => (isEd() && (m.o || m.e) ? '<p class="hint">だれの守備か記録がないため、入っていないものがあります（' + [m.o ? 'アウト' + m.o + 'つ' : '', m.e ? 'エラー' + m.e + 'つ' : ''].filter(Boolean).join('・') + '）。スコアブックで打席を押し、「この打席の記録を直す」から守備の流れを足せます。</p>' : '');
// 料金の印は、チームの料金を決める編集者だけに出す（保護者は払わない）
const FPAY = () => (isEd() ? '<p class="hint" style="margin:0 0 8px">守備成績は ' + PAY() + '（2027年3月末までは無料です）</p>' : '');
const fRows = (rows) => E.PLAYERS.filter((p) => rows[p.id] && can(p.id));
// その年度の守備成績。試合の記録は、必要になったときに読み込む
function seasonField(y) {
  const list = []; let wait = 0;
  finals().forEach((g) => { if (g.season !== y) return; const st = A.states[g.id]; if (st === undefined || st === null) { wait++; needState(g.id); } else if (st && st.state) list.push({ g: st.state, lineup: st.lineup }); });
  if (A.live && E.G && A.live.season === y) list.push({ g: E.G, lineup: (A.states[A.live.id] || {}).lineup || E.LINEUP });
  return Object.assign(F.sumFielding(list, E.PLAYERS), { wait });
}
function vFieldStats() {
  if (!seeLive()) return '<h3 class="sub">守備成績</h3>' + locked('守備成績（試合の記録から出すため）');
  const s = seasonField(YEAR), ps = fRows(s.rows);
  let h = '<h3 class="sub">守備成績<small>守備の流れ（6-3 など）の記録から集計</small></h3>' + FPAY();
  if (s.wait) h += '<p class="hint">試合の記録を読み込み中…（残り' + s.wait + '試合）</p>';
  if (!ps.length) return h + (s.wait ? '' : '<p class="hint">この年度の守備の記録はまだありません。</p>');
  return h + '<div class="tw"><table class="st"><tr><th>選手</th><th>試合</th>' + FTH + '</tr>' + ps.map((p) => '<tr><td><button data-player="' + p.id + '" data-py="' + YEAR + '">' + esc(p.name) + '</button></td><td>' + s.rows[p.id].g + '</td>' + fTd(s.rows[p.id]) + '</tr>').join('') + '</table></div>' + FNOTE + fMiss(s.miss);
}
// 1試合分の守備成績の表
function gameField(g, lineup, head) {
  const s = F.sumFielding([{ g, lineup }], E.PLAYERS), ps = fRows(s.rows); if (!ps.length) return '';
  return head + '<div class="tw"><table class="st"><tr><th>選手</th>' + FTH + '</tr>' + ps.map((p) => '<tr><td>' + esc(p.name) + '</td>' + fTd(s.rows[p.id]) + '</tr>').join('') + '</table></div>' + fMiss(s.miss);
}
// 選手カードの守備成績：合計と、守備位置ごとの内訳
function cardField(id, y) {
  if (!seeLive()) return '';
  const s = seasonField(y), r = s.rows[id] || F0, qs = Object.keys(r.pos).map(Number).sort((a, b) => F.chances(r.pos[b]) - F.chances(r.pos[a]));
  let h = '<div class="sl">守備成績（' + y + '年度）' + (isEd() ? ' ' + PAY() : '') + '</div>'; if (s.wait) return h + '<p class="hint" style="margin:0">試合の記録を読み込み中…</p>';
  h += '<div class="kv" style="grid-template-columns:repeat(5,1fr)">' + [[F.chances(r), '守備機会'], [r.po, '刺殺'], [r.a, '捕殺'], [r.e, '失策'], [F.fpct(r), '守備率']].map((v) => '<div><b>' + v[0] + '</b><small>' + v[1] + '</small></div>').join('') + '</div>';
  if (qs.length > 1) h += '<div class="tw" style="margin-top:12px"><table class="st"><tr><th>守備位置</th>' + FTH + '</tr>' + qs.map((q) => '<tr><td>' + POSL[q] + '</td>' + fTd(r.pos[q]) + '</tr>').join('') + '</table></div>';
  return h + FNOTE;
}
// 年度の投手成績：その年度に終わった試合の一球ごとの記録から集計する（記録は必要になったときに読み込む）
function vPitchStats() {
  if (!seeLive()) return '<h3 class="sub">投手成績</h3>' + locked('投手成績（試合の記録から出すため）');
  if (!isEd() && PERM().stats !== 'all') return ''; // 「本人の分だけ」の閲覧アカウントには出さない
  const gs = finals().filter((g) => g.season === YEAR), hasLive = A.live && E.G && A.live.season === YEAR;
  let wait = 0; const by = {}, order = [];
  const addG = (st) => { E.pitchTable(st, 1).forEach((pt) => { if (!by[pt.name]) { by[pt.name] = { g: 0, p: 0, s: 0, b: 0, sw: 0, bf: 0, h: 0, k: 0, bb: 0, r: 0, o: 0, er: 0 }; order.push(pt.name); } const t = by[pt.name]; t.g++; Object.keys(pt.tot).forEach((k) => { t[k] += pt.tot[k]; }); }); };
  gs.forEach((g) => { const st = A.states[g.id]; if (st === undefined || st === null) { wait++; needState(g.id); } else if (st && st.state) addG(st.state); });
  if (hasLive) addG(E.G);
  let h = '<h3 class="sub">投手成績<small>自チームの投手・一球ごとの記録から集計</small></h3>';
  if (wait) h += '<p class="hint">試合の記録を読み込み中…（残り' + wait + '試合）</p>';
  if (!order.length) return h + (wait ? '' : '<p class="hint">この年度の登板記録はまだありません。</p>');
  if (isEd()) h += '<div class="sl">防御率の計算</div><div class="seg">' + [5, 6, 7, 9].map((n) => '<button data-era="' + n + '" aria-pressed="' + (eraN() === n) + '">' + n + '回</button>').join('') + '</div><p class="hint">チームの試合の回数に合わせて選びます。</p>';
  h += '<div class="tw"><table class="st"><tr><th>投手</th><th>登板</th><th>防御率</th><th>投球回</th><th>失点</th><th>自責点</th><th>球数</th><th>ストライク率</th><th>ボール率</th><th>空振り率</th><th>打者</th><th>被安打</th><th>奪三振</th><th>与四死球</th></tr>' +
    order.map((n) => { const t = by[n], r = E.pitchRates(t); return '<tr><td>' + esc(n) + '</td><td>' + t.g + '</td><td><b>' + eraOf(t) + '</b></td><td>' + E.ipText(t.o) + '</td><td>' + t.r + '</td><td>' + t.er + '</td><td>' + t.p + '</td><td>' + pctOf(r.strike) + '</td><td>' + pctOf(r.ball) + '</td><td>' + pctOf(r.swing) + '</td><td>' + t.bf + '</td><td>' + t.h + '</td><td>' + t.k + '</td><td>' + t.bb + '</td></tr>'; }).join('') + '</table></div>';
  return h + '<p class="hint">ファウルと打った球はストライクに数えています。' + RATE_NOTE + ERA_NOTE() + '投手は名前ごとにまとめています。</p><p class="hint">ストライク率・空振り率などの投手の分析は ' + PAY() + '（球数はずっと無料です）以前の試合の自責点は、残っている記録からの見積もりです。</p>';
}
// 大会名・会場の表示
const metaNote = (g) => (g.tournament || g.venue ? '<p class="hint" style="margin:8px 0 0">' + (g.tournament ? '🏆 ' + esc(g.tournament) : '') + (g.tournament && g.venue ? '　' : '') + (g.venue ? '📍 ' + esc(g.venue) : '') + '</p>' : '');
function gameSheet(id, confirmDel) {
  const g = A.games.find((x) => x.id === id); if (!g) return;
  let h = '<h3>' + esc(g.played_on.replace(/-/g, '/')) + '　' + esc(g.kind) + X + '</h3><div class="pl"><div class="no">' + g.us + ' - ' + g.them + '</div><div><h4>対 ' + esc(g.opponent || '相手チーム') + '</h4><p>' + esc(A.team.name) + '</p></div></div>' + metaNote(g) + '<div class="sl">打撃成績</div><div class="tw" style="border-top:0"><table class="st stk">' + GTH;
  E.PLAYERS.forEach((p) => { if (!can(p.id)) return; const l = gameLine(g, p.id), x = gameExtra(g, p.id, l); if (!l.pa && !l.run && !l.sb && !x.cs) return; h += '<tr><td>' + esc(p.name) + '</td>' + gTd(l, x) + '</tr>'; });
  const pk = Object.keys(g.pitch || {}), st = A.states[id]; let fh = '';
  if (seeLive() && g.status === 'final' && PERM().stats !== 'none' || isEd() && g.status === 'final') { if (st && st.state) fh = gameField(st.state, st.lineup, '<div class="sl">守備成績</div>'); else if (st !== false) { needState(id); fh = '<div class="sl">守備成績</div><p class="hint" style="margin:0">読み込み中…</p>'; } }
  h += '</table></div>' + fh + (pk.length ? '<div class="sl">投手の球数</div><div class="kv" style="grid-template-columns:repeat(' + Math.min(4, pk.length) + ',1fr)">' + pk.map((n) => '<div><b>' + g.pitch[n] + '</b><small>' + esc(n) + '</small></div>').join('') + '</div>' : '') +
    (seeLive() ? '<div class="tools"><button data-openbook="' + g.id + '">この試合のスコアブックを開く</button></div>' : '');
  if (isEd() && g.status === 'final') h += '<button class="btn" data-x="summary" data-xv="' + g.id + '">試合まとめの画像を作る</button>';
  if (isEd()) h += '<button class="btn ghost" data-editgame="' + g.id + '">試合の情報を直す（相手・日付・大会名・会場）</button><button class="btn ghost del" data-delgame="' + g.id + '">この試合を削除する</button>';
  openSheet(h, 'game' + id);
}
function delSheet(id) {
  const g = A.games.find((x) => x.id === id); if (!g) return; const live = g.status === 'live', sc = live && E.G ? liveScore() : [g.us, g.them];
  openSheet('<h3>この試合を削除しますか？' + X + '</h3><div class="pl"><div class="no">' + sc[0] + ' - ' + sc[1] + '</div><div><h4>対 ' + esc(g.opponent || '相手チーム') + '</h4><p>' + (live ? '記録中' : esc(g.played_on.replace(/-/g, '/'))) + '・' + esc(g.kind) + '</p></div></div><p class="hint" style="margin-top:12px">スコアブックと、この試合の打撃成績（年度の成績に入っている分）が消えます。<b style="color:var(--red)">削除すると元に戻せません。</b>選手や打順はそのまま残ります。</p><button class="btn danger" data-delgame2="' + g.id + '">削除する</button><button class="btn ghost" data-close>やめる</button>');
}

/* ---------- ボード・選手 ---------- */
function orow(s, i) {
  const p = E.byId(s.pid), bad = p && s.pos !== 10 && p.pos.indexOf(s.pos) < 0, ed = isEd(), pdr = liveG() ? E.pendRole(E.G, 1, i) : '';
  return '<div class="orow' + (swapSel === i && i < 9 ? ' sel' : '') + '" data-idx="' + i + '">' + (i === 9 ? '<span class="gp"><span class="n">投</span></span>' : '<button class="grip" data-grip="' + i + '" ' + (ed ? '' : 'style="pointer-events:none"') + ' aria-label="' + (i + 1) + '番の打順を動かす。上下キーでも動かせます">' + (ed ? '<svg viewBox="0 0 12 18" fill="currentColor"><circle cx="3" cy="3" r="1.4"/><circle cx="9" cy="3" r="1.4"/><circle cx="3" cy="9" r="1.4"/><circle cx="9" cy="9" r="1.4"/><circle cx="3" cy="15" r="1.4"/><circle cx="9" cy="15" r="1.4"/></svg>' : '') + '<span class="n">' + (i + 1) + '</span></button>') + (ed ? '<button class="p' : '<span class="p') + (bad && !pdr ? ' warn' : '') + (pdr ? ' pd' : '') + '"' + (ed ? ' data-seat="1,' + i + '" aria-label="' + E.ordLab(i) + 'の守備位置を変える"' : '') + '>' + (PCH[pdr] || POS[s.pos]) + (ed ? '</button>' : '</span>') +
    (p ? '<button class="who" ' + (liveG() && seeLive() ? 'data-slotsheet="1,' + i + '"' : 'data-player="' + p.id + '"') + '>' + (p.photo && (ed || PERM().photo) ? av(p, 'sm') : '') + '<span style="min-width:0"><b>' + esc(p.name) + '</b><small>' + esc([p.grade, p.bt].filter(Boolean).join('・')) + '</small></span></button>' + (ov(p) != null ? '<span class="bn ovc"><small>総合</small>' + ov(p) + '</span>' : '') + '<span class="bn"><small>背番号</small>' + p.no + '</span>'
      : '<button class="who" ' + (ed ? 'data-slot="' + s.pos + '"' : '') + '><span><b style="color:var(--mute)">未設定</b><small>' + (ed ? '押して選手を入れる' : '') + '</small></span></button>') + '</div>';
}
const bseg = () => (liveG() && seeLive() ? '<div class="seg bt">' + [1, 0].map((k) => '<button data-bteam="' + k + '" aria-pressed="' + (boardTeam === k) + '">' + esc(E.teamNames(E.G)[k]) + '</button>').join('') + '</div>' : '');
function vBoardOpp() { // 相手チームのボード
  const g = E.G, ed = isEd(), opl = g.opl || [], ob = g.opb || [];
  let h = bseg() + '<h2>相手チーム<small>' + (ed ? '打順を押すと、交代（代打・代走）や守備位置の変更ができます' : '名前を押すと、出場の流れが見られます') + '</small></h2><div class="cols"><div><div class="fld">' + fieldSvg();
  F9.concat(E.dhOn(0) ? [10] : []).forEach((pos) => {
    const i = opl.findIndex((x) => x.pos === pos), o = opl[i];
    if (pos === 1 && !o && E.dhOn(0)) { h += '<button class="spot opp" ' + (ed ? 'data-oppsheet' : 'disabled') + ' style="left:' + XY[1][0] + '%;top:' + XY[1][1] + '%" aria-label="ピッチャー">' + av(null) + '<span class="ps">投</span><span class="nm">' + esc(E.pitcherName(0)) + '</span></button>'; return; }
    h += '<button class="spot opp' + (o ? '' : ' none') + '" ' + (o ? 'data-slotsheet="0,' + i + '"' : ed ? 'data-oppos="' + pos + '"' : '') + ' style="left:' + XY[pos][0] + '%;top:' + XY[pos][1] + '%" aria-label="' + POSL[pos] + ' ' + esc(o ? oppName(g, i) : '未設定') + '">' + (o ? (o.no ? '<span class="av">' + esc(o.no) + '</span>' : av(null)) : '<span class="av">＋</span>') + '<span class="ps' + (o && E.pendRole(g, 0, i) ? ' pd' : '') + '">' + (o && E.pendRole(g, 0, i) ? PCH[E.pendRole(g, 0, i)] + '→' : '') + POS[pos] + '</span><span class="nm">' + esc(o ? oppName(g, i) : '未設定') + '</span></button>';
  });
  h += '</div>' + (opl.some((x) => x.pos) ? '' : '<p class="hint">' + (ed ? '守備位置を押すと、そこを守る選手を打順から選べます。' : '守備位置はまだ登録されていません。') + '</p>') + '</div><div><h2 style="margin-top:14px">打順</h2><div class="order">' + opl.map((o, i) => {
    const hs = E.slotHistory(g, 0, i, oppName(g, i)), last = hs.filter((e) => !e.move).pop();
    return '<div class="orow"><span class="gp"><span class="n">' + (i + 1) + '</span></span>' + (ed ? '<button class="p' : '<span class="p') + (E.pendRole(g, 0, i) ? ' pd' : '') + '"' + (ed ? ' data-seat="0,' + i + '" aria-label="' + (i + 1) + '番の守備位置を変える"' : '') + '>' + posTxt(g, 0, i) + (ed ? '</button>' : '</span>') + '<button class="who" data-slotsheet="0,' + i + '"><span style="min-width:0"><b' + (o.n ? '' : ' style="color:var(--mute)"') + '>' + esc(oppName(g, i)) + '</b><small>' + (last.start ? (o.n ? '先発' : ed ? '押して名前を入れる' : '') : roleL(last) + '・' + innOf(last) + 'から') + '</small></span></button>' + (o.no ? '<span class="bn"><small>背番号</small>' + esc(o.no) + '</span>' : '') + '</div>';
  }).join('') + '</div><h2>控え</h2><div class="bench">' + ob.map((x, b) => '<button class="chipb" style="padding-left:13px" ' + (ed ? 'data-oppbench="' + b + '"' : 'disabled') + '>' + (x.no ? '<span class="num">' + esc(x.no) + '</span>' : '') + esc(x.n) + (x.used ? '<small>出場済み</small>' : '') + '</button>').join('') + (ed ? '<button class="chipb" data-oppbench="new" style="padding-left:13px">＋ 控えを追加</button>' : '') + '</div>' + (!ob.length && !ed ? '<p class="hint">控えの選手は登録されていません。</p>' : '') +
    (ed ? '<div class="tools"><button data-oppsheet>名前・背番号・守備をまとめて編集</button></div><p class="hint">相手チームの情報は、この試合の記録として保存されます。同じ相手と次に対戦するときは、自動で引き継ぎます。</p>' : '') + '</div></div>';
  return h + qaCard();
}
// 打順の横の守備位置を押したとき：何人かの守備位置をまとめて決めてから、1回で変える（打順は変わらない）。
// 1人の位置を変えると、その位置にいた選手は空いた位置に移る（いつも全員の位置がそろった形のまま）。
// 試合中は、変わった選手ごとに「元の位置→最後の位置」だけを守備変更として記録する
function seatDraft(t) { const L = t === 1 ? E.LINEUP : (E.G.opl || []); return L.map((x) => ({ pid: x.pid, n: x.n, pos: x.pos || 0 })); }
function seatOp(f, i, q) {
  const D = f.draft, s = D[i], o = D.find((x) => x.pos === q); if (!s || o === s) return;
  if (!f.live && f.t === 1 && o && (s === D[9] || o === D[9])) { const p = s.pid; s.pid = o.pid; o.pid = p; } // 試合前・DHあり：打順に入らない投手とは人を入れ替える
  else { if (o) o.pos = s.pos; s.pos = q; if (o) f.touched[D.indexOf(o)] = 1; }
  f.touched[i] = 1; f.ops.push([i, q]);
}
function seatSheet(t, i) {
  const live = !!liveG(), L = t === 1 ? E.LINEUP : (E.G.opl || []); if (!L[i]) return;
  if (!form || form.kind !== 'seats' || form.t !== t) form = { kind: 'seats', t, live, focus: i, draft: seatDraft(t), touched: {}, ops: [] };
  const f = form, D = f.draft, dh = E.dhOn(t), n = t === 1 ? (live ? 9 : D.length) : D.length;
  const who = (x, k) => (t === 1 ? (E.byId(x.pid) || {}).name || '未設定' : x.n || '相手' + (k + 1) + '番');
  const lock = (k) => live && dh && (k === 9 || L[k].pos === 10), opts = F9.filter((q) => !(live && dh && q === 1)).concat(!live && t === 1 && dh ? [10] : []);
  let h = '<h3>守備位置の変更' + X + '</h3><p class="hint" style="margin:0">変えたい選手の位置を選んでください。その位置にいた選手は、空いた位置にいったん移ります。何人でも続けて選べます。最後に「この内容で変更する」を押すと、まとめて変わります（打順はそのまま）。' + (live ? '<br>記録には、動いた選手ごとに「元の位置→新しい位置」だけが残ります。' : '') + (live && dh ? '<br>DHが関係する変更は、打順の名前を押して行ってください。' : '') + '</p><div class="seats">';
  const changed = [];
  for (let k = 0; k < n; k++) {
    const x = D[k], o = L[k], pr = live ? E.pendRole(E.G, t, k) : '', mv = live ? x.pos !== (o.pos || 0) || (pr && f.touched[k]) : x.pos !== (o.pos || 0) || x.pid !== o.pid, from = pr ? PCH[pr] : o.pos ? POS[o.pos] : '—';
    if (mv) changed.push(who(x, k) + ' ' + (pr ? E.ROLE[pr] : POS[o.pos] || '—') + '→' + POS[x.pos]);
    h += '<label class="seat' + (mv ? ' mv' : '') + (k === f.focus ? ' fo' : '') + '"><span class="on">' + (k === 9 ? '投' : k + 1) + '</span><span class="info"><b>' + esc(who(x, k)) + '</b><small>' + (mv ? 'いま ' + from + ' → ' : 'いま ' + from) + '</small></span>' +
      (lock(k) ? '<span class="pp">' + (POS[x.pos] || '—') + '</span>' : '<select data-seatsel="' + k + '" aria-label="' + E.ordLab(k) + 'の新しい守備位置">' + (x.pos ? '' : '<option value="0" selected>—</option>') + opts.map((q) => '<option value="' + q + '"' + (x.pos === q ? ' selected' : '') + '>' + POS[q] + '</option>').join('') + '</select>') + '</label>';
  }
  h += '</div>' + (changed.length ? '<div class="note" style="margin-top:10px">変更：' + changed.map(esc).join('、') + '</div>' : '') +
    '<button class="btn" data-seatsave ' + (changed.length ? '' : 'disabled') + '>' + (changed.length ? 'この内容で変更する（' + changed.length + '人）' : '位置を選んでください') + '</button>' + (changed.length ? '<button class="btn ghost" data-seatreset>選び直す</button>' : '');
  openSheet(h, 'seats' + t);
}
function opposSheet(pos) {
  const g = E.G; let h = '<h3>' + POSL[pos] + 'を守る選手' + X + '</h3><p class="hint" style="margin:0">打順から選んでください。</p>';
  (g.opl || []).forEach((o, i) => { h += '<button class="rrow" data-oppos2="' + pos + ',' + i + '"><span class="on">' + (i + 1) + '</span><span class="pp">' + (o.pos ? POS[o.pos] : '—') + '</span><span class="info"><b>' + esc(oppName(g, i)) + '</b><small>' + (o.no ? '背番号' + esc(o.no) : '') + '</small></span></button>'; });
  openSheet(h);
}
function oppBenchSheet(b) {
  const cur = b === 'new' ? null : (E.G.opb || [])[+b];
  if (!form || form.kind !== 'opb') form = { kind: 'opb', b, n: cur ? cur.n : '', no: cur ? cur.no || '' : '' };
  openSheet('<h3>' + (cur ? '控えの選手' : '控えを追加') + X + '</h3><div class="opl ob"><div><i>控</i><input data-f="n" maxlength="20" value="' + esc(form.n) + '" placeholder="名前"><input data-f="no" inputmode="numeric" maxlength="3" value="' + esc(form.no) + '" placeholder="背番号"></div></div><button class="btn" data-opbsave>保存する</button>' + (cur ? '<button class="btn ghost" data-opbdel>この選手を控えから外す</button><p class="hint">試合に出すときは、交代する打順を押して「代打」「代走」「選手交代」から選びます。</p>' : ''), 'opb');
}
function vBoard() {
  if (boardTeam === 0 && liveG() && seeLive()) return vBoardOpp();
  const used = {}, ed = isEd(); let warn = 0;
  let h = bseg() + '<h2>オーダーボード<small>' + (ed ? '守備位置を押すと、選手の入れ替えと写真の登録ができます' : '名前を押すと選手カードが開きます') + '</small></h2><div class="cols"><div>' + (() => { const t = teamOv(); if (!t) return ''; return '<div class="tov"><div><small>チーム総合</small><b>' + t.ov + '</b></div><div class="tsk">' + SKL.map((l, i) => '<span><small>' + l + '</small>' + t.sk[i] + '</span>').join('') + '</div></div><p class="hint" style="margin:4px 0 10px">' + (E.dhOn(1) ? '打順と投手の' : '打順に入っている') + t.n + '人の平均です。総合は、スキル6項目（各5段階）の平均を100点満点に直した値です。</p>'; })() + '<div class="fld">' + fieldSvg();
  E.LINEUP.forEach((s, si) => {
    const p = E.byId(s.pid); if (p) used[p.id] = 1; const pdr = liveG() ? E.pendRole(E.G, 1, si) : '', bad = p && s.pos !== 10 && p.pos.indexOf(s.pos) < 0 && !pdr; if (bad) warn++;
    h += '<button class="spot' + (bad ? ' warn' : '') + (p ? '' : ' none') + '" ' + (ed ? 'data-slot="' + s.pos + '"' : p ? 'data-player="' + p.id + '"' : '') + ' style="left:' + XY[s.pos][0] + '%;top:' + XY[s.pos][1] + '%" aria-label="' + POSL[s.pos] + ' ' + esc(p ? p.name : '未設定') + '">' + (p ? av(p) : '<span class="av">＋</span>') + '<span class="ps' + (pdr ? ' pd' : '') + '">' + (pdr ? PCH[pdr] + '→' : '') + POS[s.pos] + '</span>' + (ov(p) != null ? '<span class="ovb">' + ov(p) + '</span>' : '') + '<span class="nm">' + esc(p ? p.name : '未設定') + '</span></button>';
  });
  h += '</div>' + (warn ? '<div class="alert">赤枠の' + warn + '人は「守れるポジション」に入っていない位置です。</div>' : '') + '</div><div><h2 style="margin-top:14px">打順<small>' + (ed ? (liveG() ? '左の ⠿ をつまんで入れ替えたい打順の上で離す・守備位置を押すと位置だけ変更・名前を押すと交代' : '名前を長押しか ⠿ をつまんで、入れ替えたい打順の上で離す・守備位置（投・捕など）を押すと位置だけ変更') : '') + '</small></h2><div class="order" id="order">' + E.LINEUP.slice(0, 9).map(orow).join('') + '</div>' + (E.dhOn(1) ? '<div class="order" style="border-top:0">' + orow(E.LINEUP[9], 9) + '</div><p class="hint">投手は打順に入りません（DHを使用中）。</p>' : '') + (ed && !liveG() ? dhBox() : '') + '<h2>ベンチ</h2><div class="bench">' +
    E.PLAYERS.filter((p) => !used[p.id]).map((p) => '<button class="chipb" data-player="' + p.id + '">' + av(p, 'sm') + esc(p.name) + '</button>').join('') + (ed ? '<button class="chipb" data-addplayer style="padding-left:13px">＋ 選手を追加</button>' + (srcTeams().length ? '<button class="chipb" data-import style="padding-left:13px">＋ ほかのチームから</button>' : '') : '') + '</div>' +
    (E.PLAYERS.length ? '<p class="hint">名前を押すと、成績や守れるポジションが見られます。</p>' : '<div class="empty">' + (ed ? '「＋ 選手を追加」から、チームの選手を登録してください。' : '選手がまだ登録されていません。') + '</div>') + '</div></div>';
  return h + qaCard();
}
function rosterSheet(pos) {
  const slot = E.LINEUP.find((x) => x.pos === pos), cur = E.byId(slot.pid);
  let h = '<h3>' + POSL[pos] + X + '</h3>';
  if (cur) h += '<div class="pl">' + av(cur, 'lg') + '<div style="min-width:0"><h4>' + esc(cur.name) + '</h4><p>背番号' + cur.no + '・いまの' + POSL[pos] + '</p><label class="up">' + (cur.photo ? '写真を変更' : '写真を入れる') + '<input type="file" accept="image/*" id="photo" data-pid="' + cur.id + '" data-roster="' + pos + '"></label></div></div><div class="tools" style="margin-top:12px"><button data-editplayer="' + cur.id + '">情報を編集</button><button data-player="' + cur.id + '">成績・カードを見る</button></div>';
  h += '<div class="sl">' + (cur ? '選手を入れ替える' : '選手を入れる') + '</div>';
  if (!E.PLAYERS.length) h += '<p class="hint">選手がまだいません。</p>';
  E.PLAYERS.slice().sort((a, b) => (b.pos.indexOf(pos) >= 0) - (a.pos.indexOf(pos) >= 0)).forEach((p) => {
    const s = E.LINEUP.find((x) => x.pid === p.id), fit = pos === 10 || p.pos.indexOf(pos) >= 0;
    h += '<button class="rrow" data-assign="' + pos + ',' + p.id + '">' + av(p) + '<span class="info"><b>' + esc(p.name) + '</b><small>' + (s ? 'いま ' + POSL[s.pos] : 'ベンチ') + '・守れる：' + (p.pos.map((q) => POS[q]).join(' ') || '未登録') + (ov(p) != null ? '・総合' + ov(p) : '') + '</small></span><span class="fit' + (fit ? '' : ' no') + '">' + (pos === 10 ? '選ぶ' : fit ? '守れる' : '未経験') + '</span></button>';
  });
  h += '<div class="tools"><button data-addplayer>＋ 選手を追加</button>' + (cur ? '<button data-unassign="' + pos + '">ベンチに下げる</button>' : '') + '</div>';
  openSheet(h);
}
function radar(sk) {
  const L = ['ミート', 'パワー', '走力', '肩力', '守備', '野球IQ'], c = 95, R = 56, pt = (i, v) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v]; };
  let g = ''; [.2, .4, .6, .8, 1].forEach((v) => { g += '<polygon points="' + L.map((_, i) => pt(i, v).join(',')).join(' ') + '" fill="none" stroke="#dad6c9" stroke-width="' + (v === 1 ? 1 : .6) + '"/>'; });
  g += '<polygon points="' + sk.map((v, i) => pt(i, v / 5).join(',')).join(' ') + '" fill="#1d463622" stroke="#1d4636" stroke-width="1.6"/>';
  L.forEach((l, i) => { const q = pt(i, 1.27); g += '<text x="' + q[0] + '" y="' + (q[1] + 4) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#17191a">' + l + ' ' + sk[i] + '</text>'; });
  return '<svg viewBox="0 0 190 190" style="width:100%;max-width:250px;display:block;margin:0 auto" role="img" aria-label="スキル">' + g + '</svg>';
}
function playerSheet(id) {
  const p = E.byId(id); if (!p) return; curCard = id; const ed = isEd(), ys = years(); if (ys.indexOf(cardYear) < 0) cardYear = ys[0];
  let h = '<h3>選手カード' + X + '</h3><div class="pl">' + av(p, 'lg') + '<div style="min-width:0"><h4>' + esc(p.name) + '</h4><p>背番号' + p.no + esc([' ', p.grade, p.bt].filter(Boolean).join('・').replace(' ・', '・')) + '</p>' + (ed ? '<label class="up">' + (p.photo ? '写真を変更' : '写真を入れる') + '<input type="file" accept="image/*" id="photo" data-pid="' + p.id + '"></label>' : '') + '</div></div>' + (ed ? '<button class="btn ghost" style="margin-top:14px" data-editplayer="' + p.id + '">この選手の情報を編集する<small style="display:block;font-weight:500;font-size:11px;color:var(--mute)">名前・背番号・学年・投打・守れるポジション・スキル・メモ</small></button><button class="btn ghost" data-x="growth" data-xv="' + p.id + '">成長シートを作る ' + PAY() + '</button><button class="btn ghost" data-x="book" data-xv="' + p.id + '">卒団ブックを作る ' + PAY('簡易版は無料') + '</button>' : '') +
    '<div class="sl">守れるポジション（濃い色がメイン）</div><div class="tags">' + (p.pos.length ? p.pos.map((q, i) => '<span class="' + (i ? '' : 'm') + '">' + POSL[q] + '</span>').join('') : '<span>未登録</span>') + '</div>';
  const ots = otherTeams(p);
  if (ots.length && ed) h += '<div class="sl">ほかのチームにも登録</div><div class="tags">' + ots.map((x) => '<span>' + esc(x.team) + '・背番号' + x.no + '</span>').join('') + '</div><p class="hint" style="margin:6px 0 0">背番号・打順・試合の成績はチームごとに分かれます。</p>';
  if (p.sk && (ed || PERM().skill)) h += '<div class="sl">スキル（5段階・コーチ評価）</div><div class="tov" style="margin-bottom:4px"><div><small>総合</small><b>' + ov(p) + '</b></div><div class="tsk">' + SKL.map((l, i) => '<span><small>' + l + '</small>' + p.sk[i] + '</span>').join('') + '</div></div>' + radar(p.sk);
  if (can(id) && (ed || PERM().stats !== 'none')) {
    const r = seasonBat(id, cardYear), bt = batTxt(r), kv = (list, st) => '<div class="kv" style="' + st + '">' + list.map((v) => '<div><b>' + v[0] + '</b><small>' + v[1] + '</small></div>').join('') + '</div>';
    h += '<div class="sl">年度ごとの成績</div><div class="seg">' + ys.map((y) => '<button data-cardyear="' + y + '" aria-pressed="' + (cardYear === y) + '">' + y + '年度</button>').join('') + '</div>' +
      kv([[r.g, '試合'], [r.pa, '打席'], [r.ab, '打数'], [r.h, '安打']], 'margin-top:14px') +
      kv([[E.avg(r), '打率'], [bt.obp, '出塁率'], [r.rbi, '打点'], [r.run, '得点']], 'margin-top:12px') +
      kv([[r.bb, '四死球'], [r.k, '三振'], [bt.sbTry, '盗塁機会'], [r.sb, '盗塁数'], [bt.sbRate, '盗塁率']], 'margin-top:12px;grid-template-columns:repeat(5,1fr)') + BNOTE + cardField(id, cardYear) + '<div class="sl">試合ごとの成績（' + cardYear + '年度）</div><div class="glist" style="border-top:0">';
    let any = false;
    A.games.forEach((g) => {
      if (g.season !== cardYear) return; const l = gameLine(g, id); if (!l.pa) return; any = true; const live = g.status === 'live';
      h += '<button class="grow" ' + (live ? '' : 'data-game="' + g.id + '"') + '><span class="d">' + (live ? '記録中' : fmtDate(g.played_on)) + '</span><span class="info"><b>' + esc(g.opponent || '相手チーム') + '</b><small>' + esc(gameSub(g)) + '</small></span><span style="font-size:13px;white-space:nowrap">' + l.ab + '打数' + l.h + '安打' + (l.rbi ? '・打点' + l.rbi : '') + (l.sb ? '・盗塁' + l.sb : '') + '</span></button>';
    });
    h += (any ? '' : '<p class="hint">この年度の出場記録はまだありません。</p>') + '</div>';
  } else h += '<p class="hint" style="margin-top:18px">この閲覧アカウントでは、この選手の成績は公開されていません。</p>';
  if (seeMeas() && canMeas(id)) {
    if (!ms) loadMeas();
    const ss = ms && ms.rows ? M.EVENTS.map((e) => [e, M.summary(ms.rows, id, e.k)]).filter((x) => x[1]) : [];
    h += '<div class="sl">測定記録</div>' + (ss.length ? '<div class="mmini">' + ss.slice(0, 4).map((x) => '<div><span class="ml">' + x[0].label + '</span>' + valU(x[0].k, x[1].last.value) + (x[1].isBest && x[1].n > 1 ? '<i>🏆</i>' : '') + '</div>').join('') + '</div>' : '<p class="hint" style="margin:0">' + (ms && ms.rows ? 'まだ測定記録がありません。' : ms && ms.err ? esc(ms.err) : '読み込み中…') + '</p>') +
      '<button class="btn ghost" data-msp="' + id + '">' + (ss.length ? '測定記録とグラフを見る' : ed ? '測定を記録する' : '測定記録を見る') + '</button>';
  }
  if (p.memo && (ed || PERM().memo)) h += '<div class="sl">コーチメモ</div><div class="note">' + esc(p.memo) + '</div>';
  openSheet(h, 'card' + id + cardYear);
}
const SKL = ['ミート', 'パワー', '走力', '肩力', '守備', '野球IQ'];
function playerForm(id) {
  if (!form || form.kind !== 'player') { const p = id ? E.byId(id) : null; form = { kind: 'player', id: id || null, name: p ? p.name : '', no: p ? p.no : '', grade: p ? p.grade : '', th: p && p.bt.indexOf('左投') >= 0 ? '左' : '右', ba: p && p.bt.indexOf('両打') >= 0 ? '両' : p && p.bt.indexOf('左打') >= 0 ? '左' : '右', pos: p ? p.pos.slice() : [], sk: p && p.sk ? p.sk.slice() : [3, 3, 3, 3, 3, 3], memo: p && p.memo ? p.memo : '', del: false }; }
  const f = form;
  openSheet('<h3>' + (f.id ? '選手の情報を編集' : '選手を追加') + X + '</h3><div class="row2"><label class="fld2">名前<input data-f="name" maxlength="40" value="' + esc(f.name) + '" placeholder="例：山田 太郎"></label><label class="fld2">背番号<input data-f="no" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="' + esc(f.no) + '" placeholder="例：10、0、00"></label></div>' +
    '<div class="row2"><label class="fld2">学年など<input data-f="grade" maxlength="10" value="' + esc(f.grade) + '" placeholder="例：5年"></label><div class="row2"><label class="fld2">投<select data-f="th">' + ['右', '左'].map((k) => '<option' + (f.th === k ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label><label class="fld2">打<select data-f="ba">' + ['右', '左', '両'].map((k) => '<option' + (f.ba === k ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label></div></div>' +
    '<div class="sl">守れるポジション（最初に選んだものがメイン）</div><div class="chips">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((q) => '<button data-fpos="' + q + '" aria-pressed="' + (f.pos.indexOf(q) >= 0) + '">' + (f.pos[0] === q ? '★ ' : '') + POSL[q] + '</button>').join('') + '</div>' +
    '<div class="sl">スキル（5段階）　総合 <b class="num" style="font-size:16px;color:var(--ink)">' + Math.round(f.sk.reduce((a, b) => a + b, 0) / 30 * 100) + '</b></div>' + SKL.map((l, i) => '<div class="skr"><span>' + l + '</span><button data-fsk="' + i + ',-1" aria-label="' + l + 'を下げる">−</button><b>' + f.sk[i] + '</b><button data-fsk="' + i + ',1" aria-label="' + l + 'を上げる">＋</button></div>').join('') +
    '<label class="fld2">コーチメモ<textarea data-f="memo" maxlength="400">' + esc(f.memo) + '</textarea></label><button class="btn" data-saveplayer>保存する</button>' +
    (f.id ? (f.del ? '<button class="btn danger" data-delplayer2>本当に削除する（成績も消えます）</button>' : '<button class="lnk" data-delplayer>この選手を削除</button>') : ''), 'pform');
}
function baseSheet(b) {
  const r = E.G.bases[b]; if (r == null) return; const blocked = b < 2 && E.G.bases[b + 1] != null, to = b === 2 ? 'ホームへ' : (b + 2) + '塁へ';
  openSheet('<h3>' + (b + 1) + '塁ランナー　' + esc(E.runnerName(E.G.pa[r])) + X + '</h3><div class="sl">進む（' + to + '）' + (blocked ? '　※前の塁にランナーがいます' : '') + '</div><div class="g4">' + ['SB', 'WP', 'PB', 'BK'].map((w) => '<button class="k" data-run="' + b + ',adv,' + w + '" ' + (blocked ? 'disabled' : '') + '>' + WHY[w][1] + '</button>').join('') + '</div><div class="g2" style="margin-top:6px"><button class="k" data-run="' + b + ',adv,ADV" ' + (blocked ? 'disabled' : '') + '>そのほかの進塁<small>送球の間・タッチアップなど</small></button><button class="k" data-run="' + b + ',back" ' + (b === 0 || E.G.bases[b - 1] != null ? 'disabled' : '') + '>1つ前の塁に戻す<small>進みすぎの修正</small></button></div>' +
    '<div class="g2" style="margin-top:6px"><button class="k" data-run="' + b + ',adv,ER" ' + (blocked ? 'disabled' : '') + '>エラーで進塁<small>失策を1つ数える</small></button><button class="k" data-run="' + b + ',adv,E2" ' + (blocked ? 'disabled' : '') + '>同じエラーで進塁<small>2人目からの走者・失策は増えない</small></button></div>' +
    '<div class="sl">アウト</div><div class="g4" style="grid-template-columns:repeat(3,1fr)">' + ['CS', 'PO', 'RO'].map((w) => '<button class="k" data-run="' + b + ',out,' + w + '">' + WHY[w][1] + '</button>').join('') + '</div>' +
    '<div class="sl">交代</div><div class="tools" style="margin-top:0"><button data-slotsheet="' + E.G.pa[r].t + ',' + E.G.pa[r].i + '" data-prole="PR">代走を出す</button></div>');
}
// 走者のアウト・エラーのあとに、だれの守備だったかを聞く（とばしてもよい）。よくある形は1回で選べる
const CREDQ = { CS: [['2-6', '2-4'], ['2-5'], ['1-2']], PO: [['1-3', '2-3'], ['1-6', '1-4'], ['1-5', '2-5']] };
function credSheet() {
  const f = form, er = f.what === 'er', qs = er ? [] : (CREDQ[f.why] || [])[f.b] || [];
  let h = '<h3>' + (er ? 'だれのエラーですか？' : WHY[f.why][1] + '：ボールにさわった人は？') + X + '</h3><p class="hint" style="margin:0 0 8px">' + (er ? 'エラーをした人の守備位置を押してください。' : '送球した順に押します。最後の人がアウトにした人です。') + '走者の記録はもう済んでいるので、わからなければ閉じて大丈夫です。</p>';
  if (qs.length && !f.seq.length) h += '<div class="g2" style="margin-bottom:10px">' + qs.map((q) => '<button class="k" data-crq="' + q + '">' + q + '<small>' + q.split('-').map((v) => POSL[v]).join('→') + '</small></button>').join('') + '</div>';
  if (!er) h += '<div class="chain">' + (f.seq.length ? '<b>' + f.seq.join(' - ') + '</b><span>' + f.seq.map((q) => POSL[q]).join('→') + '</span><button data-crback>1つ消す</button>' : '<span>まだ選んでいません</span>') + '</div>';
  h += '<div class="pick">' + fieldSvg() + F9.map((q) => '<button data-crpos="' + q + '" class="' + (f.seq.indexOf(q) >= 0 ? 'sel' : '') + '" style="left:' + XY[q][0] + '%;top:' + XY[q][1] + '%">' + POS[q] + '<small>' + q + '</small></button>').join('') + '</div>';
  if (!er) h += '<button class="btn" data-crok ' + (f.seq.length ? '' : 'disabled') + '>この内容で記録</button>';
  openSheet(h + '<button class="btn ghost" data-close>わからない（記録しない）</button>', 'cred');
}
function stealSheet() {
  let h = '<h3>だれが盗塁しましたか？' + X + '</h3>';
  for (let b = 2; b >= 0; b--) if (E.G.bases[b] != null) h += '<button class="rrow" data-run="' + b + ',adv,SB" ' + (b < 2 && E.G.bases[b + 1] != null ? 'disabled style="opacity:.4"' : '') + '><span class="info"><b>' + (b + 1) + '塁ランナー　' + esc(E.runnerName(E.G.pa[E.G.bases[b]])) + '</b><small>' + (b === 2 ? 'ホームへ（本盗）' : (b + 2) + '塁へ') + '</small></span></button>';
  openSheet(h);
}

/* ---------- 共有設定・メニュー ---------- */
const ROLE_L = { admin: '管理者', editor: '編集', viewer: '閲覧' };
function shareSheet() {
  const admin = A.role === 'admin';
  let h = '<h3>共有設定' + X + '</h3><div class="sl">メンバーと役割</div>';
  A.members.forEach((m) => {
    const pl = E.byId(m.player_id), self = m.user_id === A.user.id;
    h += '<div class="trow"><span>' + esc(m.display_name === '管理者' ? 'チームを作った人' : m.display_name || 'メンバー') + (self ? '（あなた）' : '') + '<small>' + (m.role === 'viewer' ? '見るだけ' + (pl ? '・' + esc(pl.name) + ' さんの家庭' : '') : '記録・オーダー・選手情報を変更できます') + '</small></span>' +
      '<span class="rolebtn ' + (m.role !== 'viewer' ? 'ed' : '') + '" style="flex:none">' + ROLE_L[m.role] + '</span>' + (admin ? '<button class="rolebtn" data-member="' + m.user_id + '">変更</button>' : '') + '</div>';
  });
  h += '<div class="sl">招待コード（30日間有効・何人でも使えます）</div>';
  A.invites.forEach((v) => { const pl = E.byId(v.player_id); h += '<div class="trow"><span><span class="code">' + esc(v.code) + '</span><small>' + ROLE_L[v.role] + 'として参加' + (pl ? '・' + esc(pl.name) + ' さんにひも付け' : '') + '</small></span><button class="rolebtn ed" data-invite="' + esc(v.code) + '">送る</button><button class="rolebtn" data-invdel="' + esc(v.code) + '">削除</button></div>'; });
  if (!form || form.kind !== 'invite') form = { kind: 'invite', role: 'viewer', pid: '' };
  h += '<div class="row2"><label class="fld2">役割<select data-f="role">' + (admin ? [['viewer', '閲覧'], ['editor', '編集']] : [['viewer', '閲覧']]).map((x) => '<option value="' + x[0] + '"' + (form.role === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label><label class="fld2">ひも付ける選手（保護者用）<select data-f="pid"><option value="">なし</option>' + E.PLAYERS.map((p) => '<option value="' + p.id + '"' + (form.pid === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label></div><button class="btn ghost" data-newinvite>招待コードを作る</button>' +
    '<p class="hint">作ったら「送る」から、招待リンクをLINEなどで送るか、QRを読み取ってもらいます。リンクから登録した人には参加の画面だけが出て、コードも自動で入ります。個人成績を「本人の分だけ」にする場合は、選手をひも付けたコードを家庭ごとに作ってください。</p>';
  h += '<div class="sl">閲覧アカウントに見せる内容</div>';
  [['live', '試合の速報とスコアブック', '「試合状況」の画面と、過去の試合の記録。スコアブックの画面の速報はずっと無料、「試合状況」の画面は ' + PAY()], ['photo', '選手の写真', ''], ['skill', 'スキル評価', 'コーチがつけた5段階評価'], ['memo', 'コーチメモ', '指導用のメモ']].forEach((x) => { h += '<div class="trow"><span>' + x[1] + (x[2] ? '<small>' + x[2] + '</small>' : '') + '</span><button class="sw" role="switch" aria-checked="' + !!PERM()[x[0]] + '" data-perm="' + x[0] + '" aria-label="' + x[1] + '"></button></div>'; });
  h += '<div class="trow" style="display:block"><span>個人成績</span><div class="chips" style="margin-top:8px">' + [['all', '全員分を見せる'], ['self', '本人（お子さん）の分だけ'], ['none', '見せない']].map((x) => '<button data-pstats="' + x[0] + '" aria-pressed="' + (PERM().stats === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' +
    '<div class="trow" style="display:block"><span>測定記録<small>50m走・遠投など。「全員分」にすると、種目別トップ3とチーム平均も見えます</small></span><div class="chips" style="margin-top:8px">' + [['all', '全員分を見せる'], ['self', '本人（お子さん）の分だけ'], ['none', '見せない']].map((x) => '<button data-pmeas="' + x[0] + '" aria-pressed="' + (measPerm() === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div><p class="hint">同じアカウントで作ったもう1つのチーム（高学年・低学年など）のメンバーも、ここで決めた内容を閲覧できます。</p><p class="hint">右上の「閲覧」に切り替えると、閲覧アカウントからの見え方を確認できます。</p>';
  openSheet(h, 'share');
}
// 招待コード1つ分：リンク・QR・案内文
const inviteText = (v) => '「' + A.team.name + '」のTO-DA（野球スコアアプリ）に招待します。\n下のリンクを開いて、アカウントを作ってください。招待コードは自動で入ります。\n' + inviteUrl(v.code) + '\n（招待コード：' + v.code + '・30日間有効）';
function inviteSheet(code) {
  const v = A.invites.find((x) => x.code === code); if (!v) { shareSheet(); return; }
  const pl = E.byId(v.player_id), url = inviteUrl(v.code);
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  let h = '<h3>招待を送る' + X + '</h3><p class="hint" style="margin-top:0">' + ROLE_L[v.role] + 'として参加' + (pl ? '・' + esc(pl.name) + ' さんにひも付け' : '') + '。30日間有効・何人でも使えます。</p>';
  h += '<div class="invqr" role="img" aria-label="招待リンクのQRコード">' + qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }) + '</div><p class="hint" style="text-align:center;margin-top:6px">その場でスマホのカメラで読み取ってもらえます</p>';
  if (navigator.share) h += '<button class="btn" data-invshare="' + esc(v.code) + '">LINEなどで招待リンクを送る</button>';
  h += '<button class="btn' + (navigator.share ? ' ghost' : '') + '" data-copy="' + esc(inviteText(v)) + '">招待の案内文をコピー（リンクつき）</button>';
  h += '<div class="sl">招待コード</div><span class="code2">' + esc(v.code) + '</span><button class="btn ghost" style="margin-top:8px" data-copy="' + esc(v.code) + '">コードだけコピー</button><p class="hint">リンクから登録した人には「招待コードで参加する」だけが出て、コードも自動で入ります。</p>';
  openSheet(h + '<button class="btn ghost" data-share>共有設定にもどる</button>', 'invite' + v.code);
}
function memberSheet(uid, cf) {
  const m = A.members.find((x) => x.user_id === uid); if (!m) return;
  const self = uid === A.user.id, admins = A.members.filter((x) => x.role === 'admin').length;
  let h = '<h3>' + esc(m.display_name === '管理者' ? 'チームを作った人' : m.display_name || 'メンバー') + (self ? '（あなた）' : '') + X + '</h3>';
  if (m.role === 'admin') {
    if (!self) h += '<p class="hint" style="margin:0">この人は管理者です。管理者をおりる操作は、本人だけができます。</p>';
    else if (admins < 2) h += '<p class="hint" style="margin:0">管理者を引き継ぐには、先に引き継ぐ相手を「管理者にする」で管理者にしてください。そのあと、ここで自分が管理者をおりられます。</p>';
    else h += cf === 'down' ? '<button class="btn danger" data-mset="' + uid + ',editor">本当に管理者をおりる</button>' : '<button class="btn ghost" data-member="' + uid + '" data-cf="down">管理者をおりて編集者になる</button>';
  } else {
    h += '<div class="sl">役割</div><div class="chips">' + [['viewer', '閲覧（見るだけ）'], ['editor', '編集（記録・変更できる）']].map((x) => '<button data-mset="' + uid + ',' + x[0] + '" aria-pressed="' + (m.role === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
      '<label class="fld2">ひも付ける選手（保護者の場合）<select data-mplayer="' + uid + '"><option value="">なし</option>' + E.PLAYERS.map((p) => '<option value="' + p.id + '"' + (m.player_id === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' +
      (cf === 'admin' ? '<button class="btn danger" data-mset="' + uid + ',admin">本当に管理者にする</button><p class="hint">管理者は、メンバーの役割変更・招待・チーム名の変更ができます。管理者をおりられるのは本人だけです。</p>' : '<button class="btn ghost" data-member="' + uid + '" data-cf="admin">管理者にする（引き継ぎ）</button>') +
      (cf === 'del' ? '<button class="btn danger" data-mdel="' + uid + '">本当にメンバーから外す</button>' : '<button class="lnk" data-member="' + uid + '" data-cf="del">メンバーから外す</button>');
  }
  openSheet(h + '<button class="btn ghost" data-share>共有設定にもどる</button>', 'member' + uid);
}
/* おじワイズの野球なるほどQ&A（別アプリ。子ども向けのルールクイズ） */
const QA_URL = 'https://quiz.leapxwise.com/';
const qaCard = () => '<a class="qa" href="' + QA_URL + '" target="_blank" rel="noopener"><span class="qi" aria-hidden="true">⚾</span><span class="info"><b>おじワイズの野球なるほどQ&amp;A</b><small>子ども向けの野球ルールクイズ。3つのレベルとバッジあつめ</small></span><span class="go" aria-hidden="true">↗</span></a>';
// ヘッダーのチーム名から：チームの切り替え
function teamsSheet() {
  let h = '<h3>チームの切り替え' + X + '</h3>';
  A.teams.forEach((m) => { h += '<button class="rrow" data-team-open="' + m.team.id + '"><span class="info"><b>' + esc(m.team.name) + '</b><small>' + ROLE_L[m.role] + (m.sibling ? '（同じクラブのチーム）' : '') + (m.team.id === A.team.id ? '・表示中' : '') + '</small></span>' + (m.team.id === A.team.id ? '<span class="fit">表示中</span>' : '') + '</button>'; });
  h += '<div class="tools"><button data-onboard>' + (viewerOnly() ? 'ほかのチームに参加する' : 'チームを作る・参加する') + '</button></div><p class="hint">高学年・低学年などは、チームを分けて作ってください。名簿・試合・成績・保護者の閲覧がチームごとに分かれます。指導者は両方のチームに入れ、同じ選手は「＋ ほかのチームから」で両方に登録できます。</p>';
  openSheet(h);
}
// ほかのチーム（自分が編集できるチーム）の選手を、このチームにも登録する。進級・掛け持ちに使う
const srcTeams = () => A.teams.filter((m) => m.role !== 'viewer' && m.team.id !== A.team.id);
const alreadyHere = (sp) => E.PLAYERS.some((x) => x.link && (x.link === sp.link || x.link === sp.id));
function importSheet() {
  const ts = srcTeams(); if (!ts.length) return;
  if (!imp || !ts.some((m) => m.team.id === imp.src)) imp = { src: ts[0].team.id, list: null, pick: {}, copy: true };
  if (!imp.list && !imp.loading) {
    const src = imp.src; imp.loading = true;
    db.teamPlayers(src).then((l) => { if (imp && imp.src === src) { imp.list = l; imp.loading = false; if (sheetKey === 'import') importSheet(); } }, (e) => { if (imp) { imp.loading = false; imp.list = []; } toast(e.message); });
  }
  let h = '<h3>ほかのチームから選手を追加' + X + '</h3><p class="hint" style="margin-top:0">同じ子どもとして、両方のチームにひも付けて登録します。背番号・打順・試合の成績はチームごとに分かれ、進級のときもここから移せます。</p>';
  if (ts.length > 1) h += '<div class="sl">写す元のチーム</div><div class="chips">' + ts.map((m) => '<button data-impsrc="' + m.team.id + '" aria-pressed="' + (imp.src === m.team.id) + '">' + esc(m.team.name) + '</button>').join('') + '</div>';
  else h += '<div class="sl">' + esc(ts[0].team.name) + ' の選手</div>';
  if (!imp.list) h += '<p class="hint">読み込み中…</p>';
  else if (!imp.list.length) h += '<p class="hint">このチームには選手がいません。</p>';
  else imp.list.forEach((sp) => {
    const here = alreadyHere(sp), on = !!imp.pick[sp.id];
    h += '<button class="rrow" ' + (here ? 'disabled style="opacity:.5"' : 'data-imppick="' + sp.id + '"') + ' aria-pressed="' + on + '">' + av(sp) + '<span class="info"><b>' + esc(sp.name) + '</b><small>背番号' + sp.no + (sp.grade ? '・' + esc(sp.grade) : '') + '</small></span><span class="fit"' + (on || here ? '' : ' style="color:var(--mute)"') + '>' + (here ? '追加済み' : on ? '✓ 追加する' : '選ぶ') + '</span></button>';
  });
  const n = Object.keys(imp.pick).filter((k) => imp.pick[k]).length;
  h += '<div class="trow"><span>スキル・コーチメモ・写真も写す<small>写したあとは、チームごとに別々に変えられます</small></span><button class="sw" role="switch" aria-checked="' + imp.copy + '" data-impcopy aria-label="スキル・コーチメモ・写真も写す"></button></div>' +
    '<button class="btn" data-impgo' + (n ? '' : ' disabled') + '>' + (n ? '選んだ' + n + '人を追加する' : '追加する選手を選んでください') + '</button><p class="hint">元のチームの名簿と成績はそのまま残ります。</p>';
  openSheet(h, 'import');
}
function menuSheet() {
  let h = '<h3>メニュー' + X + '</h3><div class="sl" style="margin-top:0">使い方ガイド</div>' + (A.teams.some((m) => m.role !== 'viewer') ? guideLink('staff') + guideLink('viewer', ' nx') : guideLink('viewer')) + '<div class="sl">チーム</div>';
  A.teams.forEach((m) => { h += '<button class="rrow" data-team-open="' + m.team.id + '"><span class="info"><b>' + esc(m.team.name) + '</b><small>' + ROLE_L[m.role] + (m.sibling ? '（同じクラブのチーム）' : '') + (m.team.id === A.team.id ? '・表示中' : '') + '</small></span></button>'; });
  h += '<div class="tools"><button data-onboard>' + (viewerOnly() ? 'ほかのチームに参加する' : 'チームを作る・参加する') + '</button></div><p class="hint" style="margin:6px 0 0">高学年・低学年などは、チームを分けて作ると、名簿・試合・成績・保護者の閲覧が混ざりません。同じ選手は「＋ ほかのチームから」で両方に入れられます。</p>';
  if (A.role === 'admin') { if (!form || form.kind !== 'team') form = { kind: 'team', name: A.team.name }; h += '<div class="sl">チーム名の変更</div><label class="fld2"><input data-f="name" maxlength="60" value="' + esc(form.name) + '"></label><button class="btn ghost" data-renameteam>チーム名を保存</button>'; }
  if (isEd()) h += '<div class="sl">画像・冊子</div><button class="btn ghost" data-x="style">チームカラーと名前の出し方</button>';
  h += '<div class="sl">あそんで学ぶ</div>' + qaCard();
  if (A.op) h += '<div class="sl">運営</div><div class="tools"><button data-ops>運営ダッシュボード</button></div><p class="hint" style="margin:6px 0 0">このボタンは運営のアカウントにだけ出ています。</p>';
  h += '<div class="sl">このアプリについて</div><div class="mlinks">' + TERMS_A + PRIVACY_A + '<a href="mailto:' + CONTACT + '">お問い合わせ（' + CONTACT + '）</a></div>';
  h += '<div class="sl">アカウント</div><p class="hint" style="margin:0">' + esc(A.user.email || '') + '</p><button class="btn ghost" data-logout>ログアウト</button>';
  openSheet(h, 'menu');
}


/* ---------- 運営ダッシュボード（運営アカウントだけ。数字はデータベース側で運営かどうかを確かめてから返る） ---------- */
let OPS = null, opsErr = '';
function openOps() {
  A.screen = 'ops'; OPS = null; opsErr = ''; render();
  db.opsDashboard().then((d) => { OPS = d; }, (e) => { opsErr = e.message || 'エラーが発生しました'; }).then(() => { if (A.screen === 'ops') render(); });
}
const opsDay = (v) => { const d = new Date(v); return (d.getMonth() + 1) + '/' + d.getDate(); };
const opsAgo = (v) => { const n = Math.floor((Date.now() - new Date(v).getTime()) / 864e5); return n <= 0 ? '今日' : n === 1 ? '昨日' : n + '日前'; };
function vOps() {
  const head = '<div class="ops"><div class="opsh"><button class="lnk" data-backapp>← もどる</button><h2>運営ダッシュボード</h2><button class="lnk" data-opsreload' + (OPS || opsErr ? '' : ' disabled') + '>更新</button></div>';
  if (opsErr) return head + '<div class="msg">' + esc(opsErr) + '</div></div>';
  if (!OPS) return head + '<p class="hint">読み込み中…</p></div>';
  const t = OPS.totals, tile = (label, v, sub) => '<div class="tile"><small>' + label + '</small><b>' + Number(v).toLocaleString() + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>';
  let h = head + '<p class="hint" style="margin:0 0 12px">' + new Date(OPS.generated_at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' 時点。テスト用に作ったアカウント・チームも含みます。</p>';
  h += '<div class="tiles">' +
    tile('登録アカウント', t.users, '30日で +' + t.new_users_30d) +
    tile('チーム', t.teams, '30日で +' + t.new_teams_30d) +
    tile('試合', t.games, '30日で +' + t.games_30d) +
    tile('最近ログイン', t.active_7d, '7日以内（30日以内 ' + t.active_30d + '）') + '</div>';
  h += '<div class="sl">アカウントの内訳</div><table class="st opst"><tbody>' +
    '<tr><th>チームの管理者</th><td>' + t.admins + '人</td></tr>' +
    '<tr><th>編集者（スコア当番など）</th><td>' + t.editors + '人</td></tr>' +
    '<tr><th>閲覧者（保護者など）</th><td>' + t.viewers + '人</td></tr>' +
    '<tr><th>まだどのチームにも入っていない</th><td>' + t.users_no_team + '人</td></tr>' +
    '<tr><th>メール確認がまだ</th><td>' + (t.users - t.users_confirmed) + '人</td></tr>' +
    '<tr><th>試合を記録したチーム</th><td>' + t.teams_with_games + ' / ' + t.teams + 'チーム</td></tr>' +
    '<tr><th>登録された選手</th><td>' + t.players + '人</td></tr></tbody></table><p class="hint">1人が2つのチームで別の役割を持つと、両方に数えます。</p>';
  // 週ごとの増え方（1系列の棒グラフ。数字は下の表にも出す）
  const W = OPS.weeks || [], key = A.opsKey || 'users', KL = { users: '登録', teams: 'チーム', games: '試合' };
  const max = Math.max(1, ...W.map((w) => w[key]));
  h += '<div class="sl">週ごとの増え方（月曜はじまり・直近12週）</div><div class="seg opsseg">' + Object.keys(KL).map((k) => '<button data-opskey="' + k + '" aria-pressed="' + (k === key) + '">' + KL[k] + '</button>').join('') + '</div>';
  h += '<div class="opsbars" role="img" aria-label="週ごとの新しい' + KL[key] + 'の数">' + W.map((w) => '<div class="ob" title="' + opsDay(w.week) + 'の週：' + w[key] + '"><i>' + (w[key] || '') + '</i><span style="height:' + Math.round(w[key] / max * 100) + '%"></span><small>' + opsDay(w.week) + '</small></div>').join('') + '</div>';
  h += '<details class="opsdt"><summary>表で見る</summary><table class="st opst"><thead><tr><th>週</th><th>登録</th><th>チーム</th><th>試合</th></tr></thead><tbody>' + W.slice().reverse().map((w) => '<tr><td>' + opsDay(w.week) + '〜</td><td>' + w.users + '</td><td>' + w.teams + '</td><td>' + w.games + '</td></tr>').join('') + '</tbody></table></details>';
  // チームごと
  h += '<div class="sl">チームごと（新しい順）</div>';
  (OPS.teams || []).forEach((m) => {
    h += '<div class="rrow opstm"><span class="info"><b>' + esc(m.name) + (m.operator ? ' <em>運営</em>' : '') + '</b><small>' + opsDay(m.created_at) + 'に作成・最後の動き ' + opsAgo(m.last_activity) + '</small><small>メンバー ' + (m.admins + m.editors + m.viewers) + '人（管理' + m.admins + '・編集' + m.editors + '・閲覧' + m.viewers + '）／選手 ' + m.players + '人／試合 ' + m.games + '／測定 ' + m.measurements + '</small></span></div>';
  });
  if (!(OPS.teams || []).length) h += '<p class="hint">まだチームはありません。</p>';
  return h + '<p class="hint" style="margin-top:16px">「運営」の印は、運営のアカウントが作ったチームです。</p></div>';
}

/* ---------- ルール学習（おじワイズの野球なるほどQ&A と選手コードで結びつけた記録） ---------- */
const QA_CAT = [['B', 'バッター'], ['P', 'ピッチャー'], ['R', 'ランナー'], ['F', '守備'], ['I', '妨害'], ['G', '得点・試合'], ['U', '審判・ことば']];
function loadQa() {
  if (qa && qa.loading) return; const tid = A.team.id; qa = { loading: true, rows: qa ? qa.rows : [], links: qa ? qa.links : [] };
  db.qaProgress(tid).then((d) => { if (A.team.id === tid) { qa = d; render(); } }, (e) => { if (A.team.id === tid) { qa = { err: e.message, rows: [], links: [] }; render(); } });
}
const qaRow = (pid) => qa && qa.rows.find((r) => r.player_id === pid);
const qaLink = (pid) => qa && qa.links.find((l) => l.player_id === pid);
const pct = (a) => (a && a[1] ? Math.round(a[0] / a[1] * 100) : 0);
const daysAgo = (d) => { if (!d) return null; return Math.round((new Date(today()) - new Date(d)) / 86400000); };
const lastDay = (r) => { const ds = (r.data && r.data.days) || []; return ds.length ? ds[ds.length - 1] : null; };
function agoLabel(d) { const n = daysAgo(d); if (n == null) return 'まだ遊んでいません'; return n <= 0 ? '今日あそんだ' : n === 1 ? '昨日あそんだ' : n + '日前にあそんだ'; }
function qbar(v) { return '<span class="qbar"><i style="width:' + Math.max(0, Math.min(100, v)) + '%"></i></span>'; }
function vQa() {
  if (!qa) loadQa();
  let h = '<h2>ルール学習<small>「おじワイズの野球なるほどQ&amp;A」の進み具合です。選手コードを入れた選手の記録が出ます。見られるのは管理者と編集者だけです。</small></h2>';
  if (qa && qa.err) return h + '<div class="empty">' + esc(qa.err) + '<br><button class="lnk" data-qareload>もう一度読み込む</button></div>';
  if (!qa || (qa.loading && !qa.rows.length && !qa.links.length)) return h + '<div class="empty">読み込み中…</div>';
  const ps = E.PLAYERS.slice().sort(E.noCmp);
  if (!ps.length) return h + '<div class="empty">選手を登録すると、ここで選手コードを発行できます。</div>';
  const linked = ps.filter((p) => qaRow(p.id)), week = linked.filter((p) => { const n = daysAgo(lastDay(qaRow(p.id))); return n != null && n < 7; });
  const avg = linked.length ? Math.round(linked.reduce((s, p) => s + pct(((qaRow(p.id).data || {}).sum || {}).all), 0) / linked.length) : 0;
  h += '<div class="kv" style="grid-template-columns:repeat(3,1fr);margin-top:12px"><div><b>' + linked.length + '<small style="font-size:13px">/' + ps.length + '</small></b><small>結びついた選手</small></div><div><b>' + week.length + '</b><small>この7日で遊んだ</small></div><div><b>' + avg + '<small style="font-size:13px">%</small></b><small>平均のマスター率</small></div></div>';
  h += '<div class="glist" style="margin-top:14px">' + ps.map((p) => {
    const r = qaRow(p.id), l = qaLink(p.id), sm = r && r.data && r.data.sum;
    const sub = r ? esc([sm && sm.rank, r.xp + ' XP', agoLabel(lastDay(r))].filter(Boolean).join('・')) : l ? '選手コード発行済み・まだ入力されていません' : '選手コード未発行';
    return '<button class="grow" data-qa="' + p.id + '"><span class="d">' + p.no + '</span><span class="info"><b>' + esc(p.name) + '</b><small>' + sub + '</small></span>' +
      (r ? '<span class="qp">' + qbar(pct(sm && sm.all)) + '<b>' + pct(sm && sm.all) + '%</b></span>' : '<span class="qtag">' + (l ? '未入力' : '発行') + '</span>') + '</button>';
  }).join('') + '</div>';
  return h + '<p class="hint">選手を押すと、分野ごとの習得と選手コードが見られます。順位をつけて子どもに見せるのではなく、声かけのきっかけとして使ってください。</p>';
}
function qaShare(p, code) {
  return 'おじワイズの野球なるほどQ&A（野球ルールクイズ）の選手コードです。\n' + p.name + ' さん：' + code + '\n\n' +
    '1. ' + QA_URL + ' を開く\n2. 「きろく」でニックネームを決めて保存する\n3. 「チームとつなぐ」に選手コードを入れる\n\n' +
    'つなぐと、クイズの進み具合（ニックネーム・経験値・分野ごとの正解の状況・遊んだ日）をチームの監督・コーチが見られるようになります。保護者の方が内容を確認のうえ、入力してください。いつでもクイズの画面からつなぐのをやめられます。';
}
function qaSheet(pid) {
  const p = E.byId(pid); if (!p) return; const r = qaRow(pid), l = qaLink(pid), d = (r && r.data) || {}, sm = d.sum || {};
  let h = '<h3>ルール学習' + X + '</h3><div class="pl">' + av(p, 'lg') + '<div style="min-width:0"><h4>' + esc(p.name) + '</h4><p>' + (r ? 'ニックネーム「' + esc(r.nickname) + '」・' + esc(agoLabel(lastDay(r))) : '背番号' + p.no) + '</p></div></div>';
  if (r) {
    h += '<div class="kv" style="margin-top:12px"><div><b>' + pct(sm.all) + '<small style="font-size:12px">%</small></b><small>マスター' + (sm.all ? '（' + sm.all[0] + '/' + sm.all[1] + '問）' : '') + '</small></div><div><b>' + r.xp + '</b><small>経験値' + (sm.rank ? '・' + esc(sm.rank) : '') + '</small></div><div><b>' + Object.keys(d.badges || {}).length + '</b><small>バッジ</small></div><div><b>' + (sm.weak != null ? sm.weak : '–') + '</b><small>にがての問題</small></div></div>';
    if (sm.cat) {
      const cs = QA_CAT.filter((c) => sm.cat[c[0]]), low = cs.slice().sort((a, b) => pct(sm.cat[a[0]]) - pct(sm.cat[b[0]]))[0];
      h += '<div class="sl">分野ごとのマスター</div><div class="qcat">' + cs.map((c) => { const v = sm.cat[c[0]]; return '<div><span>' + c[1] + '</span>' + qbar(pct(v)) + '<b>' + v[0] + '/' + v[1] + '</b></div>'; }).join('') + '</div>' +
        (low ? '<p class="hint">いちばん進んでいない分野は「' + low[1] + '」です。</p>' : '');
    } else h += '<p class="hint">分野ごとの記録は、選手が次にクイズを遊んだときから表示されます。</p>';
    const ds = (d.days || []).filter((x) => daysAgo(x) < 30).length;
    h += '<p class="hint">この30日で遊んだ日：' + ds + '日　クイズを遊んだ回数：' + (d.rounds || 0) + '回</p>';
  }
  h += '<div class="sl">選手コード</div>';
  if (l) {
    h += '<span class="code2">' + esc(l.code) + '</span><p class="hint" style="margin-top:6px">' + (r ? 'この選手のクイズの記録とつながっています。' : 'まだ入力されていません。保護者に案内文を送ってください。') + '</p>' +
      '<button class="btn" data-copy="' + esc(qaShare(p, l.code)) + '">保護者への案内文をコピー</button>' +
      '<div class="tools"><button data-qaissue="' + pid + '">コードを作り直す</button><button data-qarevoke="' + pid + '">コードを取り消す</button></div>' +
      '<p class="hint">作り直すと前のコードは使えなくなります。すでにつながっている記録は、そのまま残ります。</p>';
  } else {
    h += '<p class="hint" style="margin-top:0">選手コードを保護者に渡し、子どもがクイズで入力すると、ここに進み具合が出ます。子ども用のメールアドレスやパスワードは不要です。</p><button class="btn" data-qaissue="' + pid + '">選手コードを発行する</button>';
  }
  openSheet(h, 'qa' + pid);
}

/* ---------- 測定記録（50m走・遠投・球速など） ---------- */
let ms = null, msCur = null, msOpen = null, msRange = '1y', MY = 0, msDelAsk = null; // ms：読み込んだ記録。msCur：開いている選手。msOpen：グラフを開いている種目
const measPerm = () => PERM().meas || 'self';
const seeMeas = () => isEd() || measPerm() !== 'none';
const seeMeasAll = () => isEd() || measPerm() === 'all';
const canMeas = (pid) => isEd() || measPerm() === 'all' || (measPerm() === 'self' && pid === meId());
const pName = (p) => '#' + esc(p.no) + '　' + esc(p.name);
const msRows = () => (ms && ms.rows ? ms.rows.filter((r) => canMeas(r.player_id) && E.byId(r.player_id)) : []);
const unitOf = (ev) => (M.EV[ev] ? M.EV[ev].unit : '');
const valU = (ev, v) => '<b class="num">' + M.fmt(ev, v) + '</b><small>' + unitOf(ev) + '</small>';
function loadMeas() {
  if (ms && ms.loading) return; const tid = A.team.id; ms = { loading: true, rows: ms ? ms.rows : null };
  db.measList(tid).then((rows) => { if (A.team.id === tid) { ms = { rows }; afterMeas(); } }, (e) => { if (A.team.id === tid) { ms = { rows: [], err: e.notReady ? '測定記録の準備がまだできていません（データベースの更新待ち）。' : e.message }; afterMeas(); } });
}
function afterMeas() { if (sheetKey.indexOf('card') === 0 && curCard) playerSheet(curCard); else if (sheetKey.indexOf('meas') === 0 && msCur) measSheet(msCur); else if (sheetKey === 'mbulk') bulkSheet(); else if (!sheetOpen()) render(); }
const measYears = () => { const s = {}; s[E.seasonOf(today())] = 1; msRows().forEach((r) => { s[E.seasonOf(r.measured_on)] = 1; }); return Object.keys(s).map(Number).sort((a, b) => b - a); };
const diffTag = (ev, d) => (!d ? '<span class="mtag">初</span>' : d.same ? '<span class="mdf">±0</span>' : '<span class="mdf ' + (d.up ? 'mup' : 'mdn') + '">' + (d.up ? '▲' : '▼') + M.fmt(ev, d.abs) + '</span>');
function vMeas() {
  if (!seeMeas()) return locked('測定記録');
  if (!ms) loadMeas();
  let h = '<h2>測定記録<small>50m走・遠投・球速など。自己ベストを更新すると🏆がつきます</small></h2><p class="hint" style="margin:0 0 8px">50m走と遠投（直近3か月）はずっと無料です。ほかの種目とすべての記録のグラフは ' + PAY() + '</p>';
  if (isEd()) h += '<button class="btn" data-msbulk style="margin-top:4px">測定会の記録をまとめて入力</button>';
  if (ms && ms.err) return h + '<div class="empty">' + esc(ms.err) + '<br><button class="lnk" data-msreload>もう一度読み込む</button></div>';
  if (!ms || !ms.rows) return h + '<div class="empty">読み込み中…</div>';
  const all = msRows(), ys = measYears(); if (ys.indexOf(MY) < 0) MY = ys[0];
  if (!isEd() && measPerm() === 'self') {
    const me = E.byId(meId());
    if (!me) return h + '<div class="empty">このアカウントは選手とひも付いていません。編集者に、お子さんとのひも付けを依頼してください。</div>';
    return h + '<p class="hint">この閲覧アカウントは ' + esc(me.name) + ' さんの記録だけ見られます。</p>' + measSummary(me.id, true);
  }
  if (!all.length) return h + '<div class="empty">まだ測定記録がありません。' + (isEd() ? '測定会の日に「まとめて入力」から入れるか、選手を押して1件ずつ記録できます。' : '') + '</div>';
  const from = today().slice(0, 8) + '01', pbs = M.recentPBs(all, from);
  if (pbs.length) h += '<h3 class="sub">🏆 今月の自己ベスト更新<small>' + pbs.length + '件</small></h3><div class="mpbs">' + pbs.slice(0, 12).map((r) => { const p = E.byId(r.player_id); return '<button class="mpb" data-msp="' + r.player_id + '" data-msev="' + r.event + '">🏆 ' + pName(p) + '<small>' + esc(M.EV[r.event] ? M.EV[r.event].label : r.event) + ' ' + M.fmt(r.event, r.value) + unitOf(r.event) + '</small></button>'; }).join('') + (pbs.length > 12 ? '<span class="hint" style="align-self:center">ほか' + (pbs.length - 12) + '件</span>' : '') + '</div>';
  h += '<div class="bar2" style="margin-top:18px"><div class="seg">' + ys.map((y) => '<button data-msyear="' + y + '" aria-pressed="' + (MY === y) + '">' + y + '年度</button>').join('') + '</div></div>';
  const yr = all.filter((r) => E.seasonOf(r.measured_on) === MY), evs = M.EVENTS.filter((e) => yr.some((r) => r.event === e.k));
  if (!evs.length) h += '<div class="empty">' + MY + '年度の記録はまだありません。</div>';
  else {
    h += '<h3 class="sub">種目別トップ3<small>' + MY + '年度・選手ごとの一番良い記録</small></h3><div class="mtop">' + evs.map((e) => '<div class="mtev"><div class="mth">' + e.label + '<small>' + e.unit + (e.low ? '・小さいほど良い' : '') + '</small></div>' + M.top(yr, e.k, 3).map((r) => { const p = E.byId(r.player_id); return '<button class="mtr" data-msp="' + r.player_id + '" data-msev="' + e.k + '"><span class="rk r' + r.rank + '">' + r.rank + '</span><span class="info">' + pName(p) + '</span>' + valU(e.k, r.value) + '</button>'; }).join('') + '</div>').join('') + '</div>';
    h += '<h3 class="sub">チーム平均<small>' + MY + '年度・選手ごとの最新の記録</small></h3><div class="tw"><table class="st"><tr><th>種目</th><th>平均</th><th>人数</th></tr>' + evs.map((e) => { const a = M.teamAvg(yr, e.k); return '<tr><td>' + e.label + '</td><td>' + M.fmt(e.k, a.avg) + ' ' + e.unit + '</td><td>' + a.n + '人</td></tr>'; }).join('') + '</table></div>';
  }
  const ps = E.PLAYERS.slice().sort(E.noCmp);
  h += '<h3 class="sub">選手ごとの記録<small>押すと種目ごとのグラフ' + (isEd() ? '・記録の追加' : '') + '</small></h3><div class="glist">' + ps.map((p) => {
    const mine = all.filter((r) => r.player_id === p.id), last = mine.length ? mine[mine.length - 1].measured_on : null;
    const nPb = M.recentPBs(mine, (MY) + '-04-01').filter((r) => E.seasonOf(r.measured_on) === MY).length;
    return '<button class="grow" data-msp="' + p.id + '"><span class="d">' + esc(p.no) + '</span><span class="info"><b>' + esc(p.name) + '</b><small>' + (mine.length ? '記録 ' + mine.length + '件・最後の測定 ' + fmtDate(last) : 'まだ記録がありません') + '</small></span>' + (nPb ? '<span class="qtag">🏆 ' + nPb + '</span>' : '') + '</button>';
  }).join('') + '</div>';
  return h + '<p class="hint">' + (isEd() ? 'トップ3と平均を閲覧アカウントに見せるかは「共有」の「測定記録」で決められます。' : '') + '順位は声かけのきっかけとして使い、記録の伸びをほめてあげてください。</p>';
}
// 選手ひとりの種目ごとの要約（最新・🏆ベスト・前回との差）。開いた種目はグラフと履歴
function measSummary(pid, inline) {
  const rows = ms && ms.rows ? ms.rows.filter((r) => r.player_id === pid) : [];
  const from = msRange === '3m' ? M.monthsAgo(today(), 3) : msRange === '1y' ? M.monthsAgo(today(), 12) : null;
  let h = '<div class="mlist">';
  M.EVENTS.forEach((e) => {
    const s = M.summary(rows, pid, e.k), open = msOpen === e.k && s;
    if (!s) { h += '<div class="mrow none"><span class="mev">' + e.label + '</span><span class="mv">–</span></div>'; return; }
    h += '<button class="mrow" data-msev="' + e.k + '"' + (inline ? ' data-msinline' : '') + ' aria-expanded="' + !!open + '"><span class="mev">' + e.label + '<i>' + (open ? '閉じる' : 'グラフ') + '</i></span><span class="mv">' + valU(e.k, s.last.value) + (s.isBest && s.n > 1 ? '<span class="mbest">🏆ベスト</span>' : '') + '</span>' + diffTag(e.k, s.diff) + '</button>';
    if (!open) return;
    const list = from ? s.list.filter((r) => r.measured_on >= from) : s.list, a = list[0], b = list[list.length - 1];
    let cap = '';
    if (list.length > 1) { const d = M.diff(e.k, b.value, a.value), per = msRange === '3m' ? '3か月' : msRange === '1y' ? '1年' : '最初から'; cap = d.same ? per + 'で変わらず' : per + 'で <b class="' + (d.up ? 'mup' : 'mdn') + '">' + M.fmt(e.k, d.abs) + e.unit + (e.low ? (d.up ? ' 短縮' : ' 遅く') : (d.up ? ' 伸びた' : ' 下がった')) + '</b>'; }
    h += '<div class="mopen"><div class="bar2"><div class="seg">' + [['3m', '3か月'], ['1y', '1年'], ['all', 'すべて']].map((x) => '<button data-msrange="' + x[0] + '"' + (inline ? ' data-msinline' : '') + ' aria-pressed="' + (msRange === x[0]) + '">' + x[1] + '</button>').join('') + '</div><span class="mcap">' + cap + '</span></div>' +
      (list.length ? M.chart(list, e.k) : '<p class="hint">この期間の記録はありません。</p>') +
      '<div class="mhist">' + s.list.slice().reverse().map((r) => '<div class="mh"><span class="d">' + esc(r.measured_on.replace(/-/g, '/')) + '</span><span class="v">' + M.fmt(e.k, r.value) + ' ' + e.unit + (r.pb ? '　🏆自己ベスト更新' : r.first ? '　初めての記録' : '') + '</span>' + (isEd() ? (msDelAsk === r.id ? '<button class="rolebtn del" data-msdel2="' + r.id + '">削除する</button>' : '<button class="rolebtn" data-msdel="' + r.id + '" aria-label="この記録を削除">削除</button>') : '') + '</div>').join('') + '</div></div>';
  });
  return h + '</div><p class="hint">🏆は、それまでの自分の一番を超えた記録です。赤い点が自己ベストを更新した日です。</p>';
}
function measSheet(pid) {
  const p = E.byId(pid); if (!p) return; msCur = pid; curCard = null; if (!ms) loadMeas();
  let h = '<h3>測定記録' + X + '</h3><div class="pl">' + av(p, 'lg') + '<div style="min-width:0"><h4>' + esc(p.name) + '</h4><p>背番号' + esc(p.no) + (p.grade ? '・' + esc(p.grade) : '') + '</p></div></div>';
  if (isEd()) h += '<button class="btn" data-msadd="' + pid + '">＋ 測定を記録する</button>';
  if (ms && ms.err) h += '<div class="empty">' + esc(ms.err) + '</div>';
  else if (!ms || !ms.rows) h += '<div class="empty">読み込み中…</div>';
  else h += measSummary(pid);
  h += '<button class="btn ghost" data-player="' + pid + '">選手カードにもどる</button>';
  openSheet(h, 'meas' + pid);
}
// 1件ずつ記録する
function measForm(pid) {
  const p = E.byId(pid); if (!p) return;
  if (!form || form.kind !== 'mone' || form.pid !== pid) form = { kind: 'mone', pid, ev: msOpen || 'run50', date: today(), val: '' };
  const f = form, e = M.EV[f.ev], s = ms && ms.rows ? M.summary(ms.rows, pid, f.ev) : null;
  openSheet('<h3>測定を記録　' + esc(p.name) + X + '</h3><div class="sl">種目</div><div class="chips">' + M.EVENTS.map((x) => '<button data-msfev="' + x.k + '" aria-pressed="' + (f.ev === x.k) + '">' + x.label + '</button>').join('') + '</div>' +
    '<div class="row2"><label class="fld2">測定日<input type="date" data-f="date" value="' + esc(f.date) + '" max="' + today() + '"></label><label class="fld2">' + e.label + '（' + e.unit + '）<input data-f="val" inputmode="decimal" value="' + esc(f.val) + '" placeholder="' + e.ph + '"></label></div>' +
    (s ? '<p class="hint">これまでのベスト：' + M.fmt(f.ev, s.best.value) + ' ' + e.unit + '（' + fmtDate(s.best.measured_on) + '）・前回：' + M.fmt(f.ev, s.last.value) + ' ' + e.unit + '</p>' : '<p class="hint">この種目は初めての記録です。</p>') +
    '<button class="btn" data-mssave1>保存する</button><button class="btn ghost" data-msp="' + pid + '">もどる</button>', 'mone');
}
// 測定会の日に、コーチがまとめて入力する
function bulkSheet() {
  if (!form || form.kind !== 'mbulk') form = { kind: 'mbulk', ev: 'run50', date: today(), vals: {} };
  if (!ms) loadMeas();
  const f = form, e = M.EV[f.ev], ps = E.PLAYERS.slice().sort(E.noCmp), n = Object.keys(f.vals).filter((k) => String(f.vals[k]).trim()).length;
  let h = '<h3>測定会の記録をまとめて入力' + X + '</h3><div class="sl">種目</div><div class="chips">' + M.EVENTS.map((x) => '<button data-msbev="' + x.k + '" aria-pressed="' + (f.ev === x.k) + '">' + x.label + '</button>').join('') + '</div>' +
    '<label class="fld2">測定日<input type="date" data-f="date" value="' + esc(f.date) + '" max="' + today() + '"></label>' +
    '<div class="sl">' + e.label + '（' + e.unit + (e.low ? '・小さいほど良い' : '') + '）　測った選手だけ入力してください</div><div class="mbulk">';
  if (!ps.length) h += '<p class="hint">選手がまだ登録されていません。</p>';
  ps.forEach((p) => { const s = ms && ms.rows ? M.summary(ms.rows, p.id, f.ev) : null; h += '<label class="mbr"><span class="info"><b>' + pName(p) + '</b><small>' + (s ? 'ベスト ' + M.fmt(f.ev, s.best.value) + '・前回 ' + M.fmt(f.ev, s.last.value) : '初めての記録') + '</small></span><input data-mv="' + p.id + '" inputmode="decimal" value="' + esc(f.vals[p.id] || '') + '" aria-label="' + esc(p.name) + 'の' + e.label + '"><small>' + e.unit + '</small></label>'; });
  h += '</div><button class="btn" data-msbulksave' + (n ? '' : ' disabled') + '>' + (n ? n + '人分を保存する' : '記録を入力してください') + '</button><p class="hint">種目を切り替えると、入力中の値は消えます。続けて別の種目を入れるときは、先に保存してください。</p>';
  openSheet(h, 'mbulk');
}
// 保存した記録のうち、自己ベスト更新になった数
function pbCount(added) { const rows = ms.rows; return added.filter((r) => { const h = M.history(rows, r.player_id, r.event), x = h.find((y) => y.id === r.id); return x && x.pb; }).length; }

/* ---------- 描画 ---------- */
function render() {
  const root = $('#root');
  if (A.screen === 'loading') { root.innerHTML = '<div class="center"><div class="box" style="text-align:center"><h1>TO-DA<small>読み込み中…</small></h1></div></div>'; return; }
  if (A.screen === 'auth') { root.innerHTML = vAuth(); return; }
  if (A.screen === 'onboard') { root.innerHTML = vOnboard(); return; }
  if (A.screen === 'ops') { root.innerHTML = vOps(); return; }
  const vw = !isEd();
  const tabs = [['board', 'ボード', '<path d="M12 3.5l8.5 8.5-8.5 8.5L3.5 12z"/><path d="M12 9.5l2.5 2.5-2.5 2.5L9.5 12z"/>'], ['input', vw ? '試合状況' : 'スコア入力', '<circle cx="12" cy="12" r="8.5"/><path d="M6.3 5.8c2.6 3.4 2.6 9 0 12.4M17.7 5.8c-2.6 3.4-2.6 9 0 12.4"/>'], ['book', 'スコアブック', '<rect x="4.5" y="3.5" width="15" height="17" rx="1"/><path d="M4.5 9h15M4.5 14.5h15M10 3.5v17"/>'], ['stats', '成績', '<path d="M5 19.5v-8M11 19.5v-15M17 19.5v-6M3 19.5h18"/>']];
  const keep = $('#main') ? $('#main').scrollTop : 0, same = root.dataset.view === view, bookScroll = $('.scroll') && root.dataset.view === 'book' ? $('.scroll').scrollLeft : null;
  root.innerHTML = '<div id="app"><header><div class="logo">TO-DA<small>投打</small></div><button class="tn" data-teams aria-label="チームの切り替え">' + esc(A.team.name) + (A.teams.length > 1 ? ' <span aria-hidden="true">▾</span>' : '') + '</button>' + (A.role !== 'viewer' ? '<span class="sv ' + (A.saving === 'ok' ? '' : A.saving) + '"></span><div class="seg" aria-label="表示の切り替え"><button data-role="editor" aria-pressed="' + !A.preview + '">編集</button><button data-role="viewer" aria-pressed="' + A.preview + '">閲覧</button></div>' + (A.preview ? '' : '<button class="gear" data-share>共有</button>') : '') + '<button class="gear" data-menu aria-label="メニュー">≡</button></header><main id="main">' + (view === 'input' ? '' : guideCard()) +
    { board: vBoard, input: vw ? vWatch : vInput, book: vBook, stats: vStats }[view]() + '</main><nav role="tablist" style="grid-template-columns:repeat(' + tabs.length + ',1fr)">' + tabs.map((t) => '<button role="tab" data-v="' + t[0] + '" aria-selected="' + (view === t[0]) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">' + t[2] + '</svg>' + t[1] + '</button>').join('') + '</nav></div>';
  root.dataset.view = view; if (same) $('#main').scrollTop = keep;
  const sc = $('.scroll'); if (sc && view === 'book') { const cur = sc.querySelector('th.cur'); if (same && bookScroll != null) sc.scrollLeft = bookScroll; else if (cur) { const pv = cur.previousElementSibling, nmw = sc.querySelector('th').offsetWidth; sc.scrollLeft = Math.max(0, (pv && pv.cellIndex > 0 ? pv : cur).offsetLeft - nmw); } }
}

/* ---------- 操作 ---------- */
const EDIT = ['qa', 'qaissue', 'qarevoke', 'pitch', 'play', 'now', 'bt', 'bs', 'ef', 'crq', 'crpos', 'crback', 'crok', 'pos', 'back', 'o', 'ok', 'cancel', 'undo', 'steal', 'all', 'base', 'run', 'lim', 'slot', 'assign', 'unassign', 'grip', 'seat', 'seatsave', 'seatreset', 'share', 'member', 'mset', 'mdel', 'invdel', 'newinvite', 'invite', 'invshare', 'perm', 'pstats', 'addplayer', 'editplayer', 'saveplayer', 'delplayer', 'delplayer2', 'fpos', 'fsk', 'startgame', 'gfirst', 'showopl', 'oppsheet', 'saveopp', 'rn', 'subsheet', 'slotrole', 'subin', 'slotpos', 'slotsave', 'oppos', 'oppos2', 'oppbench', 'opbsave', 'opbdel', 'opbadd', 'endgame', 'endgame2', 'delgame', 'delgame2', 'fixpa', 'savepa', 'editgame', 'savemeta', 'import', 'impsrc', 'imppick', 'impcopy', 'impgo', 'dh', 'enddh', 'tbsheet', 'tbset', 'tbgo', 'tbend', 'era', 'ersheet', 'erset', 'pmeas', 'msbulk', 'msbev', 'msbulksave', 'msadd', 'msfev', 'mssave1', 'msdel', 'msdel2'];
document.addEventListener('click', (e) => {
  if (e.target.id === 'sheet') { closeSheet(); return; }
  const t = e.target.closest('button'); if (!t || t.disabled) return; const d = t.dataset, g = E.G;
  if (!isEd() && A.screen === 'app' && EDIT.some((k) => k in d)) return;
  let rec = false; // 試合の記録が変わったら保存する
  if (d.authmode) {
    if (A.authMode === 'recover' && A.user) { const m = d.authmode; act(async () => { await db.signOut(); A.authMode = m; A.screen = 'auth'; }); return; } // 再設定をやめたら、リンクで入った状態も閉じる
    A.authMode = d.authmode; A.msg = '';
  }
  else if ('logout' in d) { closeSheet(); db.signOut().then(() => { A.user = null; A.team = null; A.screen = 'auth'; A.msg = ''; E.setG(null); render(); }); return; }
  else if ('backapp' in d) { A.screen = 'app'; A.msg = ''; }
  else if ('onboard' in d) { closeSheet(); A.screen = 'onboard'; A.msg = ''; A.showCreate = false; }
  else if ('showcreate' in d) { A.showCreate = true; A.msg = ''; }
  else if ('invskip' in d) { setInv(''); A.msg = ''; act(() => enter()); return; }
  else if (d.invite) { inviteSheet(d.invite); return; }
  else if (d.invshare) { const v = A.invites.find((x) => x.code === d.invshare); if (v) navigator.share({ title: 'TO-DAへの招待', text: inviteText(v) }).catch(() => { /* 閉じただけ */ }); return; }
  else if (d.teamOpen) { closeSheet(); const m = A.teams.find((x) => x.team.id === d.teamOpen); if (m && m.team.id !== A.team.id) { act(() => openTeam(m)); return; } }
  else if ('menu' in d) { menuSheet(); return; }
  else if (d.guideclose) { try { localStorage.setItem('toda:guide:' + d.guideclose, '1'); } catch (_) { /* 無視 */ } toast('メニュー「≡」からいつでも見られます'); }
  else if ('ops' in d || 'opsreload' in d) { closeSheet(); openOps(); return; }
  else if (d.opskey) { A.opsKey = d.opskey; }
  else if ('teams' in d) { teamsSheet(); return; }
  else if ('import' in d) { imp = null; importSheet(); return; }
  else if (d.impsrc) { imp = { src: d.impsrc, list: null, pick: {}, copy: imp ? imp.copy : true }; importSheet(); return; }
  else if (d.imppick) { imp.pick[d.imppick] = !imp.pick[d.imppick]; importSheet(); return; }
  else if ('impcopy' in d) { imp.copy = !imp.copy; importSheet(); return; }
  else if ('impgo' in d) {
    const chosen = (imp.list || []).filter((sp) => imp.pick[sp.id] && !alreadyHere(sp)), copy = imp.copy; if (!chosen.length) return;
    act(async () => {
      const add = [];
      for (const sp of chosen) {
        const link = sp.link || sp.id;
        if (!sp.link) await db.setLink(sp.id, link); // 元の選手にも同じ印をつける
        const np = { name: sp.name, no: sp.no, grade: sp.grade, bt: sp.bt, pos: (sp.pos || []).slice(), sk: copy && sp.sk ? sp.sk.slice() : [3, 3, 3, 3, 3, 3], memo: copy && sp.memo ? sp.memo : '', link };
        const id = await db.savePlayer(A.team.id, np);
        if (copy && sp.photo) await db.setPhoto(A.team.id, id, sp.photo);
        add.push(Object.assign({ photo: copy ? sp.photo : null }, np, { id }));
      }
      E.setPlayers(E.PLAYERS.concat(add).sort(E.noCmp)); imp = null; closeSheet(); loadLinked();
    }, chosen.length + '人を追加しました'); return;
  }
  else if ('renameteam' in d) { const name = (form.name || '').trim(); if (!name) return; act(async () => { A.team = await db.updateTeam(A.team.id, { name }); E.setTeamName(name); A.teams.forEach((m) => { if (m.team.id === A.team.id) m.team = A.team; }); closeSheet(); }, 'チーム名を変更しました'); return; }
  else if (d.v) { view = d.v; pending = null; try { history.replaceState(null, '', '#' + view); } catch (_) { /* 無視 */ } }
  else if (d.role) { A.preview = d.role === 'viewer'; closeSheet(); }
  else if (d.year) YEAR = +d.year;
  else if (d.sub) { statSub = d.sub; view = 'stats'; closeSheet(); }
  else if (d.game) { gameSheet(d.game); return; }
  else if ('pickgame' in d) { pickSheet(); return; }
  else if (d.bookgame) { bookGame = d.bookgame === 'live' ? null : d.bookgame; closeSheet(); }
  else if (d.openbook) { bookGame = d.openbook; bookTeam = 1; view = 'book'; closeSheet(); }
  else if (d.cardyear) { cardYear = +d.cardyear; playerSheet(curCard); return; }
  else if (d.cell) { form = null; cellSheet(+d.cell); return; }
  else if (d.fixpa != null) { form = null; fixPaSheet(+d.fixpa); return; }
  else if ('savepa' in d) {
    const c = bookCtx(), f = form; if (!c || !c.g || !f || f.kind !== 'fixpa') return;
    const seq = parseSeq(f.seq); if (seq == null) { toast('守備の流れは 6-3 のように、1〜9の数字で入力してください'); return; }
    if (parseSeq(f.rs) == null) { toast('走者のアウトの守備の流れは 2-6 のように入力してください'); return; }
    const cd = f.code.split(':'), x0 = c.g.pa[f.k], ff = fixFieldPatch(f, x0);
    if (c.live) { // 記録中：その場で直して、いつもの自動保存にのせる
      const pl = Object.assign(ff, { code: cd[0], kk: cd[1] || '', bt: f.bt, seq, note: (f.note || '').trim(), rbi: +f.rbi, reached: +f.reached, outNo: +f.outNo, bs: f.bs || '' });
      if (x0.t === 1 && f.pid && f.pid !== x0.pid) { const p = E.byId(f.pid); if (p) { pl.pid = p.id; pl.name = p.name; } }
      if (!E.correctLive(f.k, pl)) return; const k = f.k; touch(); form = null; render(); cellSheet(k); toast('記録を訂正しました'); return;
    }
    const g2 = JSON.parse(JSON.stringify(c.g)), x = g2.pa[f.k];
    const patch = Object.assign(ff, { code: cd[0], kk: cd[1] || '', bt: f.bt, seq, note: (f.note || '').trim(), rbi: +f.rbi, reached: +f.reached, outNo: +f.outNo, bs: f.bs || '' });
    if (x.t === 1 && f.pid && f.pid !== x.pid) { const p = E.byId(f.pid); if (p) { patch.pid = p.id; patch.name = p.name; } }
    if (!E.correctPa(g2, f.k, patch)) return; const meta = c.meta, k = f.k;
    act(async () => {
      const prev = A.lines.filter((l) => l.game_id === meta.id).map((l) => l.player_id);
      const res = await db.saveGame(meta, g2, E.allLines(g2), { us: E.total(1, g2), them: E.total(0, g2) }, prev);
      const i = A.games.findIndex((x2) => x2.id === meta.id); if (i >= 0) A.games[i] = res.game;
      A.lines = A.lines.filter((l) => l.game_id !== meta.id).concat(res.lines);
      A.states[meta.id] = { state: g2, lineup: (A.states[meta.id] || {}).lineup || null };
      form = null; cellSheet(k);
    }, '記録を訂正しました'); return;
  }
  else if (d.editgame) { form = null; editGameSheet(d.editgame); return; }
  else if ('savemeta' in d) {
    const f = form, g0 = f && A.games.find((x2) => x2.id === f.id); if (!g0) return; const date = f.date || g0.played_on;
    const patch = { opponent: (f.opp || '').trim(), played_on: date, season: E.seasonOf(date), kind: f.type, tournament: (f.tour || '').trim(), venue: (f.venue || '').trim() };
    act(async () => {
      const row = await db.updateGame(g0, patch); const i = A.games.findIndex((x2) => x2.id === row.id); if (i >= 0) A.games[i] = row;
      A.games.sort((a, b) => b.played_on.localeCompare(a.played_on)); A.lines.forEach((l) => { if (l.game_id === row.id) l.season = row.season; });
      if (A.live && A.live.id === row.id) { A.live = row; if (E.G) { E.G.opp = row.opponent; touch(); } }
      closeSheet(); if (view !== 'book') gameSheet(row.id);
    }, '試合の情報を直しました'); return;
  }
  else if (d.team) bookTeam = +d.team;
  else if (d.bteam) boardTeam = +d.bteam;
  else if (d.slotsheet) { const a = d.slotsheet.split(','); form = null; slotSheet(+a[0], +a[1], isEd() ? d.prole : null); return; }
  else if (d.qa) { qaSheet(d.qa); return; }
  else if ('qareload' in d) { qa = null; }
  else if (d.qaissue) { const pid = d.qaissue; act(async () => { await db.qaIssue(pid); qa = Object.assign(await db.qaProgress(A.team.id)); qaSheet(pid); }, '選手コードを発行しました'); return; }
  else if (d.qarevoke) { const pid = d.qarevoke; act(async () => { await db.qaRevoke(pid); qa = await db.qaProgress(A.team.id); qaSheet(pid); }, '選手コードを取り消しました'); return; }
  // ---- 測定記録 ----
  else if ('msreload' in d) { ms = null; }
  else if (d.msyear) MY = +d.msyear;
  else if (d.msp) { if (d.msev) msOpen = d.msev; form = null; msDelAsk = null; measSheet(d.msp); return; }
  else if (d.msrange) { msRange = d.msrange; if ('msinline' in d) { render(); return; } measSheet(msCur); return; }
  else if (d.msev) { msOpen = msOpen === d.msev ? null : d.msev; msDelAsk = null; if ('msinline' in d) { render(); return; } measSheet(msCur); return; }
  else if ('msbulk' in d) { form = null; bulkSheet(); return; }
  else if (d.msbev) { form.ev = d.msbev; form.vals = {}; bulkSheet(); return; }
  else if (d.msadd) { form = null; measForm(d.msadd); return; }
  else if (d.msfev) { form.ev = d.msfev; measForm(form.pid); return; }
  else if (d.msdel) { msDelAsk = d.msdel; measSheet(msCur); return; }
  else if (d.msdel2) { const mid = d.msdel2; act(async () => { await db.measDelete(mid); ms.rows = ms.rows.filter((r) => r.id !== mid); msDelAsk = null; measSheet(msCur); }, '記録を削除しました'); return; }
  else if ('mssave1' in d) {
    const f = form, v = M.parseVal(f.val); if (v == null) { toast('記録は数字で入力してください（例：' + M.EV[f.ev].ph.replace('例：', '') + '）'); return; }
    if (!ms || !ms.rows) { toast('記録を読み込み中です。少し待ってからもう一度押してください'); return; }
    const date = f.date || today(); if (date > today()) { toast('測定日に未来の日付は選べません'); return; }
    act(async () => { const add = await db.measAdd(A.team.id, [{ player_id: f.pid, event: f.ev, value: v, measured_on: date }]); ms.rows = ms.rows.concat(add); const pb = pbCount(add); msOpen = f.ev; form = null; measSheet(f.pid); toast(pb ? '🏆 自己ベスト更新！記録しました' : '記録しました'); }); return;
  }
  else if ('msbulksave' in d) {
    const f = form, rows = [], bad = [];
    if (!ms || !ms.rows) { toast('記録を読み込み中です。少し待ってからもう一度押してください'); return; }
    const date = f.date || today(); if (date > today()) { toast('測定日に未来の日付は選べません'); return; }
    Object.keys(f.vals).forEach((pid) => { const raw = String(f.vals[pid] || '').trim(); if (!raw || !E.byId(pid)) return; const v = M.parseVal(raw); if (v == null) bad.push(E.byId(pid).name); else rows.push({ player_id: pid, event: f.ev, value: v, measured_on: date }); });
    if (bad.length) { toast(bad.join('・') + ' さんの記録が数字になっていません'); return; }
    if (!rows.length) return;
    act(async () => { const add = await db.measAdd(A.team.id, rows); ms.rows = ms.rows.concat(add); const pb = pbCount(add); form = { kind: 'mbulk', ev: f.ev, date: f.date, vals: {} }; bulkSheet(); toast(add.length + '人分を保存しました' + (pb ? '（🏆 自己ベスト更新 ' + pb + '人）' : '')); }); return;
  }
  else if (d.player) { if (d.py) cardYear = +d.py; playerSheet(d.player); return; }
  else if ('close' in d) { closeSheet(); return; }
  else if (d.copy) { navigator.clipboard.writeText(d.copy).then(() => toast('コピーしました'), () => toast('コピーできませんでした。長押しで選択してください')); return; }
  // ---- 記録 ----
  else if (d.pitch) { E.pitch(d.pitch); rec = true; }
  else if (d.play) pending = { code: d.play, bt: E.BUNT[d.play] ? 'B' : d.play === 'SF' ? 'F' : '', bs: '', seq: [], note: '', outs: d.play === 'DP' ? E.defaultDP() : [], runners: E.RUNC[d.play] && g.bases.some((x) => x != null) ? E.defaultRunners(d.play, '', d.play === 'FC' ? E.defaultDP()[0] : null) : null };
  else if (d.now) { E.play({ code: d.now }); rec = true; }
  else if (d.bt) pending.bt = d.bt;
  else if (d.bs != null && pending) { pending.bs = d.bs; if (pending.runners) pending.runners = E.defaultRunners(pending.code, pending.bs); }
  else if (d.fc) { // 野選：アウトになった人。走者がセーフでバッターがアウトなら、記録は「アウト」になる
    if (d.fc === 'B') { pending.code = 'OUT'; pending.runners = E.defaultRunners('E'); toast('バッターがアウトのときは「アウト」として記録します'); }
    else pending.runners = E.defaultRunners('FC', '', d.fc === 'S' ? null : +d.fc);
  }
  else if (d.rn) { const a = d.rn.split(','); pending.runners[+a[0]] = +a[1]; }
  else if (d.pos) pending.seq.push(+d.pos);
  else if ('back' in d) { pending.seq.pop(); if (pending.seq.indexOf(pending.ef) < 0) pending.ef = 0; }
  else if (d.ef) pending.ef = pending.ef === +d.ef ? 0 : +d.ef;
  else if (d.o !== undefined) { const v = d.o === 'B' ? 'B' : +d.o, ix = pending.outs.indexOf(v); if (ix >= 0) pending.outs.splice(ix, 1); else { pending.outs.push(v); if (pending.outs.length > 2) pending.outs.shift(); } }
  else if ('ok' in d) { E.play(pending); pending = null; rec = true; $('#main').scrollTop = 0; }
  else if ('cancel' in d) pending = null;
  else if ('undo' in d) { const l0 = E.LINEUP; E.undo(); if (E.LINEUP !== l0) saveLineup(); rec = true; }
  else if ('steal' in d) { const rs = [0, 1, 2].filter((b) => g.bases[b] != null); if (rs.length === 1) { E.runnerAdv(rs[0], 'SB'); rec = true; } else { stealSheet(); return; } }
  else if (d.all) { E.allAdv(d.all); rec = true; }
  else if (d.base !== undefined) { if (A.live && g && view !== 'book' || (view === 'book' && !bookGame && A.live)) baseSheet(+d.base); return; }
  else if (d.run && E.batTeam() === 0 && (d.run.split(',')[1] === 'out' || d.run.split(',')[2] === 'ER')) { // 自チームの守備：記録してから、だれの守備かを聞く
    const a = d.run.split(','), b = +a[0], r = g.bases[b]; if (r == null) return; closeSheet();
    if (a[1] === 'out') E.runnerOut(b, a[2]); else E.runnerAdv(b, 'ER');
    touch(); render(); form = { kind: 'cred', what: a[1] === 'out' ? 'out' : 'er', why: a[2], b, r, seq: [] }; credSheet(); return;
  }
  else if (d.crq) { if (!form || form.kind !== 'cred') return; form.seq = d.crq.split('-').map(Number); if (E.setRunnerCredit(form.r, form.what, form.seq)) rec = true; closeSheet(); toast('守備の成績に入れました'); }
  else if (d.crpos) { if (!form || form.kind !== 'cred') return; form.seq.push(+d.crpos); if (form.what === 'er') { if (E.setRunnerCredit(form.r, 'er', form.seq)) rec = true; closeSheet(); toast('守備の成績に入れました'); } else { credSheet(); return; } }
  else if ('crback' in d) { form.seq.pop(); credSheet(); return; }
  else if ('crok' in d) { if (!form || form.kind !== 'cred') return; if (E.setRunnerCredit(form.r, form.what, form.seq)) rec = true; closeSheet(); toast('守備の成績に入れました'); }
  else if (d.run) { const a = d.run.split(','); if (a[1] === 'adv') E.runnerAdv(+a[0], a[2]); else if (a[1] === 'back') E.runnerBack(+a[0]); else E.runnerOut(+a[0], a[2]); closeSheet(); rec = true; }
  else if (d.era) { const p = Object.assign({}, PERM(), { era: +d.era }); A.team.perm = p; db.updateTeam(A.team.id, { perm: p }).catch((er) => toast(er.message)); }
  // ---- DH・タイブレーク・自責点 ----
  else if (d.dh) { if (liveG()) return; if (E.setDH(d.dh === '1')) saveLineup(); if (d.dh === '1' && view === 'board') { render(); rosterSheet(10); return; } }
  else if (d.enddh) { if (!E.endDH(+d.enddh)) return; if (d.enddh === '1') saveLineup(); closeSheet(); toast('DHを解除しました'); rec = true; }
  else if ('tbsheet' in d) { form = null; tbSheet(); return; }
  else if (d.tbset) { const a = d.tbset.split(','); form[a[0]] = +a[1]; tbSheet(); return; }
  else if ('tbgo' in d) { const f = form; if (!E.setTb({ bases: f.bases, outs: f.outs, lead: +f.lead })) { toast('攻撃が始まっているので変えられません'); return; } closeSheet(); toast('タイブレーク（' + E.tbText(E.G.tb) + '）にしました'); rec = true; }
  else if ('tbend' in d) { if (E.endTb()) rec = true; closeSheet(); }
  else if (d.ersheet) { erSheet(+d.ersheet); return; }
  else if (d.erset) {
    const a = d.erset.split(','), k = +a[0], c = bookCtx(), er = a[1] === '' ? null : +a[1]; if (!c || !c.g) return;
    if (c.live) { E.correctLive(k, { er }); touch(); render(); erSheet(k); return; }
    const g2 = JSON.parse(JSON.stringify(c.g)), meta = c.meta; E.correctPa(g2, k, { er });
    act(async () => {
      const res = await db.saveGame(meta, g2, E.allLines(g2), { us: E.total(1, g2), them: E.total(0, g2) }, A.lines.filter((l) => l.game_id === meta.id).map((l) => l.player_id));
      const i = A.games.findIndex((x2) => x2.id === meta.id); if (i >= 0) A.games[i] = res.game;
      A.lines = A.lines.filter((l) => l.game_id !== meta.id).concat(res.lines); A.states[meta.id] = { state: g2, lineup: (A.states[meta.id] || {}).lineup || null }; erSheet(k);
    }, '自責点を直しました'); return;
  }
  else if (d.lim) { const v = Math.max(20, Math.min(200, A.team.pitch_limit + +d.lim)); A.team.pitch_limit = v; db.updateTeam(A.team.id, { pitch_limit: v }).catch((er) => toast(er.message)); }
  // ---- 試合の開始・終了・削除 ----
  else if (d.gfirst) form.first = +d.gfirst;
  else if ('showopl' in d) form.showOpl = true;
  else if ('oppsheet' in d) { form = null; oppSheet(); return; }
  else if ('saveopp' in d) {
    const f = form, seen = {};
    for (const o of f.opl) { const q = +o.pos || 0; if (q && seen[q]) { toast(POSL[q] + 'が2人います。守備位置を直してください'); return; } seen[q] = 1; }
    E.G.opl = f.opl.map((o) => ({ n: (o.n || '').trim(), no: (o.no || '').trim(), pos: +o.pos || 0 })); E.G.opb = f.opb.map((o) => Object.assign({ n: (o.n || '').trim(), no: (o.no || '').trim() }, o.used ? { used: 1 } : {})).filter((o) => o.n);
    if (f.opP != null) E.G.opP = (f.opP || '').trim(); closeSheet(); rec = true;
  }
  else if ('opbadd' in d) { form.opb.push({ n: '', no: '' }); if (form.kind === 'opp') { oppSheet(); return; } }
  // ---- 選手交代（打順から） ----
  else if ('subsheet' in d) { orderSheet(d.subsheet === '' ? null : +d.subsheet); return; }
  else if (d.slotrole) { form.role = form.role === d.slotrole ? null : d.slotrole; slotSheet(form.t, form.i); return; }
  else if (d.subin) {
    const f = form, role = f.role === 'DEF' ? '' : f.role; let ok = false;
    if (f.t === 1) { ok = E.subIn(1, f.i, { pid: d.subin }, role); if (ok) saveLineup(); }
    else if (d.subin === 'new') { if (!(f.n || '').trim()) { toast('名前を入力してください'); return; } ok = E.subIn(0, f.i, { n: f.n, no: f.no }, role); }
    else { const b = +d.subin.slice(1), o = (E.G.opb || [])[b]; if (o) ok = E.subIn(0, f.i, { n: o.n, no: o.no, b }, role); }
    if (!ok) { toast('交代できませんでした'); return; }
    toast(E.subText(E.G.subs[E.G.subs.length - 1]) + ' を記録しました'); closeSheet(); rec = true;
  }
  else if (d.seat) { form = null; const a = d.seat.split(','); seatSheet(+a[0], +a[1]); return; }
  else if ('seatreset' in d) { const f = form; if (!f || f.kind !== 'seats') return; f.draft = seatDraft(f.t); f.touched = {}; f.ops = []; seatSheet(f.t, f.focus); return; }
  else if ('seatsave' in d) {
    const f = form; if (!f || f.kind !== 'seats') return; let ok;
    if (f.live) { if (!liveG()) return; ok = E.setSeats(f.t, f.draft.map((x) => x.pos), Object.keys(f.touched).map(Number)); if (ok) rec = true; }
    else { ok = false; f.ops.forEach((op) => { if (E.swapSeat(op[0], op[1])) ok = true; }); }
    if (!ok) { toast('変更する内容がありません'); return; }
    if (f.t === 1) saveLineup(); closeSheet(); toast('守備位置を変更しました');
  }
  else if (d.slotpos) { const f = form, dh0 = E.dhOn(f.t); if (E.swapPos(f.t, f.i, +d.slotpos)) { if (f.t === 1) saveLineup(); touch(); render(); if (dh0 && !E.dhOn(f.t)) { closeSheet(); toast('DHを解除しました。投手も打順に入ります'); return; } } slotSheet(f.t, f.i); return; }
  else if ('slotsave' in d) { const f = form, o = E.G.opl[f.i]; o.n = (f.cn || '').trim(); o.no = (f.cno || '').trim(); closeSheet(); rec = true; }
  else if (d.oppos) { opposSheet(+d.oppos); return; }
  else if (d.oppos2) { const a = d.oppos2.split(','); E.swapPos(0, +a[1], +a[0]); closeSheet(); rec = true; }
  else if (d.oppbench) { form = null; oppBenchSheet(d.oppbench); return; }
  else if ('opbsave' in d) {
    const f = form, n = (f.n || '').trim(); if (!n) { toast('名前を入力してください'); return; }
    if (!E.G.opb) E.G.opb = []; if (f.b === 'new') E.G.opb.push({ n, no: (f.no || '').trim() }); else Object.assign(E.G.opb[+f.b], { n, no: (f.no || '').trim() });
    closeSheet(); rec = true;
  }
  else if ('opbdel' in d) { E.G.opb.splice(+form.b, 1); closeSheet(); rec = true; }
  else if ('startgame' in d) {
    const f = form; act(async () => {
      const date = f.date || today(), oppN = (f.opp || '').trim();
      let opl = f.opl.map((o) => ({ n: (o.n || '').trim(), no: (o.no || '').trim(), pos: +o.pos || 0 })), opP = (f.opP || '').trim(), opb = f.opb.map((o) => ({ n: (o.n || '').trim(), no: (o.no || '').trim() })).filter((o) => o.n);
      { const seen = {}; opl.forEach((o) => { if (o.pos && seen[o.pos]) o.pos = 0; seen[o.pos] = 1; }); }
      if (oppN && !opl.some((o) => o.n)) { // 同じ相手との直近の試合から、相手の打順を引き継ぐ
        const prev = finals().find((x) => x.opponent === oppN);
        if (prev) { try { const ps = A.states[prev.id] || await db.loadState(prev.id); if (ps && ps.state && ps.state.opl) { opl = ps.state.opl.map((o) => ({ n: o.n || '', no: o.no || '', pos: o.pos || 0 })); opP = opP || ps.state.opP || ''; opb = (ps.state.opb || []).map((o) => ({ n: o.n || '', no: o.no || '' })); } } catch (_) { /* 引き継げなくても開始はできる */ } }
      }
      const st = E.newGame({ opp: oppN, first: f.first, opl, opP, opb }); boardTeam = 1;
      st.start = JSON.parse(JSON.stringify(E.LINEUP)); // 先発（出場バランス・試合まとめで使う）
      const meta = { season: E.seasonOf(date), played_on: date, opponent: (f.opp || '').trim(), kind: f.type, first: f.first }, tour = (f.tour || '').trim(), venue = (f.venue || '').trim();
      if (tour) meta.tournament = tour; if (venue) meta.venue = venue; // 空なら送らない（項目が追加される前のデータベースでも試合を始められるように）
      const row = await db.createGame(A.team.id, meta, st, E.LINEUP);
      A.games.unshift(row); A.live = row; A.states[row.id] = { state: JSON.parse(JSON.stringify(st)), lineup: JSON.parse(JSON.stringify(E.LINEUP)) }; form = null; bookGame = null;
    }, '試合を始めました'); return;
  }
  else if ('endgame' in d) { openSheet('<h3>試合を終了しますか？' + X + '</h3><p class="hint" style="margin:0">' + esc(A.team.name) + ' ' + E.total(1) + ' - ' + E.total(0) + ' ' + esc(g.opp || '相手チーム') + '　終了すると、成績とスコアブックが確定して保存されます。</p><button class="btn" data-endgame2>終了して保存する</button><button class="btn ghost" data-close>記録を続ける</button>'); return; }
  else if ('endgame2' in d) { const id = A.live.id; act(async () => { clearTimeout(saveT); dirty = true; await flush({ status: 'final' }); E.setG(null); A.live = null; bookGame = id; view = 'book'; closeSheet(); }, '試合を保存しました'); return; }
  else if (d.delgame) { delSheet(d.delgame); return; }
  else if (d.delgame2) { const id = d.delgame2; act(async () => { clearTimeout(saveT); for (let k = 0; savingNow && k < 50; k++) await new Promise((r) => setTimeout(r, 100)); if (A.live && A.live.id === id) { dirty = false; A.saving = 'ok'; A.live = null; E.setG(null); pending = null; boardTeam = 1; try { localStorage.removeItem('toda:g:' + id); } catch (_) { /* 無視 */ } } await db.deleteGame(id); A.games = A.games.filter((x) => x.id !== id); A.lines = A.lines.filter((l) => l.game_id !== id); delete A.states[id]; if (bookGame === id) bookGame = null; closeSheet(); }, '試合を削除しました'); return; }
  // ---- ボード・選手 ----
  else if (d.slot) { rosterSheet(+d.slot); return; }
  else if (d.assign) {
    const q = d.assign.split(','), pos = +q[0], pid = q[1], s = E.LINEUP.find((x) => x.pos === pos), o = E.LINEUP.find((x) => x.pid === pid), live = A.live && E.G, np = E.byId(pid);
    if (o) {
      if (o !== s) { if (live) { if (pos === 10) { toast('試合中は、守備についている選手をDHにはできません。ベンチの選手を選んでください'); return; } E.swapPos(1, E.LINEUP.indexOf(o), pos); rec = true; } else E.place(pos, pid); }
    } else if (live && np) { E.subIn(1, E.LINEUP.indexOf(s), { pid }, ''); rec = true; } else s.pid = pid;
    saveLineup(); closeSheet();
  }
  else if (d.unassign) { E.LINEUP.find((x) => x.pos === +d.unassign).pid = null; saveLineup(); closeSheet(); }
  else if ('addplayer' in d) { form = null; playerForm(null); return; }
  else if (d.editplayer) { form = null; playerForm(d.editplayer); return; }
  else if (d.fpos) { const q = +d.fpos, ix = form.pos.indexOf(q); if (ix >= 0) form.pos.splice(ix, 1); else form.pos.push(q); playerForm(form.id); return; }
  else if (d.fsk) { const a = d.fsk.split(','); form.sk[+a[0]] = Math.max(1, Math.min(5, form.sk[+a[0]] + +a[1])); playerForm(form.id); return; }
  else if ('saveplayer' in d) {
    const f = form, name = (f.name || '').trim(); if (!name) { toast('名前を入力してください'); return; }
    // 背番号は文字列のまま扱う（"0" と "00" は別の番号）
    const raw = String(f.no == null ? '' : f.no).trim(), no = E.normNo(raw);
    if (raw && no == null) { toast('背番号は数字3けたまでで入力してください（0・00も使えます）'); return; }
    const dup = no != null ? E.sameNo(E.PLAYERS, no, f.id) : null;
    if (dup) { toast('背番号' + no + 'は' + dup.name + 'さんが使っています'); return; }
    act(async () => {
      const p = { id: f.id, name, no: no != null ? no : '0', grade: (f.grade || '').trim(), bt: f.th + '投' + f.ba + '打', pos: f.pos, sk: f.sk, memo: (f.memo || '').trim() };
      const id = await db.savePlayer(A.team.id, Object.assign({}, p, { no: no != null ? no : '' })); const old = E.byId(id);
      if (old) { Object.assign(old, p, { id }); E.PLAYERS.sort(E.noCmp); } else { E.setPlayers(E.PLAYERS.concat([Object.assign({ photo: null }, p, { id })]).sort(E.noCmp)); const s = E.LINEUP.find((x) => !x.pid); if (s) { s.pid = id; saveLineup(); } }
      const wasEdit = !!f.id; closeSheet(); if (wasEdit) setTimeout(() => playerSheet(id), 0);
    }, '保存しました'); return;
  }
  else if ('delplayer' in d) { form.del = true; playerForm(form.id); return; }
  else if ('delplayer2' in d) { const id = form.id; act(async () => { await db.deletePlayer(id); E.setPlayers(E.PLAYERS.filter((p) => p.id !== id)); E.LINEUP.forEach((s) => { if (s.pid === id) s.pid = null; }); saveLineup(); A.lines = A.lines.filter((l) => l.player_id !== id); closeSheet(); }, '選手を削除しました'); return; }
  // ---- 共有設定 ----
  else if ('share' in d) { form = null; shareSheet(); return; }
  else if (d.perm) { const p = Object.assign({}, PERM()); p[d.perm] = !p[d.perm]; A.team.perm = p; shareSheet(); db.updateTeam(A.team.id, { perm: p }).catch((er) => toast(er.message)); return; }
  else if (d.pmeas) { const p = Object.assign({}, PERM(), { meas: d.pmeas }); A.team.perm = p; shareSheet(); db.updateTeam(A.team.id, { perm: p }).catch((er) => toast(er.message)); return; }
  else if (d.pstats) { const p = Object.assign({}, PERM(), { stats: d.pstats }); A.team.perm = p; shareSheet(); db.updateTeam(A.team.id, { perm: p }).catch((er) => toast(er.message)); return; }
  else if ('newinvite' in d) { const f = form; act(async () => { const v = await db.createInvite(A.team.id, { role: f.role, player_id: f.pid || null }); A.invites.push(v); inviteSheet(v.code); }, '招待コードを作りました'); return; }
  else if (d.invdel) { const c = d.invdel; act(async () => { await db.deleteInvite(c); A.invites = A.invites.filter((x) => x.code !== c); shareSheet(); }); return; }
  else if (d.member) { memberSheet(d.member, d.cf); return; }
  else if (d.mset) {
    const a = d.mset.split(','), m = A.members.find((x) => x.user_id === a[0]), nr = a[1]; if (!m || m.role === nr) return;
    act(async () => {
      await db.updateMember(A.team.id, m.user_id, { role: nr }); m.role = nr;
      if (m.user_id === A.user.id) { A.role = nr; A.teams.forEach((x) => { if (x.team.id === A.team.id) x.role = nr; }); }
      if (A.role === 'admin') memberSheet(m.user_id); else { form = null; shareSheet(); }
    }, nr === 'admin' ? '管理者にしました' : '役割を変更しました'); return;
  }
  else if (d.mdel) { const u = d.mdel; act(async () => { await db.removeMember(A.team.id, u); A.members = A.members.filter((x) => x.user_id !== u); form = null; shareSheet(); }, 'メンバーから外しました'); return; }
  else return;
  if (rec) touch();
  render();
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form'); if (!f) return; e.preventDefault(); const kind = f.dataset.form;
  if (kind === 'auth' && A.authMode === 'forgot') {
    const email = $('#f-email').value.trim(); A.msg = '';
    act(async () => {
      try { await db.sendReset(email); A.msg = email + ' 宛てに再設定のメールを送りました。メール内のリンクを開いて、新しいパスワードを決めてください。届かないときは迷惑メールのフォルダも確認してください。'; A.msgOk = true; }
      catch (er) { A.msg = er.message; A.msgOk = false; }
    });
  } else if (kind === 'auth' && A.authMode === 'recover') {
    const pw = $('#f-pw').value, pw2 = $('#f-pw2').value; A.msg = '';
    if (pw !== pw2) { A.msg = '2回入力したパスワードが一致しません。'; A.msgOk = false; render(); return; }
    act(async () => {
      try {
        A.user = await db.updatePassword(pw); A.authMode = 'in';
        try { history.replaceState(null, '', location.pathname); } catch (_) { /* 無視 */ }
        toast('新しいパスワードを保存しました'); await enter();
      } catch (er) { A.msg = er.message; A.msgOk = false; }
    });
  } else if (kind === 'auth') {
    const email = $('#f-email').value.trim(), pw = $('#f-pw').value; A.msg = '';
    act(async () => {
      try {
        if (A.authMode === 'up') { const r = await db.signUp(email, pw, INV ? (invCode() ? inviteUrl(INV) : location.origin + '/?join') : ''); if (r.needConfirm) { A.msg = '確認メールを送りました。メール内のリンクを開いてから、ログインしてください。'; A.msgOk = true; A.authMode = 'in'; return; } A.user = r.user; }
        else A.user = await db.signIn(email, pw);
        await enter();
      } catch (er) { A.msg = er.message; A.msgOk = false; }
    });
  } else if (kind === 'newteam') {
    const name = $('#f-team').value.trim(), sample = $('#f-sample').checked; A.msg = '';
    act(async () => {
      try {
        const t = await db.createTeam(name);
        if (sample) { const ids = []; for (const s of SAMPLE) ids.push(await db.savePlayer(t.id, { name: s[0], no: s[1], grade: s[2], bt: s[3], pos: s[4], sk: s[5], memo: '' })); const order = [3, 5, 7, 4, 2, 1, 0, 6, 8]; await db.updateTeam(t.id, { lineup: order.map((ix) => ({ pid: ids[ix], pos: SAMPLE[ix][4][0] })) }); }
        await enter(t.id);
      } catch (er) { A.msg = er.message; }
    });
  } else if (kind === 'join') {
    const code = normCode($('#f-code').value), dn = $('#f-dn').value.trim(); A.msg = '';
    act(async () => { try { const id = await db.joinTeam(code, dn); setInv(''); await enter(id); } catch (er) { A.msg = er.message; } });
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'memo' && pending) pending.note = e.target.value;
  const k = e.target.dataset && e.target.dataset.f; if (k && form) form[k] = e.target.value; if (form && form.kind === 'fixpa' && (k === 'code' || k === 'bs')) { if (k === 'bs' && form.bs) { form.outNo = '0'; if (+form.reached < 1) form.reached = '1'; } else if (k === 'bs' && +form.reached === 1) form.reached = '0'; fixPaSheet(form.k); } if (k === 'lead' && form && form.kind === 'tb') { form.lead = +form.lead; tbSheet(); }
  const mv = e.target.dataset && e.target.dataset.mv; if (mv && form && form.kind === 'mbulk') { form.vals[mv] = e.target.value; const n = Object.keys(form.vals).filter((x) => String(form.vals[x]).trim()).length, bt = document.querySelector('[data-msbulksave]'); if (bt) { bt.disabled = !n; bt.textContent = n ? n + '人分を保存する' : '記録を入力してください'; } }
  const fo = e.target.dataset && e.target.dataset.fo; if (fo && form && form.opl) { const a = fo.split(','); form.opl[+a[0]][a[1]] = e.target.value; if (a[1] === 'pos' && form.kind === 'opp') oppSheet(); }
  const fb = e.target.dataset && e.target.dataset.fb; if (fb && form && form.opb) { const a = fb.split(','); form.opb[+a[0]][a[1]] = e.target.value; }
});
document.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.seatsel && form && form.kind === 'seats' && isEd()) { const k = +e.target.dataset.seatsel; form.focus = k; seatOp(form, k, +e.target.value); seatSheet(form.t, k); return; }
  if (e.target.dataset && e.target.dataset.mplayer && A.role === 'admin') { const m = A.members.find((x) => x.user_id === e.target.dataset.mplayer), v = e.target.value || null; if (m) act(async () => { await db.updateMember(A.team.id, m.user_id, { player_id: v }); m.player_id = v; memberSheet(m.user_id); }, 'ひも付けを変更しました'); return; }
  if (e.target.id !== 'photo' || !e.target.files[0] || !isEd()) return;
  const pid = e.target.dataset.pid, ros = e.target.dataset.roster, fr = new FileReader();
  const done = (u) => act(async () => { await db.setPhoto(A.team.id, pid, u); E.byId(pid).photo = u; if (ros) rosterSheet(+ros); else playerSheet(pid); }, '写真を保存しました');
  fr.onload = () => { const im = new Image(); im.onload = () => { try { const S = 240, c = document.createElement('canvas'), m = Math.min(im.width, im.height); c.width = c.height = S; c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, S, S); done(c.toDataURL('image/jpeg', .82)); } catch (_) { toast('この画像は読み込めませんでした'); } }; im.onerror = () => toast('この画像は読み込めませんでした'); im.src = fr.result; };
  fr.readAsDataURL(e.target.files[0]);
});
// 打順の入れ替え：⠿ をつまむか、名前を長押しして、入れ替えたい打順の上で離すと2人が入れ替わる。
// ⠿ を押すだけでも選べて、次に押した打順と入れ替わる
let drag = null, lp = null, swapSel = null, noClick = 0;
const orderRows = () => { const l = $('#order'); return l ? [].slice.call(l.children) : []; };
function swapOrder(i, j) {
  swapSel = null; if (i === j || !(i >= 0 && i <= 8 && j >= 0 && j <= 8)) { render(); return; }
  const l = E.LINEUP.slice(), x = l[i]; l[i] = l[j]; l[j] = x; E.setLineup(l); saveLineup(); render(); toast((Math.min(i, j) + 1) + '番と' + (Math.max(i, j) + 1) + '番を入れ替えました');
}
function startDrag(row, y, lpress) { drag = { row, i: +row.dataset.idx, y0: y, moved: false, lp: lpress, tgt: null }; row.classList.add('drag'); if (lpress && navigator.vibrate) navigator.vibrate(15); }
document.addEventListener('pointerdown', (e) => {
  if (!isEd() || drag) return; const row = e.target.closest('#order .orow'); if (!row) return;
  if (e.target.closest('.grip')) { startDrag(row, e.clientY, false); e.preventDefault(); return; }
  if (e.target.closest('.who') && !liveG() && swapSel == null) { const x0 = e.clientX, y0 = e.clientY; lp = { x0, y0, t: setTimeout(() => { lp = null; startDrag(row, y0, true); }, 380) }; }
});
document.addEventListener('pointermove', (e) => {
  if (lp && Math.hypot(e.clientX - lp.x0, e.clientY - lp.y0) > 8) { clearTimeout(lp.t); lp = null; }
  if (!drag) return; const dy = e.clientY - drag.y0; if (Math.abs(dy) > 6) drag.moved = true;
  drag.row.style.transform = 'translateY(' + dy + 'px)'; drag.tgt = null;
  orderRows().forEach((r) => { if (r === drag.row) return; const bx = r.getBoundingClientRect(), on = e.clientY >= bx.top && e.clientY < bx.bottom; r.classList.toggle('tgt', on); if (on) drag.tgt = +r.dataset.idx; });
});
// 長押しで動かしている間は、画面がスクロールしないようにする
document.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (drag || lp) e.preventDefault(); });
function endDrag() {
  if (lp) { clearTimeout(lp.t); lp = null; } if (!drag) return; const d = drag; drag = null;
  noClick = Date.now(); // 離したあとの click で、選手カードが開いたり選択が外れたりしないようにする
  if (d.moved && d.tgt != null) { swapOrder(d.i, d.tgt); return; }
  if (!d.moved && !d.lp) { if (swapSel == null) { swapSel = d.i; render(); toast((d.i + 1) + '番と入れ替える打順を押してください'); } else swapOrder(swapSel, d.i); return; }
  render();
}
document.addEventListener('pointerup', endDrag); document.addEventListener('pointercancel', endDrag);
// 入れ替える打順を選んでいるときは、次に押した行と入れ替える（名前を押しても選手カードは開かない）
document.addEventListener('click', (e) => {
  if (noClick && Date.now() - noClick < 600) { noClick = 0; e.stopPropagation(); e.preventDefault(); return; }
  if (swapSel == null) return; const row = e.target.closest('#order .orow');
  e.stopPropagation(); e.preventDefault(); if (row) swapOrder(swapSel, +row.dataset.idx); else { swapSel = null; render(); }
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.mv) { const ins = [].slice.call(document.querySelectorAll('[data-mv]')), nx = ins[ins.indexOf(e.target) + 1]; e.preventDefault(); if (nx) nx.focus(); else e.target.blur(); return; } // まとめて入力：Enter で次の選手へ
  const g = e.target.closest && e.target.closest('.grip'); if (!g || !isEd() || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  const i = +g.dataset.grip, j = i + (e.key === 'ArrowUp' ? -1 : 1); if (j < 0 || j > 8) return; e.preventDefault();
  const l = E.LINEUP.slice(), x = l[i]; l[i] = l[j]; l[j] = x; E.setLineup(l); saveLineup(); render(); const n = document.querySelector('[data-grip="' + j + '"]'); if (n) n.focus();
});
window.addEventListener('hashchange', () => { const h = (location.hash || '').slice(1); if (A.screen === 'app' && { board: 1, input: 1, book: 1, stats: 1 }[h] && h !== view) { view = h; render(); } });
