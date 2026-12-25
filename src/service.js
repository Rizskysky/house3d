// Service-area sheet for the contractor document: plan with the canopy and both drain runs, and a cross-section.
// Everything positional comes from house.json (roof `kanopi-service`, `drains`, equipment boxes, openings).
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cm = (v) => `${v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100))}`;
const COL = { bekas: '#C8641E', hujan: '#2468A8' };
const INK = '#2B2A27', MUTED = '#6B665E';
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" style="width:100%;display:block" font-family="Albert Sans, Helvetica, Arial, sans-serif">
  <defs><marker id="sv-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${INK}"/></marker></defs>${body}</svg>`;
const text = (x, y, t, o = {}) => `<text x="${x}" y="${y}" font-size="${o.s || 15}" text-anchor="${o.a || 'middle'}" fill="${o.f || INK}" font-weight="${o.w || 400}"${o.halo ? ' stroke="#fff" stroke-width="4" paint-order="stroke"' : ''}>${esc(t)}</text>`;
const rect = (x, y, w, h, a) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${a}/>`;
const line = (x1, y1, x2, y2, a) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${a}/>`;

export function servicePlan(data) {
  const S = 122, X = (x) => 60 + (x + 0.35) * S, Y = (y) => 122 + y * S, out = [];
  const r = data.roofs.find((q) => q.type === 'yard'), [x0, , x1] = r.rect, end = x0 + r.sheets * r.sheet;
  const R = (a, b, c, d, at) => out.push(rect(X(a), Y(b), (c - a) * S, (d - b) * S, at));
  // ground: street side, prayer room, yard, kitchen/studio strip
  R(-0.35, -0.08, -0.08, 2.95, 'fill="#DAD6CE"');
  R(0, 0, 2, 2.95, 'fill="#F6F2E9"'); R(2, 1.5, 9, 2.95, 'fill="#F6F2E9"');
  R(x0, 0.075, end, 1.425, 'fill="#DDEAF0"'); R(end, 0.075, 8.925, 1.425, 'fill="#fff"');
  for (let x = end + r.gap; x < x1; x += r.gap) out.push(line(X(x), Y(0.075), X(x), Y(1.425), 'stroke="#D5CFC3" stroke-width="1.5"'));
  for (let i = 1; i < r.sheets; i++) out.push(line(X(x0 + i * r.sheet), Y(0.075), X(x0 + i * r.sheet), Y(1.425), 'stroke="#8FB2C2" stroke-width="1.2" stroke-dasharray="6 5"'));
  // walls
  const W = 'fill="#77736B"';
  R(-0.075, -0.075, 9.075, 0.075, W); R(8.925, -0.075, 9.075, 2.95, W); R(-0.075, -0.075, 0.075, 2.95, W); R(1.94, 0, 2.06, 1.5, W); R(1.925, 1.425, 9.075, 1.575, W); R(1.925, 1.5, 2.075, 2.95, W); R(6.95, 1.5, 7.05, 2.95, W);
  const back = data.walls.find((w) => w.level === 'lt1' && w.kind === 'ext' && w.a[1] === 1.5 && w.b[1] === 1.5), wx = Math.min(back.a[0], back.b[0]);
  for (const o of back.open) R(wx + o.at, 1.425, wx + o.at + o.w, 1.575, o.type === 'door' ? 'fill="#E3B36B"' : 'fill="#9CC7DE"');
  // drain runs below the equipment
  for (const l of data.drains.lines) {
    const pts = l.pts.map(([x, y]) => `${X(Math.max(x, -0.3)).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
    out.push(`<polyline points="${pts}" fill="none" stroke="${COL[l.kind]}" stroke-width="${l.main ? 6 : 3.5}" stroke-linejoin="round"${l.main ? '' : ' stroke-dasharray="9 4"'}/>`);
    if (l.pts[0][2] > 0.3) out.push(`<circle cx="${X(l.pts[0][0])}" cy="${Y(l.pts[0][1])}" r="6" fill="#fff" stroke="${COL[l.kind]}" stroke-width="3"/>`);
    if (l.main) out.push(`<path d="M${X(-0.33)} ${Y(l.pts[1][1])}l16 -8v16z" fill="${COL[l.kind]}"/>`);
  }
  for (const b of data.boxes.filter((q) => q.level === 'site' && ['washer', 'laundrySink', 'hoistRack', 'acOutdoor'].includes(q.type) && q.rect[1] < 1.5 || /^pompa/.test(q.note || ''))) {
    const [a, c, d, e] = b.rect, over = ['hoistRack', 'acOutdoor'].includes(b.type);
    R(a, c, d, e, `fill="${over ? 'none' : '#fff'}" fill-opacity="0.85" stroke="${INK}" stroke-width="1.4"${over ? ' stroke-dasharray="5 4"' : ''}`);
    const name = { washer: 'Mesin cuci', laundrySink: 'Bak cuci', hoistRack: 'Jemuran katrol (di atas)', acOutdoor: 'AC studio' }[b.type] || 'Pompa';
    out.push(text((X(a) + X(d)) / 2, b.type === 'hoistRack' ? Y(c) + 24 : (Y(c) + Y(e)) / 2 + 5, name, { s: name === 'Pompa' ? 12 : 13, halo: true }));
  }
  const sink = data.boxes.find((b) => b.type === 'sink');
  R(...sink.rect, `fill="#fff" stroke="${INK}" stroke-width="1.4"`); out.push(text(X(sink.rect[0]) - 8, Y(2.56), 'Sink dapur', { s: 14, a: 'end' }));
  const place = { lemak: [0, 38], kontrol: [0, 34], fd: [0, 26] };
  for (const n of data.drains.nodes) {
    const h = n.size / 2, [x, y] = n.at, c = Math.abs(y - 1.02) < 0.01 ? COL.bekas : COL.hujan;
    if (n.type === 'fd') out.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="9" fill="#fff" stroke="${c}" stroke-width="3"/>`, line(X(x) - 5, Y(y), X(x) + 5, Y(y), `stroke="${c}" stroke-width="2"`));
    else R(x - h, y - h, x + h, y + h, `fill="#fff" stroke="${c}" stroke-width="3"`);
    const low = y < 0.9 && n.type === 'kontrol';
    out.push(text(X(x) + (low ? 0 : place[n.type][0]), Y(y) + (low ? 34 : place[n.type][1]), n.label, { s: 13, w: 600, f: c, halo: true }));
  }
  // labels
  out.push(text(X(1), Y(2.1), 'Musholla', { s: 17, w: 600 }), text(X(1), Y(2.28), 'pipa di bawah lantai,', { s: 13, f: MUTED }), text(X(1), Y(2.42), 'tanpa sambungan', { s: 13, f: MUTED }));
  out.push(text(X(4.4), Y(2.1), 'Dapur', { s: 17, w: 600 }), text(X(8), Y(2.1), 'Studio', { s: 17, w: 600 }));
  out.push(text(X(2.575), Y(1.72), 'P5', { s: 13 }), text(X(4.95), Y(1.72), 'J1', { s: 13 }), text(X(8), Y(1.72), 'J2', { s: 13 }));
  out.push(`<text transform="translate(${X(-0.17)} ${Y(2.1)}) rotate(-90)" font-size="14" text-anchor="middle" fill="${INK}">Jalan samping</text>`);
  out.push(text(X(6.56), Y(1.86), 'dari sink Ø3"', { s: 12, a: 'end', f: COL.bekas }), text(X(7.0), Y(0.32), 'talang Ø3"', { s: 12, a: 'start', f: COL.hujan, halo: true }));
  out.push(text(X(1), Y(0.62), 'Air hujan Ø3"', { s: 13, w: 600, f: COL.hujan, halo: true }), text(X(1), Y(1.2), 'Air bekas Ø4"', { s: 13, w: 600, f: COL.bekas, halo: true }));
  // dimensions
  const dim = (a, b, t) => out.push(line(X(a) + 2, 92, X(b) - 2, 92, `stroke="${INK}" stroke-width="1.3" marker-start="url(#sv-a)" marker-end="url(#sv-a)"`), text((X(a) + X(b)) / 2, 82, t, { s: 15, w: 600 }));
  dim(x0, end, `Kanopi Solarflat ${(end - x0).toFixed(2).replace('.', ',')} m (${r.sheets} lembar @1,22 m)`); dim(end, x1, `Terbuka ${(x1 - end).toFixed(2).replace('.', ',')} m, kisi besi`);
  out.push(text(60, 34, 'Denah kanopi + pipa buangan', { s: 21, w: 700, a: 'start' }));
  // legend + levels
  const ly = Y(2.95) + 34, mains = data.drains.lines.filter((l) => l.main);
  mains.forEach((l, i) => {
    const [a, b] = l.pts, L = a[0] - b[0], y = ly + i * 26;
    out.push(line(60, y - 5, 110, y - 5, `stroke="${COL[l.kind]}" stroke-width="6"`));
    out.push(text(122, y, `${l.kind === 'bekas' ? 'Air bekas' : 'Air hujan'} PVC Ø${l.d}", miring ${(100 * (a[2] - b[2]) / L).toFixed(1).replace('.', ',')}%. Dasar pipa ${cm(a[2])} cm di ujung timur, ${cm(b[2])} cm di batas tanah, dari lantai dapur ±0. ${l.kind === 'bekas' ? 'Ke saluran jalan samping.' : 'Ke sumur resapan, luapan ke saluran.'}`, { s: 14, a: 'start' }));
  });
  out.push(text(60, ly + 54, 'Air kloset lantai 2 tidak masuk ke dua pipa ini. Ukur dasar saluran jalan samping dulu sebelum menggali.', { s: 14, a: 'start', w: 600 }));
  return svg(1250, ly + 70, out.join(''));
}

