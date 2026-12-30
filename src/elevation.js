// Front elevation and facade details as SVG, drawn from data/house.json (same numbers as the 3D model).
// Units are meters on the drawing; width/height are set in millimetres so it prints at true scale on A4.
const { roofLine, facadeOpenings, grooveRows, gableLines, screenParts, bandSlats } = await import(`./facade.js${new URL(import.meta.url).search}`);

const INK = '#232220', MID = '#6B665E', SOFT = '#A9A398', WALL = '#F6F1E6', GREEN = '#2F5D4A', STEEL = '#232220';
const f = (v) => Math.round(v * 10000) / 10000;
const num = (v, d = 2) => v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// small drawing kit: u = horizontal, z = height (up), all in meters; fs = text height on paper in mm
function kit(box, scale, cls = 'elev') {
  const [u0, z0, u1, z1] = box, W = u1 - u0, H = z1 - z0, mm = 1000 / scale, out = [], k = scale / 1000;
  const Y = (z) => z1 - z;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(H)}" width="${f(W * mm)}mm" height="${f(H * mm)}mm" class="${cls}" font-family="Albert Sans, system-ui, sans-serif">`);
  const X = (u) => u - u0;
  const K = {
    k, out,
    rect: (a, b, c, d, attr) => out.push(`<rect x="${f(X(Math.min(a, c)))}" y="${f(Y(Math.max(b, d)))}" width="${f(Math.abs(c - a))}" height="${f(Math.abs(d - b))}" ${attr}/>`),
    line: (a, b, c, d, col = INK, w = 0.18, dash = '') => out.push(`<line x1="${f(X(a))}" y1="${f(Y(b))}" x2="${f(X(c))}" y2="${f(Y(d))}" stroke="${col}" stroke-width="${f(w * k)}"${dash ? ` stroke-dasharray="${dash.split(' ').map((v) => f(v * k)).join(' ')}"` : ''}/>`),
    poly: (pts, attr) => out.push(`<polygon points="${pts.map(([a, b]) => `${f(X(a))},${f(Y(b))}`).join(' ')}" ${attr}/>`),
    text: (a, b, s, { fs = 2.3, col = INK, anchor = 'start', w = 400, rot = 0 } = {}) => out.push(`<text x="${f(X(a))}" y="${f(Y(b))}" font-size="${f(fs * k)}" font-weight="${w}" text-anchor="${anchor}" fill="${col}"${rot ? ` transform="rotate(${rot} ${f(X(a))} ${f(Y(b))})"` : ''}>${esc(s)}</text>`),
    sw: (w) => f(w * k),
    end: () => { out.push('</svg>'); return out.join('\n'); },
  };
  // horizontal dimension chain at height z; vertical chain at u
  K.dimH = (us, z, fmt = num) => { for (let i = 0; i < us.length; i++) { K.tick(us[i], z); if (i) { K.line(us[i - 1], z, us[i], z, MID, 0.12); K.text((us[i - 1] + us[i]) / 2, z + 0.8 * k, fmt(us[i] - us[i - 1]), { fs: 2.1, anchor: 'middle', col: MID }); } } };
  K.dimV = (zs, u, fmt = num) => { for (let i = 0; i < zs.length; i++) { K.tick(u, zs[i]); if (i) { K.line(u, zs[i - 1], u, zs[i], MID, 0.12); K.text(u - 0.8 * k, (zs[i - 1] + zs[i]) / 2, fmt(zs[i] - zs[i - 1]), { fs: 2.1, anchor: 'middle', col: MID, rot: -90 }); } } };
  K.tick = (a, b) => K.line(a - 0.7 * k, b - 0.7 * k, a + 0.7 * k, b + 0.7 * k, MID, 0.2);
  K.level = (u, z, s) => { K.poly([[u, z], [u - 1 * k, z + 1.7 * k], [u + 1 * k, z + 1.7 * k]], `fill="${INK}"`); K.text(u + 1.6 * k, z + 0.5 * k, s, { fs: 2.1 }); };
  // leader: dot on the object, line to the text
  K.lead = (a, b, c, d, lines, anchor = 'start') => {
    out.push(`<circle cx="${f(X(a))}" cy="${f(Y(b))}" r="${f(0.5 * k)}" fill="${GREEN}"/>`); K.line(a, b, c, d, GREEN, 0.15);
    lines.forEach((s, i) => K.text(c + (anchor === 'end' ? -0.8 : 0.8) * k, d - (i * 2.8 - 0.8) * k, s, { fs: 2.2, anchor, w: i ? 400 : 600, col: i ? MID : INK }));
  };
  return K;
}

