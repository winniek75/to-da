// 画像づくり（試合まとめ・卒団ブック）。端末の中の canvas に描くだけで、どこにも送らない
import * as E from './engine.js';

export const COLORS = {
  green: { label: 'TO-DAグリーン', top: '#1d4636', sky: ['#0b2a1e', '#1a4c37', '#0c2318', '#030d08'], jer: ['#4f9474', '#2a684c', '#1c4a36'], hel: ['#6cb592', '#22604a', '#082418'], glow: '#4fb583', bar: '#4f9a76', page: ['#123a2b', '#071b12', '#030d09'], line: '#2f5f4a', mute: '#b4d6c6', field: '#1c5640', edge: '#86d1ac', trim: '#fff', ink: '#1d4636' },
  blue: { label: 'ブルー', top: '#16356e', sky: ['#0b1c40', '#12326e', '#0a1b3d', '#040916'], jer: ['#3f79d6', '#1b4aa0', '#123577'], hel: ['#5b95ee', '#1c4a9f', '#081938'], glow: '#3c7ee6', bar: '#3f7fe8', page: ['#0d2450', '#060e20', '#040916'], line: '#29457a', mute: '#b9cef2', field: '#10336f', edge: '#7fb0ff', trim: '#fff', ink: '#1b4aa0' },
  red: { label: 'レッド', top: '#7a1620', sky: ['#3c080d', '#6e131c', '#2e0a0e', '#130305'], jer: ['#e0525c', '#b01d2b', '#84121e'], hel: ['#f06a72', '#a61b28', '#3a060b'], glow: '#e23b47', bar: '#e2545e', page: ['#4a0c13', '#1d0508', '#130305'], line: '#7a2933', mute: '#f2c4c8', field: '#6c141e', edge: '#ff9aa2', trim: '#fff', ink: '#a81b28' },
  orange: { label: 'オレンジ', top: '#8a3d06', sky: ['#3f1b03', '#7a3608', '#341604', '#150901'], jer: ['#f7933a', '#dd6a0c', '#b35306'], hel: ['#ffa850', '#d0620a', '#4a2002'], glow: '#f5842a', bar: '#f28a2e', page: ['#4d2204', '#1f0e02', '#150901'], line: '#7d4518', mute: '#f7d3b4', field: '#7b380a', edge: '#ffbd80', trim: '#fff', ink: '#b95706' },
  stripe: { label: '白×黒ストライプ', top: '#17191c', sky: ['#14161b', '#2a2f39', '#101216', '#050607'], jer: ['#c9c9c6', '#f4f4f1', '#f4f4f1'], hel: ['#5a616e', '#20242c', '#07080a'], glow: '#8d97a8', bar: '#a7b0c0', page: ['#1c2027', '#0b0d10', '#050607'], line: '#3d444f', mute: '#cbd2de', field: '#262c36', edge: '#c4ccd9', trim: '#15171c', ink: '#15171c' },
};
export const colorOf = (k) => COLORS[k] || COLORS.green;

const GOTH = '"Zen Kaku Gothic New","Hiragino Sans",sans-serif';
const NUM = '"Barlow Condensed","Archivo",sans-serif';
const MIN = '"Shippori Mincho B1","Hiragino Mincho ProN",serif';
const UNI = '"Graduate","Barlow Condensed",serif';
const f = (px, w, fam, it) => (it ? 'italic ' : '') + (w || 700) + ' ' + px + 'px ' + (fam || GOTH);

export async function loadFonts(sample) {
  if (!document.getElementById('artfont')) {
    const l = document.createElement('link'); l.id = 'artfont'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,700;1,800&family=Graduate&family=Shippori+Mincho+B1:wght@800&display=swap';
    await new Promise((res) => { l.onload = res; l.onerror = res; document.head.appendChild(l); setTimeout(res, 4000); });
  }
  if (!document.fonts || !document.fonts.load) return;
  const text = String(sample || '') + '試合安打打点盗塁本ヒットを背番号で打った。忘れられない寄せ書き監督からひとこと0123456789';
  const want = [f(20, 500), f(20, 700), f(20, 900), f(20, 700, NUM), f(20, 800, NUM, true), f(20, 400, UNI), f(20, 800, MIN)];
  await Promise.race([Promise.all(want.map((x) => document.fonts.load(x, text).catch(() => null))), new Promise((r) => setTimeout(r, 6000))]);
}

/* ---------- 描くための小さな部品 ---------- */
function T(c, text, x, y, font, color, align, maxW) {
  c.font = font; c.fillStyle = color; c.textAlign = align || 'left'; c.textBaseline = 'alphabetic';
  if (maxW) c.fillText(text, x, y, maxW); else c.fillText(text, x, y);
}
export function wrap(c, text, font, maxW) {
  c.font = font; const out = [];
  String(text).split('\n').forEach((para) => {
    let line = '';
    Array.from(para).forEach((ch) => {
      if (line && c.measureText(line + ch).width > maxW && '、。）」！？'.indexOf(ch) < 0) { out.push(line); line = ch; } else line += ch;
    });
    out.push(line);
  });
  return out;
}
const R = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
const L = (c, x1, y1, x2, y2, color, w) => { c.strokeStyle = color; c.lineWidth = w || 1; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
const vgrad = (c, y0, y1, stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s) => g.addColorStop(s[0], s[1])); return g; };
function canvas(w, h, scale) { const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale); const c = cv.getContext('2d'); c.scale(scale, scale); return [cv, c]; }
export const toBlob = (cv, type, q) => new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('画像を作れませんでした'))), type || 'image/png', q));
export const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('画像を読み込めませんでした')); i.src = src; });

