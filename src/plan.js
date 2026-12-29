// 2D floor plans as SVG, drawn from data/house.json (same source as the 3D model).
// Units are meters; the SVG is sized in millimetres so it prints at 1:100 on A4.
const { winderPolys } = await import(`./stair.js${new URL(import.meta.url).search}`);
const { screenParts, hungLeaf } = await import(`./facade.js${new URL(import.meta.url).search}`);
const THICK = { ext: 0.15, int: 0.1, boundary: 0.15, low: 0.12, roster: 0.12 };
const FILL = {
  tile: '#F2EFE9', oakFloor: '#EEDFC4', terrazzo: '#E7E7E3', stone: '#DEDDD7', grass: '#E1EBD4',
  gravel: '#F1EFEA', gravelDark: '#D6D5CF', concrete: '#E9E7E2',
  crenata: '#EFE0C6', saumlaki: '#ECE3CF', lumber: '#E5D5C4', calavera: '#D9D1C7', ajax: '#DCD9D2',
};
const LEVELS = { lt1: ['site', 'lt1'], lt2: ['lt2'] };
// bathroom accessories: too small for a 1:100 plan, listed in the notes instead
const BATH_SMALL = ['grabBar', 'towelRail', 'swivelRack', 'wallHook', 'towelRing', 'ledge', 'toiletBrush', 'squeegee', 'bidetSeat', 'bathMat', 'showerStool'];
// shower column on plan: mixer on the wall, arm and rain head
function showerMark(b, out, attrs) {
  const [x0, y0, x1, y1] = norm(b.rect), R = b.model === 'onda' ? 0.1125 : 0.125, L = b.model === 'onda' ? 0.4275 : 0.4475;
  const [dx, dy] = { '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] }[b.face || '+y'], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const wx = dx ? (dx > 0 ? x0 : x1) : cx, wy = dy ? (dy > 0 ? y0 : y1) : cy;                       // point on the wall face
  const m = dx ? [Math.min(wx, wx + dx * 0.1), cy - 0.14, 0.1, 0.28] : [cx - 0.14, Math.min(wy, wy + dy * 0.1), 0.28, 0.1];
  out.push(`<rect x="${f(m[0])}" y="${f(m[1])}" width="${f(m[2])}" height="${f(m[3])}" fill="#FFFFFF" ${attrs}/>`);
  out.push(`<line x1="${f(wx + dx * 0.1)}" y1="${f(wy + dy * 0.1)}" x2="${f(wx + dx * L)}" y2="${f(wy + dy * L)}" ${attrs}/>`);
  out.push(`<circle cx="${f(wx + dx * L)}" cy="${f(wy + dy * L)}" r="${f(R)}" fill="#FFFFFF" fill-opacity="0.6" ${attrs}/>`);
}

export function codeOf(o) { const m = /^([A-Z]+\d+)\b/.exec(o.note || ''); return m ? m[1] : null; }

export function planSVG(data, level, { scale = 100 } = {}) {
  const lv = LEVELS[level];
  const pad = 1.7, X0 = -pad, Y0 = -pad, W = 9 + pad * 2, H = 14 + pad * 2;
  const mm = 1000 / scale;                                   // mm on paper per meter
  const out = [];
  const r = (x, y, w, h, attrs) => out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" ${attrs}/>`);
  const line = (x1, y1, x2, y2, attrs) => out.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${attrs}/>`);
  const text = (x, y, s, attrs = '') => out.push(`<text x="${f(x)}" y="${f(y)}" ${attrs}>${esc(s)}</text>`);

  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${X0} ${Y0} ${W} ${H}" width="${f(W * mm)}mm" height="${f(H * mm)}mm" class="plan" font-family="Albert Sans, system-ui, sans-serif">`);
  out.push(`<defs>
    <pattern id="hatch" width="0.12" height="0.12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.12" stroke="#9C968B" stroke-width="0.012"/></pattern>
    <pattern id="roster" width="0.2" height="0.2" patternUnits="userSpaceOnUse"><rect width="0.2" height="0.2" fill="#6B665E"/><rect x="0.015" y="0.015" width="0.17" height="0.17" fill="#fff"/><path d="M0.05 0.15L0.15 0.05" stroke="#6B665E" stroke-width="0.03"/></pattern>
    <pattern id="deck" width="1" height="0.14" patternUnits="userSpaceOnUse"><rect width="1" height="0.14" fill="#E6D3B6"/><line x1="0" y1="0.135" x2="1" y2="0.135" stroke="#B89A72" stroke-width="0.01"/></pattern>
  </defs>`);

  // lot
  r(0, 0, 9, 14, 'fill="none" stroke="#8F8A80" stroke-width="0.02" stroke-dasharray="0.15 0.08"');

  // floors
  for (const fl of data.floors) if (lv.includes(fl.level)) {
    const [x0, y0, x1, y1] = norm(fl.rect);
    r(x0, y0, x1 - x0, y1 - y0, `fill="${FILL[fl.mat] || '#F4F2EE'}" stroke="none"`);
  }
  // deck, rugs and furniture outlines
  for (const b of data.boxes) {
    if (!lv.includes(b.level)) continue;
    const [x0, y0, x1, y1] = norm(b.rect);
    if (b.slatsTop) { r(x0, y0, x1 - x0, y1 - y0, 'fill="url(#deck)" stroke="#B89A72" stroke-width="0.012"'); continue; }
    if ((b.z || 0) > 1.2 && !['wallCabinet', 'hood', 'acIndoor', 'acOutdoor', 'waterHeater'].includes(b.type)) continue;
    if (b.mat === 'glass') { r(x0, y0, x1 - x0, y1 - y0, 'fill="#CFE1EC" stroke="#7FA3B8" stroke-width="0.01"'); continue; }
    if (b.mat === 'jute') { r(x0, y0, x1 - x0, y1 - y0, 'fill="none" stroke="#C4B79F" stroke-width="0.01" stroke-dasharray="0.05 0.04"'); continue; }
    if (b.type === 'clothesline' || BATH_SMALL.includes(b.type)) continue;
    if (b.type === 'showerSet') { showerMark(b, out, 'stroke="#6F6A61" stroke-width="0.012"'); continue; }
    if (b.type === 'steppingStone') { out.push(`<ellipse cx="${f((x0 + x1) / 2)}" cy="${f((y0 + y1) / 2)}" rx="${f((x1 - x0) / 2)}" ry="${f((y1 - y0) / 2)}" fill="#D3D1CA"/>`); continue; }
    const dash = ['wallCabinet', 'hood', 'acIndoor', 'acOutdoor', 'waterHeater', 'hoistRack'].includes(b.type) ? 'stroke-dasharray="0.06 0.04"' : '';
    if (b.type === 'acIndoor' || b.type === 'acOutdoor') {
      r(x0, y0, x1 - x0, y1 - y0, `fill="#DCEAF2" stroke="#4F7F9C" stroke-width="0.012" ${dash}`);
      text((x0 + x1) / 2, (y0 + y1) / 2 + 0.045, b.type === 'acIndoor' ? 'AC' : 'OU', 'font-size="0.11" font-weight="600" text-anchor="middle" fill="#2F5D7A"');
      continue;
    }
    r(x0, y0, x1 - x0, y1 - y0, `fill="#FFFFFF" fill-opacity="0.75" stroke="#A9A398" stroke-width="0.012" ${dash}`);
    if (b.type === 'bed') bedMarks(b, line);
  }
  if (lv.includes('site')) for (const p of data.plants || []) {
    if (p.type === 'pebbles') continue;
    if (p.type === 'raked') { for (const [a, b, rx, ry, rw] of p.islands || []) if (rw > 0.05) for (const e of [0.06, 0.12]) if (e <= rw) out.push(`<ellipse cx="${f(a)}" cy="${f(b)}" rx="${f(rx + e)}" ry="${f(ry + e)}" fill="none" stroke="#A9A79F" stroke-width="0.008"/>`); continue; }
    if (p.type === 'niwaki') { const [w, d] = p.base; r(p.c[0] - w / 2, p.c[1] - d / 2, w, d, 'fill="none" stroke="#5b4636" stroke-width="0.015"'); out.push(`<ellipse cx="${f(p.c[0])}" cy="${f(p.c[1] - 0.14)}" rx="0.2" ry="${f(p.r)}" fill="#8DB06A" fill-opacity="0.35" stroke="#5E7F45" stroke-width="0.012" stroke-dasharray="0.05 0.03"/>`); continue; }
    if (p.strip) { const [x0, y0, x1, y1] = norm(p.strip); r(x0, y0, x1 - x0, y1 - y0, 'fill="#A9C795" stroke="#8FB077" stroke-width="0.01"'); continue; }
    const rock = p.type === 'rock';
    out.push(`<circle cx="${f(p.c[0])}" cy="${f(p.c[1])}" r="${f(p.type === 'bamboo' ? 0.15 : p.r || 0.3)}" fill="${rock ? '#B4B3AD' : '#C9DDB6'}" fill-opacity="0.8" stroke="${rock ? '#7E7D77' : '#8FB077'}" stroke-width="0.01"/>`);
  }
  if (lv.includes('site')) for (const c of data.cars || []) {
    const w = (c.width || 1.85) / 2, l = (c.length || 4.75) / 2;
    r(c.c[0] - w, c.c[1] - l, w * 2, l * 2, 'fill="none" stroke="#B0AAA0" stroke-width="0.012" stroke-dasharray="0.08 0.05" rx="0.25"');
  }

  // steel balcony screen: every upright, cut
  if (data.facade?.screen && lv.includes(data.facade.screen.level)) {
    const p = screenParts(data);
    for (const b of [...p.fins, ...p.back]) r(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 'fill="#232220"');
    text((p.fins[0].x0 + p.fins.at(-1).x1) / 2, p.fins[0].y1 + 0.17, 'kisi besi', 'font-size="0.12" text-anchor="middle" fill="#4A4741" class="halo"');
  }

  // stairs
  for (const st of data.stairs || []) {
    const below = level === 'lt2';
    for (const fl of st.flights) {
      const [x0, y0, x1, y1] = norm(fl.rect), n = fl.steps;
      r(x0, y0, x1 - x0, y1 - y0, `fill="#FFFFFF" stroke="#6B665E" stroke-width="0.012" ${below ? 'stroke-dasharray="0.06 0.04"' : ''}`);
      for (let i = 1; i < n; i++) {
        if (fl.dir === '-y' || fl.dir === '+y') { const y = y0 + (y1 - y0) * i / n; line(x0, y, x1, y, 'stroke="#6B665E" stroke-width="0.008"'); }
        else { const x = x0 + (x1 - x0) * i / n; line(x, y0, x, y1, 'stroke="#6B665E" stroke-width="0.008"'); }
      }
    }
    for (const l of st.landings || []) { const [x0, y0, x1, y1] = norm(l.rect); r(x0, y0, x1 - x0, y1 - y0, 'fill="#FFFFFF" stroke="#6B665E" stroke-width="0.012"'); }
    for (const w of st.winders || []) for (const t of winderPolys(w))
      out.push(`<polygon points="${t.pts.map((q) => q.map(f).join(',')).join(' ')}" fill="#FFFFFF" stroke="#6B665E" stroke-width="0.012" ${below ? 'stroke-dasharray="0.06 0.04"' : ''}/>`);
    if (!below) {
      // walking line: up flight 1 (−y), across the landing, up flight 2 (+x or −x)
      const a = norm(st.flights[0].rect), b = norm(st.flights[1].rect), east = st.flights[1].dir !== '-x';
      const pts = [[(a[0] + a[2]) / 2, a[3] - 0.1], [(a[0] + a[2]) / 2, (b[1] + b[3]) / 2], [east ? b[2] - 0.12 : b[0] + 0.12, (b[1] + b[3]) / 2]];
      out.push(`<polyline points="${pts.map((q) => q.map(f).join(',')).join(' ')}" fill="none" stroke="#2F5D4A" stroke-width="0.015"/>`);
      const e = pts[2];
      out.push(east ? `<path d="M${f(e[0] + 0.08)},${f(e[1])} l-0.14,-0.06 l0,0.12 z" fill="#2F5D4A"/>`
                    : `<path d="M${f(e[0] - 0.08)},${f(e[1])} l0.14,-0.06 l0,0.12 z" fill="#2F5D4A"/>`);
      text(pts[0][0], pts[0][1] - 0.12, 'naik', 'font-size="0.13" text-anchor="middle" fill="#2F5D4A"');
    } else {
      const v = norm(st.flights[0].rect);
      text((v[0] + v[2]) / 2, (v[1] + v[3]) / 2, 'void', 'font-size="0.13" text-anchor="middle" fill="#8F8A80" transform="rotate(-90 ' + f((v[0] + v[2]) / 2) + ' ' + f((v[1] + v[3]) / 2) + ')"');
    }
  }

  // walls and openings
  const labels = [];
  for (const w of data.walls) {
    if (!lv.includes(w.level)) continue;
    const t = THICK[w.kind] || 0.15;
    const horiz = Math.abs(w.a[1] - w.b[1]) < 1e-6;
    const s0 = horiz ? Math.min(w.a[0], w.b[0]) : Math.min(w.a[1], w.b[1]);
    const len = horiz ? Math.abs(w.b[0] - w.a[0]) : Math.abs(w.b[1] - w.a[1]);
    const c = horiz ? w.a[1] : w.a[0];
    const rect = (p0, p1, tt = t, off = 0) => horiz ? [s0 + p0, c - tt / 2 + off, p1 - p0, tt] : [c - tt / 2 + off, s0 + p0, tt, p1 - p0];
    const fill = w.kind === 'roster' ? 'url(#roster)' : w.kind === 'boundary' ? '#8F8A80' : w.kind === 'low' ? '#B9B3A8' : w.kind === 'int' ? '#4A4741' : '#232220';
    const ops = [...(w.open || [])].sort((a, b) => a.at - b.at);
    let cur = 0;
    const solid = (a, b) => { if (b - a > 0.001) { const [x, y, ww, hh] = rect(a, b); r(x, y, ww, hh, `fill="${fill}"`); } };
    for (const o of ops) {
      solid(cur, o.at);
      const p0 = o.at, p1 = o.at + o.w, P = (p, n = 0) => horiz ? [s0 + p, c + n] : [c + n, s0 + p];
      if (o.type === 'window') {
        const [x, y, ww, hh] = rect(p0, p1);
        r(x, y, ww, hh, 'fill="#FFFFFF" stroke="#232220" stroke-width="0.01"');
        const [a1, a2] = [P(p0, 0), P(p1, 0)];
        line(a1[0], a1[1], a2[0], a2[1], 'stroke="#232220" stroke-width="0.01"');
      } else if (o.type === 'door') {
        const side = o.side || 1, hinge = o.hinge === 'end' ? p1 : p0, free = o.hinge === 'end' ? p0 : p1;
        const h0 = P(hinge, side * t / 2), h1 = P(hinge, side * (t / 2 + o.w)), fr = P(free, side * t / 2);
        line(h0[0], h0[1], h1[0], h1[1], 'stroke="#232220" stroke-width="0.02"');
        const sweep = arcSweep(horiz, side, o.hinge === 'end');
        out.push(`<path d="M${f(h1[0])},${f(h1[1])} A${f(o.w)},${f(o.w)} 0 0 ${sweep} ${f(fr[0])},${f(fr[1])}" fill="none" stroke="#6B665E" stroke-width="0.008" stroke-dasharray="0.04 0.03"/>`);
      } else if (o.type === 'slide' && o.leafW) {
        const { a0, a1, r0, off } = hungLeaf(o, t), q0 = P(a0, off), q1 = P(a1, off), k0 = P(r0, off);
        line(k0[0], k0[1], q1[0], q1[1], 'stroke="#232220" stroke-width="0.008" stroke-dasharray="0.04 0.03"');
        line(q0[0], q0[1], q1[0], q1[1], 'stroke="#232220" stroke-width="0.03"');
      } else if (o.type === 'slide' || o.type === 'sliding') {
        const n = o.leaves ? o.leaves.length : 2, pw = o.w / n;
        for (let i = 0; i < n; i++) {
          const off = (o.leaves ? (o.leaves[i] === 'fixed' ? 1 : -1) : (i % 2 ? 1 : -1)) * t * 0.22;
          const a1 = P(p0 + i * pw, off), a2 = P(p0 + (i + 1) * pw, off);
          line(a1[0], a1[1], a2[0], a2[1], 'stroke="#232220" stroke-width="0.022"');
        }
      } else if (o.type === 'bifold') {
        // folding door drawn half open: one V per pair of panels, starting at the stacking jamb
        const n = o.panels || 4, pw = o.w / n, sg = o.out || 1, dir = o.stack === 'start' ? 1 : -1;
        const j = o.stack === 'start' ? p0 : p1, pts = [];
        for (let i = 0; i <= n; i++) pts.push(P(j + dir * i * pw * 0.5, sg * (t / 2 + (i % 2 ? pw * 0.87 : 0))));
        out.push(`<polyline points="${pts.map((q) => `${f(q[0])},${f(q[1])}`).join(' ')}" fill="none" stroke="#232220" stroke-width="0.02"/>`);
      } else if (o.type === 'gate') {
        const a1 = P(p0), a2 = P(p1);
        line(a1[0], a1[1], a2[0], a2[1], 'stroke="#98673B" stroke-width="0.05" stroke-dasharray="0.05 0.04"');
      }
      const code = codeOf(o);
      if (code) labels.push({ at: P((p0 + p1) / 2), code });
      cur = p1;
    }
    solid(cur, len);
  }
  for (const l of labels) {
    const wpx = 0.13 + l.code.length * 0.085;
    out.push(`<g class="tag"><rect x="${f(l.at[0] - wpx / 2)}" y="${f(l.at[1] - 0.1)}" width="${f(wpx)}" height="0.2" rx="0.1" fill="#2F5D4A"/>` +
      `<text x="${f(l.at[0])}" y="${f(l.at[1] + 0.05)}" font-size="0.14" font-weight="600" text-anchor="middle" fill="#FFFFFF">${l.code}</text></g>`);
  }

  // room names and sizes
  for (const fl of data.floors) if (lv.includes(fl.level) && fl.name) {
    const [x0, y0, x1, y1] = norm(fl.rect), w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const small = Math.min(w, h) < 1.6;
    const fs = small ? 0.15 : 0.2;
    text(cx, cy - (small ? 0.02 : 0.06), fl.name, `font-size="${fs}" font-weight="600" text-anchor="middle" fill="#232220" class="halo"`);
    text(cx, cy + fs * 0.9, `${num(w)} × ${num(h)} · ${num(w * h, 1)} m²`, `font-size="${fs * 0.72}" text-anchor="middle" fill="#6B665E" class="halo"`);
  }

  // dimension chains (outside the lot)
  const dm = data.meta.dims?.[level] || {};   // data can override the dimension chains per level
  const xs = dm.x || (level === 'lt1' ? [0, 2, 7, 9] : [0, 3.5, 7]);
  const ys = dm.y || (level === 'lt1' ? [0, 1.5, 4, 4.5, 7, 8.5, 14] : [1.5, 4, 5.5, 8.5, 9.5]);
  dimChain(out, xs, 'x', -0.75); dimChain(out, [0, 9], 'x', -1.25);
  dimChain(out, ys, 'y', -0.75); dimChain(out, [0, 14], 'y', -1.25);

  // north arrow and scale bar
  out.push(`<g transform="translate(${f(9 + 0.9)},${f(-1.0)})"><circle r="0.32" fill="none" stroke="#232220" stroke-width="0.015"/>` +
    `<path d="M0,-0.28 L0.12,0.16 L0,0.08 L-0.12,0.16 z" fill="#232220"/><text y="-0.38" font-size="0.18" font-weight="600" text-anchor="middle">U</text></g>`);
  const sy = 14 + 1.15;
  for (let i = 0; i < 3; i++) r(i, sy, 1, 0.08, `fill="${i % 2 ? '#FFFFFF' : '#232220'}" stroke="#232220" stroke-width="0.01"`);
  for (let i = 0; i <= 3; i++) text(i, sy + 0.3, `${i}`, 'font-size="0.15" text-anchor="middle"');
  text(3.25, sy + 0.08, 'm', 'font-size="0.15"');
  text(9, sy + 0.3, `skala 1:${scale}`, 'font-size="0.15" text-anchor="end" fill="#6B665E"');

  out.push('</svg>');
  return out.join('\n');
}