export function facadeElevation(data, { scale = 75 } = {}) {
  const F = data.facade, g = F.grooves, sc = F.screen, p = screenParts(data), lz = data.levels[g.level].z, h = data.levels[g.level].h;
  const rf = data.roofs.find((r) => r.id === g.gable), L = roofLine(rf), [wx0, , wx1] = rf.rect;
  const can = data.roofs.find((r) => r.id === 'kanopi-carport');
  const K = kit([-2.25, -0.72, 11.35, 9.95], scale), { rect, line, poly, text } = K;
  const thin = (c = INK, w = 0.2) => `stroke="${c}" stroke-width="${K.sw(w)}"`;
  // ground floor and carport: unchanged, drawn light
  line(-0.6, 0, 9.6, 0, INK, 0.4);
  rect(wx0 - 0.075, 0, wx1 + 0.075, 3.0, `fill="#FBFAF7" ${thin(SOFT)}`);
  rect(0, 0, wx0 - 0.075, 2.8, `fill="none" ${thin(SOFT)} stroke-dasharray="${K.sw(1.5)} ${K.sw(1)}"`);
  text(0.96, 1.35, 'roster nako', { fs: 2, col: SOFT, anchor: 'middle' }); text(0.96, 1.1, 'taman', { fs: 2, col: SOFT, anchor: 'middle' });
  for (const w of data.walls) if (w.level === 'lt1' && Math.abs(w.a[1] - g.wallY) < 1e-6 && Math.abs(w.b[1] - g.wallY) < 1e-6) for (const o of w.open || []) {
    const a = Math.min(w.a[0], w.b[0]) + o.at, s = o.type === 'window' ? o.sill : 0;
    rect(a, s, a + o.w, o.head, `fill="#FFFFFF" ${thin(MID)}`); text(a + o.w / 2, (s + o.head) / 2 - 0.05, (o.note || '').slice(0, 3).trim(), { fs: 2.1, col: GREEN, w: 600, anchor: 'middle' });
  }
  for (const b of data.facadeBands || []) {                                                              // slats and black frame on the ground-floor wall
    if (b.id === 'bingkaiP1') rect(b.rect[0], b.z, b.rect[2], b.z + b.h, `fill="${STEEL}"`);
    if (b.slats) for (const [a, c] of bandSlats(b)) rect(a, b.z + (b.inset || 0), c, b.z + b.h - (b.inset || 0), `fill="#E2CDB2" ${thin(MID, 0.1)}`);
  }
  if (can) {
    const [cx0, , cx1] = can.rect;
    const cz = can.z - (can.fall || 0);                                                                  // front edge
    rect(cx0, cz, cx1, cz + can.t, `fill="#E4E0D8" ${thin(SOFT)}`);
    for (const q of can.posts || []) rect(q[0] - 0.05, 0, q[0] + 0.05, cz, `fill="#F0EDE6" ${thin(SOFT)}`);
    text(4.4, 1.25, 'lantai 1 + carport', { fs: 2.1, col: MID, anchor: 'middle' });
  }
  // lantai 2 wall, gable, grooves
  rect(g.x[0], lz - 0.15, wx1 + 0.075, lz + h, `fill="${WALL}" ${g.plain ? 'stroke="none"' : thin(INK, 0.2)}`);
  if (g.plain) for (const q of [[g.x[0], lz - 0.15, g.x[0], lz + h], [wx1 + 0.075, lz - 0.15, wx1 + 0.075, lz + h], [g.x[0], lz - 0.15, wx1 + 0.075, lz - 0.15]]) line(...q, INK, 0.2);   // no line between wall and gable
  poly([[wx0, L.eave], [wx1, L.eave], [L.xm, L.ridge]], `fill="${WALL}"`);
  for (const l of grooveRows(data, h).lines) line(l.x0, lz + l.z, l.x1, lz + l.z, MID, 0.13);
  for (const l of gableLines(data)) line(l.x0, l.z, l.x1, l.z, MID, 0.13);
  for (const o of facadeOpenings(data)) {
    rect(o.x0, lz + o.z0, o.x1, lz + o.z1, `fill="#FFFFFF" ${thin(INK, 0.25)}`);
    if (o.o.type !== 'window') line((o.x0 + o.x1) / 2, lz, (o.x0 + o.x1) / 2, lz + o.z1, INK, 0.25);
    else text((o.x0 + o.x1) / 2, lz + (o.z0 + o.z1) / 2 - 0.06, (o.o.note || '').slice(0, 3).trim(), { fs: 2.1, col: GREEN, w: 600, anchor: 'middle' });
  }
  if (F.band) rect(F.band.x[0], lz + F.band.z, F.band.x[1], lz + F.band.z + F.band.h, `fill="${STEEL}"`);
  // roof edge: thickness 12 cm, overhang only on the west side
  const v = 0.12 / Math.cos(Math.atan(L.tan)), ow = rf.over.west ?? rf.over.side ?? 0, oe = rf.over.east ?? rf.over.side ?? 0;
  const xa = wx0 - ow, xb = wx1 + oe;
  poly([[xa, L.z(xa)], [L.xm, L.ridge], [xb, L.z(xb)], [xb, L.z(xb) + v], [L.xm, L.ridge + v], [xa, L.z(xa) + v]], `fill="#8B877F" ${thin(INK, 0.2)}`);
  // roof gutters (cut) and the east downpipe, drawn above the canopy
  const rw = data.rainwater, roofG = rw ? rw.gutters.filter((q) => q.roof === rf.id) : [];
  for (const q of roofG) rect(q.rect[0], q.z, q.rect[2], q.z + q.h, `fill="${STEEL}"`);
  const dp = rw && rw.pipes[0];
  if (dp) { const r = dp.d * 0.0127, x = dp.pts[0][0]; rect(x - r, can.z + can.t, x + r, dp.pts[0][2], `fill="#FFFFFF" ${thin(MID, 0.2)}`); }
  // balcony slab and steel screen
  const bx = F.balcony.x, rh = F.balcony.railing;
  rect(bx[0], lz - 0.15, bx[1], lz, `fill="#FFFFFF" ${thin(INK, 0.3)}`);
  if (sc.x[1] < bx[1] - 0.05) rect(sc.x[1], lz, bx[1], lz + rh, `fill="#CFE1EC" fill-opacity="0.55" ${thin('#4F7F9C', 0.25)}`);   // glass railing beside the screen
  for (const b of [...p.fins, ...p.rails.filter((r) => r.x1 - r.x0 > 1)]) rect(b.x0, b.z0, b.x1, b.z1, `fill="${STEEL}"`);
  const t = p.top; poly([[t.x0, t.za], [t.x1, t.zb], [t.x1, t.zb - t.v], [t.x0, t.za - t.v]], `fill="${STEEL}"`);
  // dimensions
  K.dimH([0, ...new Set([bx[0], sc.x[1], bx[1]]), wx1], -0.5); text(wx1 + 0.2, -0.53, 'as dinding', { fs: 2, col: MID });
  K.dimV([0, lz, L.eave, L.ridge], -0.95);
  for (const z of [0, lz, L.eave, L.ridge]) line(-0.95, z, z > 5 && z < 7 ? xa - 0.1 : z > 9 ? L.xm - 0.35 : z ? 1.8 : -0.6, z, SOFT, 0.1, '1 1');
  for (const z of [0, lz, L.eave, L.ridge]) K.text(-2.2, z + 0.04, `${z ? '+' : '±'}${num(z)}`, { fs: 2.2 });
  const rx = wx1 + 0.35;
  if (F.band) K.lead(8.4, lz + F.band.z + 0.1, rx, 6.75, ['Pita besi hitam', `tinggi ${num(F.band.h * 100, 0)} cm, di muka`, 'ring balok', ...(F.pending ? [F.pending] : [])]);
  if (dp) {
    K.lead(roofG[0].rect[2], roofG[0].z + 0.08, rx, 7.0, ['Talang timur', `${num((roofG[0].rect[2] - roofG[0].rect[0]) * 100, 0)} × ${num(roofG[0].h * 100, 0)} cm, di atas`, 'dinding sendiri']);
    K.lead(dp.pts[0][0], 5.35, rx, 5.85, [`Pipa turun PVC Ø${dp.d}"`, 'cat warna dinding']);
  }
  K.lead(8.4, lz + 1.0, rx, 4.75, g.plain ? ['Dinding polos', 'plester + acian halus', 'tanpa tali air'] : ['Tali air mendatar', `${num(g.w * 100, 1)} × ${num(g.d * 100, 0)} cm, tiap ${num(g.pitch * 100, 0)} cm`, 'warna = cat dinding']);
  K.lead(6.4, L.eave + 1.4, rx - 1.2, 8.75, [g.plain ? 'Segitiga atap: dinding plester polos' : 'Segitiga atap: dinding plester + tali air', 'rata dengan dinding di bawahnya']);
  if (sc.x[1] < bx[1] - 0.05) K.lead(bx[1] - 0.25, lz + 0.55, rx, 3.55, ['Railing kaca', `tinggi min. ${num(rh)} m`, 'depan + kedua sisi']);
  K.lead(p.fins[8].x0 + 0.02, 6.6, 1.55, 8.75, ['Kisi besi hollow hitam', `${sc.n} batang, as ${num(p.pitch * 100, 1)} cm`, `celah bersih ${num(p.gap * 100, 1)} cm`, ...(F.pending ? [F.pending] : [])], 'end');
  return K.end();
}

