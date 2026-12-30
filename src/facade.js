// Front facade: grooved plaster (tali air), the black steel band and the steel screen in front of the balcony.
// Pure numbers from data.facade, shared by the 3D model, the plans, the elevation drawing and walk mode.
// Plan coordinates: x = west→east, y = back→front, z = height above ground (meters).

export function roofLine(r) {                                   // underside of a gable roof at x
  const xm = (r.rect[0] + r.rect[2]) / 2, W = Math.abs(r.rect[2] - r.rect[0]) / 2, ridge = r.eave + r.rise, tan = r.rise / W;
  return { xm, W, ridge, tan, eave: r.eave, z: (x) => ridge - Math.abs(x - xm) * tan };
}

// openings of the facade wall in world x / height above the level floor
export function facadeOpenings(data) {
  const g = data.facade.grooves, out = [];
  for (const w of data.walls) {
    if (w.level !== g.level || Math.abs(w.a[1] - w.b[1]) > 1e-6 || Math.abs(w.a[1] - g.wallY) > 1e-6) continue;
    const s0 = Math.min(w.a[0], w.b[0]);
    for (const o of w.open || []) out.push({ x0: s0 + o.at, x1: s0 + o.at + o.w, z0: o.type === 'window' ? o.sill ?? 0.9 : 0, z1: o.head ?? 2.1, o });
  }
  return out.sort((a, b) => a.x0 - b.x0);
}

// plaster rows between grooves on the wall, split at openings: {x0, x1, z0, z1} above the level floor,
// and the groove lines themselves {x0, x1, z}. grooves.plain = smooth wall: no lines, rows only split at openings
export function grooveRows(data, h) {
  const g = data.facade.grooves, n = Math.round(h / g.pitch), ops = facadeOpenings(data), rows = [], lines = [], joint = !data.facade.band;   // joint: without the band a groove also runs between wall and gable
  const spans = (z) => {
    const out = []; let cur = g.x[0];
    for (const o of ops) if (z > o.z0 && z < o.z1) { if (o.x0 > cur) out.push([cur, o.x0]); cur = Math.max(cur, o.x1); }
    if (cur < g.x[1]) out.push([cur, g.x[1]]);
    return out;
  };
  if (g.plain) {
    const zs = [...new Set([0, h, ...ops.flatMap((o) => [o.z0, o.z1])])].filter((z) => z >= 0 && z <= h).sort((a, b) => a - b);
    for (let i = 1; i < zs.length; i++) for (const [x0, x1] of spans((zs[i - 1] + zs[i]) / 2)) rows.push({ x0, x1, z0: zs[i - 1], z1: zs[i] });
    return { rows, lines };
  }
  for (let k = 0; k < n; k++) {
    const a = k * g.pitch, b = Math.min((k + 1) * g.pitch, h), mid = (a + b) / 2;
    for (const [x0, x1] of spans(mid)) rows.push({ x0, x1, z0: k ? a + g.w / 2 : a, z1: b - (joint || b < h - 1e-6 ? g.w / 2 : 0) });
    if (k) for (const [x0, x1] of spans(a)) lines.push({ x0, x1, z: a });
  }
  if (joint) lines.push({ x0: g.x[0], x1: g.x[1], z: h });
  return { rows, lines };
}

// groove heights on the gable triangle (world z)
export function gableLines(data) {
  const g = data.facade.grooves, rf = data.roofs.find((r) => r.id === g.gable), L = roofLine(rf), out = [];
  if (g.plain) return out;
  for (let z = rf.eave + g.pitch; z < L.ridge - 0.05; z += g.pitch) out.push({ z, x0: L.xm - (L.ridge - z) / L.tan, x1: L.xm + (L.ridge - z) / L.tan });
  return out;
}