// Reflected ceiling plan: ceiling types and heights, drop-ceiling bands, LED lines and downlights.
export function ceilingSVG(data, level, { scale = 100 } = {}) {
  const pad = 1.7, X0 = -pad, Y0 = -pad, W = 9 + pad * 2, H = 14 + pad * 2, mm = 1000 / scale, out = [];
  const lvZ = { lt1: 0, lt2: 0 }[level] ?? 0, slabZ = data.levels.lt1.h;          // lt1 rooms without a ceiling show the slab underside
  const r = (x, y, w, h, a) => out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" ${a}/>`);
  const text = (x, y, s, a = '') => out.push(`<text x="${f(x)}" y="${f(y)}" ${a}>${esc(s)}</text>`);
  const hlab = (v) => `+${num(v)}`;
  const LED = 'stroke="#E08A1E" stroke-width="0.035" stroke-dasharray="0.09 0.04" fill="none"';
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${X0} ${Y0} ${W} ${H}" width="${f(W * mm)}mm" height="${f(H * mm)}mm" class="plan" font-family="Albert Sans, system-ui, sans-serif">`);
  out.push('<defs><pattern id="band" width="0.1" height="0.1" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.1" height="0.1" fill="#ECE7DC"/><line x1="0" y1="0" x2="0" y2="0.1" stroke="#B9B1A3" stroke-width="0.012"/></pattern></defs>');
  r(0, 0, 9, 14, 'fill="none" stroke="#8F8A80" stroke-width="0.02" stroke-dasharray="0.15 0.08"');
  const ceilings = (data.ceilings || []).filter((c) => c.level === level);
  const inside = (x, y) => ceilings.some((c) => { const [a, b, cc, d] = norm(c.rect); return x > a && x < cc && y > b && y < d; });
  // rooms that have no ceiling of their own (lantai 1: plat beton / dak)
  for (const fl of data.floors) if (fl.level === level && fl.name && !['Tangga', 'Gudang bawah tangga'].includes(fl.name)) {
    const [x0, y0, x1, y1] = norm(fl.rect), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (inside(cx, cy) || level !== 'lt1') continue;
    r(x0, y0, x1 - x0, y1 - y0, 'fill="#FAF8F4" stroke="none"');
    const dak = (data.roofs || []).find((rf) => rf.type === 'flat' && rf.z < slabZ && (() => { const [a, b, c, d] = norm(rf.rect); return cx > a && cx < c && cy > b && cy < d; })());
    const inRect = (rc) => { const [a, b, c, d] = norm(rc); return cx > a && cx < c && cy > b && cy < d; };
    const underStair = (data.stairs || []).some((st) => [...st.flights, ...(st.winders || []), ...(st.landings || [])].some((p) => inRect(p.rect)));
    const lab = dak ? `dak beton ${hlab(dak.z)}` : underStair ? 'bawah tangga' : `plat beton ${hlab(slabZ)}`;
    text(cx, cy + 0.32, lab, 'font-size="0.12" text-anchor="middle" fill="#6B665E" class="halo"');
  }
  for (const c of ceilings) {
    const [x0, y0, x1, y1] = norm(c.rect), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (c.cove) {
      const bv = c.cove.band, bw = typeof bv === 'number' ? { '-x': bv, '+x': bv, '-y': bv, '+y': bv } : { '-x': bv['-x'] ?? bv.all ?? 0.5, '+x': bv['+x'] ?? bv.all ?? 0.5, '-y': bv['-y'] ?? bv.all ?? 0.5, '+y': bv['+y'] ?? bv.all ?? 0.5 };
      const ix0 = x0 + bw['-x'], iy0 = y0 + bw['-y'], iw = x1 - bw['+x'] - ix0, ih = y1 - bw['+y'] - iy0;
      r(x0, y0, x1 - x0, y1 - y0, 'fill="url(#band)" stroke="#8F8A80" stroke-width="0.01"');
      r(ix0, iy0, iw, ih, 'fill="#FFFFFF" stroke="#6B665E" stroke-width="0.012"');
      r(ix0 - 0.05, iy0 - 0.05, iw + 0.1, ih + 0.1, LED);
      const small = ih < 1.2;
      text(cx, small ? cy + 0.27 : y0 + bw['-y'] * 0.62, small ? `trap ${hlab(c.cove.drop)} → ${hlab(c.z + c.cove.raise)}` : `drop ${hlab(c.cove.drop)}`, 'font-size="0.11" text-anchor="middle" fill="#4A4741" class="halo"');
      if (!small) text(cx, cy + 0.32, `tengah ${hlab(c.z + c.cove.raise)} · LED tersembunyi`, 'font-size="0.12" text-anchor="middle" fill="#4A4741" class="halo"');
      else text(cx, cy + 0.41, 'LED tersembunyi', 'font-size="0.1" text-anchor="middle" fill="#4A4741" class="halo"');
    } else if (c.slot) {
      const w = c.slot.w ?? 0.15, sides = c.slot.sides || [], has = (sd) => sides.includes(sd) || sides.includes('all');
      r(x0, y0, x1 - x0, y1 - y0, 'fill="#FFFFFF" stroke="#8F8A80" stroke-width="0.01"');
      const [s0, s1] = c.slot.span || [x0, x1];   // optional part of a north/south wall
      const strip = { '-x': [x0, y0, w, y1 - y0], '+x': [x1 - w, y0, w, y1 - y0], '-y': [s0, y0, s1 - s0, w], '+y': [s0, y1 - w, s1 - s0, w] };
      for (const [sd, q] of Object.entries(strip)) if (has(sd)) {
        r(q[0], q[1], q[2], q[3], 'fill="#F6E3C4" stroke="#C9A36A" stroke-width="0.008"');
        const vert = sd.endsWith('x'), lx = sd === '-x' ? x0 + w : sd === '+x' ? x1 - w : 0, ly = sd === '-y' ? y0 + w : sd === '+y' ? y1 - w : 0;
        out.push(vert ? `<line x1="${f(lx)}" y1="${f(y0 + 0.05)}" x2="${f(lx)}" y2="${f(y1 - 0.05)}" ${LED}/>` : `<line x1="${f(s0 + 0.05)}" y1="${f(ly)}" x2="${f(s1 - 0.05)}" y2="${f(ly)}" ${LED}/>`);
      }
      if (x1 - x0 > 2.5) text(cx, cy + 0.32, `datar ${hlab(c.z)} · LED di ujung plafon`, 'font-size="0.12" text-anchor="middle" fill="#4A4741" class="halo"');
      else { text(cx, cy + 0.3, `datar ${hlab(c.z)}`, 'font-size="0.11" text-anchor="middle" fill="#4A4741" class="halo"'); text(cx, cy + 0.44, 'garis LED tanam', 'font-size="0.1" text-anchor="middle" fill="#4A4741" class="halo"'); }
    } else {
      r(x0, y0, x1 - x0, y1 - y0, 'fill="#FFFFFF" stroke="#8F8A80" stroke-width="0.01"');
      text(cx, cy + 0.32, `datar ${hlab(c.z)}`, 'font-size="0.12" text-anchor="middle" fill="#4A4741" class="halo"');
    }
  }
  // walls (plain, openings not drawn)
  for (const w of data.walls) {
    if (w.level !== level) continue;
    const t = THICK[w.kind] || 0.15, [ax, ay] = w.a, [bx, by] = w.b, horiz = Math.abs(ay - by) < 1e-6;
    const x0 = Math.min(ax, bx), y0 = Math.min(ay, by);
    r(horiz ? x0 : ax - t / 2, horiz ? ay - t / 2 : y0, horiz ? Math.abs(bx - ax) : t, horiz ? t : Math.abs(by - ay), `fill="${w.kind === 'int' ? '#6B665E' : '#232220'}"`);
  }
  // lights: the lighting design in data.electrical when present (the 3D model's `lights` are only for night renders)
  const elec = data.electrical?.lights;
  const ceilLights = elec
    ? elec.filter((l) => l.lv === level && ['down', 'downIP', 'surface', 'pendant'].includes(l.t)).map((l) => ({ at: l.at, kind: l.t === 'pendant' ? 'pendant' : 'down' }))
    : (data.lights || []).filter((l) => l.level === level && l.kind !== 'strip' && l.kind !== 'up');
  for (const l of ceilLights) {
    const [x, y] = l.at;
    if (l.kind === 'pendant') out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.11" fill="#232220"/>`);
    else out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.09" fill="#FFFFFF" stroke="#232220" stroke-width="0.015"/><path d="M${f(x - 0.06)},${f(y - 0.06)} L${f(x + 0.06)},${f(y + 0.06)} M${f(x + 0.06)},${f(y - 0.06)} L${f(x - 0.06)},${f(y + 0.06)}" stroke="#232220" stroke-width="0.012"/>`);
  }
  // room names
  for (const fl of data.floors) if (fl.level === level && fl.name) {
    const [x0, y0, x1, y1] = norm(fl.rect), small = Math.min(x1 - x0, y1 - y0) < 1.6;
    text((x0 + x1) / 2, (y0 + y1) / 2 + 0.05, fl.name, `font-size="${small ? 0.14 : 0.19}" font-weight="600" text-anchor="middle" fill="#232220" class="halo"`);
  }
  out.push(`<g transform="translate(${f(9 + 0.9)},${f(-1.0)})"><circle r="0.32" fill="none" stroke="#232220" stroke-width="0.015"/>` +
    `<path d="M0,-0.28 L0.12,0.16 L0,0.08 L-0.12,0.16 z" fill="#232220"/><text y="-0.38" font-size="0.18" font-weight="600" text-anchor="middle">U</text></g>`);
  text(0, 14 + 0.45, `Denah plafon (dilihat dari bawah) · tinggi dari lantai jadi ${level === 'lt1' ? 'lantai 1' : 'lantai 2'} · skala 1:${scale}`, 'font-size="0.15" fill="#6B665E"');
  out.push('</svg>');
  return out.join('\n');
}