/* ================= 試合まとめ（幅540・高さは中身に合わせる） ================= */
function diamond(c, x, y, mark, pal) {
  R(c, x, y, 72, 72, '#fff'); c.strokeStyle = '#6d7375'; c.lineWidth = 1; c.strokeRect(x + .5, y + .5, 71, 71);
  const pts = [[x + 36, y + 66], [x + 66, y + 36], [x + 36, y + 6], [x + 6, y + 36]], n = E.HITN[mark] || (mark === 'BB' || mark === 'HBP' || mark === 'E' ? 1 : 0);
  const path = (k) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i <= k; i++) c.lineTo(pts[i % 4][0], pts[i % 4][1]); };
  path(4); c.strokeStyle = '#dad6c9'; c.lineWidth = 2; c.stroke();
  if (mark === 'HR') { path(4); c.fillStyle = '#cc3a2b22'; c.fill(); }
  if (n) { path(n); c.strokeStyle = '#cc3a2b'; c.lineWidth = 4; c.stroke(); }
  const lab = mark === 'P' ? '投' : mark === 'SB' ? '盗' : E.CODE[mark] ? E.CODE[mark][0] : '打';
  T(c, lab, x + 36, y + 46, f(lab.length > 1 ? 20 : 28, 900), mark === 'P' ? pal.ink : '#cc3a2b', 'center');
}
function paintSummary(c, d) {
  const pal = d.pal, W = 540, pad = 28, green = pal.top, gold = '#ffd23f';
  // 見出しと得点
  const hl = wrap(c, d.headline, f(21, 900), W - pad * 2);
  const headH = 58 + hl.length * 30 + 100 + 108;
  R(c, 0, 0, W, headH, green);
  T(c, d.when, pad, 42, f(13, 700), '#ffffffcc', 'left', W - pad * 2);
  let y = 74; hl.forEach((s) => { T(c, s, pad, y, f(21, 900), '#fff'); y += 30; });
  y += 54;
  c.font = f(84, 700, NUM); const wu = c.measureText(String(d.ls.r[0])).width, wt = c.measureText(String(d.ls.r[1])).width;
  T(c, String(d.ls.r[0]), W / 2 - 24, y + 14, f(84, 700, NUM), gold, 'right'); T(c, '-', W / 2, y + 6, f(56, 700, NUM), '#ffffff88', 'center'); T(c, String(d.ls.r[1]), W / 2 + 24, y + 14, f(84, 700, NUM), '#fff', 'left');
  T(c, d.us, W / 2 - 40 - wu, y - 8, f(15, 900), '#fff', 'right', W / 2 - 52 - wu);
  T(c, d.them, W / 2 + 40 + wt, y - 8, f(15, 900), '#fff', 'left', W / 2 - 52 - wt);
  y += 40;
  const nameW = 150, cols = d.ls.n + 3, cw = (W - pad * 2 - nameW) / cols, cx = (i) => pad + nameW + cw * i + cw / 2;
  for (let i = 0; i < d.ls.n; i++) T(c, String(i + 1), cx(i), y + 14, f(13, 700, NUM), '#ffffff99', 'center');
  ['計', '安', '失'].forEach((s, i) => T(c, s, cx(d.ls.n + i), y + 14, f(12, 700), '#ffffff99', 'center'));
  y += 24;
  const rows = [{ name: d.us, s: d.ls.us, k: 0 }, { name: d.them, s: d.ls.them, k: 1 }]; if (!d.first) rows.reverse();
  rows.forEach((r) => {
    L(c, pad, y, W - pad, y, '#ffffff33'); y += 26;
    T(c, r.name, pad, y - 2, f(13, 700), '#fff', 'left', nameW - 8);
    r.s.forEach((v, i) => T(c, v, cx(i), y, f(17, 700, NUM), '#fff', 'center'));
    T(c, String(d.ls.r[r.k]), cx(d.ls.n), y, f(17, 700, NUM), gold, 'center'); T(c, String(d.ls.h[r.k]), cx(d.ls.n + 1), y, f(17, 700, NUM), '#fff', 'center'); T(c, String(d.ls.e[r.k]), cx(d.ls.n + 2), y, f(17, 700, NUM), '#fff', 'center');
    y += 10;
  });
  y = headH;
  // 3つの場面
  if (d.scenes.length) {
    y += 42; T(c, '今日の' + d.scenes.length + 'つの場面', pad, y, f(16, 900), '#17191a'); y += 16;
    d.scenes.forEach((s) => {
      L(c, pad, y, W - pad, y, '#dad6c9'); const lines = wrap(c, s.text, f(13, 500), W - pad * 2 - 90), h = Math.max(96, 70 + lines.length * 20);
      diamond(c, pad, y + 12, s.mark, pal);
      T(c, s.title, pad + 90, y + 27, f(13, 900), '#cc3a2b'); T(c, s.name, pad + 90, y + 52, f(19, 900), '#17191a', 'left', W - pad * 2 - 90);
      lines.forEach((t, i) => T(c, t, pad + 90, y + 74 + i * 20, f(13, 500), '#17191a'));
      y += h;
    });
  }
  // 出場した選手
  y += 42; T(c, d.all ? d.rows.length + '人全員が出場しました' : '出場した選手', pad, y, f(16, 900), '#17191a'); y += 16;
  d.rows.forEach((r) => {
    const lines = wrap(c, r.text, f(13, 500), W - pad - 210), h = 16 + lines.length * 19;
    L(c, pad, y, W - pad, y, '#dad6c9');
    if (d.mode !== 'no') { T(c, String(r.no), pad, y + 23, f(16, 700, NUM), pal.ink); T(c, r.name, pad + 28, y + 23, f(13.5, 900), '#17191a', 'left', 92); } else T(c, r.name, pad, y + 23, f(16, 700, NUM), pal.ink);
    T(c, r.pos, pad + 126, y + 23, f(12, 500), '#74797a', 'left', 48);
    lines.forEach((t, i) => T(c, t, pad + 182, y + 23 + i * 19, f(13, 500), '#17191a'));
    y += h;
  });
  if (d.comment) {
    const lines = wrap(c, d.comment, f(14, 700), W - pad * 2 - 36), h = 62 + lines.length * 24;
    y += 24; c.strokeStyle = green; c.lineWidth = 2; c.strokeRect(pad, y, W - pad * 2, h);
    T(c, '監督からひとこと', pad + 18, y + 30, f(14, 900), '#17191a');
    lines.forEach((t, i) => T(c, t, pad + 18, y + 58 + i * 24, f(14, 700), '#17191a'));
    y += h;
  }
  y += 34; T(c, 'TO-DA 投打', W - pad, y, f(11, 700), '#74797a', 'right');
  return y + 18;
}
export function drawSummary(d) {
  const [, m] = canvas(10, 10, 1), h = paintSummary(m, d), [cv, c] = canvas(540, h, 2);
  R(c, 0, 0, 540, h, '#fffefb'); paintSummary(c, d);
  return cv;
}