export function serviceSection(data) {
  const r = data.roofs.find((q) => q.type === 'yard'), K = 150, X = (y) => 330 + y * K * 1.3, Z = (z) => 500 - z * K, out = [];
  const R = (a, z0, b, z1, at) => out.push(rect(X(a), Z(z1), X(b) - X(a), (z1 - z0) * K, at));
  R(-0.4, -0.75, 2.1, -0.05, 'fill="#EFE9DC"'); R(0.075, -0.13, 1.425, -0.05, 'fill="#C9C5BC"'); R(1.575, -0.1, 2.1, 0, 'fill="#C9C5BC"');
  R(-0.075, -0.75, 0.075, 2.4, 'fill="#77736B"'); R(1.425, -0.75, 1.575, 2.85, 'fill="#CFC6B4" stroke="#77736B"'); R(1.425, 2.85, 2.1, 3.15, 'fill="#77736B"');
  for (const z of [2.4, 2.6]) R(-0.05, z, 0.05, z + 0.2, `fill="#fff" stroke="${INK}" stroke-width="1.6"`);
  out.push(line(X(0), Z(r.zRear + 0.03), X(1.42), Z(r.zHouse + 0.03), 'stroke="#4B7F92" stroke-width="8"'));
  R(-0.07, r.zRear - 0.04, 0.03, r.zRear + 0.07, 'fill="#333"');
  const w = data.boxes.find((b) => b.type === 'washer'); R(w.rect[1], -0.05, w.rect[3], 0.8, `fill="#fff" stroke="${INK}" stroke-width="1.6"`); out.push(text((X(w.rect[1]) + X(w.rect[3])) / 2, Z(0.36), 'Mesin cuci', { s: 14 }));
  const h = data.boxes.find((b) => b.type === 'hoistRack');
  for (let i = 0; i < 5; i++) { const y = h.rect[1] + 0.03 + i * (h.rect[3] - h.rect[1] - 0.06) / 4; R(y - 0.012, h.h - [0.7, 0.55, 0.75, 0.6, 0.7][i], y + 0.012, h.h, 'fill="#A9BFAE"'); out.push(`<circle cx="${X(y)}" cy="${Z(h.h)}" r="4.5" fill="${INK}"/>`); }
  const at = { bekas: 3.25, hujan: 2.55 }, zz = {};
  for (const l of data.drains.lines.filter((q) => q.main)) {
    const [a, b] = l.pts, z = a[2] + (b[2] - a[2]) * (a[0] - at[l.kind]) / (a[0] - b[0]), rad = l.d * 0.0127; zz[l.kind] = [a[1], z + rad];
    out.push(`<circle cx="${X(a[1])}" cy="${Z(z + rad)}" r="${rad * K}" fill="#fff" stroke="${COL[l.kind]}" stroke-width="4"/>`);
  }
  const lead = (x1, y1, x2, y2) => out.push(line(x1, y1, x2, y2, 'stroke="#8B867C" stroke-width="1.2"'));
  const right = (y, tx, ty, t, o) => { lead(772, y - 5, tx, ty); out.push(text(780, y, t, { a: 'start', ...o })); };
  right(58, X(1.0), Z(3.0), 'Solarflat Frost Clear 3 mm, miring ±8° ke belakang');
  right(92, X(1.7), Z(3.0), 'Rangka diangkur ke balok beton lantai 2, bukan ke hebel');
  right(188, X(h.rect[3] - 0.03), Z(h.h), 'Jemuran katrol, batang ±2,1 m');
  right(420, X(1.6), Z(-0.05), 'Lantai service area ±5 cm di bawah lantai dapur ±0');
  right(588, X(zz.bekas[0]) + 9, Z(zz.bekas[1]) + 2, 'Air bekas Ø4", as ±40 cm dari dinding rumah', { f: COL.bekas, w: 600 });
  right(552, X(zz.hujan[0]) + 6, Z(zz.hujan[1]), 'Air hujan Ø3", as ±65 cm dari tembok belakang', { f: COL.hujan, w: 600 });
  const left = (y, tx, ty, t) => { lead(228, y - 5, tx, ty); out.push(text(222, y, t, { a: 'end' })); };
  left(80, X(-0.06), Z(r.zRear + 0.02), 'Talang di atas tembok sendiri'); left(126, X(-0.05), Z(2.6), 'Roster nako 2 baris ±40 cm'); left(260, X(-0.07), Z(1.6), 'Tembok belakang 2,4 m');
  out.push(text(60, 24, 'Potongan di bagian yang beratap', { s: 21, w: 700, a: 'start' }));
  return svg(1250, 620, out.join(''));
}