// door / window schedule rows for both floors
export function openingSchedule(data) {
  const rows = [];
  for (const w of data.walls) for (const o of w.open || []) {
    const code = codeOf(o);
    if (!code) continue;
    const kind = o.kind || (o.type === 'slide' && o.leafW ? 'Pintu geser kaca' : '') || { window: 'Jendela', door: 'Pintu engsel', slide: 'Pintu geser', sliding: 'Pintu geser kaca', bifold: 'Pintu lipat', gate: 'Pintu pagar', opening: 'Bukaan' }[o.type] || o.type;
    const head = o.head ?? 2.1, sill = o.type === 'window' ? (o.sill ?? 0.9) : 0;
    rows.push({ code, kind, level: data.levels[w.level === 'site' ? 'lt1' : w.level].name, w: o.w, h: head - sill, sill, note: (o.note || '').replace(/^[A-Z]+\d+\s*/, '') });
  }
  const order = (c) => ({ P: 0, PL: 1, PG: 2, PK: 3, B: 4, J: 5 }[c.replace(/\d+/, '')] ?? 9) * 100 + parseInt(c.replace(/\D+/, ''), 10);
  return rows.sort((a, b) => order(a.code) - order(b.code));
}

// ---------------------------------------------------------------------------------------------
// Electrical plans: power/data points (powerSVG), lighting + switches (lightingSVG), single-line
// diagram of the panel (singleLineSVG). Data: data.electrical (points, switches, lights, circuits).
const DIRV = { '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] };
const ESS = '#E9A84F', ESS_S = '#8A5A1C', IPC = '#2F6F9C', DATA = '#3E6E8E', LEDC = '#E08A1E', WARM = '#B8572A';
const WIRE = ['#2F5D4A', '#7A4E9C', '#B0473A', '#2F6F9C', '#8A6A1C', '#3E8E7E', '#9C4A6E', '#556B2F'];

function mepBase(data, level, out, { bands = false } = {}) {
  const lv = LEVELS[level];
  const r = (x, y, w, h, a) => out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" ${a}/>`);
  const line = (x1, y1, x2, y2, a) => out.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${a}/>`);
  r(0, 0, 9, 14, 'fill="none" stroke="#8F8A80" stroke-width="0.02" stroke-dasharray="0.15 0.08"');
  for (const fl of data.floors) if (lv.includes(fl.level)) {
    const [x0, y0, x1, y1] = norm(fl.rect);
    r(x0, y0, x1 - x0, y1 - y0, `fill="${fl.level === 'site' ? (fl.mat === 'grass' ? '#EEF2E8' : '#F3F2EE') : '#FBFAF6'}" stroke="none"`);
  }
  if (bands) for (const c of data.ceilings || []) if (c.level === level && c.cove) {
    const [x0, y0, x1, y1] = norm(c.rect), bv = c.cove.band, bw = (sd) => typeof bv === 'number' ? bv : bv[sd] ?? bv.all ?? 0.5;
    const ix0 = x0 + bw('-x'), iy0 = y0 + bw('-y'), ix1 = x1 - bw('+x'), iy1 = y1 - bw('+y');
    out.push(`<path d="M${f(x0)},${f(y0)}h${f(x1 - x0)}v${f(y1 - y0)}h${f(x0 - x1)}z M${f(ix0)},${f(iy0)}v${f(iy1 - iy0)}h${f(ix1 - ix0)}v${f(iy0 - iy1)}z" fill="url(#bandE)" fill-rule="evenodd" stroke="#CFC8BB" stroke-width="0.008"/>`);
  }
  for (const b of data.boxes) {
    if (!lv.includes(b.level) || b.slatsTop || ['acOutdoor', 'steppingStone', ...BATH_SMALL].includes(b.type)) continue;
    if (b.type === 'showerSet') { showerMark(b, out, 'stroke="#D2CCC1" stroke-width="0.01"'); continue; }
    if ((b.z || 0) > 1.2 && !['wallCabinet', 'acIndoor', 'waterHeater'].includes(b.type)) continue;
    if (b.mat === 'glass') { const [x0, y0, x1, y1] = norm(b.rect); r(x0, y0, x1 - x0, y1 - y0, 'fill="#E2EDF3" stroke="#A9C3D2" stroke-width="0.008"'); continue; }
    if (b.mat === 'jute') continue;
    const [x0, y0, x1, y1] = norm(b.rect);
    const dash = ['wallCabinet', 'acIndoor', 'waterHeater'].includes(b.type) ? 'stroke-dasharray="0.05 0.04"' : '';
    r(x0, y0, x1 - x0, y1 - y0, `fill="none" stroke="#D2CCC1" stroke-width="0.01" ${dash}`);
  }
  if (data.facade?.screen && lv.includes(data.facade.screen.level)) {
    const p = screenParts(data);
    for (const b of [...p.fins, ...p.back]) r(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 'fill="#B9B3A8"');
  }
  if (lv.includes('site')) for (const c of data.cars || []) {
    const w = (c.width || 1.85) / 2, l = (c.length || 4.75) / 2;
    r(c.c[0] - w, c.c[1] - l, w * 2, l * 2, 'fill="none" stroke="#D8D3CA" stroke-width="0.012" stroke-dasharray="0.08 0.05" rx="0.25"');
  }
  for (const st of data.stairs || []) {
    for (const fl of st.flights) {
      const [x0, y0, x1, y1] = norm(fl.rect), n = fl.steps;
      r(x0, y0, x1 - x0, y1 - y0, 'fill="none" stroke="#C9C3B8" stroke-width="0.01"');
      for (let i = 1; i < n; i++) {
        if (fl.dir.endsWith('y')) { const y = y0 + (y1 - y0) * i / n; line(x0, y, x1, y, 'stroke="#DAD5CC" stroke-width="0.006"'); }
        else { const x = x0 + (x1 - x0) * i / n; line(x, y0, x, y1, 'stroke="#DAD5CC" stroke-width="0.006"'); }
      }
    }
    for (const w of st.winders || []) for (const t of winderPolys(w))
      out.push(`<polygon points="${t.pts.map((q) => q.map(f).join(',')).join(' ')}" fill="none" stroke="#C9C3B8" stroke-width="0.01"/>`);
  }
  const labels = [];
  for (const w of data.walls) {
    if (!lv.includes(w.level)) continue;
    const t = THICK[w.kind] || 0.15, horiz = Math.abs(w.a[1] - w.b[1]) < 1e-6;
    const s0 = horiz ? Math.min(w.a[0], w.b[0]) : Math.min(w.a[1], w.b[1]);
    const len = horiz ? Math.abs(w.b[0] - w.a[0]) : Math.abs(w.b[1] - w.a[1]);
    const c = horiz ? w.a[1] : w.a[0];
    const rect = (p0, p1) => horiz ? [s0 + p0, c - t / 2, p1 - p0, t] : [c - t / 2, s0 + p0, t, p1 - p0];
    const fill = w.kind === 'roster' ? '#9C968B' : w.kind === 'boundary' ? '#A9A398' : w.kind === 'int' ? '#5E5A53' : '#3A3833';
    let cur = 0;
    const solid = (a, b) => { if (b - a > 0.001) { const [x, y, ww, hh] = rect(a, b); r(x, y, ww, hh, `fill="${fill}"`); } };
    for (const o of [...(w.open || [])].sort((a, b) => a.at - b.at)) {
      solid(cur, o.at);
      const p0 = o.at, p1 = o.at + o.w, P = (p, n = 0) => horiz ? [s0 + p, c + n] : [c + n, s0 + p];
      if (o.type === 'window') { const [x, y, ww, hh] = rect(p0, p1); r(x, y, ww, hh, 'fill="#FFFFFF" stroke="#3A3833" stroke-width="0.008"'); const [a1, a2] = [P(p0), P(p1)]; line(a1[0], a1[1], a2[0], a2[1], 'stroke="#3A3833" stroke-width="0.008"'); }
      else if (o.type === 'door') {
        const side = o.side || 1, hinge = o.hinge === 'end' ? p1 : p0, free = o.hinge === 'end' ? p0 : p1;
        const h0 = P(hinge, side * t / 2), h1 = P(hinge, side * (t / 2 + o.w)), fr = P(free, side * t / 2);
        line(h0[0], h0[1], h1[0], h1[1], 'stroke="#8F8A80" stroke-width="0.012"');
        out.push(`<path d="M${f(h1[0])},${f(h1[1])} A${f(o.w)},${f(o.w)} 0 0 ${arcSweep(horiz, side, o.hinge === 'end')} ${f(fr[0])},${f(fr[1])}" fill="none" stroke="#C9C3B8" stroke-width="0.007" stroke-dasharray="0.04 0.03"/>`);
      } else if (o.type === 'slide' && o.leafW) {
        const { a0, a1, r0, off } = hungLeaf(o, t), q0 = P(a0, off), q1 = P(a1, off), k0 = P(r0, off);
        line(k0[0], k0[1], q1[0], q1[1], 'stroke="#3A3833" stroke-width="0.008" stroke-dasharray="0.04 0.03"');
        line(q0[0], q0[1], q1[0], q1[1], 'stroke="#3A3833" stroke-width="0.022"');
      } else if (o.type === 'slide' || o.type === 'sliding') {
        const n = o.leaves ? o.leaves.length : 2, pw = o.w / n;
        for (let i = 0; i < n; i++) { const off = (o.leaves ? (o.leaves[i] === 'fixed' ? 1 : -1) : (i % 2 ? 1 : -1)) * t * 0.22; const a1 = P(p0 + i * pw, off), a2 = P(p0 + (i + 1) * pw, off); line(a1[0], a1[1], a2[0], a2[1], 'stroke="#3A3833" stroke-width="0.016"'); }
      } else if (o.type === 'bifold' || o.type === 'gate') { const a1 = P(p0), a2 = P(p1); line(a1[0], a1[1], a2[0], a2[1], 'stroke="#8F8A80" stroke-width="0.02" stroke-dasharray="0.05 0.04"'); }
      const code = codeOf(o); if (code) labels.push({ at: P((p0 + p1) / 2), code });
      cur = p1;
    }
    solid(cur, len);
  }
  for (const l of labels) out.push(`<text x="${f(l.at[0])}" y="${f(l.at[1] + 0.035)}" font-size="0.1" font-weight="600" text-anchor="middle" fill="#8F8A80" class="halo">${l.code}</text>`);
  const SHORT = { 'Gudang bawah tangga': 'Gudang', 'Lemari genkan': 'L. genkan', 'Tangga': '' };
  const AT = { 'Gudang bawah tangga': [8.5, 6.55], 'Lemari genkan': [7.45, 6.85], 'Genkan': [7.4, 8.32], 'KM tamu': [7.5, 5.42], 'Wudhu': [1.45, 4.32], 'Teras depan': [1.25, 12.5], 'Musholla': [1.0, 1.85],
    'Balkon': [2.75, 9.32], 'Walk-in': [6.3, 7.8], 'KM dalam': [8.5, 8.36], 'KM bersama': [3.85, 5.34] };
  for (const fl of data.floors) if (lv.includes(fl.level) && fl.name) {
    const [x0, y0, x1, y1] = norm(fl.rect), small = Math.min(x1 - x0, y1 - y0) < 1.6, name = SHORT[fl.name] ?? fl.name;
    const [cx, cy] = AT[fl.name] || [(x0 + x1) / 2, (y0 + y1) / 2 + 0.05];
    if (name) out.push(`<text x="${f(cx)}" y="${f(cy)}" font-size="${small ? 0.12 : 0.16}" font-weight="600" text-anchor="middle" fill="#A39D92" class="halo">${esc(name)}</text>`);
  }
}
function mepOpen(out, scale) {
  // no dimension chains on these sheets, so a tighter frame and a larger scale (1:75) fit on A4
  const X0 = -0.75, Y0 = -0.75, W = 11.0, H = 15.6, mm = 1000 / scale;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${X0} ${Y0} ${W} ${H}" width="${f(W * mm)}mm" height="${f(H * mm)}mm" class="plan mep" font-family="Albert Sans, system-ui, sans-serif">`);
  out.push(`<defs><pattern id="bandE" width="0.1" height="0.1" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.1" height="0.1" fill="#F3F0E9"/><line x1="0" y1="0" x2="0" y2="0.1" stroke="#DDD6C9" stroke-width="0.01"/></pattern></defs>`);
}
function mepClose(out, caption) {
  out.push(`<g transform="translate(9.8,0.45)"><circle r="0.28" fill="none" stroke="#232220" stroke-width="0.015"/><path d="M0,-0.24 L0.1,0.14 L0,0.07 L-0.1,0.14 z" fill="#232220"/><text y="-0.33" font-size="0.16" font-weight="600" text-anchor="middle">U</text></g>`);
  out.push(`<text x="0" y="${f(14 + 0.55)}" font-size="0.14" fill="#6B665E">${esc(caption)}</text>`);
  out.push('</svg>');
}
const anchorOf = (p, off = 0.1) => { const u = DIRV[p.dir] || [0, 0]; return [p.at[0] + u[0] * off, p.at[1] + u[1] * off]; };
function halfDisc(a, dir, rad) {
  const u = DIRV[dir], v = [-u[1], u[0]];
  const p1 = [a[0] - v[0] * rad, a[1] - v[1] * rad], p2 = [a[0] + v[0] * rad, a[1] + v[1] * rad];
  const cr = (p1[0] - a[0]) * (u[1] * rad) - (p1[1] - a[1]) * (u[0] * rad);
  return `M${f(p1[0])},${f(p1[1])} A${f(rad)},${f(rad)} 0 0 ${cr > 0 ? 1 : 0} ${f(p2[0])},${f(p2[1])} Z`;
}
function tagAt(p, d = 0.34) { if (p.lo) return [p.at[0] + p.lo[0], p.at[1] + p.lo[1]]; if ((p.h ?? 0) >= 1.8 && p.dir && !p.g) d = 0.64; const u = DIRV[p.dir] || [0, -1]; return [p.at[0] + u[0] * d, p.at[1] + u[1] * d + (p.dir ? 0 : -0.06)]; }
const tag = (out, at, s, fill = '#4A4741', fs = 0.095, w = 400) => out.push(`<text x="${f(at[0])}" y="${f(at[1] + fs * 0.35)}" font-size="${fs}" font-weight="${w}" text-anchor="middle" fill="${fill}" class="halo">${esc(s)}</text>`);
const cm = (h) => String(Math.round(h * 100));

