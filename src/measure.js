// 測定記録（50m走・遠投・球速など）の集計とグラフ。画面にもデータベースにも依存しない（npm test でテスト）
// 記録は { id, player_id, event, value, measured_on: 'YYYY-MM-DD', created_at } の形

// 種目。low=true は「小さいほど良い」（タイム）。dp は表示する小数のけた数
export const EVENTS = [
  { k: 'run50', label: '50m走', unit: '秒', low: true, dp: 2, ph: '例：8.25' },
  { k: 'throw', label: '遠投', unit: 'm', low: false, dp: 1, ph: '例：45.5' },
  { k: 'pitch', label: '球速', unit: 'km/h', low: false, dp: 0, ph: '例：95' },
  { k: 'swing', label: 'スイング速度', unit: 'km/h', low: false, dp: 0, ph: '例：100' },
  { k: 'exit', label: '打球速度', unit: 'km/h', low: false, dp: 0, ph: '例：110' },
  { k: 'first', label: '一塁到達', unit: '秒', low: true, dp: 2, ph: '例：4.30' },
  { k: 'bases', label: 'ベース一周', unit: '秒', low: true, dp: 2, ph: '例：16.50' },
  { k: 'c2b', label: '二塁送球（捕手）', unit: '秒', low: true, dp: 2, ph: '例：2.10' },
  { k: 'c3b', label: '三塁送球（捕手）', unit: '秒', low: true, dp: 2, ph: '例：1.85' },
];
export const EV = {}; EVENTS.forEach((e) => { EV[e.k] = e; });

export const num = (v) => (typeof v === 'number' ? v : parseFloat(v));
// a が b より良いか
export function better(ev, a, b) { const e = EV[ev]; return e && e.low ? num(a) < num(b) : num(a) > num(b); }
export function fmt(ev, v) { const e = EV[ev]; if (v == null || isNaN(num(v))) return '–'; return num(v).toFixed(e ? e.dp : 1); }
// 前回との差（良くなったら up=true）
export function diff(ev, now, prev) {
  if (prev == null) return null;
  const d = Math.round((num(now) - num(prev)) * 100) / 100;
  if (!d) return { up: false, same: true, abs: 0 };
  return { up: better(ev, now, prev), same: false, abs: Math.abs(d) };
}
// 入力値を読む。読めなければ null（全角数字・カンマも受け付ける）
export function parseVal(s) {
  const t = String(s == null ? '' : s).trim().replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[,、，]/g, '.');
  if (!/^[0-9]+(\.[0-9]+)?$/.test(t)) return null;
  const v = parseFloat(t); return v > 0 && v < 10000 ? Math.round(v * 100) / 100 : null;
}

