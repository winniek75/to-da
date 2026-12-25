// データベース（Supabase）とのやり取り。画面側はここの関数だけを使う
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

// 再設定メールのリンクから開かれたか（ライブラリがURLを読み取って消す前に見ておく）
const openedFromRecovery = /type=recovery/.test(location.hash) || /type=recovery/.test(location.search);
// メールのリンクが期限切れ・使用済みだったとき、Supabase はURLに error_code を付けて戻してくる
const linkFailed = /error_code=/.test(location.hash) || /error_code=/.test(location.search);
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

const MSG = [
  [/Invalid login credentials/i, 'メールアドレスかパスワードが違います。'],
  [/Email not confirmed/i, 'メールの確認がまだです。届いたメールのリンクを開いてからログインしてください。'],
  [/User already registered/i, 'このメールアドレスは登録済みです。ログインしてください。'],
  [/Password should be at least/i, 'パスワードは6文字以上にしてください。'],
  [/New password should be different/i, '今と同じパスワードは使えません。別のパスワードにしてください。'],
  [/Auth session missing|session.*(expired|not found)/i, '再設定のリンクの有効期限が切れています。もう一度「パスワードを忘れた方」からメールを送ってください。'],
  [/only request this after|security purposes/i, '続けて送ることはできません。1分ほど待ってからもう一度お試しください。'],
  [/rate limit|too many/i, '短時間に操作が集中しました。少し待ってからもう一度お試しください。'],
  [/INVITE_INVALID/, '招待コードが違うか、有効期限が切れています。'],
  [/TEAM_LIMIT/, '1つのアカウントで作れるチームは2つまでです。3つ目からは、別のアカウントで作ってください。'],
  [/ADMIN_ROLE_FIXED/, '管理者の役割は、本人だけが変更できます。'],
  [/LAST_ADMIN/, '管理者が1人だけのときは、管理者をおりられません。先に別の人を管理者にしてください。'],
  [/duplicate key/i, 'すでに登録されています。'],
  [/NOT_OPERATOR/, '運営ダッシュボードは、運営のアカウントだけが見られます。'],
  [/row-level security|permission denied/i, 'この操作をする権限がありません。'],
  [/Failed to fetch|NetworkError|fetch failed/i, '通信できませんでした。電波の状態を確認してください。'],
];
function fail(error) {
  const raw = (error && (error.message || error.error_description)) || String(error);
  const hit = MSG.find((m) => m[0].test(raw));
  const e = new Error(hit ? hit[1] : 'エラーが発生しました：' + raw);
  e.raw = raw; throw e;
}
async function q(p) { const { data, error } = await p; if (error) fail(error); return data; }

export async function init() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; }
export function onAuth(cb) { sb.auth.onAuthStateChange((ev, session) => cb(ev, session ? session.user : null)); }
export async function signIn(email, password) { const { data, error } = await sb.auth.signInWithPassword({ email, password }); if (error) fail(error); return data.user; }
// redirect：招待リンクから登録したときは、確認メールのリンクも招待リンク（?join=コード）に戻す
export async function signUp(email, password, redirect) {
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect || location.origin } });
  if (error) fail(error);
  // 確認メールが必要な設定では session が空で返る。登録済みアドレスの場合は identities が空になる
  if (data.user && data.user.identities && data.user.identities.length === 0) fail({ message: 'User already registered' });
  return { user: data.session ? data.user : null, needConfirm: !data.session };
}
export async function signOut() { await sb.auth.signOut(); }
// パスワード再設定：メールを送る → メールのリンクで戻ってきたら新しいパスワードを保存
export function isRecovery() { return openedFromRecovery && !linkFailed; }
export function linkError() { return linkFailed; }
export async function sendReset(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin }); if (error) fail(error); }
export async function updatePassword(password) { const { data, error } = await sb.auth.updateUser({ password }); if (error) fail(error); return data.user; }