export function powerSVG(data, level, { scale = 75 } = {}) {
  const E = data.electrical || {}, lv = LEVELS[level], out = [];
  mepOpen(out, scale);
  mepBase(data, level, out);
  const pts = (E.points || []).filter((p) => lv.includes(p.lv));
  // main feeder (indicative) on lantai 1
  if (level === 'lt1' && E.panel?.meter) {
    const m = E.panel.meter.at, pa = E.panel.at;
    out.push(`<polyline points="${f(m[0])},${f(m[1] - 0.15)} ${f(m[0])},${f(8.75)} ${f(8.45)},${f(8.75)} ${f(8.45)},${f(7.25)} ${f(pa[0] - 0.12)},${f(7.25)} ${f(pa[0] - 0.12)},${f(pa[1] + 0.3)}" fill="none" stroke="#232220" stroke-width="0.02" stroke-dasharray="0.14 0.06"/>`);
    tag(out, [m[0] - 0.12, 11.0], 'NYY 3×6', '#232220', 0.1, 600);
  }
  for (const p of pts) {
    const ess = p.c && p.c[0] === 'E', ip = !!p.ip;
    const fill = ess ? ESS : ip ? '#E3EEF6' : '#FFFFFF', stroke = ess ? ESS_S : ip ? IPC : '#232220';
    const a = anchorOf(p, (p.h ?? 0) >= 1.8 && p.dir ? 0.3 : 0.1);   // high points (AC, water heater) on a second row
    let label = p.c ? `${p.c}·${cm(p.h ?? 0)}` : `${cm(p.h ?? 0)}`;
    switch (p.t) {
      case 'socket': case 'single': {
        const rad = p.t === 'socket' ? 0.09 : 0.075;
        out.push(`<path d="${halfDisc(a, p.dir, rad)}" fill="${fill}" stroke="${stroke}" stroke-width="${ip ? 0.02 : 0.014}"/>`);
        if (p.t === 'socket') { const u = DIRV[p.dir]; out.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(a[0] + u[0] * rad)}" y2="${f(a[1] + u[1] * rad)}" stroke="${stroke}" stroke-width="0.012"/>`); }
        if (p.usb) { const u = DIRV[p.dir], v = [-u[1], u[0]]; out.push(`<circle cx="${f(a[0] + u[0] * 0.04 + v[0] * 0.045)}" cy="${f(a[1] + u[1] * 0.04 + v[1] * 0.045)}" r="0.018" fill="${stroke}"/>`); }
        if (p.lab) label = `${p.lab}·${cm(p.h)}`;
        break;
      }
      case 'ac': case 'wh': case 'iso': case 'ev': case 'inlet': {
        const u = DIRV[p.dir], c = [a[0] + u[0] * 0.08, a[1] + u[1] * 0.08], s = 0.16;
        const txt = { ac: 'AC', wh: 'WH', iso: 'P', ev: 'EV', inlet: 'IN' }[p.t];
        out.push(`<rect x="${f(c[0] - s / 2)}" y="${f(c[1] - s / 2)}" width="${s}" height="${s}" fill="${p.t === 'inlet' ? ESS : p.t === 'ev' ? '#FFFFFF' : ip ? '#E3EEF6' : '#FFFFFF'}" stroke="${p.t === 'inlet' ? ESS_S : ip ? IPC : '#232220'}" stroke-width="0.014" ${p.t === 'ev' ? 'stroke-dasharray="0.03 0.02"' : ''}/>`);
        out.push(`<text x="${f(c[0])}" y="${f(c[1] + 0.03)}" font-size="0.075" font-weight="600" text-anchor="middle" fill="#232220">${txt}</text>`);
        if (p.t === 'inlet') label = 'inlet MTS'; if (p.t === 'ev') label = 'R1 pipa';
        break;
      }
      case 'floor': {
        const s = 0.2;
        out.push(`<rect x="${f(p.at[0] - s / 2)}" y="${f(p.at[1] - s / 2)}" width="${s}" height="${s}" fill="#FFFFFF" stroke="#232220" stroke-width="0.018"/>`);
        out.push(`<path d="${halfDisc([p.at[0], p.at[1] - 0.045], '+y', 0.065)}" fill="${fill}" stroke="${stroke}" stroke-width="0.012"/>`);
        if (p.usb) out.push(`<circle cx="${f(p.at[0] + 0.06)}" cy="${f(p.at[1] + 0.06)}" r="0.016" fill="#232220"/>`);
        label = `${p.c}·lantai`;
        break;
      }
      case 'lan': {
        const u = DIRV[p.dir], v = [-u[1], u[0]], b = 0.075, tip = [a[0] + u[0] * 0.13, a[1] + u[1] * 0.13];
        out.push(`<polygon points="${f(a[0] - v[0] * b)},${f(a[1] - v[1] * b)} ${f(a[0] + v[0] * b)},${f(a[1] + v[1] * b)} ${f(tip[0])},${f(tip[1])}" fill="${DATA}"/>`);
        label = `${p.n || 1}D·${cm(p.h)}`;
        break;
      }
      case 'gas': {
        const u = DIRV[p.dir], c = [a[0] + u[0] * 0.08, a[1] + u[1] * 0.08];
        out.push(`<rect x="${f(c[0] - 0.08)}" y="${f(c[1] - 0.08)}" width="0.16" height="0.16" fill="#FBE3DF" stroke="#B0473A" stroke-width="0.014"/><text x="${f(c[0])}" y="${f(c[1] + 0.03)}" font-size="0.08" font-weight="600" text-anchor="middle" fill="#B0473A">G</text>`);
        label = `${p.c}·${cm(p.h)}`;
        break;
      }
      case 'ap': case 'smoke': case 'bell': {
        const col = p.t === 'smoke' ? '#B0473A' : DATA, txt = { ap: 'AP', smoke: 'AS', bell: 'BV' }[p.t];
        const c = p.t === 'bell' ? anchorOf(p, 0.18) : p.at;
        out.push(`<circle cx="${f(c[0])}" cy="${f(c[1])}" r="0.11" fill="#FFFFFF" stroke="${col}" stroke-width="0.016"/><text x="${f(c[0])}" y="${f(c[1] + 0.03)}" font-size="0.08" font-weight="600" text-anchor="middle" fill="${col}">${txt}</text>`);
        label = p.t === 'bell' ? `${cm(p.h)}` : null;
        break;
      }
      case 'cctv': {
        const [x, y] = p.at;
        out.push(`<rect x="${f(x - 0.09)}" y="${f(y - 0.05)}" width="0.13" height="0.1" fill="${DATA}"/><polygon points="${f(x + 0.04)},${f(y - 0.02)} ${f(x + 0.1)},${f(y - 0.06)} ${f(x + 0.1)},${f(y + 0.06)} ${f(x + 0.04)},${f(y + 0.02)}" fill="${DATA}"/>`);
        label = 'CCTV';
        break;
      }
      case 'panel': {
        const u = DIRV[p.dir], c = [a[0] + u[0] * 0.07, a[1] + u[1] * 0.07];
        out.push(`<rect x="${f(c[0] - 0.08)}" y="${f(c[1] - 0.3)}" width="0.16" height="0.6" fill="#232220"/><text x="${f(c[0] - 0.24)}" y="${f(c[1] + 0.04)}" font-size="0.12" font-weight="700" text-anchor="middle" fill="#232220" class="halo">PHB</text>`);
        label = null;
        break;
      }
      case 'rack': {
        const u = DIRV[p.dir], c = [a[0] + u[0] * 0.12, a[1] + u[1] * 0.12];
        out.push(`<rect x="${f(c[0] - 0.12)}" y="${f(c[1] - 0.3)}" width="0.24" height="0.6" fill="#DCE7EF" stroke="${DATA}" stroke-width="0.016"/><text x="${f(c[0])}" y="${f(c[1] + 0.03)}" font-size="0.07" font-weight="700" text-anchor="middle" fill="${DATA}" transform="rotate(-90 ${f(c[0])} ${f(c[1])})">RAK DATA</text>`);
        label = null;
        break;
      }
      case 'meter': {
        const [x, y] = p.at;
        out.push(`<rect x="${f(x - 0.17)}" y="${f(y - 0.11)}" width="0.34" height="0.22" fill="#FFFFFF" stroke="#232220" stroke-width="0.018"/><text x="${f(x)}" y="${f(y + 0.035)}" font-size="0.09" font-weight="700" text-anchor="middle">kWh</text>`);
        label = null;
        tag(out, [x - 0.64, y + 0.0], 'PLN 2.200 VA', '#232220', 0.1, 600);
        break;
      }
    }
    if (label) tag(out, tagAt(p), label, ess ? ESS_S : ip ? IPC : p.t === 'lan' || p.t === 'cctv' ? DATA : '#4A4741');
  }
  mepClose(out, `Denah stopkontak & data ${level === 'lt1' ? 'lantai 1 + tapak' : 'lantai 2'} · label = grup·tinggi as dus dari lantai jadi (cm) · skala 1:${scale}`);
  return out.join('\n');
}

