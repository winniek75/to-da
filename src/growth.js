// 「成長シート」の中身を組み立てる。画面にもDBにも依存しない（npm test でテスト）
import * as E from './engine.js';
import * as M from './measure.js';

const WORD = (e) => (e.low ? ['速くなった', '速くなり', '速くなりました'] : e.unit === 'm' ? ['のびた', 'のび', 'のびました'] : ['アップ', 'アップし', 'アップしました']);
const short = (s) => (s.indexOf('.') >= 0 ? s.replace(/\.?0+$/, '') : s);

/* ---------- 測定 ----------
   その年度の記録を種目ごとに1本の線にする。同じ日に何回か測ったときは、その日の一番良い記録を使う。
   2回以上測った種目を先に、最大 max 種目。伸びていない種目は、伸びの言葉を出さない（gain = null） */
export function series(rows, pid, season, max) {
  const all = M.EVENTS.map((e) => {
    const byDay = {};
    rows.forEach((r) => {
      if (r.player_id !== pid || r.event !== e.k || E.seasonOf(r.measured_on) !== season) return;
      const v = M.num(r.value); if (isNaN(v)) return;
      if (byDay[r.measured_on] == null || M.better(e.k, v, byDay[r.measured_on])) byDay[r.measured_on] = v;
    });
    const pts = Object.keys(byDay).sort().map((on) => ({ on, v: byDay[on], text: M.fmt(e.k, byDay[on]) }));
    if (!pts.length) return null;
    const d = pts.length > 1 ? M.diff(e.k, pts[pts.length - 1].v, pts[0].v) : null, w = WORD(e);
    const amount = d && d.up ? M.fmt(e.k, d.abs) : '';
    // 四捨五入して0になるほど小さい差は「伸び」と言わない
    const gain = amount && +amount > 0 ? { text: amount + e.unit + w[0], amount: short(amount) + e.unit, mid: w[1], end: w[2] } : null;
    return { k: e.k, label: e.label, unit: e.unit, pts, gain };
  }).filter(Boolean);
  return all.filter((s) => s.pts.length > 1).concat(all.filter((s) => s.pts.length === 1)).slice(0, max || 4);
}

// 「4月から3月まで、5回の測定」
export function measNote(list) {
  const days = Array.from(new Set([].concat(...list.map((s) => s.pts.map((p) => p.on))))).sort();
  if (!days.length) return '';
  const m = (d) => +d.split('-')[1] + '月', a = m(days[0]), b = m(days[days.length - 1]);
  return (a === b ? a : a + 'から' + b + 'まで') + '、' + days.length + '回の測定';
}

/* ---------- いちばん上の一文 ----------
   伸びた測定 → 前の年度より増えた安打 → 今年度の成績 の順に、言えることを1つだけ言う。悪くなったことは書かない */
export function headline(list, now, prev) {
  const g = list.filter((s) => s.gain);
  if (g.length > 1) return g[0].label + 'が' + g[0].gain.amount + g[0].gain.mid + '、' + g[1].label + 'は' + g[1].gain.amount + g[1].gain.end + '。';
  if (g.length) return g[0].label + 'が' + g[0].gain.amount + g[0].gain.end + '。';
  if (prev && prev.g && now.h > prev.h) return 'ヒットが、' + prev.h + '本から' + now.h + '本にふえました。';
  if (now.h) return now.g + '試合に出て、' + now.h + '本のヒットを打ちました。';
  if (now.g) return now.g + '試合に出場しました。';
  return '';
}

/* ---------- 野球のルール（クイズの進み具合） ---------- */
export function quiz(sum, cats) {
  if (!sum || !sum.all || !sum.all[1]) return null;
  const pct = (a) => (a && a[1] ? a[0] / a[1] : 0), cat = sum.cat || {};
  const cs = cats.filter((c) => cat[c[0]] && cat[c[0]][1]).sort((a, b) => pct(cat[b[0]]) - pct(cat[a[0]]));
  const best = cs.length && pct(cat[cs[0][0]]) > 0 ? cs[0] : null, low = cs.length ? cs[cs.length - 1] : null;
  const next = low && low !== best && pct(cat[low[0]]) < 1 ? low : null;
  return { done: sum.all[0], total: sum.all[1], best: best ? best[1] : '', next: next ? next[1] : '' };
}

// その年度の学年。いまの学年（「5年生」など）から逆算し、分からなければ空
export function gradeAt(grade, nowSeason, season) {
  if (season === nowSeason) return grade || '';
  const m = /([1-9１-９])\s*年/.exec(grade || ''); if (!m) return '';
  const n = +m[1].replace(/[１-９]/, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)) - (nowSeason - season);
  return n >= 1 ? String(grade).replace(m[0], n + '年') : '';
}

// 成長シートを作れる年度（試合か測定の記録がある年度と、今年度）
export function seasons(gameYears, rows, pid, nowSeason) {
  const s = new Set([nowSeason].concat(gameYears)); rows.forEach((r) => { if (r.player_id === pid) s.add(E.seasonOf(r.measured_on)); });
  return Array.from(s).sort((a, b) => b - a);
}