// 自分が作ったチームの数（上限は2つ。データベース側でも止めている）
export const TEAM_MAX = 2;
export async function myTeamCount(uid) { const { count, error } = await sb.from('teams').select('id', { count: 'exact', head: true }).eq('created_by', uid); if (error) fail(error); return count || 0; }
export async function myTeams(uid) {
  const rows = await q(sb.from('memberships').select('role,player_id,display_name,teams(*)').eq('user_id', uid).order('created_at'));
  const mine = rows.filter((r) => r.teams).map((r) => ({ team: r.teams, role: r.role, player_id: r.player_id, display_name: r.display_name }));
  // 同じアカウントが作ったもう一方のチーム（高学年・低学年など）は、参加していなくても閲覧できる（RLS が見せる分だけ返る）
  let all = []; try { all = await q(sb.from('teams').select('*').order('created_at')); } catch (_) { all = []; }
  const sib = all.filter((t) => !mine.some((m) => m.team.id === t.id)).map((t) => ({ team: t, role: 'viewer', player_id: null, display_name: '', sibling: true }));
  return mine.concat(sib);
}
export async function createTeam(name) { return q(sb.from('teams').insert({ name }).select().single()); }
export async function joinTeam(code, displayName) {
  const { data, error } = await sb.from('memberships').insert({ invite_code: code.trim().toUpperCase(), display_name: displayName || '' }).select('team_id').single();
  if (error) { if (/duplicate key/i.test(error.message)) return null; fail(error); }
  return data.team_id;
}

function mergePlayers(players, skills, memos, photos) {
  const sk = {}, me = {}, ph = {};
  skills.forEach((r) => { sk[r.player_id] = r.skills; });
  memos.forEach((r) => { me[r.player_id] = r.memo; });
  photos.forEach((r) => { ph[r.player_id] = r.data; });
  // 背番号は文字列で持つ（"0" と "00" を区別するため）。no_label がない古い選手は数字の no を使う
  return players.map((p) => ({ id: p.id, no: p.no_label != null && p.no_label !== '' ? p.no_label : String(p.no), name: p.name, grade: p.grade, bt: p.bt, pos: p.positions || [], sk: sk[p.id] || null, memo: me[p.id] != null ? me[p.id] : null, photo: ph[p.id] || null, link: p.link_id || null }));
}
export async function loadTeam(teamId) {
  const [team, players, skills, memos, photos, members, invites, games, lines] = await Promise.all([
    q(sb.from('teams').select('*').eq('id', teamId).single()),
    q(sb.from('players').select('*').eq('team_id', teamId).order('no')),
    q(sb.from('player_skills').select('player_id,skills').eq('team_id', teamId)),
    q(sb.from('player_memos').select('player_id,memo').eq('team_id', teamId)),
    q(sb.from('player_photos').select('player_id,data').eq('team_id', teamId)),
    q(sb.from('memberships').select('user_id,role,player_id,display_name,created_at').eq('team_id', teamId).order('created_at')),
    q(sb.from('invites').select('*').eq('team_id', teamId).order('created_at')),
    q(sb.from('games').select('*').eq('team_id', teamId).order('played_on', { ascending: false }).order('created_at', { ascending: false })),
    q(sb.from('game_lines').select('*').eq('team_id', teamId)),
  ]);
  return { team, players: mergePlayers(players, skills, memos, photos), members, invites, games, lines };
}
// 閲覧者の自動更新用（軽い読み直し）
export async function refresh(teamId) {
  const [team, games, lines] = await Promise.all([
    q(sb.from('teams').select('*').eq('id', teamId).single()),
    q(sb.from('games').select('*').eq('team_id', teamId).order('played_on', { ascending: false }).order('created_at', { ascending: false })),
    q(sb.from('game_lines').select('*').eq('team_id', teamId)),
  ]);
  return { team, games, lines };
}
export async function updateTeam(teamId, patch) { return q(sb.from('teams').update(patch).eq('id', teamId).select().single()); }