export function lightingSVG(data, level, { scale = 75 } = {}) {
  const E = data.electrical || {}, lv = LEVELS[level], out = [];
  mepOpen(out, scale);
  mepBase(data, level, out, { bands: true });
  const lights = (E.lights || []).filter((l) => lv.includes(l.lv));
  const sws = (E.switches || []).filter((s) => lv.includes(s.lv));
  const swColor = new Map(sws.map((s, i) => [s.id, WIRE[i % WIRE.length]]));
  const pos = (l) => l.at || l.path[0];
  // wiring: switch → nearest fixture → next nearest … (indicative)
  const wires = [];
  for (const s of sws) for (const g of s.g) {
    const grp = lights.filter((l) => l.sw === s.id + g.k);
    if (!grp.length) continue;
    let cur = anchorOf(s, 0.1); const left = [...grp];
    while (left.length) {
      left.sort((a, b) => dist(cur, nearest(a, cur)) - dist(cur, nearest(b, cur)));
      const nx = left.shift(), np = nearest(nx, cur);
      wires.push({ a: cur, b: np, col: swColor.get(s.id) });
      cur = np;
    }
  }
  // two-way pairs on the same floor: dotted traveler between the two switch positions
  const seen = new Set();
  for (const s of sws) for (const g of s.g) {
    if (!g.two) continue;
    const o = sws.find((x) => g.two.startsWith(x.id) && g.two.length === x.id.length + 1);
    const key = [s.id, o?.id].sort().join();
    if (!o || seen.has(key)) continue; seen.add(key);
    const a = anchorOf(s, 0.1), b = anchorOf(o, 0.1);
    out.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${swColor.get(s.id)}" stroke-width="0.012" stroke-dasharray="0.012 0.03" stroke-linecap="round"/>`);
  }
  for (const w of wires) {
    const [ax, ay] = w.a, [bx, by] = w.b, mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay, k = 0.18;
    out.push(`<path d="M${f(ax)},${f(ay)} Q${f(mx - dy * k)},${f(my + dx * k)} ${f(bx)},${f(by)}" fill="none" stroke="${w.col}" stroke-width="0.011" stroke-dasharray="0.05 0.035" opacity="0.85"/>`);
  }
  // strips first (under the point fixtures)
  for (const l of lights) if (l.t === 'strip') {
    const col = l.warm ? WARM : LEDC;
    out.push(`<polyline points="${l.path.map((q) => q.map(f).join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="${l.low ? 0.025 : 0.04}" stroke-dasharray="${l.low ? '0.03 0.03' : '0.1 0.04'}" stroke-linecap="round"/>`);
  }
  for (const l of lights) {
    if (l.t === 'strip') continue;
    const [x, y] = l.at, warm = l.warm, fill = warm ? '#F7DDBB' : '#FFFFFF', ink = '#232220';
    const X = (rr) => `<path d="M${f(x - rr)},${f(y - rr)} L${f(x + rr)},${f(y + rr)} M${f(x + rr)},${f(y - rr)} L${f(x - rr)},${f(y + rr)}" stroke="${ink}" stroke-width="0.012"/>`;
    switch (l.t) {
      case 'down': out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.08" fill="${fill}" stroke="${ink}" stroke-width="0.015"/>` + X(0.055)); break;
      case 'downIP': out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.105" fill="none" stroke="${IPC}" stroke-width="0.015"/><circle cx="${f(x)}" cy="${f(y)}" r="0.075" fill="${fill}" stroke="${ink}" stroke-width="0.014"/>` + X(0.05)); break;
      case 'surface': out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.085" fill="${warm ? '#F7DDBB' : '#E6E2DA'}" stroke="${ink}" stroke-width="0.015"/>` + X(0.055)); break;
      case 'pendant': out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.16" fill="none" stroke="${ink}" stroke-width="0.012"/><circle cx="${f(x)}" cy="${f(y)}" r="0.085" fill="${ink}"/>`); break;
      case 'fan': {
        const rr = l.r || 0.6;
        out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="none" stroke="#8F8A80" stroke-width="0.01" stroke-dasharray="0.06 0.05"/><circle cx="${f(x)}" cy="${f(y)}" r="0.07" fill="#FFFFFF" stroke="${ink}" stroke-width="0.014"/>`);
        for (const ang of [20, 110, 200, 290]) { const t = ang * Math.PI / 180; out.push(`<line x1="${f(x + Math.cos(t) * 0.08)}" y1="${f(y + Math.sin(t) * 0.08)}" x2="${f(x + Math.cos(t) * 0.42)}" y2="${f(y + Math.sin(t) * 0.42)}" stroke="#6B665E" stroke-width="0.03" stroke-linecap="round"/>`); }
        break;
      }
      case 'exhaust': out.push(`<rect x="${f(x - 0.08)}" y="${f(y - 0.08)}" width="0.16" height="0.16" fill="#FFFFFF" stroke="${ink}" stroke-width="0.014"/><text x="${f(x)}" y="${f(y + 0.03)}" font-size="0.07" font-weight="700" text-anchor="middle">EF</text>`); break;
      case 'step': out.push(`<rect x="${f(x - 0.07)}" y="${f(y - 0.07)}" width="0.14" height="0.14" rx="0.02" fill="#FFF1DC" stroke="${LEDC}" stroke-width="0.016"/><circle cx="${f(x)}" cy="${f(y)}" r="0.025" fill="${LEDC}"/>`); break;
      case 'reading': out.push(`<line x1="${f(x)}" y1="${f(y + 0.04)}" x2="${f(x)}" y2="${f(y + 0.24)}" stroke="${ink}" stroke-width="0.013"/><circle cx="${f(x)}" cy="${f(y + 0.3)}" r="0.065" fill="#FFF1DC" stroke="${ink}" stroke-width="0.013"/>`); break;
      case 'halo': out.push(`<circle cx="${f(x - 0.12)}" cy="${f(y)}" r="0.16" fill="none" stroke="${LEDC}" stroke-width="0.022" stroke-dasharray="0.04 0.025"/>`); break;
      case 'updown': {
        const u = DIRV[l.aim || '-x'], c = [x + u[0] * 0.07, y + u[1] * 0.07];
        out.push(`<rect x="${f(c[0] - 0.06)}" y="${f(c[1] - 0.06)}" width="0.12" height="0.12" fill="${warm ? '#F7DDBB' : '#FFF1DC'}" stroke="${ink}" stroke-width="0.014"/><path d="M${f(c[0])},${f(c[1] - 0.12)} v0.24" stroke="${WARM}" stroke-width="0.012"/>`);
        break;
      }
      case 'ground': {
        const u = DIRV[l.aim || '-x'];
        out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.065" fill="${fill}" stroke="${ink}" stroke-width="0.014"/><polygon points="${f(x + u[0] * 0.09 - u[1] * 0.05)},${f(y + u[1] * 0.09 - u[0] * 0.05)} ${f(x + u[0] * 0.09 + u[1] * 0.05)},${f(y + u[1] * 0.09 + u[0] * 0.05)} ${f(x + u[0] * 0.2)},${f(y + u[1] * 0.2)}" fill="${WARM}"/>`);
        break;
      }
    }
  }
  // fixture tags: switch number + gang
  for (const l of lights) {
    if (l.sw === 'sensor') { tag(out, [l.at[0], l.at[1] - 0.2], 'sensor', LEDC, 0.085, 600); continue; }
    if (!/^S\d/.test(l.sw) || l.t === 'fan') continue;
    const p = l.at || l.path[Math.floor((l.path.length - 1) / 2)];
    const q = l.path ? [(l.path[0][0] + l.path[1][0]) / 2, (l.path[0][1] + l.path[1][1]) / 2] : p;
    const s = sws.find((x) => l.sw.startsWith(x.id) && l.sw.length === x.id.length + 1);
    const off = l.t === 'pendant' ? 0.2 : 0.13;
    tag(out, [q[0] + off, q[1] - off + 0.02], l.sw.replace('S', ''), s ? swColor.get(s.id) : '#4A4741', 0.085, 600);
  }
  // switches
  for (const s of sws) {
    const a = anchorOf(s, 0.1), col = swColor.get(s.id);
    if (s.t === 'pir') {
      out.push(`<path d="M${f(a[0] - 0.09)},${f(a[1] + 0.03)} A0.09,0.09 0 0 1 ${f(a[0] + 0.09)},${f(a[1] + 0.03)} Z" fill="#FFFFFF" stroke="${col}" stroke-width="0.016"/><circle cx="${f(a[0])}" cy="${f(a[1])}" r="0.02" fill="${col}"/>`);
    } else if (s.t === 'door') {
      out.push(`<rect x="${f(a[0] - 0.05)}" y="${f(a[1] - 0.05)}" width="0.1" height="0.1" fill="${col}"/>`);
    } else {
      out.push(`<circle cx="${f(a[0])}" cy="${f(a[1])}" r="0.06" fill="${col}"/><line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(a[0] + 0.11)}" y2="${f(a[1] - 0.11)}" stroke="${col}" stroke-width="0.016"/>`);
      if (s.g.some((g) => g.dim)) out.push(`<path d="M${f(a[0] - 0.07)},${f(a[1] + 0.1)} q0.035,-0.04 0.07,0 t0.07,0" fill="none" stroke="${col}" stroke-width="0.012"/>`);
    }
    const lab = `${s.id} ${s.g.map((g) => g.k).join('')}${s.h ? '·' + cm(s.h) : ''}`;
    tag(out, tagAt(s, 0.34), lab, col, 0.095, 700);
  }
  mepClose(out, `Denah lampu & saklar ${level === 'lt1' ? 'lantai 1 + tapak' : 'lantai 2'} · label lampu = saklar + gang (mis. 2b = S2 gang b) · skala 1:${scale}`);
  return out.join('\n');
}
function nearest(l, from) {
  if (l.at) return l.at;
  let best = l.path[0], bd = Infinity;
  for (const q of l.path) { const d = dist(q, from); if (d < bd) { bd = d; best = q; } }
  return best;
}
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