// section through the balcony (y–z): screen on the slab edge, middle arm to the ring beam, roof overhang
export function facadeSection(data, { scale = 75, x = data.facade.screen.x[0] + 1 } = {}) {
  const F = data.facade, g = F.grooves, sc = F.screen, p = screenParts(data), lz = data.levels[g.level].z, h = data.levels[g.level].h;
  const rf = data.roofs.find((r) => r.id === g.gable), L = roofLine(rf), zr = L.z(x), over = rf.over.front ?? rf.over.end, end = rf.rect[3] + over, slab = F.balcony.edge, v = 0.12 / Math.cos(Math.atan(L.tan));
  const K = kit([7.6, 2.45, 12.1, zr + 0.75], scale), { rect, line, text } = K, st = `stroke="${INK}" stroke-width="${K.sw(0.2)}"`;
  const pg = facadeOpenings(data).find((o) => o.x0 < x && o.x1 > x);
  rect(7.7, lz - 0.15, slab, lz, `fill="#CFCAC0" ${st}`);                                         // slab
  rect(g.wallY - 0.075, lz + (pg ? pg.z1 : 0), g.face + g.d, zr, `fill="${WALL}" ${st}`);          // wall above the sliding door
  rect(g.wallY - 0.075, lz + h - 0.2, g.face, lz + h, `fill="#CFCAC0" ${st}`);                     // ring beam
  if (pg) rect(g.wallY - 0.02, lz, g.wallY + 0.02, lz + pg.z1, `fill="#CFE1EC" stroke="${MID}" stroke-width="${K.sw(0.15)}"`);
  if (F.band) rect(g.face + g.d, lz + F.band.z, g.face + g.d + F.band.t, lz + F.band.z + F.band.h, `fill="${STEEL}"`);
  rect(7.7, zr, end, zr + v, `fill="#8B877F" ${st}`);                                              // roof
  const sd = (sc.depth || sc.fin) / 2;
  rect(sc.y - sd, p.zb - sc.rail[1], sc.y + sd, zr, `fill="${STEEL}"`);
  const a = p.arms[0]; if (a) rect(a.y0, a.z0, a.y1, a.z1, `fill="${STEEL}"`);
  K.dimH([g.face + g.d, sc.y - sd, slab], lz - 0.4, (d) => num(d * 100, 0));
  K.dimH([g.wallY, end], zr + 0.35, (d) => num(d * 100, 0));
  K.lead(sc.y, 4.6, 9.75, 4.6, ['Kisi di tepi plat', 'as 6 cm dari tepi']);
  if (a) K.lead(9.1, a.z0 + 0.02, 9.75, 5.75, ['Lengan penahan', `${sc.arms} buah, ke ring balok`]);
  K.lead(end - 0.1, zr + 0.06, 9.75, zr - 0.05, [`Tritisan ${num(over * 100, 0)} cm`, 'rangka atas dibaut', 'ke rangka atap']);
  K.lead(8.0, lz - 0.08, 7.8, lz - 0.62, ['Plat']);
  text(8.2, lz + 1.15, 'PG3', { fs: 2.1, col: GREEN, w: 600, anchor: 'middle' });
  return K.end();
}

