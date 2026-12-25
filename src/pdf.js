// JPEG を1ページ1枚で並べた PDF を作る（A4縦）。ライブラリは使わない
export function jpegPdf(pages) { // pages: [{ bytes: Uint8Array, w, h }]
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; put(n + ' 0 obj\n'); body(); put('\nendobj\n'); };
  const W = 595.28, H = 841.89, N = pages.length;
  put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put('<< /Type /Pages /Count ' + N + ' /Kids [' + pages.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + '] >>'));
  pages.forEach((p, i) => {
    const page = 3 + i * 3, content = page + 1, image = page + 2, draw = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /I Do Q';
    obj(page, () => put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /I ' + image + ' 0 R >> >> /Contents ' + content + ' 0 R >>'));
    obj(content, () => put('<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream'));
    obj(image, () => { put('<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.bytes.length + ' >>\nstream\n'); put(p.bytes); put('\nendstream'); });
  });
  const count = 3 + N * 3, xref = len;
  put('xref\n0 ' + count + '\n0000000000 65535 f \n');
  for (let n = 1; n < count; n++) put(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
  put('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const out = new Uint8Array(len); let at = 0; parts.forEach((b) => { out.set(b, at); at += b.length; });
  return out;
}