// Single-line diagram of the main panel (PHB), drawn in millimetres for the A4 column.
export function singleLineSVG(data) {
  const E = data.electrical || {}, cs = E.circuits || [], out = [];
  const W = 182, H = 72, pln = cs.filter((c) => !c.ess), ess = cs.filter((c) => c.ess);
  const t = (x, y, s, a = '') => out.push(`<text x="${f(x)}" y="${f(y)}" ${a}>${esc(s)}</text>`);
  const L = (x1, y1, x2, y2, a = 'stroke="#232220" stroke-width="0.4"') => out.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${a}/>`);
  const box = (x, y, w, h, lines, fill = '#FFFFFF', stroke = '#232220') => {
    out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="1.2" fill="${fill}" stroke="${stroke}" stroke-width="0.35"/>`);
    lines.forEach((s, i) => t(x + w / 2, y + h / 2 + 1 + (i - (lines.length - 1) / 2) * 3.2, s, `font-size="${i ? 2.3 : 2.8}" font-weight="${i ? 400 : 600}" text-anchor="middle"`));
  };
  const amp = (c) => (c.prot.match(/(\d+) A/) || [])[1];
  const brk = (x, y, c, col = '#232220', fill = '#FFFFFF') => {
    out.push(`<rect x="${f(x - 2.3)}" y="${f(y)}" width="4.6" height="6.4" rx="0.6" fill="${fill}" stroke="${col}" stroke-width="0.3" ${c.id[0] === 'R' ? 'stroke-dasharray="0.8 0.6"' : ''}/>`);
    t(x, y + 4.1, amp(c) ? amp(c) : '–', 'font-size="2.1" text-anchor="middle"');
    L(x, y + 6.4, x, y + 9, `stroke="${col}" stroke-width="0.3"`);
    t(x, y + 12, c.id, `font-size="2.7" font-weight="700" text-anchor="middle" fill="${col}"`);
  };
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" class="sld" font-family="Albert Sans, system-ui, sans-serif">`);
  // incoming: kWh → isolator → busbar, SPD to earth
  box(0, 4, 26, 10, ['kWh PLN', 'MCB PLN 10 A']);
  L(26, 9, 36, 9); t(31, 7.2, 'NYY 3×6', 'font-size="2.1" text-anchor="middle" fill="#6B665E"');
  box(36, 4, 22, 10, ['Isolator', '2P 40 A']);
  const bx0 = 74, bx1 = W - 1, by = 9;
  L(58, 9, bx0, 9);
  L(64, 9, 64, 18); box(56, 18, 16, 9, ['SPD', 'tipe 2']); L(64, 27, 64, 30); L(61, 30, 67, 30); L(62, 31.2, 66, 31.2); L(63, 32.4, 65, 32.4);
  out.push(`<line x1="${bx0}" y1="${by}" x2="${bx1}" y2="${by}" stroke="#232220" stroke-width="1.2"/>`);
  t(bx1, by - 2.4, 'busbar PLN', 'font-size="2.4" text-anchor="end" fill="#6B665E"');
  const step = (bx1 - bx0 - 4) / pln.length;
  L(bx0 + 2, by, bx0 + 2, 38);                                   // feed to MTS
  pln.forEach((c, i) => { const x = bx0 + 4 + step * (i + 0.5); L(x, by, x, 15); brk(x, 15, c); });
  // MTS + essential busbar
  box(bx0 - 8, 38, 20, 10, ['MTS', 'I – 0 – II'], ESS, ESS_S);
  L(bx0 - 8, 43, 50, 43, `stroke="${ESS_S}" stroke-width="0.4" stroke-dasharray="1.2 0.7"`);
  box(0, 37.5, 50, 11, ['Inlet cadangan 16 A (gudang)', '← power station LiFePO4, dicas dari L9'], '#FFF6EA', ESS_S);
  const ex0 = bx0 + 12, ex1 = ex0 + 78;
  L(bx0 + 12, 43, ex1, 43, `stroke="${ESS_S}" stroke-width="1.2"`);
  t(ex1, 40.6, 'busbar esensial', `font-size="2.4" text-anchor="end" fill="${ESS_S}"`);
  ess.forEach((c, i) => { const x = ex0 + 8 + i * 15; L(x, 43, x, 49); brk(x, 49, c, ESS_S, ESS); });
  t(0, 66, 'Semua grup RCBO 30 mA sendiri · AC + mesin cuci: RCBO tipe A · arde: busbar PE → ground rod (≤5 Ω)', 'font-size="2.4" fill="#4A4741"');
  t(0, 69.6, 'MTS posisi I = PLN, II = power station. Grup L*, A*, R* hanya dari PLN. R1–R2 slot cadangan.', 'font-size="2.4" fill="#4A4741"');
  out.push('</svg>');
  return out.join('\n');
}

