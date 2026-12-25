// 開発時の動作確認用。ブラウザのメモリ上だけで動く仮のデータベース（本番ビルドでは使われない）
let uid = null, seq = 1; const id = () => 'm' + (seq++);
const T = { teams: [], players: [], members: [], invites: [], games: [], states: {}, lines: [], users: {} };
const clone = (x) => JSON.parse(JSON.stringify(x));
let authCb = () => {};
export async function init() { return uid ? { id: uid, email: T.users[uid] } : null; }
export function onAuth(cb) { authCb = cb; }
export async function signIn(email, pw) { const u = Object.keys(T.users).find((k) => T.users[k] === email); if (!u) throw new Error('メールアドレスかパスワードが違います。'); uid = u; return { id: uid, email }; }
export async function signUp(email) { uid = id(); T.users[uid] = email; return { user: { id: uid, email }, needConfirm: false }; }
export async function signOut() { uid = null; authCb('SIGNED_OUT', null); }
// ?mock=1&recovery=1 で「メールのリンクから戻ってきた」状態を試せる
export function isRecovery() { return new URLSearchParams(location.search).has('recovery'); }
export function linkError() { return new URLSearchParams(location.search).has('linkerror'); }
export async function sendReset() { /* 仮のデータベースではメールは送らない */ }
export async function updatePassword() { if (!uid) { uid = id(); T.users[uid] = 'test@example.com'; } return { id: uid, email: T.users[uid] }; }
export async function myTeams() {
  const mine = T.members.filter((m) => m.user_id === uid).map((m) => ({ team: clone(T.teams.find((t) => t.id === m.team_id)), role: m.role, player_id: m.player_id, display_name: m.display_name }));
  const owners = mine.map((m) => m.team.created_by);
  const sib = T.teams.filter((t) => owners.indexOf(t.created_by) >= 0 && !mine.some((m) => m.team.id === t.id)).map((t) => ({ team: clone(t), role: 'viewer', player_id: null, display_name: '', sibling: true }));
  return mine.concat(sib);
}
export const TEAM_MAX = 2;
export async function myTeamCount() { return T.teams.filter((t) => t.created_by === uid).length; }
export async function createTeam(name) { if (T.teams.filter((x) => x.created_by === uid).length >= TEAM_MAX) throw new Error('1つのアカウントで作れるチームは2つまでです。3つ目からは、別のアカウントで作ってください。'); const t = { id: id(), created_by: uid, name, pitch_limit: 70, perm: { live: true, stats: 'all', photo: true, skill: false, memo: false }, lineup: [] }; T.teams.push(t); T.members.push({ team_id: t.id, user_id: uid, role: 'admin', player_id: null, display_name: '管理者' }); return clone(t); }
export async function joinTeam(code, name) { const i = T.invites.find((x) => x.code === code.trim().toUpperCase()); if (!i) throw new Error('招待コードが違うか、有効期限が切れています。'); if (T.members.find((m) => m.team_id === i.team_id && m.user_id === uid)) return null; T.members.push({ team_id: i.team_id, user_id: uid, role: i.role, player_id: i.player_id, display_name: name || '' }); return i.team_id; }
export async function loadTeam(tid) { return clone({ team: T.teams.find((t) => t.id === tid), players: T.players.filter((p) => p.team_id === tid), members: T.members.filter((m) => m.team_id === tid), invites: T.invites.filter((m) => m.team_id === tid), games: T.games.filter((g) => g.team_id === tid).reverse(), lines: T.lines.filter((l) => l.team_id === tid) }); }
export async function refresh(tid) { const d = await loadTeam(tid); return { team: d.team, games: d.games, lines: d.lines }; }
export async function updateTeam(tid, patch) { const t = T.teams.find((x) => x.id === tid); Object.assign(t, clone(patch)); return clone(t); }
export async function savePlayer(tid, p) { let r = T.players.find((x) => x.id === p.id); if (!r) { r = { id: id(), team_id: tid, photo: null }; T.players.push(r); } Object.assign(r, clone({ no: /^[0-9]{1,3}$/.test(String(p.no == null ? '' : p.no)) ? String(p.no) : '0', name: p.name, grade: p.grade, bt: p.bt, pos: p.pos, sk: p.sk, memo: p.memo })); if ('link' in p) r.link = p.link || null; return r.id; }
export async function teamPlayers(tid) { return clone(T.players.filter((p) => p.team_id === tid)); }
export async function setLink(pid, link) { T.players.find((x) => x.id === pid).link = link; }
export async function linkedPlayers(links, tid) {
  const mine = T.members.filter((m) => m.user_id === uid).map((m) => m.team_id);
  return clone(T.players.filter((p) => p.link && links.indexOf(p.link) >= 0 && p.team_id !== tid && mine.indexOf(p.team_id) >= 0)
    .map((p) => ({ id: p.id, link: p.link, team_id: p.team_id, no: p.no, team: T.teams.find((t) => t.id === p.team_id).name })));
}
export async function setPhoto(tid, pid, data) { T.players.find((x) => x.id === pid).photo = data; }
export async function deletePlayer(pid) { T.players = T.players.filter((x) => x.id !== pid); }
export async function createGame(tid, meta, state, lineup) { const g = Object.assign({ id: id(), team_id: tid, status: 'live', us: 0, them: 0, pitch: {}, venue: '', tournament: '' }, meta); T.games.push(g); T.states[g.id] = clone({ state, lineup }); return clone(g); }
export async function saveGame(game, state, lines, patch) { const g = T.games.find((x) => x.id === game.id); Object.assign(g, clone(patch)); T.states[g.id].state = clone(state); T.lines = T.lines.filter((l) => l.game_id !== g.id); const rows = lines.map((l) => Object.assign({ game_id: g.id, team_id: g.team_id, season: g.season }, l)); T.lines.push(...clone(rows)); return { game: clone(g), lines: rows }; }
export async function updateGame(game, patch) { const g = T.games.find((x) => x.id === game.id); Object.assign(g, clone(patch)); if (patch.season != null) T.lines.forEach((l) => { if (l.game_id === g.id) l.season = patch.season; }); return clone(g); }
export async function loadState(gid) { return T.states[gid] ? clone(T.states[gid]) : null; }
export async function loadStates(ids) { const out = {}; ids.forEach((id) => { if (T.states[id]) out[id] = clone(T.states[id]); }); return out; }
const BOOKS = {};
export async function bookGet(pid) { return BOOKS[pid] ? clone(BOOKS[pid]) : null; }
export async function bookSave(tid, pid, row) { BOOKS[pid] = clone(row); }
const GROWTH = {};
export async function growthGet(pid, season) { return GROWTH[pid + season] ? clone(GROWTH[pid + season]) : null; }
export async function growthSave(tid, pid, season, row) { GROWTH[pid + season] = clone(row); }
export async function deleteGame(gid) { T.games = T.games.filter((g) => g.id !== gid); T.lines = T.lines.filter((l) => l.game_id !== gid); }
export async function createInvite(tid, inv) { const r = { code: 'CODE' + id().toUpperCase() + 'XYZ', team_id: tid, role: inv.role, player_id: inv.player_id || null, label: inv.label || '' }; T.invites.push(r); return clone(r); }
export async function deleteInvite(code) { T.invites = T.invites.filter((x) => x.code !== code); }
export async function updateMember(tid, u, patch) { Object.assign(T.members.find((m) => m.team_id === tid && m.user_id === u), patch); }
export async function removeMember(tid, u) { T.members = T.members.filter((m) => !(m.team_id === tid && m.user_id === u)); }
// Q&A の学習記録（確認用の仮データ。選手コードを発行した最初の選手に記録が付く）
const QA = { links: [], rows: [] };
export async function qaProgress(tid) { return clone({ rows: QA.rows.filter((r) => T.players.find((p) => p.id === r.player_id && p.team_id === tid)), links: QA.links.filter((l) => l.team_id === tid) }); }
export async function qaIssue(pid) {
  const A2 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 8; i++) code += A2[Math.floor(Math.random() * 32)];
  const tid = T.players.find((p) => p.id === pid).team_id; QA.links = QA.links.filter((l) => l.player_id !== pid).concat({ player_id: pid, team_id: tid, code, created_at: new Date().toISOString() });
  if (!QA.rows.length) QA.rows.push({ player_id: pid, nickname: 'たろう', xp: 380, linked_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    data: { days: ['2026-12-01', '2026-12-05', '2026-12-10'], badges: { a: 1, b: 1, c: 1 }, sum: { v: 1, rank: '⚾ ベンチ入り', all: [42, 161], weak: 6, cat: { B: [12, 28], P: [5, 21], R: [9, 24], F: [6, 26], I: [2, 22], G: [5, 19], U: [3, 21] } } } });
  return code;
}
export async function qaRevoke(pid) { QA.links = QA.links.filter((l) => l.player_id !== pid); }
// 測定記録（確認用。?mock=1&meas=1 でサンプルの記録が入る）
let MS = [];
export async function measList(tid) {
  if (!MS.length && new URLSearchParams(location.search).has('meas')) {
    const ps = T.players.filter((p) => p.team_id === tid), on = (m, d) => '2026-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    ps.forEach((p, i) => {
      const k = (i % 5) * 0.12;
      [[5, 10], [7, 12], [9, 20], [12, 6]].forEach((md, j) => {
        MS.push({ id: id(), team_id: tid, player_id: p.id, event: 'run50', value: Math.round((9.4 - j * 0.25 - k + (j === 2 ? 0.2 : 0)) * 100) / 100, measured_on: on(md[0], md[1]), note: '', created_at: on(md[0], md[1]) + 'T10:00:00' });
        MS.push({ id: id(), team_id: tid, player_id: p.id, event: 'throw', value: Math.round((32 + j * 3 + (i % 4) * 2.5) * 10) / 10, measured_on: on(md[0], md[1]), note: '', created_at: on(md[0], md[1]) + 'T10:00:01' });
      });
      if (i < 6) MS.push({ id: id(), team_id: tid, player_id: p.id, event: 'pitch', value: 78 + i * 3, measured_on: on(12, 6), note: '', created_at: on(12, 6) + 'T10:00:02' });
    });
  }
  return clone(MS.filter((r) => r.team_id === tid));
}
export async function measAdd(tid, rows) { const add = rows.map((r) => Object.assign({ id: id(), team_id: tid, note: '', created_at: new Date().toISOString() }, r)); MS.push(...clone(add)); return clone(add); }
export async function measDelete(mid) { MS = MS.filter((r) => r.id !== mid); }
// 運営ダッシュボード：?mock=1&op=1 のときだけ運営として扱う
export async function isOperator() { return new URLSearchParams(location.search).has('op'); }
export async function opsDashboard() {
  if (!new URLSearchParams(location.search).has('op')) throw new Error('運営ダッシュボードは、運営のアカウントだけが見られます。');
  const now = Date.now(), day = 864e5, mon = new Date(now); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const weeks = Array.from({ length: 12 }, (_, i) => ({ week: new Date(mon.getTime() - (11 - i) * 7 * day).toISOString().slice(0, 10), users: [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 5, 3][i], teams: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 1][i], games: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 2][i] }));
  const tm = (name, d, a, e, v, p, g, m, op) => ({ name, created_at: new Date(now - d * day).toISOString(), operator: !!op, admins: a, editors: e, viewers: v, players: p, games: g, measurements: m, last_activity: new Date(now - Math.max(0, d - 2) * day).toISOString() });
  return { generated_at: new Date().toISOString(), totals: { users: 11, users_confirmed: 10, users_no_team: 2, active_7d: 6, active_30d: 9, new_users_30d: 11, teams: 4, teams_with_games: 3, new_teams_30d: 4, players: 58, games: 6, games_final: 5, games_30d: 6, admins: 4, editors: 2, viewers: 5 }, weeks, teams: [tm('東小ファイターズ', 1, 1, 0, 0, 12, 0, 0), tm('WISEベースボール 低学年', 9, 1, 1, 2, 14, 1, 8, 1), tm('WISEベースボール 高学年', 10, 1, 1, 3, 18, 4, 24, 1), tm('テスト', 18, 1, 0, 0, 12, 1, 0, 1)] };
}