export async function savePlayer(teamId, p) {
  const label = /^[0-9]{1,3}$/.test(String(p.no == null ? '' : p.no)) ? String(p.no) : null;
  const row = { team_id: teamId, no: label ? parseInt(label, 10) : 0, no_label: label, name: p.name, grade: p.grade || '', bt: p.bt || '', positions: p.pos || [] };
  if ('link' in p) row.link_id = p.link || null; // ほかのチームの同じ選手とのひも付け（渡されたときだけ変える）
  let id = p.id;
  if (id) await q(sb.from('players').update(row).eq('id', id));
  else id = (await q(sb.from('players').insert(row).select('id').single())).id;
  await Promise.all([
    q(sb.from('player_skills').upsert({ player_id: id, team_id: teamId, skills: p.sk || [3, 3, 3, 3, 3, 3] })),
    q(sb.from('player_memos').upsert({ player_id: id, team_id: teamId, memo: p.memo || '' })),
  ]);
  return id;
}
export async function setPhoto(teamId, pid, data) {
  if (data) await q(sb.from('player_photos').upsert({ player_id: pid, team_id: teamId, data }));
  else await q(sb.from('player_photos').delete().eq('player_id', pid));
}
// ---- 複数チーム：ほかのチームの選手を写す・同じ選手の成績を合わせる ----
// 写す元のチームの名簿（自分が編集できるチームだけ。RLS で守られている）
export async function teamPlayers(teamId) {
  const [players, skills, memos, photos] = await Promise.all([
    q(sb.from('players').select('*').eq('team_id', teamId).order('no')),
    q(sb.from('player_skills').select('player_id,skills').eq('team_id', teamId)),
    q(sb.from('player_memos').select('player_id,memo').eq('team_id', teamId)),
    q(sb.from('player_photos').select('player_id,data').eq('team_id', teamId)),
  ]);
  return mergePlayers(players, skills, memos, photos);
}
export async function setLink(pid, link) { await q(sb.from('players').update({ link_id: link }).eq('id', pid)); }
// ひも付いた選手が、ほかのチームでどう登録されているか（自分が入っているチームの分だけ返る）
export async function linkedPlayers(links, teamId) {
  if (!links.length) return [];
  const rows = await q(sb.from('players').select('id,link_id,team_id,no,teams(name)').in('link_id', links).neq('team_id', teamId));
  return rows.map((p) => ({ id: p.id, link: p.link_id, team_id: p.team_id, no: p.no, team: p.teams ? p.teams.name : '' }));
}
export async function deletePlayer(pid) { await q(sb.from('players').delete().eq('id', pid)); }

export async function createGame(teamId, meta, state, lineup) {
  const game = await q(sb.from('games').insert(Object.assign({ team_id: teamId, status: 'live' }, meta)).select().single());
  await q(sb.from('game_states').insert({ game_id: game.id, team_id: teamId, state, lineup }));
  return game;
}
const lastPids = {};
// prevIds：この試合ですでに成績が保存されている選手（試合後の訂正で打者を直したとき、外れた選手の成績を0にするため）
export async function saveGame(game, state, lines, patch, prevIds) {
  const prev = prevIds || lastPids[game.id] || [];
  const now = lines.map((l) => l.player_id);
  const zero = prev.filter((id) => now.indexOf(id) < 0).map((id) => ({ player_id: id, pa: 0, ab: 0, h: 0, rbi: 0, run: 0, bb: 0, k: 0, sb: 0 }));
  const rows = lines.concat(zero).map((l) => Object.assign({ game_id: game.id, team_id: game.team_id, season: game.season }, l));
  const [g] = await Promise.all([
    q(sb.from('games').update(patch).eq('id', game.id).select().single()),
    q(sb.from('game_states').update({ state }).eq('game_id', game.id)),
    rows.length ? q(sb.from('game_lines').upsert(rows, { onConflict: 'game_id,player_id' })) : null,
  ]);
  lastPids[game.id] = now;
  return { game: g, lines: rows };
}
// 試合の情報（相手・日付・種類・大会名・会場）を直す。日付で年度が変わったら、成績の年度も合わせる
export async function updateGame(game, patch) {
  const g = await q(sb.from('games').update(patch).eq('id', game.id).select().single());
  if (patch.season != null && patch.season !== game.season) await q(sb.from('game_lines').update({ season: patch.season }).eq('game_id', game.id));
  return g;
}
export async function loadState(gameId) { return q(sb.from('game_states').select('state,lineup').eq('game_id', gameId).maybeSingle()); }
export async function loadStates(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 40) (await q(sb.from('game_states').select('game_id,state,lineup').in('game_id', ids.slice(i, i + 40)))).forEach((r) => { out[r.game_id] = { state: r.state, lineup: r.lineup }; });
  return out;
}
// 卒団ブックの材料（ローマ字・メッセージ・大きい写真）。管理者・編集者だけが読み書きできる
export async function bookGet(pid) { return q(sb.from('player_books').select('romaji,message,signer,photo,face').eq('player_id', pid).maybeSingle()); }
// 成長シートのひとこと（選手・年度ごと。管理者・編集者だけ）
export async function growthGet(pid, season) { return q(sb.from('player_growth').select('comment,signer').eq('player_id', pid).eq('season', season).maybeSingle()); }
export async function growthSave(teamId, pid, season, row) { await q(sb.from('player_growth').upsert(Object.assign({ player_id: pid, season, team_id: teamId, updated_at: new Date().toISOString() }, row))); }
export async function bookSave(teamId, pid, row) { await q(sb.from('player_books').upsert(Object.assign({ player_id: pid, team_id: teamId, updated_at: new Date().toISOString() }, row))); }
export async function deleteGame(id) { await q(sb.from('games').delete().eq('id', id)); }

