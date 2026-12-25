// 試合まとめ・出場バランス・卒団ブック・成長シートの画面
// 4月（2027年度）から有料になる部分には印を付ける。それまではすべて無料で使える（ここでは制限をかけない）
import * as E from './engine.js';
import * as M from './measure.js';
import * as S from './story.js';
import * as G from './growth.js';
import { jpegPdf } from './pdf.js';
import * as Art from './art.js';

export const PAY = (t) => '<span class="pay">' + (t || '4月から有料') + '</span>';
const FAM = { full: 'フルネーム', family: '名字だけ', no: '背番号だけ' };
const NAMEKEY = { 1: '投手', 2: '捕手', 3: '一塁手', 4: '二塁手', 5: '三塁手', 6: '遊撃手', 7: '外野手', 8: '外野手', 9: '外野手' };

export function createExtras(ctx) {
  const { A, db, openSheet, sheetOpen, sheetKey, toast, esc, X, isEd, finals, render, years, seasonLine, SKL, QA_CAT, POSL } = ctx;
  let cur = null; // 開いている画面の状態
  let U = { official: false, grade: '', tab: 'n' }; // 出場バランスの絞り込み
  let busy = false;
  const perm = () => A.team.perm || {};
  const colorKey = () => (Art.COLORS[perm().color] ? perm().color : 'green');
  const nameMode = () => (FAM[perm().sharename] ? perm().sharename : 'full');
  const chips = (act, list, on) => '<div class="chips">' + list.map(([v, l]) => '<button data-x="' + act + '" data-xv="' + esc(v) + '" aria-pressed="' + (on === v) + '">' + l + '</button>').join('') + '</div>';
  // 閉じたり別の画面を開いたりしたあとに、読み込みが終わっても開き直さない
  const gone = (c, key) => { if (c.key && (!sheetOpen() || sheetKey().indexOf(c.key) !== 0)) return true; c.key = key; return false; };
  const colorChips = () => '<div class="sl">チームカラー ' + PAY('緑以外は4月から有料') + '</div><div class="chips">' + Object.keys(Art.COLORS).map((k) => '<button data-x="color" data-xv="' + k + '" aria-pressed="' + (colorKey() === k) + '"><i class="dot" style="background:' + (k === 'stripe' ? 'repeating-linear-gradient(90deg,#fff 0 3px,#15171c 3px 4px)' : Art.COLORS[k].top) + '"></i>' + Art.COLORS[k].label + '</button>').join('') + '</div>';

  async function savePerm(patch) {
    const p = Object.assign({}, A.team.perm, patch);
    A.team = await db.updateTeam(A.team.id, { perm: p });
    A.teams.forEach((m) => { if (m.team.id === A.team.id) m.team = A.team; });
  }
  // 終わった試合の記録をまとめて読み込む（読み込んだ分は A.states に置く）
  async function states(games) {
    const need = games.filter((g) => !A.states[g.id]);
    if (need.length) { const got = await db.loadStates(need.map((g) => g.id)); need.forEach((g) => { A.states[g.id] = got[g.id] || false; }); }
    return games.filter((g) => A.states[g.id] && A.states[g.id].state).map((g) => ({ game: g, g: A.states[g.id].state, lineup: A.states[g.id].lineup }));
  }

  /* ---------- 画像・PDF を渡す ---------- */
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  const canShare = (file) => !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const outButtons = (file, what) => (canShare(file) ? '<button class="btn" data-x="share">LINEなどに送る</button>' : '') + '<button class="btn ' + (canShare(file) ? 'ghost' : '') + '" data-x="save">' + what + 'を保存する</button>';
  const safe = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, '_');

  /* ================= 試合まとめ ================= */
  async function openSummary(id) {
    const game = A.games.find((g) => g.id === id); if (!game) return;
    cur = { kind: 'sum', id, comment: game.comment || '', file: null, url: '', note: '読み込み中…' }; paintSum();
    try { const list = await states([game]); if (!list.length) { cur.note = 'この試合のスコアブックが保存されていないため、まとめを作れません。'; return paintSum(); } await buildSummary(); }
    catch (e) { cur.note = e.message || '作れませんでした'; paintSum(); }
  }
  async function buildSummary() {
    const me = cur, game = A.games.find((g) => g.id === me.id), st = A.states[game.id], g = st.state, mode = nameMode();
    const players = E.PLAYERS.slice(), disp = {}; players.forEach((p) => { disp[p.id] = S.shortName(p, mode); });
    const order = (x) => String(x.played_on) + String(x.created_at || '');
    const prior = {}; finals().filter((x) => x.id !== game.id && order(x) < order(game)).forEach((x) => A.lines.forEach((l) => { if (l.game_id !== x.id || !l.pa) return; const r = prior[l.player_id] || (prior[l.player_id] = { g: 0, h: 0 }); r.g++; r.h += l.h; }));
    const rows = S.gameRows(g, st.lineup, players).map((r) => Object.assign(r, { name: disp[r.pid] }));
    const d = new Date(game.played_on + 'T00:00:00');
    const data = {
      pal: Art.colorOf(colorKey()), mode, us: A.team.name, them: game.opponent || '相手チーム', first: !!g.first,
      when: d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日（' + '日月火水木金土'[d.getDay()] + '）　' + [game.tournament || game.kind, game.venue].filter(Boolean).join('　'),
      headline: S.headline(g), ls: S.lineScore(g), scenes: S.highlights(g, players, prior).map((s) => Object.assign(s, { name: disp[s.pid] })),
      rows, all: rows.length > 0 && rows.length === players.length, comment: me.comment.trim(),
    };
    me.note = '画像を作っています…'; paintSum();
    await Art.loadFonts(JSON.stringify(data));
    const blob = await Art.toBlob(Art.drawSummary(data), 'image/png');
    if (cur !== me) return;
    if (me.url) URL.revokeObjectURL(me.url);
    me.file = new File([blob], safe('試合まとめ_' + game.played_on + '_' + data.them) + '.png', { type: 'image/png' }); me.url = URL.createObjectURL(blob); me.note = ''; paintSum();
  }
  function paintSum() {
    const c = cur; if (!c || c.kind !== 'sum' || gone(c, 'xsum' + c.id)) return;
    openSheet('<h3>試合まとめ' + X + '</h3><p class="hint" style="margin:0 0 10px">スコア・今日の場面・出場した選手を1枚の画像にします。LINEで保護者に送れます。' + PAY('4月から無料は最初の3試合まで') + '</p>' +
      (c.note ? '<div class="empty">' + esc(c.note) + '</div>' : '<img class="shot" src="' + c.url + '" alt="試合まとめの画像">' + outButtons(c.file, '画像')) +
      '<label class="fld2">監督・コーチからひとこと（なくてもOK）<textarea data-xf="comment" maxlength="120" placeholder="例：最後まで声が出ていました。次もいきましょう。">' + esc(c.comment) + '</textarea></label><button class="btn ghost" data-x="comment">ひとことを画像に入れる</button>' +
      '<div class="sl">選手の名前の出し方</div>' + chips('sname', Object.entries(FAM), nameMode()) + colorChips() +
      '<p class="hint">個人の三振・エラー・失点は、この画像には出しません。</p>', 'xsum' + c.id);
  }

  /* ================= 出場バランス（編集者だけ） ================= */
  function vUsage(year) {
    const all = finals().filter((g) => g.season === year), gs = U.official ? all.filter((g) => g.kind === '公式戦' || g.kind === '大会') : all;
    let h = '<h2>出場バランス<small>監督・コーチだけに表示</small></h2><p class="hint" style="margin:0 0 8px">守備についたイニングを、交代・守備変更の記録から自動で数えます。よい悪いの判定はしません。<br>' + PAY('4月から無料は直近の1試合だけ') + ' すべての試合と絞り込みは有料になります。</p>';
    const grades = Array.from(new Set(E.PLAYERS.map((p) => p.grade).filter(Boolean))).sort();
    h += '<div class="chips"><button data-x="official" aria-pressed="' + U.official + '">公式戦・大会だけ</button>' + grades.map((g) => '<button data-x="grade" data-xv="' + esc(g) + '" aria-pressed="' + (U.grade === g) + '">' + esc(g) + '</button>').join('') + '</div>';
    if (!gs.length) return h + '<div class="empty">' + (U.official ? 'この年度の公式戦・大会の記録はまだありません。' : 'この年度の終わった試合はまだありません。') + '</div>';
    const wait = gs.filter((g) => A.states[g.id] === undefined || A.states[g.id] === null);
    if (wait.length) { if (!busy) { busy = true; states(gs).then(() => { busy = false; render(); }, (e) => { busy = false; toast(e.message || '読み込めませんでした'); }); } return h + '<p class="hint">試合の記録を読み込み中…</p>'; }
    const list = gs.filter((g) => A.states[g.id] && A.states[g.id].state).map((g) => ({ game: g, g: A.states[g.id].state, lineup: A.states[g.id].lineup }));
    const u = S.usage(list, E.PLAYERS), byId = {}; E.PLAYERS.forEach((p) => { byId[p.id] = p; });
    const rows = u.rows.filter((r) => !U.grade || byId[r.pid].grade === U.grade).sort((a, b) => a.innings - b.innings);
    const max = Math.max(1, ...u.rows.map((r) => r.innings));
    h += '<div class="seg utab">' + [['n', '出場の多さ'], ['p', '守った位置']].map(([v, l]) => '<button data-x="utab" data-xv="' + v + '" aria-pressed="' + (U.tab === v) + '">' + l + '</button>').join('') + '</div>';
    if (U.tab === 'n') {
      h += '<p class="hint">' + u.games + '試合・守備' + u.innings + 'イニング。出場の少ない順</p>';
      if (u.games >= 3) rows.filter((r) => r.recent <= 2).slice(0, 3).forEach((r) => { h += '<p class="flag">' + esc(byId[r.pid].name) + ' さんは、最近3試合の守備が合計' + r.recent + 'イニングです。</p>'; });
      h += rows.map((r) => { const p = byId[r.pid]; return '<div class="urow"><div class="uh"><b class="num">' + esc(p.no) + '</b><span>' + esc(p.name) + '<small>' + esc(p.grade || '') + '</small></span><em><b class="num">' + r.innings + '</b>イニング<small>' + r.games + '試合</small></em></div><div class="ubar"><i style="width:' + Math.round(r.innings / max * 100) + '%"></i></div><p>' + Object.keys(r.pos).sort((a, b) => r.pos[b] - r.pos[a]).map((q) => E.POS[q] + ' ' + r.pos[q] + '回').join('　') + '</p></div>'; }).join('');
    } else {
      const top = Math.max(1, ...u.rows.map((r) => Math.max(0, ...Object.values(r.pos))));
      h += '<p class="hint">数字は、守ったイニングの数です。</p><div class="tw"><table class="st umap"><tr><th>選手</th>' + S.POS9.map((q) => '<th>' + E.POS[q] + '</th>').join('') + '</tr>' + rows.map((r) => '<tr><td>' + esc(byId[r.pid].name) + '</td>' + S.POS9.map((q) => { const n = r.pos[q] || 0, a = n ? .18 + n / top * .72 : 0; return '<td' + (n ? ' style="background:rgba(29,70,54,' + a.toFixed(2) + ');color:' + (a > .5 ? '#fff' : 'var(--ink)') + '"' : '') + '>' + (n || '') + '</td>'; }).join('') + '</tr>').join('') + '</table></div>';
      const catchers = u.rows.filter((r) => r.pos[2]).sort((a, b) => b.pos[2] - a.pos[2]);
      if (catchers.length && u.innings >= 10 && catchers[0].pos[2] / u.innings >= .7) h += '<p class="flag">捕手は、' + u.innings + 'イニングのうち' + catchers[0].pos[2] + 'イニングを ' + esc(byId[catchers[0].pid].name) + ' さんが守っています。</p>';
    }
    return h + '<p class="hint">スコア入力で交代・守備変更を記録した試合ほど、正確になります。</p>';
  }

  /* ================= 卒団ブック ================= */
  async function openBook(pid) {
    const p = E.byId(pid); if (!p) return;
    cur = { kind: 'book', pid, loading: true, romaji: '', message: '', signer: '', photo: '', face: { x: .5, y: .35, z: 1 }, agree: false, pages: null, file: null, note: '' }; paintBook();
    const me = cur;
    try { const r = await db.bookGet(pid); if (cur !== me) return; if (r) Object.assign(me, { romaji: r.romaji || '', message: r.message || '', signer: r.signer || '', photo: r.photo || '', face: r.face && r.face.z ? r.face : me.face, agree: !!r.photo }); me.loading = false; paintBook(); }
    catch (e) { me.loading = false; me.note = e.message || '読み込めませんでした'; paintBook(); }
  }
  const saveBook = () => db.bookSave(A.team.id, cur.pid, { romaji: cur.romaji.trim(), message: cur.message.trim(), signer: cur.signer.trim(), photo: cur.photo || null, face: cur.face });
  function paintBook() {
    const c = cur; if (!c || c.kind !== 'book' || gone(c, 'xbook')) return; const p = E.byId(c.pid);
    if (c.loading) return openSheet('<h3>卒団ブック' + X + '</h3><div class="empty">読み込み中…</div>', 'xbook' + c.pid);
    if (c.pages) {
      return openSheet('<h3>' + (c.free ? '簡易版' : '卒団ブック') + X + '</h3>' + c.pages.map((u, i) => '<img class="shot" src="' + u + '" alt="' + (i + 1) + 'ページ目">').join('') + outButtons(c.file, 'PDF') + '<p class="hint">A4で印刷できます。' + (c.free ? '' : '最後のページは、印刷して仲間やコーチが寄せ書きします。') + '</p><button class="btn ghost" data-x="bookback">内容を直す</button>', 'xbookv' + c.pid);
    }
    openSheet('<h3>卒団ブック' + X + '</h3><p class="hint" style="margin:0 0 6px"><b>' + esc(p.name) + '</b>（背番号' + esc(p.no) + '）の記録を、A4の冊子（PDF）にします。</p>' +
      '<label class="fld2">背中のローマ字<input data-xf="romaji" maxlength="14" autocapitalize="characters" value="' + esc(c.romaji) + '" placeholder="例：KITAGAWA"></label>' +
      '<label class="fld2">監督・コーチからのメッセージ<textarea data-xf="message" maxlength="200" placeholder="例：6年間、よくがんばりました。">' + esc(c.message) + '</textarea></label>' +
      '<label class="fld2">差出人<input data-xf="signer" maxlength="30" value="' + esc(c.signer) + '" placeholder="例：監督　山本"></label>' +
      '<div class="sl">表紙の写真（なくてもOK） ' + PAY() + '</div>' +
      (c.photo ? '<canvas id="xcrop" width="397" height="562" aria-label="写真の位置。指で動かせます"></canvas><label class="fld2">大きさ<input type="range" data-xf="zoom" min="1" max="3" step="0.05" value="' + c.face.z + '"></label><p class="hint">写真を指で動かして、顔の位置を合わせます。</p><button class="lnk" data-x="nophoto">写真を外す</button>'
        : '<label class="agree"><input type="checkbox" data-xf="agree"' + (c.agree ? ' checked' : '') + '>写真を使うことに、保護者の同意を得ています</label><label class="up">写真を選ぶ<input type="file" accept="image/*" id="xphoto"></label><p class="hint">縦向き・上半身の写真がおすすめです。写真がないときは、背番号の後ろ姿のイラストになります。</p>') +
      colorChips() +
      '<button class="btn" data-x="make">卒団ブックを作る（4ページ）</button><p class="hint" style="margin:4px 0 10px">' + PAY() + ' 4月からは、有料プランを6か月以上ご利用か、年払いのチームで作れます。</p>' +
      '<button class="btn ghost" data-x="makefree">簡易版を作る（1ページ・ずっと無料）</button><p class="hint" style="margin:4px 0 0">今年度の成績と、TO-DAグリーンの後ろ姿の表紙です。</p>' +
      (c.note ? '<div class="empty">' + esc(c.note) + '</div>' : ''), 'xbook' + c.pid);
    drawCrop();
  }
  let cropImg = null;
  async function drawCrop() {
    const cv = document.getElementById('xcrop'); if (!cv || !cur || !cur.photo) return;
    if (!cropImg || cropImg.src !== cur.photo) cropImg = await Art.loadImage(cur.photo);
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, f = cur.face, s = Math.max(W / cropImg.width, H / cropImg.height) * f.z, w = cropImg.width * s, h = cropImg.height * s;
    const x = Math.min(0, Math.max(W - w, W / 2 - f.x * w)), y = Math.min(0, Math.max(H - h, H * .33 - f.y * h));
    c.clearRect(0, 0, W, H); c.drawImage(cropImg, x, y, w, h);
    c.fillStyle = 'rgba(4,8,16,.55)'; c.fillRect(0, H * .76, W, H * .24); c.fillStyle = '#fff'; c.font = '700 16px sans-serif'; c.textAlign = 'center'; c.fillText('この下は名前が重なります', W / 2, H * .87);
    c.strokeStyle = '#f0c75e'; c.lineWidth = 2; c.strokeRect(11, 11, W - 22, H - 22);
  }
  // 選手の通算・年度ごと・忘れられない試合
  async function career(pid) {
    const p = E.byId(pid), games = finals().slice().sort((a, b) => String(a.played_on).localeCompare(String(b.played_on))), list = await states(games);
    const lineOf = {}; A.lines.forEach((l) => { if (l.player_id === pid) lineOf[l.game_id] = l; });
    const now = E.seasonOf(new Date().toISOString().slice(0, 10)), gm = /(\d)\s*年/.exec(p.grade || ''), byYear = {}, total = { g: 0, ab: 0, h: 0, rbi: 0, sb: 0 };
    games.forEach((g) => { const l = lineOf[g.id]; if (!l || (!l.pa && !l.run && !l.sb)) return; const y = byYear[g.season] || (byYear[g.season] = { season: g.season, g: 0, ab: 0, h: 0, rbi: 0, sb: 0 }); [y, total].forEach((r) => { r.g++; r.ab += l.ab; r.h += l.h; r.rbi += l.rbi; r.sb += l.sb; }); });
    let byGrade = !!gm;
    const years = Object.keys(byYear).map(Number).sort((a, b) => a - b).map((s) => { const n = gm ? +gm[1] - (now - s) : 0; if (n < 1) byGrade = false; return Object.assign(byYear[s], { label: n >= 1 ? n + '年生' : s + '年度' }); });
    const u = S.usage(list, E.PLAYERS), mine = u.rows.find((r) => r.pid === pid);
    return { p, list, years, total, byGrade, pos: mine ? mine.posGames : {} };
  }
  function memorable(cr, mode) {
    const pid = cr.p.id, picks = [], used = new Set(); let hits = 0, first = null, hr = null, last = null;
    cr.list.forEach((it) => {
      const pas = it.g.pa.filter((x) => x.t === 1 && x.pid === pid && x.code !== 'TB');
      pas.forEach((x) => { if (E.HITN[x.code]) { hits++; if (!first) first = { it, x }; if (x.code === 'HR' && !hr) hr = { it, x, n: hits }; } });
      if (pas.length) last = { it, x: pas[pas.length - 1], pas };
    });
    const inn = (it, x) => x.inn + '回' + ((it.g.first ? 0 : 1) ? '裏' : '表');
    const dir = (x) => (x.seq && x.seq[0] ? E.POSL[x.seq[0]] : '');
    const to = (x) => (dir(x) ? dir(x) + 'への' : '') + E.CODE[x.code][1];
    const add = (title, m, text) => { if (!m || used.has(m.it.game.id)) return; used.add(m.it.game.id); const g = m.it.g, gm = m.it.game, d = new Date(gm.played_on + 'T00:00:00');
      picks.push({ title, date: d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(), sort: gm.played_on, kind: gm.tournament || gm.kind || '', dir: m.x.seq && m.x.seq[0], hr: m.x.code === 'HR', ls: S.lineScore(g), us: A.team.name, them: gm.opponent || '相手チーム', first: !!g.first, text }); };
    if (first) add('はじめてのヒット', first, inn(first.it, first.x) + '、' + to(first.x) + '。' + (cr.total.h > 1 ? cr.total.h + '本のヒットは、ここから始まった。' : '忘れられない1本。'));
    if (hr) add('はじめてのホームラン', hr, inn(hr.it, hr.x) + '、' + to(hr.x) + '。通算' + hr.n + '本目のヒットが、初めてフェンスを越えた。');
    if (last) { const ab = last.pas.filter((x) => !({ BB: 1, IBB: 1, HBP: 1, SAC: 1, SQZ: 1, SF: 1, CI: 1 })[x.code]).length, h = last.pas.filter((x) => E.HITN[x.code]).length, lh = last.pas.filter((x) => E.HITN[x.code]).pop(), m = { it: last.it, x: lh || last.x }; add('最後の試合', m, (ab ? ab + '打数' + h + '安打。' : '') + (lh ? '最後のヒットは、' + to(lh) + '。' : '最後の打席まで、しっかり立った。')); }
    return picks;
  }
  async function make(free) {
    const me = cur; if (busy) return; busy = true;
    try {
      toast('作っています…（少しお待ちください）');
      await saveBook();
      const cr = await career(me.pid), p = cr.p, team = A.team.name, key = free ? 'green' : colorKey(), pal = Art.colorOf(key);
      const main = Array.from(new Set(p.pos.map((q) => NAMEKEY[q]))).slice(0, 2).join('・');
      const nowS = E.seasonOf(new Date().toISOString().slice(0, 10));
      const span = cr.years.length > 1 ? cr.years[0].season + ' – ' + cr.years[cr.years.length - 1].season : String(cr.years.length ? cr.years[0].season : nowS);
      const ms = await db.measList(A.team.id).catch(() => []);
      const meas = ['run50', 'throw'].map((ev) => { const r = ms.filter((x) => x.player_id === me.pid && x.event === ev).sort((a, b) => String(a.measured_on).localeCompare(String(b.measured_on))); if (!r.length || !M.EV[ev]) return null; const a = r[0].value, b = r[r.length - 1].value, diff = Math.round((b - a) * 100) / 100; return { label: M.EV[ev].label, value: M.fmt(ev, b), unit: M.EV[ev].unit, diff: ev === 'run50' ? (diff < 0 ? (-diff).toFixed(2) + '秒速くなった' : '') : (diff > 0 ? M.fmt(ev, diff) + M.EV[ev].unit + 'のびた' : '') }; }).filter(Boolean);
      const games = memorable(cr);
      await Art.loadFonts(JSON.stringify([team, p.name, me.message, me.signer, games, cr.years]));
      const thisY = cr.years.find((y) => y.season === nowS) || { g: 0, ab: 0, h: 0, rbi: 0 };
      const cover = { team, name: p.name, romaji: me.romaji, no: p.no, sub: [main, p.bt].filter(Boolean).join('　'), years: free ? nowS + '年度' : span, pal, stripe: key === 'stripe', free, stats: [['試合', thisY.g], ['打率', E.avg(thisY)], ['安打', thisY.h], ['打点', thisY.rbi]] };
      if (!free && me.photo) { cover.photo = await Art.loadImage(me.photo); cover.face = me.face; }
      const makers = [() => Art.drawCover(cover)];
      if (!free) {
        makers.push(() => Art.drawStats({ pal, total: cr.total, years: cr.years.length ? cr.years : [{ label: nowS + '年度', season: nowS, g: 0, ab: 0, h: 0, rbi: 0, sb: 0 }], byGrade: cr.byGrade, pos: cr.pos, meas, span: 'TO-DAに残った全記録（' + span + '年度）' }));
        if (games.length) makers.push(() => Art.drawGames({ pal, games }));
        makers.push(() => Art.drawMessage({ pal, stripe: key === 'stripe', to: p.name.trim().split(/[\s　]+/).pop(), message: me.message.trim(), signer: me.signer.trim(), romaji: me.romaji, no: p.no }));
      }
      const jpgs = [];
      for (const mk of makers) { const cv = await mk(); const b = await Art.toBlob(cv, 'image/jpeg', .9); jpgs.push({ bytes: new Uint8Array(await b.arrayBuffer()), w: cv.width, h: cv.height, blob: b }); cv.width = cv.height = 1; }
      if (cur !== me) return;
      me.pages = jpgs.map((j) => URL.createObjectURL(j.blob)); me.free = free; me.note = '';
      me.file = new File([jpegPdf(jpgs)], safe((free ? '卒団カード_' : '卒団ブック_') + p.name) + '.pdf', { type: 'application/pdf' });
      paintBook();
    } catch (e) { toast(e.message || '作れませんでした'); }
    finally { busy = false; }
  }
  const drop = () => { if (cur && cur.pages) cur.pages.forEach((u) => URL.revokeObjectURL(u)); };

  /* ================= 成長シート ================= */
  const nowSeason = () => E.seasonOf(M.ymd(new Date()));
  async function openGrowth(pid, season) {
    const p = E.byId(pid); if (!p) return; const y = season || nowSeason();
    cur = { kind: 'growth', pid, season: y, years: [y], loading: true, comment: '', signer: '', saved: '', skill: !!(p.sk && p.sk.length === 6 && perm().skill), meas: [], pages: null, file: null, note: '' }; paintGrowth();
    const me = cur;
    try {
      const [r, ms] = await Promise.all([db.growthGet(pid, y), db.measList(A.team.id)]); if (cur !== me) return;
      if (r) { me.comment = r.comment || ''; me.signer = r.signer || ''; }
      me.saved = growthKey(me); me.meas = ms; me.years = G.seasons(years(), ms, pid, nowSeason()); me.loading = false; paintGrowth();
    } catch (e) { if (cur !== me) return; me.failed = true; me.note = e.message || '読み込めませんでした'; paintGrowth(); }
  }
  const growthKey = (c) => c.comment.trim() + '\n' + c.signer.trim();
  async function saveGrowth(c) {
    const k = growthKey(c); if (k === c.saved) return;
    await db.growthSave(A.team.id, c.pid, c.season, { comment: c.comment.trim(), signer: c.signer.trim() }); c.saved = k;
  }
  function paintGrowth() {
    const c = cur; if (!c || c.kind !== 'growth' || gone(c, 'xgrow')) return; const p = E.byId(c.pid);
    if (c.failed) return openSheet('<h3>成長シート' + X + '</h3><div class="empty">' + esc(c.note) + '</div><button class="btn ghost" data-x="gyear" data-xv="' + c.season + '">もう一度読み込む</button>', 'xgrow' + c.pid);
    if (c.loading) return openSheet('<h3>成長シート' + X + '</h3><div class="empty">読み込み中…</div>', 'xgrow' + c.pid);
    if (c.pages) return openSheet('<h3>成長シート' + X + '</h3><img class="shot" src="' + c.pages[0] + '" alt="' + esc(p.name) + 'さんの成長シート">' + outButtons(c.file, 'PDF') + '<p class="hint">A4・1枚で印刷できます。</p><button class="btn ghost" data-x="growback">内容を直す</button>', 'xgrowv' + c.pid);
    openSheet('<h3>成長シート' + X + '</h3><p class="hint" style="margin:0 0 6px"><b>' + esc(p.name) + '</b>（背番号' + esc(p.no) + '）の1年の成長を、A4・1枚のPDFにします。測定・成績・クイズの記録は自動で入ります。 ' + PAY() + '</p>' +
      (c.years.length > 1 ? '<div class="sl">年度</div>' + chips('gyear', c.years.map((y) => [y, y + '年度']), c.season) : '') +
      '<label class="fld2">コーチからひとこと（なくてもOK）<textarea data-xf="comment" maxlength="200" placeholder="例：冬の素振りの成果が、打球の強さに出ています。">' + esc(c.comment) + '</textarea></label><p class="hint" style="margin:4px 0 0">空のままなら、手書き用の線が入ります。</p>' +
      '<label class="fld2">名前<input data-xf="signer" maxlength="30" value="' + esc(c.signer) + '" placeholder="例：監督　山本"></label>' +
      (p.sk && p.sk.length === 6 ? '<label class="agree" style="margin-top:14px"><input type="checkbox" data-xf="skill"' + (c.skill ? ' checked' : '') + '>スキル（コーチの5段階評価）をのせる</label>' + (perm().skill ? '' : '<p class="hint" style="margin:-4px 0 0">このチームは、スキル評価を保護者に見せない設定です。</p>') : '') +
      colorChips() + '<button class="btn" data-x="makegrow">成長シートを作る</button><p class="hint" style="margin:4px 0 0">コーチメモと、ほかの選手との比較は入りません。</p>', 'xgrow' + c.pid);
  }
  async function makeGrowth() {
    const me = cur; if (busy) return; busy = true;
    try {
      toast('作っています…（少しお待ちください）'); await saveGrowth(me);
      const p = E.byId(me.pid), now = nowSeason(), past = me.season !== now, d = new Date();
      const qa = await db.qaProgress(A.team.id), row = qa.rows.find((r) => r.player_id === me.pid);
      const series = G.series(me.meas, me.pid, me.season, 4), a = seasonLine(me.pid, me.season), b = seasonLine(me.pid, me.season - 1);
      const data = {
        season: me.season, team: A.team.name, name: p.name, no: p.no, main: Art.colorOf(colorKey()).ink,
        sub: [G.gradeAt(p.grade, now, me.season), p.bt, p.pos[0] ? POSL[p.pos[0]] : ''].filter(Boolean).join('・'),
        headline: G.headline(series, a, b), series, measNote: G.measNote(series),
        years: [Object.assign({ season: me.season }, a)].concat(b.g ? [Object.assign({ season: me.season - 1 }, b)] : []),
        skills: me.skill && p.sk && p.sk.length === 6 ? p.sk : null, skLabels: SKL, quiz: G.quiz(row && row.data && row.data.sum, QA_CAT),
        asOf: past ? d.getFullYear() + '年' + (d.getMonth() + 1) + '月の時点' : '', comment: me.comment.trim(), signer: me.signer.trim(),
        made: d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日に作成',
      };
      await Art.loadFonts(JSON.stringify(data) + '成長シートからだ成績四死球振得点学年問マスター');
      if (p.photo) data.photo = await Art.loadImage(p.photo);
      const cv = Art.drawGrowth(data), blob = await Art.toBlob(cv, 'image/jpeg', .92), page = { bytes: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height };
      if (cur !== me) return;
      me.pages = [URL.createObjectURL(blob)]; me.file = new File([jpegPdf([page])], safe('成長シート_' + me.season + '年度_' + p.name) + '.pdf', { type: 'application/pdf' }); paintGrowth();
    } catch (e) { toast(e.message || '作れませんでした'); }
    finally { busy = false; }
  }

  /* ---------- チームカラー・名前の出し方（メニューから） ---------- */
  function openStyle() {
    cur = { kind: 'style' };
    openSheet('<h3>チームカラーと名前の出し方' + X + '</h3><p class="hint" style="margin:0">試合まとめの画像、成長シート、卒団ブックに使います。</p>' + colorChips() + '<div class="sl">試合まとめの選手の名前</div>' + chips('sname', Object.entries(FAM), nameMode()), 'xstyle');
  }
  const repaint = () => { if (!cur) return; if (cur.kind === 'sum') paintSum(); else if (cur.kind === 'book') paintBook(); else if (cur.kind === 'growth') paintGrowth(); else openStyle(); };

  /* ---------- 操作 ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button[data-x]'); if (!t || t.disabled || !isEd()) return;
    const a = t.dataset.x, v = t.dataset.xv, c = cur;
    if (a === 'summary') openSummary(v);
    else if (a === 'book') openBook(v);
    else if (a === 'growth') openGrowth(v);
    else if (a === 'gyear') { if (+v === c.season && !c.failed) return; (c.failed ? Promise.resolve() : saveGrowth(c)).then(() => { if (cur === c) openGrowth(c.pid, +v); }, (err) => toast(err.message || '保存できませんでした')); }
    else if (a === 'makegrow') makeGrowth();
    else if (a === 'growback') { drop(); c.pages = null; paintGrowth(); }
    else if (a === 'style') openStyle();
    else if (a === 'official') { U.official = !U.official; render(); }
    else if (a === 'grade') { U.grade = U.grade === v ? '' : v; render(); }
    else if (a === 'utab') { U.tab = v; render(); }
    else if (a === 'color' || a === 'sname') {
      savePerm(a === 'color' ? { color: v } : { sharename: v }).then(() => { repaint(); if (c.kind === 'sum' && c.url) return buildSummary(); return null; }).catch((err) => toast(err.message));
    }
    else if (a === 'comment') {
      const game = A.games.find((g) => g.id === c.id);
      db.updateGame(game, { comment: c.comment.trim() }).then((g) => { const i = A.games.findIndex((x) => x.id === g.id); if (i >= 0) A.games[i] = g; return buildSummary(); }).then(() => toast('ひとことを入れました'), (err) => toast(err.message));
    }
    else if (a === 'share') { navigator.share({ files: [c.file] }).catch(() => { /* 閉じただけ */ }); }
    else if (a === 'save') download(c.file, c.file.name);
    else if (a === 'nophoto') { c.photo = ''; c.face = { x: .5, y: .35, z: 1 }; saveBook().then(paintBook, (err) => toast(err.message)); }
    else if (a === 'make') make(false);
    else if (a === 'makefree') make(true);
    else if (a === 'bookback') { drop(); c.pages = null; paintBook(); }
  });
  document.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.xf; if (!k || !cur) return;
    if (k === 'agree' || k === 'skill') cur[k] = e.target.checked; else if (k === 'zoom') { cur.face.z = +e.target.value; drawCrop(); } else cur[k] = e.target.value;
  });
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'xphoto' || !e.target.files[0] || !isEd() || !cur) return;
    if (!cur.agree) { toast('先に「保護者の同意を得ています」にチェックを入れてください'); e.target.value = ''; return; }
    const me = cur, url = URL.createObjectURL(e.target.files[0]);
    Art.loadImage(url).then((im) => {
      let max = 1600, data = '';
      do { const k = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); data = cv.toDataURL('image/jpeg', .84); max -= 250; } while (data.length > 850000 && max > 600);
      me.photo = data; me.face = { x: .5, y: .35, z: 1 }; paintBook(); return saveBook();
    }).then(() => toast('写真を保存しました'), (err) => toast(err.message || 'この画像は読み込めませんでした')).then(() => URL.revokeObjectURL(url));
  });
  // 写真の位置を指で動かす
  let drag = null;
  document.addEventListener('pointerdown', (e) => { if (e.target.id !== 'xcrop' || !cur) return; drag = { x: e.clientX, y: e.clientY }; e.target.setPointerCapture(e.pointerId); });
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.target.id !== 'xcrop' || !cropImg) return; const cv = e.target, r = cv.getBoundingClientRect(), k = cv.width / r.width, s = Math.max(cv.width / cropImg.width, cv.height / cropImg.height) * cur.face.z;
    const w = cropImg.width * s, h = cropImg.height * s, clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    cur.face.x = clamp(cur.face.x - (e.clientX - drag.x) * k / w, cv.width / 2 / w, 1 - cv.width / 2 / w);
    cur.face.y = clamp(cur.face.y - (e.clientY - drag.y) * k / h, cv.height * .33 / h, 1 - cv.height * .67 / h);
    drag = { x: e.clientX, y: e.clientY }; drawCrop();
  });
  document.addEventListener('pointerup', () => { drag = null; });

  return { vUsage, openSummary, openBook, openStyle };
}