function bedMarks(b, line) {
  const [x0, y0, x1, y1] = norm(b.rect), face = b.face || '+y';
  const d = 0.07;
  if (face === '+y') line(x0, y0 + d, x1, y0 + d, 'stroke="#A9A398" stroke-width="0.012"');
  if (face === '-y') line(x0, y1 - d, x1, y1 - d, 'stroke="#A9A398" stroke-width="0.012"');
  if (face === '+x') line(x0 + d, y0, x0 + d, y1, 'stroke="#A9A398" stroke-width="0.012"');
  if (face === '-x') line(x1 - d, y0, x1 - d, y1, 'stroke="#A9A398" stroke-width="0.012"');
}
function arcSweep(horiz, side, hingeEnd) {
  // SVG sweep flag for the quarter circle from the open leaf tip back to the free jamb
  const s = (horiz ? 1 : -1) * side * (hingeEnd ? -1 : 1);
  return s > 0 ? 0 : 1;
}
function dimChain(out, stops, axis, off) {
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1], m = (a + b) / 2;
    if (axis === 'x') {
      out.push(`<line x1="${f(a)}" y1="${f(off)}" x2="${f(b)}" y2="${f(off)}" stroke="#6B665E" stroke-width="0.01"/>`);
      for (const v of [a, b]) out.push(`<line x1="${f(v - 0.06)}" y1="${f(off + 0.06)}" x2="${f(v + 0.06)}" y2="${f(off - 0.06)}" stroke="#232220" stroke-width="0.015"/>`);
      out.push(`<text x="${f(m)}" y="${f(off - 0.07)}" font-size="0.15" text-anchor="middle" fill="#232220">${num(b - a)}</text>`);
    } else {
      out.push(`<line x1="${f(off)}" y1="${f(a)}" x2="${f(off)}" y2="${f(b)}" stroke="#6B665E" stroke-width="0.01"/>`);
      for (const v of [a, b]) out.push(`<line x1="${f(off - 0.06)}" y1="${f(v + 0.06)}" x2="${f(off + 0.06)}" y2="${f(v - 0.06)}" stroke="#232220" stroke-width="0.015"/>`);
      out.push(`<text x="${f(off - 0.07)}" y="${f(m)}" font-size="0.15" text-anchor="middle" fill="#232220" transform="rotate(-90 ${f(off - 0.07)} ${f(m)})">${num(b - a)}</text>`);
    }
  }
}
function norm([a, b, c, d]) { return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; }
function f(v) { return Math.round(v * 1000) / 1000; }
function num(v, dec = 2) { return v.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