// steel screen: uprights, rails, arms and the return to the wall, as world boxes [x0, y0, x1, y1, z0, z1]
export function screenParts(data) {
  const s = data.facade.screen, lz = data.levels[s.level].z, L = roofLine(data.roofs.find((r) => r.id === s.roof));
  const f = s.fin, dp = s.depth || f, [rw, rh] = s.rail, y0 = s.y - dp / 2, y1 = s.y + dp / 2,   // fin = face width, depth = front to back
    [x0, x1] = s.x;
  const zb = lz + s.foot + rh, zm = lz + s.mid, cos = Math.cos(Math.atan(L.tan)), railV = rh / cos;   // railV = height of the sloped top rail, measured vertically
  const pitch = (x1 - x0 - f) / (s.n - 1);
  const fins = [];
  for (let i = 0; i < s.n; i++) {
    const a = x0 + i * pitch, low = Math.min(L.z(a), L.z(a + f));
    fins.push({ x0: a, x1: a + f, y0, y1, z0: zb, z1: low - railV });
  }
  const wall = s.wallFace, span = y0 - wall, m = s.returnN || 0, gap = (span - m * f) / (m + 1), back = [];   // returnN 0 = no return (glass railing there)
  for (let i = 0; i < m; i++) { const a = wall + gap + i * (gap + f); back.push({ x0: x1 - f, x1, y0: a, y1: a + f, z0: zb, z1: zm - f / 2 }); }
  const arms = [];
  if (s.arms) for (let i = 0; i < s.arms; i++) { const k = Math.round((s.n - 1) * i / (s.arms - 1)), a = fins[k].x0; arms.push({ x0: a, x1: a + f, y0: wall, y1: y0, z0: zm - f / 2, z1: zm + f / 2 }); }
  const rails = [
    { x0, x1, y0, y1, z0: lz + s.foot, z1: zb, k: 'bawah' },
    ...(m ? [{ x0: x1 - f, x1, y0: wall, y1: y0, z0: lz + s.foot, z1: zb, k: 'bawah' }] : []),
    ...(s.arms ? [{ x0, x1, y0: y0 - rw, y1: y0, z0: zm - f / 2, z1: zm + f / 2, k: 'tengah' }] : []),                     // middle rail only with arms to the ring beam
  ];
  const top = { x0, x1, y0, y1, za: L.z(x0), zb: L.z(x1), h: rh, v: railV, slope: L.tan, len: (x1 - x0) / cos };
  const len = (p) => Math.max(p.x1 - p.x0, p.y1 - p.y0, p.z1 - p.z0);
  const sum = (l) => l.reduce((t, p) => t + len(p), 0);
  return { fins, back, arms, rails, top, pitch, gap: pitch - f, backGap: gap, zm, zb,
    qty: { fins: sum(fins) + sum(back), rails: sum(rails) + sum(arms) + top.len, longest: Math.max(...fins.map(len)) } };
}

// Leaf of a hung sliding door (`slide` with `leafW`): drawn position a0..a1, rail r0..r1, offset from the wall axis.
export function hungLeaf(o, t) {
  const over = (o.leafW - o.w) / 2, p0 = o.at, p1 = o.at + o.w, gap = o.gap ?? o.clear, end = o.park === 'end';
  const at = (g) => (end ? p0 + g : p1 - g - o.leafW);            // leaf start when g m of the opening is free
  const shut = p0 - over, open = at(o.clear), a0 = at(gap);
  return { a0, a1: a0 + o.leafW, r0: Math.min(shut, open), r1: Math.max(shut, open) + o.leafW, off: (o.side || 1) * (t / 2 + 0.035) };
}

// upright slats of a facade band: `slats` pieces, `slatW` wide, first and last flush with the band's edges → [[x0, x1], …]
export function bandSlats(b) {
  const [x0, , x1] = b.rect, w = b.slatW, step = (x1 - x0 - w) / (b.slats - 1);
  return Array.from({ length: b.slats }, (_, i) => [x0 + i * step, x0 + i * step + w]);
}