// plan detail of the uprights
export function screenDetail(data, { scale = 5 } = {}) {
  const sc = data.facade.screen, p = screenParts(data), K = kit([-0.045, -0.1, 0.345, 0.12], scale), { rect } = K, fi = sc.fin, fd = sc.depth || fi, t = 0.0012;
  for (let i = 0; i < 3; i++) { const a = i * p.pitch;
    rect(a, 0, a + fi, fd, `fill="${STEEL}"`); rect(a + t, t, a + fi - t, fd - t, 'fill="#FBFAF7"'); }
  K.tick(-0.008, 0); K.tick(-0.008, fd); K.line(-0.008, 0, -0.008, fd, MID, 0.12); K.text(-0.012, fd / 2 - 0.004, num(fd * 1000, 0), { fs: 2.1, col: MID, anchor: 'end' });
  K.dimH([0, fi, p.pitch], -0.025, (d) => num(d * 1000, 0)); K.dimH([fi / 2, fi / 2 + p.pitch, fi / 2 + 2 * p.pitch], -0.06, (d) => num(d * 1000, 0));
  K.text(-0.04, 0.085, 'luar (jalan) ↓ · dalam (balkon) ↑', { fs: 2.1, col: MID });
  return K.end();
}

// vertical section of the grooved plaster
export function grooveDetail(data, { scale = 5 } = {}) {
  const g = data.facade.grooves, K = kit([-0.12, -0.045, 0.27, 0.245], scale), { rect, line } = K, pl = 0.02;
  rect(-0.1, -0.03, 0, 0.23, `fill="#E4E0D8" stroke="${MID}" stroke-width="${K.sw(0.2)}"`); K.text(-0.05, 0.1, 'hebel', { fs: 2.1, col: MID, anchor: 'middle', rot: -90 });
  rect(0, -0.03, pl, 0.23, `fill="${WALL}" stroke="${INK}" stroke-width="${K.sw(0.2)}"`);
  for (const z of [0, g.pitch]) { rect(pl - g.d, z - g.w / 2, pl + 0.001, z + g.w / 2, 'fill="#FBFAF7"'); line(pl - g.d, z - g.w / 2, pl - g.d, z + g.w / 2); line(pl - g.d, z - g.w / 2, pl, z - g.w / 2); line(pl - g.d, z + g.w / 2, pl, z + g.w / 2); }
  K.tick(0.05, 0); K.tick(0.05, g.pitch); line(0.05, 0, 0.05, g.pitch, MID, 0.12); K.text(0.054, 0.1, `${num(g.pitch * 1000, 0)}`, { fs: 2.1, col: MID });
  K.lead(pl - g.d / 2, g.pitch, 0.085, 0.215, ['Alur 15 × 10 mm', 'lebar × dalam']);
  K.lead(pl / 2, 0.06, 0.085, 0.06, ['Plester + acian', 'min. 20 mm']);
  return K.end();
}