const byDate = (a, b) => a.measured_on.localeCompare(b.measured_on) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
// ある選手・種目の記録を古い順に。それぞれに「自己ベスト更新」「初めての記録」の印をつける
export function history(rows, pid, ev) {
  const list = rows.filter((r) => r.player_id === pid && r.event === ev).slice().sort(byDate);
  let best = null;
  return list.map((r) => {
    const first = best == null, pb = !first && better(ev, r.value, best);
    if (first || pb) best = num(r.value);
    return Object.assign({}, r, { first, pb });
  });
}
export function bestOf(list, ev) { let b = null; list.forEach((r) => { if (b == null || better(ev, r.value, b.value)) b = r; }); return b; }
// 種目ごとの要約：最新・前回・自己ベスト（最新が自己ベストか）
export function summary(rows, pid, ev) {
  const h = history(rows, pid, ev); if (!h.length) return null;
  const last = h[h.length - 1], prev = h.length > 1 ? h[h.length - 2] : null, best = bestOf(h, ev);
  return { n: h.length, last, prev, best, isBest: num(last.value) === num(best.value), diff: prev ? diff(ev, last.value, prev.value) : null, list: h };
}
// 期間内の記録（from 以降）
export function inRange(rows, from) { return from ? rows.filter((r) => r.measured_on >= from) : rows; }
// 種目別トップ：選手ごとの一番良い記録で並べる。同じ記録は同じ順位
export function top(rows, ev, n) {
  const by = {};
  rows.forEach((r) => { if (r.event !== ev) return; const b = by[r.player_id]; if (!b || better(ev, r.value, b.value) || (num(r.value) === num(b.value) && r.measured_on < b.measured_on)) by[r.player_id] = r; });
  const list = Object.keys(by).map((k) => by[k]).sort((a, b) => (better(ev, a.value, b.value) ? -1 : better(ev, b.value, a.value) ? 1 : a.measured_on.localeCompare(b.measured_on)));
  let rank = 0, prev = null; const out = [];
  list.forEach((r, i) => { if (prev == null || num(r.value) !== num(prev)) rank = i + 1; prev = r.value; if (rank <= (n || 3)) out.push(Object.assign({ rank }, r)); });
  return out;
}
// チーム平均：選手ごとの最新の記録の平均
export function teamAvg(rows, ev) {
  const by = {};
  rows.forEach((r) => { if (r.event !== ev) return; const b = by[r.player_id]; if (!b || byDate(b, r) < 0) by[r.player_id] = r; });
  const vs = Object.keys(by).map((k) => num(by[k].value)); if (!vs.length) return null;
  return { n: vs.length, avg: vs.reduce((a, b) => a + b, 0) / vs.length };
}
// 期間内（from 以降）に自己ベストを更新した記録（新しい順）。同じ選手・種目は一番新しい更新だけ
export function recentPBs(rows, from) {
  const out = [], seen = {};
  rows.forEach((r) => { const k = r.player_id + '|' + r.event; if (seen[k]) return; seen[k] = 1; const h = history(rows, r.player_id, r.event).filter((x) => x.pb && x.measured_on >= from); if (h.length) out.push(h[h.length - 1]); });
  return out.sort((a, b) => -byDate(a, b));
}

const p2 = (n) => String(n).padStart(2, '0');
export function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
export function monthsAgo(today, m) { const d = new Date(today + 'T00:00:00'); d.setMonth(d.getMonth() - m); return ymd(d); }

// 折れ線グラフ（SVG）。list は history() の結果。自己ベスト更新の点は赤、最新の点は大きく
export function chart(list, ev) {
  const e = EV[ev] || { dp: 1, unit: '' };
  if (!list.length) return '';
  const W = 320, H = 170, L = 38, R = 12, T = 14, B = 26;
  const t = (s) => new Date(s + 'T00:00:00').getTime();
  const xs = list.map((r) => t(r.measured_on)), vs = list.map((r) => num(r.value));
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 86400000 * 15; x1 += 86400000 * 15; }
  let lo = Math.min(...vs), hi = Math.max(...vs); const pad = (hi - lo) * 0.15 || Math.max(Math.abs(hi) * 0.05, 0.5); lo -= pad; hi += pad;
  const X = (v) => L + (v - x0) / (x1 - x0) * (W - L - R), Y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = lo + (hi - lo) * i / 3, y = Y(v); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="#dad6c9" stroke-width=".6"/><text x="' + (L - 5) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="9" fill="#74797a">' + v.toFixed(Math.max(0, Math.min(2, e.dp))) + '</text>'; }
  const pts = list.map((r, i) => [X(xs[i]), Y(vs[i])]);
  const lab = list.length <= 6 ? list.map((r, i) => i) : [0, Math.floor((list.length - 1) / 2), list.length - 1];
  lab.forEach((i) => { const d = list[i].measured_on.split('-'); g += '<text x="' + pts[i][0].toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="9" fill="#74797a">' + (+d[1]) + '/' + (+d[2]) + '</text>'; });
  if (pts.length > 1) g += '<polyline points="' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') + '" fill="none" stroke="#1d4636" stroke-width="1.8" stroke-linejoin="round"/>';
  pts.forEach((p, i) => { const last = i === pts.length - 1, r = list[i]; g += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (last ? 4.5 : 3) + '" fill="' + (r.pb ? '#cc3a2b' : last ? '#1d4636' : '#fffefb') + '" stroke="' + (r.pb ? '#cc3a2b' : '#1d4636') + '" stroke-width="1.4"/>'; });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="mchart" role="img" aria-label="' + esc(e.label || '') + 'の記録の推移">' + g + '</svg>';
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