/* ================= 卒団ブック（A4：794×1123） ================= */
const PW = 794, PH = 1123;
const TORSO = 'M352 338C330 372 268 384 214 408C172 428 152 470 146 520L118 690L196 712L214 640L210 900H590L586 640L604 712L682 690L654 520C648 470 628 428 586 408C532 384 470 372 448 338Z';
function coverSvg(pal, stripe, scale, ty) {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let lights = ''; [[40, 8], [604, -8]].forEach(([ox, sk]) => {
    lights += '<g transform="translate(' + ox + ' 46) skewY(' + sk + ')"><rect x="-10" y="-10" width="170" height="86" fill="#0b1018"/>';
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) lights += '<circle cx="' + (8 + i * 27) + '" cy="' + (6 + r * 27) + '" r="9" fill="#fff"/><circle cx="' + (8 + i * 27) + '" cy="' + (6 + r * 27) + '" r="17" fill="#d8e8ff" opacity=".5" filter="url(#b8)"/>';
    lights += '</g>';
  });
  let crowd = ''; const cc = [pal.edge, '#ffffff', pal.bar, '#f3d58a'];
  for (let i = 0; i < 420; i++) crowd += '<circle cx="' + Math.round(rnd() * 794) + '" cy="' + Math.round(430 + rnd() * 210) + '" r="' + [1, 1.4, 2, 2.6][Math.floor(rnd() * 4)] + '" fill="' + cc[Math.floor(rnd() * 4)] + '" opacity="' + (.12 + rnd() * .48).toFixed(2) + '"/>';
  const folds = [['M214 640C226 590 222 540 206 500', 12], ['M586 640C574 590 578 540 594 500', 12], ['M250 900C270 800 262 740 244 690', 10], ['M548 900C530 810 540 750 560 700', 10], ['M400 900C396 840 404 800 398 760', 7]].map(([d, w]) => '<path d="' + d + '" fill="none" stroke="#000" stroke-width="' + w + '" opacity="' + (stripe ? .16 : .34) + '" filter="url(#b3)"/>').join('');
  const trim = pal.trim;
  const back = '<g><g transform="translate(566 452) rotate(33)"><path d="M-9 40L-10 -120C-12 -210 -25 -250 -25 -330C-25 -372 25 -372 25 -330C25 -250 12 -210 10 -120L9 40Z" fill="url(#bat)"/></g>' +
    '<path d="M118 690L104 800C100 850 112 900 116 930L176 930C182 860 190 780 196 712Z" fill="#10141f"/><path d="M682 690L696 800C700 850 688 900 684 930L624 930C618 860 610 780 604 712Z" fill="#10141f"/>' +
    '<path d="M356 290H444V372C430 392 370 392 356 372Z" fill="#a87a56"/><path d="M356 330H444V372C430 392 370 392 356 372Z" fill="#5f3f2a" opacity=".6"/>' +
    (stripe ? '<path d="' + TORSO + '" fill="url(#pin)"/><path d="' + TORSO + '" fill="url(#shd)"/>' : '<path d="' + TORSO + '" fill="url(#jer)"/>') +
    '<path d="M344 350C360 392 440 392 456 350" fill="none" stroke="' + trim + '" stroke-width="9"/><path d="M121 668L199 690M679 668L601 690" stroke="' + trim + '" stroke-width="9"/>' + folds +
    '<path d="' + TORSO + '" fill="none" stroke="#eef4ff" stroke-width="4" opacity=".7" filter="url(#b3)"/>' +
    '<path d="M298 268C286 146 330 96 400 96C470 96 514 146 502 268C500 306 486 326 458 330C424 316 376 316 342 330C314 326 300 306 298 268Z" fill="url(#hel)"/>' +
    '<path d="M344 329C376 314 424 314 456 329" fill="none" stroke="#05070c" stroke-width="7"/><path d="M400 98V312" stroke="#000" stroke-width="2" opacity=".4"/>' +
    '<path d="M352 176h26M422 176h26M346 198h30M424 198h30" stroke="#05070c" stroke-width="8" stroke-linecap="round"/><path d="M497 214C528 226 532 318 508 344C486 360 470 344 466 324C482 316 494 290 497 214Z" fill="' + pal.hel[1] + '" stroke="#05070c" stroke-width="2"/><circle cx="500" cy="306" r="9" fill="#05070c"/>' +
    '<path d="M302 240C296 150 336 102 396 100" fill="none" stroke="#fff" stroke-width="5" opacity=".7" filter="url(#b3)"/></g>';
  const g3 = (id, a) => '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + a + '</linearGradient>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1588" height="2246" viewBox="0 0 794 1123"><defs>' +
    '<filter id="b8" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="9"/></filter><filter id="b30" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="34"/></filter><filter id="b3"><feGaussianBlur stdDeviation="3.2"/></filter>' +
    g3('sky', '<stop offset="0" stop-color="' + pal.sky[0] + '"/><stop offset=".45" stop-color="' + pal.sky[1] + '"/><stop offset=".62" stop-color="' + pal.sky[2] + '"/><stop offset="1" stop-color="' + pal.sky[3] + '"/>') +
    '<linearGradient id="jer" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + pal.jer[0] + '"/><stop offset=".14" stop-color="' + pal.jer[1] + '"/><stop offset=".5" stop-color="' + pal.jer[2] + '"/><stop offset=".86" stop-color="' + pal.jer[1] + '"/><stop offset="1" stop-color="' + pal.jer[0] + '"/></linearGradient>' +
    '<pattern id="pin" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="#f4f4f1"/><path d="M13 0V26" stroke="#15171c" stroke-width="2.4"/></pattern>' +
    '<linearGradient id="shd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset=".2" stop-color="#000" stop-opacity=".03"/><stop offset=".8" stop-color="#000" stop-opacity=".03"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient>' +
    '<radialGradient id="hel" cx=".5" cy=".18" r=".85"><stop offset="0" stop-color="' + pal.hel[0] + '"/><stop offset=".3" stop-color="' + pal.hel[1] + '"/><stop offset="1" stop-color="' + pal.hel[2] + '"/></radialGradient>' +
    '<linearGradient id="bat" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="#f6e3bd"/><stop offset=".45" stop-color="#c99b57"/><stop offset="1" stop-color="#5a3b18"/></linearGradient>' +
    g3('fade', '<stop offset="0" stop-color="' + pal.sky[3] + '" stop-opacity="0"/><stop offset="1" stop-color="' + pal.sky[3] + '"/>') +
    g3('beam', '<stop offset="0" stop-color="#e4efff" stop-opacity=".4"/><stop offset="1" stop-color="#e4efff" stop-opacity="0"/>') +
    '</defs><rect width="794" height="1123" fill="url(#sky)"/><path d="M60 90L-120 760H420Z" fill="url(#beam)" filter="url(#b8)"/><path d="M734 90L914 760H374Z" fill="url(#beam)" filter="url(#b8)"/>' +
    '<ellipse cx="397" cy="560" rx="420" ry="120" fill="' + pal.glow + '" opacity=".35" filter="url(#b30)"/>' + crowd + lights +
    '<g transform="translate(' + (397 - 400 * scale) + ' ' + ty + ') scale(' + scale + ')">' + back + '</g><rect y="696" width="794" height="429" fill="url(#fade)"/></svg>';
}
// 背中のローマ字（弓なり）と背番号
function jerseyText(c, romaji, no, color, cx, base, width, size, rise) {
  const chars = Array.from(String(romaji || '').toUpperCase().slice(0, 14));
  if (chars.length) {
    let px = size; c.font = f(px, 400, UNI); const space = 3;
    const total = () => chars.reduce((s, ch) => s + c.measureText(ch).width + space, -space);
    while (total() > width && px > 18) { px -= 2; c.font = f(px, 400, UNI); }
    let x = cx - total() / 2;
    chars.forEach((ch) => {
      const w = c.measureText(ch).width, m = x + w / 2 - cx, k = m / (width / 2);
      c.save(); c.translate(cx + m, base - rise * (1 - k * k)); c.rotate(Math.atan((2 * rise * k) / (width / 2)));
      T(c, ch, 0, 0, f(px, 400, UNI), color, 'center'); c.restore(); x += w + space;
    });
  }
  if (no != null) T(c, String(no), cx, base + size * 4.93, f(size * 5.7, 400, UNI), color, 'center', width);
}
function footer(c, pal, n, note) {
  T(c, note || '', 56, PH - 40, f(11, 500), pal.mute); if (n) T(c, String(n), PW - 56, PH - 40, f(11, 500), pal.mute, 'right');
}
function pageBg(c, pal) { R(c, 0, 0, PW, PH, vgrad(c, 0, PH, [[0, pal.page[0]], [.45, pal.page[1]], [1, pal.page[2]]])); }
function photoFill(c, img, face) {
  const z = face && face.z ? face.z : 1, fx = face && face.x != null ? face.x : .5, fy = face && face.y != null ? face.y : .35;
  const s = Math.max(PW / img.width, PH / img.height) * z, w = img.width * s, h = img.height * s;
  const x = Math.min(0, Math.max(PW - w, PW / 2 - fx * w)), y = Math.min(0, Math.max(PH - h, PH * .33 - fy * h));
  c.drawImage(img, x, y, w, h);
}
// d: { team, name, romaji, no, sub（守備位置・投打）, years, stats:[[見出し,値]]（簡易版）, pal, stripe, photo(Image), face, free }
export async function drawCover(d) {
  const [cv, c] = canvas(PW, PH, 2), pal = d.pal, free = !!d.free;
  if (d.photo) {
    photoFill(c, d.photo, d.face);
    R(c, 0, 640, PW, PH - 640, vgrad(c, 640, PH, [[0, 'rgba(4,8,16,0)'], [.55, 'rgba(4,8,16,.82)'], [1, 'rgba(4,8,16,.96)']]));
    R(c, 0, 0, PW, 150, vgrad(c, 0, 150, [[0, 'rgba(4,8,16,.6)'], [1, 'rgba(4,8,16,0)']]));
    c.strokeStyle = '#f0c75e'; c.lineWidth = 2; c.strokeRect(22, 22, PW - 44, PH - 44);
  } else {
    const scale = free ? .9 : .95, ty = free ? 70 : 62;
    const url = URL.createObjectURL(new Blob([coverSvg(pal, d.stripe, scale, ty)], { type: 'image/svg+xml' }));
    try { const img = await loadImage(url); c.drawImage(img, 0, 0, PW, PH); } finally { URL.revokeObjectURL(url); }
    c.save(); c.translate(397 - 400 * scale, ty); c.scale(scale, scale); jerseyText(c, d.romaji, d.no, pal.trim, 400, 486, 328, 58, 31); c.restore();
  }
  T(c, d.team + '　' + (free ? d.years : '卒団記念'), PW / 2, 78, f(15, 700), '#fff', 'center', PW - 120);
  c.save(); c.shadowColor = pal.glow; c.shadowBlur = 40;
  if (free) {
    T(c, d.name, PW / 2, 905, f(104, 800, MIN), '#fff', 'center', PW - 90); c.restore();
    const x0 = 56, y0 = 932, w = (PW - 112) / 4; R(c, x0, y0, PW - 112, 96, 'rgba(2,6,15,.78)'); c.strokeStyle = pal.line; c.lineWidth = 1; c.strokeRect(x0, y0, PW - 112, 96);
    d.stats.forEach((s, i) => { if (i) L(c, x0 + w * i, y0, x0 + w * i, y0 + 96, pal.line); T(c, s[0], x0 + w * i + 16, y0 + 26, f(13, 700), pal.mute); T(c, String(s[1]), x0 + w * i + 16, y0 + 80, f(56, 800, NUM, true), '#fff', 'left', w - 24); });
    footer(c, pal, 0, 'TO-DA 投打 無料プランで作成');
    return cv;
  }
  if (d.photo) {
    c.font = f(180, 800, NUM, true); const nw = c.measureText(String(d.no)).width; c.font = f(100, 800, MIN);
    const tw = Math.min(PW - 140 - nw - 28, c.measureText(d.name).width), x = (PW - nw - 28 - tw) / 2;
    T(c, String(d.no), x, 1000, f(180, 800, NUM, true), '#f0c75e'); T(c, d.name, x + nw + 28, 994, f(100, 800, MIN), '#fff', 'left', tw);
  } else T(c, d.name, PW / 2, 988, f(132, 800, MIN), '#fff', 'center', PW - 90);
  c.restore();
  L(c, 56, 1018, PW - 56, 1018, '#fff', 2);
  T(c, d.sub, 56, 1056, f(16, 700), '#fff', 'left', 440); T(c, d.years, PW - 56, 1062, f(34, 800, NUM, true), '#fff', 'right');
  return cv;
}
const XY = { 1: [165, 180], 2: [165, 228], 3: [210, 168], 4: [196, 138], 5: [120, 168], 6: [134, 138], 7: [70, 104], 8: [165, 76], 9: [260, 104] };
// d: { pal, hits, years: [{label, season, g, ab, h, rbi, sb}], total, pos: {位置:試合数}, meas: [{label, value, unit, diff}], note }
export function drawStats(d) {
  const [cv, c] = canvas(PW, PH, 2), pal = d.pal, av = (r) => E.avg(r), gold = '#f0c75e'; pageBg(c, pal);
  c.font = f(250, 800, NUM, true); const big = String(d.total.h), bw = c.measureText(big).width;
  T(c, big, 56, 268, f(250, 800, NUM, true), '#fff');
  T(c, '本のヒットを、', 56 + bw + 26, 196, f(36, 800, MIN), '#fff', 'left', PW - bw - 138); T(c, 'この背番号で打った。', 56 + bw + 26, 248, f(36, 800, MIN), '#fff', 'left', PW - bw - 138);
  T(c, d.span, 56, 310, f(14, 700), pal.mute, 'left', PW - 112);
  const w = (PW - 112) / 4; R(c, 56, 332, PW - 112, 112, 'rgba(0,0,0,.45)'); c.strokeStyle = pal.line; c.lineWidth = 1; c.strokeRect(56, 332, PW - 112, 112);
  [['試合', d.total.g], ['通算打率', av(d.total)], ['打点', d.total.rbi], ['盗塁', d.total.sb]].forEach((s, i) => { if (i) L(c, 56 + w * i, 332, 56 + w * i, 444, pal.line); T(c, s[0], 74 + w * i, 360, f(13, 700), pal.mute); T(c, String(s[1]), 74 + w * i, 426, f(62, 800, NUM, true), '#fff', 'left', w - 30); });
  // 年ごとの安打
  T(c, d.byGrade ? '学年ごとの安打' : '年度ごとの安打', 56, 490, f(16, 900), '#fff');
  const ys = d.years.slice(-6), max = Math.max(1, ...ys.map((y) => y.h)), bwid = Math.min(72, 300 / ys.length);
  ys.forEach((y, i) => {
    const x = 66 + i * (320 / ys.length) + (320 / ys.length - bwid) / 2, h = y.h / max * 130;
    R(c, x, 690 - h, bwid, h, i === ys.length - 1 ? gold : pal.bar);
    T(c, String(y.h), x + bwid / 2, 682 - h, f(30, 800, NUM, true), '#fff', 'center'); T(c, y.label, x + bwid / 2, 714, f(12, 700), pal.mute, 'center', bwid + 10);
  });
  L(c, 56, 690, 386, 690, '#fff');
  // 守った位置
  T(c, '守った位置（試合の数）', 430, 490, f(16, 900), '#fff');
  c.save(); c.translate(420, 500);
  c.beginPath(); c.moveTo(165, 240); c.lineTo(26, 101); c.quadraticCurveTo(165, -36, 304, 101); c.closePath(); c.fillStyle = pal.field; c.fill(); c.strokeStyle = pal.edge; c.lineWidth = 1.5; c.stroke();
  c.beginPath(); c.moveTo(165, 240); c.lineTo(107, 182); c.lineTo(165, 124); c.lineTo(223, 182); c.closePath(); c.fillStyle = pal.page[1]; c.fill(); c.strokeStyle = '#ffffffaa'; c.stroke();
  Object.keys(d.pos).sort((a, b) => d.pos[b] - d.pos[a]).slice(0, 4).forEach((q) => {
    const n = d.pos[q], p = XY[q]; if (!p || !n) return; const r = Math.min(27, 15 + n / 4);
    c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fillStyle = '#fff'; c.fill(); T(c, String(n), p[0], p[1] + 8, f(23, 800, NUM, true), '#0b1020', 'center');
    T(c, E.POSL[q], p[0], p[1] + r + 13, f(11, 700), '#fff', 'center');
  });
  if (!Object.keys(d.pos).length) T(c, '守備の記録はありません', 165, 150, f(12, 500), '#fff', 'center');
  c.restore();
  // 表
  const cols = [56, 330, 410, 490, 580, 660, PW - 56]; let y = 776;
  ['試合', '打数', '安打', '打率', '打点', '盗塁'].forEach((s, i) => T(c, s, cols[i + 1], y, f(13, 700), pal.mute, 'right'));
  y += 10; L(c, 56, y, PW - 56, y, pal.line);
  ys.concat([Object.assign({ total: 1 }, d.total)]).forEach((r) => {
    const col = r.total ? gold : '#fff'; y += 31;
    T(c, r.total ? '通算' : r.label + '（' + r.season + '年度）', 56, y - 3, f(14, r.total ? 900 : 700), col, 'left', 230);
    [r.g, r.ab, r.h, av(r), r.rbi, r.sb].forEach((v, i) => T(c, String(v), cols[i + 1], y, f(23, 800, NUM, true), col, 'right'));
    y += 8; L(c, 56, y, PW - 56, y, pal.line);
  });
  // 測定
  y = Math.max(y + 40, 1010);
  d.meas.slice(0, 2).forEach((m, i) => {
    const x = 56 + i * 359, x2 = x + 323; L(c, x, y, x2, y, pal.line);
    T(c, m.label, x, y + 36, f(14, 700), '#fff'); c.font = f(14, 700); const lw = c.measureText(m.label).width;
    T(c, m.value, x + lw + 14, y + 40, f(44, 800, NUM, true), '#fff'); c.font = f(44, 800, NUM, true); const vw = c.measureText(m.value).width;
    T(c, m.unit, x + lw + 18 + vw, y + 36, f(13, 700), '#fff'); if (m.diff) T(c, m.diff, x2, y + 36, f(13, 700), gold, 'right');
  });
  footer(c, pal, 1, d.note);
  return cv;
}
// 打球の向き（守備位置の番号 → 飛んだ先）
const END = { 1: [150, 160], 2: [150, 200], 3: [198, 150], 4: [186, 118], 5: [102, 150], 6: [114, 118], 7: [72, 80], 8: [150, 52], 9: [232, 84], 78: [104, 56], 89: [202, 58] };
function track(c, x, y, pal, dir, hr) {
  c.save(); c.translate(x, y); c.scale(.9, .9);
  c.beginPath(); c.moveTo(150, 226); c.lineTo(22, 98); c.quadraticCurveTo(150, -38, 278, 98); c.closePath(); c.fillStyle = pal.field; c.fill(); c.strokeStyle = pal.edge; c.lineWidth = 1.5; c.stroke();
  c.beginPath(); c.moveTo(150, 226); c.lineTo(100, 176); c.lineTo(150, 126); c.lineTo(200, 176); c.closePath(); c.fillStyle = pal.page[1]; c.fill(); c.strokeStyle = '#ffffffaa'; c.stroke();
  if (END[dir]) {
    let [ex, ey] = END[dir]; if (hr) { ex = 150 + (ex - 150) * 1.25; ey = Math.max(8, ey - 34); }
    const q = [150 + (ex - 150) * .35, (226 + ey) / 2 - 26], p = () => { c.beginPath(); c.moveTo(150, 226); c.quadraticCurveTo(q[0], q[1], ex, ey); };
    p(); c.strokeStyle = 'rgba(240,199,94,.3)'; c.lineWidth = 10; c.stroke(); p(); c.strokeStyle = '#f0c75e'; c.lineWidth = 3.5; c.stroke();
    c.beginPath(); c.arc(ex, ey, 8, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#f0c75e'; c.lineWidth = 3; c.stroke();
  }
  c.restore();
}
// d: { pal, games: [{title, date, kind, dir, hr, ls, us, them, first, text}], note }
export function drawGames(d) {
  const [cv, c] = canvas(PW, PH, 2), pal = d.pal; pageBg(c, pal);
  T(c, d.games.length === 3 ? '忘れられない3試合' : '忘れられない試合', 56, 116, f(48, 800, MIN), '#fff');
  T(c, '黄色い線は、打球が飛んだ方向です。', 56, 148, f(14, 700), pal.mute);
  let y = 170;
  d.games.forEach((g) => {
    L(c, 56, y, PW - 56, y, '#fff', 2); track(c, 56, y + 30, pal, g.dir, g.hr);
    const x = 352, w = PW - 56 - x;
    T(c, g.date, x, y + 48, f(22, 800, NUM, true), '#fff'); c.font = f(22, 800, NUM, true); T(c, g.kind, x + c.measureText(g.date).width + 10, y + 48, f(13, 700), pal.mute, 'left', w - 120);
    T(c, g.title, x, y + 88, f(29, 800, MIN), '#fff', 'left', w);
    const rows = [{ n: g.us, s: g.ls.us, r: g.ls.r[0] }, { n: g.them, s: g.ls.them, r: g.ls.r[1] }]; if (!g.first) rows.reverse();
    R(c, x, y + 104, w, 56, 'rgba(0,0,0,.45)');
    const nc = Math.max(6, g.ls.n), cw = Math.min(27, (w - 150) / (nc + 1));
    rows.forEach((r, i) => {
      const yy = y + 126 + i * 28; T(c, r.n, x + 10, yy - 2, f(12, 700), '#fff', 'left', w - 20 - cw * (nc + 1) - 8);
      r.s.forEach((v, k) => T(c, v, x + w - 8 - cw * (nc + .5 - k), yy, f(20, 800, NUM, true), '#fff', 'center'));
      T(c, String(r.r), x + w - 8 - cw * .5 + 2, yy, f(20, 800, NUM, true), '#f0c75e', 'center');
      L(c, x, yy + 6, x + w, yy + 6, pal.line);
    });
    wrap(c, g.text, f(14, 700), w).slice(0, 4).forEach((t, i) => T(c, t, x, y + 190 + i * 23, f(14, 700), '#fff'));
    y += 286;
  });
  footer(c, pal, 2, d.note);
  return cv;
}
// d: { pal, stripe, to, message, signer, romaji, no, note }
export function drawMessage(d) {
  const [cv, c] = canvas(PW, PH, 2), pal = d.pal; pageBg(c, pal);
  T(c, d.to + 'へ', 56, 130, f(50, 800, MIN), '#fff', 'left', PW - 112);
  let size = 27, lines = d.message ? wrap(c, d.message, f(size, 800, MIN), PW - 112) : [];
  while (lines.length * size * 1.85 > 280 && size > 15) { size -= 1; lines = wrap(c, d.message, f(size, 800, MIN), PW - 112); }
  lines.forEach((t, i) => T(c, t, 56, 190 + i * size * 1.85, f(size, 800, MIN), '#fff'));
  if (!d.message) for (let i = 0; i < 5; i++) L(c, 56, 210 + i * 52, PW - 56, 210 + i * 52, pal.line);
  if (d.signer) T(c, d.signer, PW - 56, 484, f(15, 700), '#fff', 'right');
  T(c, '寄せ書き', 56, 532, f(16, 900), '#fff'); T(c, '印刷して、仲間とコーチがユニフォームに書き込みます', 140, 532, f(13, 500), pal.mute);
  // ユニフォーム
  c.save(); c.translate(-30, 540);
  const J = new Path2D('M300 40C330 66 464 66 494 40L600 74C650 92 690 150 726 250L620 296L600 250V560H194V250L174 296L68 250C104 150 144 92 194 74Z');
  c.translate(30, 0); c.scale(1.04, 1.02); c.translate(-16, -20); c.fillStyle = '#fff'; c.fill(J);
  c.strokeStyle = pal.ink; c.lineWidth = 10; c.stroke(new Path2D('M300 40C330 66 464 66 494 40')); c.stroke(new Path2D('M76 232L166 275M718 232L628 275'));
  if (d.stripe) { c.save(); c.clip(J); for (let x = 70; x < 730; x += 26) L(c, x, 40, x, 560, '#15171c22', 2); c.restore(); }
  jerseyText(c, d.romaji, null, pal.ink, 397, 146, 314, 44, 25);
  T(c, String(d.no), 397, 440, f(300, 400, UNI), 'rgba(20,30,50,.09)', 'center', 340);
  c.restore();
  footer(c, pal, 3, d.note);
  return cv;
}

/* ================= 成長シート（A4・1枚。家で印刷しやすいように地は白） ================= */
const INK = '#17191a', SUB = '#5f6567', RULE = '#dad6c9', SOFT = '#e9e5d9', UP = '#b93224';
function lineChart(c, s, x, y, w, h, main) {
  c.strokeStyle = RULE; c.lineWidth = 1; c.strokeRect(x + .5, y + .5, w - 1, h - 1);
  T(c, s.label, x + 11, y + 26, f(13, 700), INK); const lw = c.measureText(s.label).width; T(c, '（' + s.unit + '）', x + 11 + lw, y + 26, f(11, 500), SUB);
  if (s.gain) T(c, s.gain.text, x + w - 11, y + 27, f(15, 900), UP, 'right');
  const L0 = x + 26, R0 = x + w - 58, T0 = y + 60, B0 = y + h - 40, n = s.pts.length, last = s.pts[n - 1];
  if (n === 1) {
    T(c, last.text, x + w / 2, y + h / 2 + 18, f(38, 800, NUM), INK, 'center');
    T(c, +last.on.split('-')[1] + '月' + +last.on.split('-')[2] + '日の記録', x + w / 2, y + h - 18, f(11, 500), SUB, 'center'); return;
  }
  const t = (d) => new Date(d + 'T00:00:00').getTime(), t0 = t(s.pts[0].on), t1 = t(last.on), vs = s.pts.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs);
  const P = s.pts.map((p) => [L0 + (t(p.on) - t0) / (t1 - t0) * (R0 - L0), hi === lo ? (T0 + B0) / 2 : B0 - (p.v - lo) / (hi - lo) * (B0 - T0)]);
  L(c, L0, y + h - 26, R0, y + h - 26, RULE);
  c.strokeStyle = main; c.lineWidth = 2; c.lineJoin = 'round'; c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke();
  P.forEach((p, i) => { const r = i === n - 1 ? 4.5 : 3; c.beginPath(); c.arc(p[0], p[1], r + 1.5, 0, 7); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fillStyle = main; c.fill(); });
  T(c, s.pts[0].text, P[0][0] - 4, P[0][1] - 11, f(13, 700), INK); T(c, last.text, P[n - 1][0] + 10, P[n - 1][1] + 5, f(14, 900), INK);
  // 月の見出し。同じ月に何回か測ったときは「月/日」。重なるところは省く
  const ms = s.pts.map((p) => p.on.slice(0, 7)), dup = new Set(ms).size < n, lab = s.pts.map((p) => { const d = p.on.split('-'); return dup ? +d[1] + '/' + +d[2] : +d[1] + '月'; });
  let prev = -99; P.forEach((p, i) => { if (i < n - 1 && (p[0] - prev < 34 || P[n - 1][0] - p[0] < 34) && i) return; T(c, lab[i], p[0], y + h - 9, f(11, 500), SUB, 'center'); prev = p[0]; });
}
function hexagon(c, cx, cy, r, sk, labels, main) {
  const pt = (i, k) => [cx + Math.cos(-Math.PI / 2 + i * Math.PI / 3) * r * k, cy + Math.sin(-Math.PI / 2 + i * Math.PI / 3) * r * k];
  const path = (ks) => { c.beginPath(); ks.forEach((k, i) => { const p = pt(i, k); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath(); };
  for (let k = 1; k <= 5; k++) { path([0, 0, 0, 0, 0, 0].map(() => k / 5)); c.strokeStyle = RULE; c.lineWidth = 1; c.stroke(); }
  path(sk.map((v) => v / 5)); c.save(); c.globalAlpha = .13; c.fillStyle = main; c.fill(); c.restore(); c.strokeStyle = main; c.lineWidth = 2; c.stroke();
  labels.forEach((l, i) => { const p = pt(i, 1), al = i === 0 || i === 3 ? 'center' : i < 3 ? 'left' : 'right'; T(c, l + ' ' + sk[i], p[0] + (i === 0 || i === 3 ? 0 : i < 3 ? 7 : -7), p[1] + (i === 0 ? -9 : i === 3 ? 19 : i === 1 || i === 5 ? 0 : 9), f(12, 700), INK, al); });
}
// d: { season, team, name, no, sub, photo(Image), main（チームの色）, headline, series, measNote, years:[{season, g…}], skills, skLabels, quiz, asOf, comment, signer }
export function drawGrowth(d) {
  const [cv, c] = canvas(PW, PH, 2), main = d.main, X0 = 49, X1 = PW - 49, W = X1 - X0; R(c, 0, 0, PW, PH, '#fff');
  const head = (text, note, x, y) => { T(c, text, x, y, f(16, 900), INK); const w = c.measureText(text).width; if (note) T(c, note, x + w + 10, y, f(12, 500), SUB); };
  T(c, d.season + '年度 成長シート', X0, 60, f(17, 900), INK); T(c, d.team, X1, 60, f(13, 700), SUB, 'right', 380); R(c, X0, 73, W, 3, main);
  // 写真・名前・一文
  const px = X0, py = 90, pw = 104, ph = 124; c.save(); c.beginPath(); c.rect(px, py, pw, ph); c.clip(); R(c, px, py, pw, ph, SOFT);
  if (d.photo) { const s = Math.max(pw / d.photo.width, ph / d.photo.height), w = d.photo.width * s, h = d.photo.height * s; c.drawImage(d.photo, px + (pw - w) / 2, py + (ph - h) * .3, w, h); }
  else { c.translate(px, py); c.fillStyle = '#c9b699'; c.beginPath(); c.roundRect(33, 70, 38, 38, 18); c.fill(); c.fillStyle = main; c.fill(new Path2D('M27 82V74C27 58 38 49 52 49S76 58 76 72L89 77V82Z')); c.fill(new Path2D('M15 124C17 111 30 106 52 106S87 111 89 124Z')); }
  c.restore();
  const nx = px + pw + 20; T(c, String(d.no), nx, 140, f(31, 800, NUM), main); const nw = c.measureText(String(d.no)).width; T(c, d.name, nx + nw + 12, 140, f(36, 900), INK, 'left', X1 - nx - nw - 12);
  T(c, d.sub, nx, 164, f(13, 700), SUB, 'left', X1 - nx); if (d.headline) T(c, d.headline, nx, 198, f(19, 900), INK, 'left', X1 - nx);
  let y = 246;
  // からだの成長
  head('からだの成長', d.measNote, X0, y);
  if (d.series.length) { const w = (W - 18) / 2, h = 140; d.series.forEach((s, i) => lineChart(c, s, X0 + (i % 2) * (w + 18), y + 13 + Math.floor(i / 2) * (h + 9), w, h, main)); y += 13 + Math.ceil(d.series.length / 2) * (h + 9) + 26; }
  else { T(c, 'この年度の測定記録はありません。', X0, y + 28, f(12, 500), SUB); y += 66; }
  // 試合の成績
  head('試合の成績', '', X0, y); const cols = [230, 290, 350, 416, 476, 537, 616, 677, X1 - 6]; y += 30;
  T(c, '年度', X0 + 6, y, f(11, 700), SUB); ['試合', '打数', '安打', '打率', '打点', '得点', '四死球', '三振', '盗塁'].forEach((s, i) => T(c, s, cols[i], y, f(11, 700), SUB, 'right')); y += 11;
  d.years.forEach((r, i) => { const h = i ? 31 : 35; if (!i) R(c, X0, y, W, h, '#f4f2ea'); L(c, X0, y, X1, y, RULE); const fo = f(i ? 13 : 15, i ? 500 : 900), b = y + h / 2 + 5; T(c, r.season + '年度', X0 + 6, b, fo, INK); [r.g, r.ab, r.h, E.avg(r), r.rbi, r.run, r.bb, r.k, r.sb].forEach((v, j) => T(c, String(v), cols[j], b, fo, INK, 'right')); y += h; });
  L(c, X0, y, X1, y, RULE); y += 34;
  // スキル・野球のルール（あるものだけ）
  if (d.skills || d.quiz) {
    if (d.skills) { head('スキル', 'コーチの評価（5段階）' + (d.asOf ? '・' + d.asOf : ''), X0, y); hexagon(c, X0 + 166, y + 104, 57, d.skills, d.skLabels, main); }
    if (d.quiz) {
      const x = d.skills ? X0 + 360 : X0, w = X1 - x, q = d.quiz; head('野球のルール', 'クイズの進み具合' + (d.asOf ? '・' + d.asOf : ''), x, y);
      T(c, String(q.done), x, y + 52, f(42, 800, NUM), INK); const bw = c.measureText(String(q.done)).width; T(c, '/ ' + q.total + '問をマスター', x + bw + 9, y + 51, f(13, 700), SUB);
      R(c, x, y + 68, w, 10, SOFT); R(c, x, y + 68, w * Math.min(1, q.done / q.total), 10, main);
      let ty = y + 105; if (q.best) { T(c, 'いちばん得意な分野は「' + q.best + '」です。', x, ty, f(13, 500), INK, 'left', w); ty += 21; } if (q.next) T(c, '次は「' + q.next + '」の問題に進みましょう。', x, ty, f(13, 500), INK, 'left', w);
    }
    y += d.skills ? 208 : 152;
  }
  // コーチからひとこと。残りの高さを使う（空なら手書き用の線）
  const by = y - 12, bh = Math.min(PH - 62 - by, d.comment ? 250 : 440); c.strokeStyle = main; c.lineWidth = 1.2; c.strokeRect(X0, by, W, bh);
  T(c, 'コーチからひとこと', X0 + 16, by + 28, f(15, 900), INK);
  if (d.comment) {
    const room = bh - 42 - (d.signer ? 30 : 10); let size = 15, ls; do { ls = wrap(c, d.comment, f(size, 700), W - 48); if (ls.length * size * 1.7 <= room) break; size -= .5; } while (size > 8);
    ls.forEach((s, i) => T(c, s, X0 + 16, by + 57 + i * size * 1.7, f(size, 700), INK));
  } else for (let ly = by + 66; ly < by + bh - (d.signer ? 34 : 12); ly += 32) L(c, X0 + 16, ly, X1 - 16, ly, RULE);
  if (d.signer) T(c, d.signer, X1 - 16, by + bh - 14, f(13, 500), SUB, 'right');
  T(c, d.made || '', X0, PH - 34, f(11, 500), SUB); T(c, 'TO-DA 投打', X1, PH - 34, f(11, 500), SUB, 'right');
  return cv;
}