function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint8Array(10); crypto.getRandomValues(a);
  return Array.from(a, (x) => abc[x % abc.length]).join('');
}
export async function createInvite(teamId, inv) { return q(sb.from('invites').insert({ code: newCode(), team_id: teamId, role: inv.role, player_id: inv.player_id || null, label: inv.label || '' }).select().single()); }
export async function deleteInvite(code) { await q(sb.from('invites').delete().eq('code', code)); }
export async function updateMember(teamId, userId, patch) { await q(sb.from('memberships').update(patch).eq('team_id', teamId).eq('user_id', userId)); }
export async function removeMember(teamId, userId) { await q(sb.from('memberships').delete().eq('team_id', teamId).eq('user_id', userId)); }

// ---- おじワイズの野球なるほどQ&A（選手コードで結びついた学習の記録。管理者・編集者だけ） ----
export async function qaProgress(teamId) {
  const [rows, links] = await Promise.all([
    q(sb.rpc('qa_team_progress', { p_team: teamId })),
    q(sb.from('qa_links').select('player_id,code,created_at').eq('team_id', teamId)),
  ]);
  return { rows: rows || [], links: links || [] };
}
export async function qaIssue(playerId) { return q(sb.rpc('qa_issue_code', { p_player: playerId })); }
export async function qaRevoke(playerId) { await q(sb.from('qa_links').delete().eq('player_id', playerId)); }

// ---- 測定記録（50m走・遠投・球速など）。見える範囲はRLSで決まる（チームの meas の設定） ----
const MEAS_COLS = 'id,player_id,event,value,measured_on,note,created_at';
export async function measList(teamId) {
  const { data, error } = await sb.from('measurements').select(MEAS_COLS).eq('team_id', teamId).order('measured_on').order('created_at');
  if (error) { if (/measurements|schema cache|does not exist/i.test(error.message)) { const e = new Error('MEAS_NOT_READY'); e.notReady = true; throw e; } fail(error); }
  return (data || []).map((r) => Object.assign(r, { value: Number(r.value) }));
}
// rows: [{ player_id, event, value, measured_on, note }]
export async function measAdd(teamId, rows) {
  const data = await q(sb.from('measurements').insert(rows.map((r) => Object.assign({ team_id: teamId, note: '' }, r))).select(MEAS_COLS));
  return (data || []).map((r) => Object.assign(r, { value: Number(r.value) }));
}
export async function measDelete(id) { await q(sb.from('measurements').delete().eq('id', id)); }

// 運営ダッシュボード：運営に登録したアカウントだけが数字を受け取れる（データベース側で確認している）
export async function isOperator() { const { data, error } = await sb.rpc('ops_is_operator'); if (error) return false; return data === true; }
export async function opsDashboard() { return q(sb.rpc('ops_dashboard')); }
