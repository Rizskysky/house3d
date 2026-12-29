// Builds the whole house as a THREE.Group from data/house.json.
// Plan coordinates: x = west→east, y = back→front street, z = height (meters).
// Three.js mapping: X = x, Y = z (up), Z = y.

import * as THREE from 'three';

const bust = new URL(import.meta.url).search;
const { patternTexture } = await import(`./textures.js${bust}`);
const { buildItem, buildCar, buildPlant } = await import(`./furniture.js${bust}`);
const { winderPolys } = await import(`./stair.js${bust}`);
const { grooveRows, gableLines, screenParts, roofLine, hungLeaf } = await import(`./facade.js${bust}`);
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CUT_HEIGHT = 1.3;          // wall height when "Potong dinding" is on
const THICK = { ext: 0.15, int: 0.1, boundary: 0.15, low: 0.12, roster: 0.12, nako: 0.1 };
const NAKO = 0.2;                // nako breeze block: 20 × 20 cm face, 10 cm deep
const FIN = THREE.MathUtils.degToRad(40);   // angle of its fin to the wall line

export function buildHouse(data, state) {
  const root = new THREE.Group();
  const mats = makeMaterials(data.materials);
  const L = data.levels;
  const show = visibility(state);

  const add = (mesh, { shadow = true } = {}) => {
    mesh.castShadow = shadow; mesh.receiveShadow = true; root.add(mesh); return mesh;
  };

  // box from a plan rect [x0,y0,x1,y1], bottom z0, height h
  const box = (rect, z0, h, mat, opts) => {
    const [x0, y0, x1, y1] = norm(rect);
    const w = Math.max(x1 - x0, 0.001), d = Math.max(y1 - y0, 0.001), hh = Math.max(h, 0.001);
    const geo = new THREE.BoxGeometry(w, hh, d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((x0 + x1) / 2, z0 + hh / 2, (y0 + y1) / 2);
    if (mat.map) meterUV(geo, m.position);
    return add(m, { shadow: mat.userData.castShadow !== false && !(opts && opts.noShadow) });
  };
  const M = (key, override) => {
    if (override != null) return opacityMat(mats, key, override);
    if (!mats[key]) console.warn('material tidak dikenal:', key);
    return mats[key] || mats.plaster;
  };
  const lz = (level) => (L[level] ? L[level].z : 0);

  // ---------- ground & floors ----------
  for (const g of data.ground || []) box(g.rect, g.z, g.h, M(g.mat), { noShadow: true });
  for (const f of data.floors || []) {
    if (!show.level(f.level)) continue;
    box(f.rect, lz(f.level) + (f.z || 0), 0.02, M(f.mat), { noShadow: true });
  }
  if (show.slabs) for (const s of data.slabs || []) box(s.rect, s.z, s.t, M('plaster'));
  // flat ceilings under the roof: only when the roof itself is shown
  if (state.view === 'all' && state.roof) for (const c of data.ceilings || []) {
    const z = lz(c.level) + c.z, mat = M(c.mat || 'plaster');
    if (c.slot) {
      // flat ceiling with an LED slot along chosen walls: the strip sits on the inner lip of the
      // recess and washes light down the wall (e.g. the headboard wall)
      const [x0, y0, x1, y1] = norm(c.rect), w = c.slot.w ?? 0.15, dp = c.slot.depth ?? 0.1, sides = c.slot.sides || [];
      const has = (sd) => sides.includes(sd) || sides.includes('all');
      const px0 = x0 + (has('-x') ? w : 0), py0 = y0 + (has('-y') ? w : 0), px1 = x1 - (has('+x') ? w : 0), py1 = y1 - (has('+y') ? w : 0);
      box([px0, py0, px1, py1], z, c.t, mat);
      // optional span [from, to] (x) for a slot on a north/south wall: the rest of that edge stays flat (e.g. above a wardrobe)
      const [s0, s1] = c.slot.span || [x0, x1];
      for (const [sd, a, b] of [['-y', y0, py0], ['+y', py1, y1]]) if (has(sd)) for (const [u, v] of [[x0, s0], [s1, x1]]) if (v - u > 0.005) box([u, a, v, b], z, c.t, mat);
      const ledM = M('led'), lt = 0.02;
      const strips = {
        '-x': { top: [x0, y0, px0, y1], lip: [px0, py0, px0 + lt, py1], led: [px0 - 0.012, py0 + 0.05, px0, py1 - 0.05] },
        '+x': { top: [px1, y0, x1, y1], lip: [px1 - lt, py0, px1, py1], led: [px1, py0 + 0.05, px1 + 0.012, py1 - 0.05] },
        '-y': { top: [s0, y0, s1, py0], lip: [Math.max(px0, s0), py0, Math.min(px1, s1), py0 + lt], led: [Math.max(px0, s0) + 0.05, py0 - 0.012, Math.min(px1, s1) - 0.05, py0] },
        '+y': { top: [s0, py1, s1, y1], lip: [Math.max(px0, s0), py1 - lt, Math.min(px1, s1), py1], led: [Math.max(px0, s0) + 0.05, py1, Math.min(px1, s1) - 0.05, py1 + 0.012] },
      };
      for (const [sd, s] of Object.entries(strips)) {
        if (!has(sd)) continue;
        box(s.top, z + dp, c.t, mat);                              // top of the recess
        box(s.lip, z + c.t, dp, mat);                              // inner side of the recess
        const m = box(s.led, z + dp - 0.03, 0.02, ledM, { noShadow: true }); m.userData.lamp = true;
      }
      continue;
    }
    if (!c.cove) { box(c.rect, z, c.t, mat); continue; }
    // drop ceiling: lowered perimeter band, raised centre panel, hidden LED strip in the cove between them
    // band can be one width or per side ({"-x": 0, ...}); a 0 side puts the step and its LED right on that edge
    // (e.g. above a shower glass, with the LED resting on the neighbouring ceiling)
    const [x0, y0, x1, y1] = norm(c.rect), bw = coveBands(c.cove.band), drop = c.cove.drop, up = c.cove.raise;
    const zb = lz(c.level) + drop, ix0 = x0 + bw['-x'], iy0 = y0 + bw['-y'], ix1 = x1 - bw['+x'], iy1 = y1 - bw['+y'];
    for (const r of [[x0, y0, x1, iy0], [x0, iy1, x1, y1], [x0, iy0, ix0, iy1], [ix1, iy0, x1, iy1]]) if (r[2] - r[0] > 0.005 && r[3] - r[1] > 0.005) box(r, zb, z - zb + c.t, mat);
    box([ix0, iy0, ix1, iy1], z + up, c.t, mat);                                   // raised centre
    const s = 0.02;                                                                // cove sides up to the raised panel
    for (const r of [[ix0, iy0, ix1, iy0 + s], [ix0, iy1 - s, ix1, iy1], [ix0, iy0, ix0 + s, iy1], [ix1 - s, iy0, ix1, iy1]]) box(r, z, up, mat);
    const l = 0.06, ledM = M('led');                                               // lip + LED strip along the inner edge of the band
    for (const r of [[ix0, iy0 - 0.01, ix1, iy0], [ix0, iy1, ix1, iy1 + 0.01], [ix0 - 0.01, iy0, ix0, iy1], [ix1, iy0, ix1 + 0.01, iy1]]) box(r, z + c.t, l, mat);
    for (const r of [[ix0 + 0.03, iy0 - 0.05, ix1 - 0.03, iy0 - 0.03], [ix0 + 0.03, iy1 + 0.03, ix1 - 0.03, iy1 + 0.05],
                     [ix0 - 0.05, iy0 + 0.03, ix0 - 0.03, iy1 - 0.03], [ix1 + 0.03, iy0 + 0.03, ix1 + 0.05, iy1 - 0.03]]) {
      const m = box(r, z + c.t, 0.012, ledM, { noShadow: true }); m.userData.lamp = true;
    }
  }

  // ---------- wall tiles inside wet rooms (floors with wallTile: {mat, h}) ----------
  for (const f of data.floors || []) {
    if (!f.wallTile || !show.level(f.level)) continue;
    // a wallTile on a smaller floor inside a wet room (e.g. the shower) sits a hair in front of the room's own tiles
    const [x0, y0, x1, y1] = norm(f.rect), th = 0.008 + (f.wallTile.layer || 0) * 0.003;
    const tileH = show.cutLevel === f.level ? Math.min(f.wallTile.h, CUT_HEIGHT) : f.wallTile.h, tm = M(f.wallTile.mat);
    const trimM = f.wallTile.trim ? M(f.wallTile.trim) : null;
    // is there a wall with constant `axis` = coord on this level that passes the point `at` on the other axis?
    const wallAlong = (level, axis, coord, at) => (data.walls || []).some((w) => {
      if (w.level !== level) return false;
      const i = axis === 'x' ? 0 : 1, j = 1 - i;
      return Math.abs(w.a[i] - coord) < 1e-6 && Math.abs(w.b[i] - coord) < 1e-6 && Math.min(w.a[j], w.b[j]) - 1e-6 <= at && at <= Math.max(w.a[j], w.b[j]) + 1e-6;
    });
    const edges = [['x', x0, y0, y1, 1], ['x', x1, y0, y1, -1], ['y', y0, x0, x1, 1], ['y', y1, x0, x1, -1]];
    for (const [ax, c, e0, e1, inward] of edges) {
      for (const w of data.walls || []) {
        if (w.level !== f.level) continue;
        const vert = Math.abs(w.a[0] - w.b[0]) < 1e-6;           // wall along y (constant x)
        if ((ax === 'x') !== vert || Math.abs((vert ? w.a[0] : w.a[1]) - c) > 1e-6) continue;
        const s0 = vert ? Math.min(w.a[1], w.b[1]) : Math.min(w.a[0], w.b[0]), len = vert ? Math.abs(w.b[1] - w.a[1]) : Math.abs(w.b[0] - w.a[0]);
        const lo = Math.max(e0, s0), hi = Math.min(e1, s0 + len);
        if (hi - lo < 0.02) continue;
        const wallH = w.h || (L[w.level] && L[w.level].h) || 2.4, hMax = Math.min(tileH, wallH), t = (THICK[w.kind] || 0.15) / 2;
        // spans along the edge that are solid wall between heights A and B (gap at a door up to its head,
        // gap at a window between sill and head); a finish continues above a door/window head when it reaches past it
        const cuts = (w.open || []).map((o) => ({ a: s0 + o.at, b: s0 + o.at + o.w, sill: o.type === 'window' ? (o.sill ?? 0.9) : 0, head: o.head ?? 2.1 }))
          .filter((o) => o.b > lo && o.a < hi).sort((p, q) => p.a - q.a);
        const solid = (A, B) => {
          const out = []; let cur = lo;
          for (const o of cuts) {
            if (o.a > cur) out.push([cur, o.a, A, B]);
            const pa = Math.max(o.a, cur), pb = Math.min(o.b, hi);
            if (o.sill > A) out.push([pa, pb, A, Math.min(o.sill, B)]);
            if (B > o.head) out.push([pa, pb, Math.max(A, o.head), B]);
            cur = Math.max(cur, o.b);
          }
          if (cur < hi) out.push([cur, hi, A, B]);
          return out.filter(([pa, pb, z0, z1]) => z1 - z0 >= 0.02 && pb - pa >= 0.01);
        };
        const pieces = solid(0, hMax);
        const off = c + inward * t, along = (pa, pb, d) => ax === 'x' ? [off, pa, off + inward * d, pb] : [pa, off, pb, off + inward * d];
        // wall panel above a part-height tile, up to the ceiling (sits just behind any taller tile zone such as the shower)
        const ceilH = Math.min(f.wallTile.ceil ?? wallH, wallH, show.cutLevel === f.level ? CUT_HEIGHT : Infinity);
        if (f.wallTile.above && ceilH > hMax + 0.02) {
          const pm = M(f.wallTile.above);
          for (const [pa, pb, z0, z1] of solid(hMax, ceilH)) box(along(pa, pb, th + 0.004), lz(f.level) + z0, z1 - z0, pm, { noShadow: true });
        }
        for (const [pa, pb, z0, z1] of pieces) {
          box(along(pa, pb, th), lz(f.level) + z0, z1 - z0, tm, { noShadow: true });
          // edge trim on the top of a part-height tile (tile stops below the ceiling, panel or paint above)
          if (trimM && z1 >= hMax - 1e-6 && hMax < (f.wallTile.ceil ?? wallH) - 0.01) box(along(pa, pb, th + 0.007), lz(f.level) + z1 - 0.01, 0.014, trimM, { noShadow: true });
        }
        // vertical trim where a taller tile zone (shower) steps down to the room's tile height at an open edge (glass line)
        if (trimM && f.wallTile.stepFrom != null && hMax > f.wallTile.stepFrom) {
          for (const end of [lo, hi]) {
            const edge = Math.abs(end - e0) < 1e-6 ? e0 : Math.abs(end - e1) < 1e-6 ? e1 : null;
            if (edge === null || wallAlong(f.level, ax === 'x' ? 'y' : 'x', edge, c)) continue;
            box(along(end - 0.006, end + 0.006, th + 0.004), lz(f.level) + f.wallTile.stepFrom, hMax - f.wallTile.stepFrom, trimM, { noShadow: true });
          }
        }
      }
    }
  }

  // ---------- walls ----------
  for (const w of data.walls || []) {
    if (!show.level(w.level)) continue;
    const full = w.h || (L[w.level] && L[w.level].h) || 2.4;
    const cut = show.cutLevel === w.level && w.kind !== 'boundary' && w.kind !== 'low' && w.kind !== 'roster';
    const h = cut ? Math.min(full, CUT_HEIGHT) : full;
    if (w.kind === 'roster') { (w.block === 'nako' ? nakoWall : rosterWall)(w, lz(w.level), h, M, box, add); continue; }
    buildWall(w, lz(w.level), h, THICK[w.kind] || 0.15, w.mat ? M(w.mat) : wallMat(w.kind), M, box);
  }
  function wallMat(kind) {
    return M(kind === 'boundary' ? 'boundary' : kind === 'low' ? 'plasterExt' : kind === 'ext' ? 'plasterExt' : 'plaster');
  }
  if (show.level('lt1')) for (const b of data.facadeBands || []) {
    if (b.circle) { moonPanel(b); continue; }
    const h = b.level && show.cutLevel === b.level ? Math.min(b.h, CUT_HEIGHT - b.z) : b.h;   // finish on a house wall is cut with that wall
    if (h > 0) box(b.rect, b.z, h, M(b.mat));
  }
  if (data.facade && show.level(data.facade.grooves.level)) facade();
  // plaster panel on the +x face of a wall with a shallow round recess: smooth disc, LED strip hidden in the rim (glows at night)
  function moonPanel(b) {
    const [x0, y0, x1, y1] = b.rect, c = b.circle, R = c.d / 2, z = lz('site') + b.z, cut = show.cutLevel ? CUT_HEIGHT : b.h, H = Math.min(b.h, cut);
    if (H < c.z + R) { box(b.rect, b.z, H, M(b.mat)); return; }
    const sh = new THREE.Shape([[y0, 0], [y1, 0], [y1, H], [y0, H]].map(([u, v]) => new THREE.Vector2(-u, v)));
    const hole = new THREE.Path(); hole.absarc(-c.y, c.z, R, 0, Math.PI * 2, true); sh.holes.push(hole);
    const place = (m, x) => { m.rotation.y = Math.PI / 2; m.position.set(x, z, 0); return m; };
    const geo = new THREE.ExtrudeGeometry(sh, { depth: x1 - x0, bevelEnabled: false, curveSegments: 72 });
    const k = (data.materials[b.mat] || {}).scale || 1, uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k);
    add(place(new THREE.Mesh(geo, M(b.mat)), x0));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R + 0.004, 72), moonMaterial()); disc.userData.lamp = true;
    const rim = new THREE.Mesh(new THREE.RingGeometry(R - 0.007, R + 0.003, 96), lampMaterial()); rim.userData.lamp = true;
    for (const [m, dx] of [[disc, 0.002], [rim, 0.005]]) { m.rotation.y = Math.PI / 2; m.position.set(x0 + dx, z + c.z, c.y); add(m, { shadow: false }); }
  }
  // front facade (src/facade.js): plaster rows with grooves between them, black steel band, steel balcony screen
  function facade() {
    const { grooves: g, band, screen: sc } = data.facade, z = lz(g.level), cut = show.cutLevel === g.level;
    const h = cut ? CUT_HEIGHT : L[g.level].h, quiet = { noShadow: true }, wallM = M(g.mat);
    const { rows, lines } = grooveRows(data, L[g.level].h);
    for (const r of rows) if (r.z0 < h - 0.01) box([r.x0, g.face, r.x1, g.face + g.d], z + r.z0, Math.min(r.z1, h) - r.z0, wallM, quiet);
    for (const l of lines) if (l.z < h - 0.01 || (!cut && l.z <= h)) box([l.x0, g.face, l.x1, g.face + 0.002], z + l.z - g.w / 2, g.w, M(g.grooveMat), quiet);
    box([g.x[0], g.wallY, g.x[0] + 0.075, g.face], z, h, wallM);                  // closes the notch at the outer corner
    const bal = data.facade.balcony, st = norm([bal ? bal.x[1] : g.x[0], 0, g.x[1], 0]);
    box([st[0], g.wallY, st[2], g.face + g.d], z - 0.15, 0.15, wallM, quiet);     // slab edge beside the balcony, flush with the wall
    if (band && !cut) box([band.x[0], g.face, band.x[1], g.face + g.d + band.t], z + band.z, band.h, M(band.mat));
    if (!sc) return;
    const p = screenParts(data), m = M(sc.mat), full = state.view === 'all' && state.roof, zMax = cut ? z + CUT_HEIGHT : full ? Infinity : p.zm + sc.fin / 2;
    const bar = (b) => { if (b.z0 < zMax) box([b.x0, b.y0, b.x1, b.y1], b.z0, Math.min(b.z1, zMax) - b.z0, m); };
    [...p.fins, ...p.back, ...p.rails, ...p.arms].forEach(bar);
    if (full) {
      const t = p.top, geo = new THREE.BoxGeometry(t.len, t.h, t.y1 - t.y0), mesh = new THREE.Mesh(geo, m);
      mesh.rotation.z = Math.atan(t.slope);
      mesh.position.set((t.x0 + t.x1) / 2, (t.za + t.zb) / 2 - t.v / 2, (t.y0 + t.y1) / 2);
      add(mesh);
    }
  }
  // ventilation bands under the garden roof: nako breeze blocks between slim plastered posts
  if (show.roof({ type: 'glass' })) for (const nb of data.nakoBands || []) {
    const horiz = Math.abs(nb.a[1] - nb.b[1]) < 1e-6, t = THICK.nako;
    const s0 = horiz ? Math.min(nb.a[0], nb.b[0]) : Math.min(nb.a[1], nb.b[1]);
    const len = horiz ? Math.abs(nb.b[0] - nb.a[0]) : Math.abs(nb.b[1] - nb.a[1]), c = horiz ? nb.a[1] : nb.a[0];
    const bays = nb.bays, joint = 0.01, sill = nb.sill || 0;
    const post = (len - bays.reduce((n, k) => n + k * NAKO + joint * (k + 1), 0)) / (bays.length + 1);
    const rect = (p0, p1) => horiz ? [s0 + p0, c - t / 2, s0 + p1, c + t / 2] : [c - t / 2, s0 + p0, c + t / 2, s0 + p1];
    if (sill) box(rect(0, len), nb.z, sill, M(nb.frameMat || 'plasterExt'));
    let p = 0;
    for (const k of [...bays, null]) {
      box(rect(p, p + post), nb.z + sill, nb.h - sill, M(nb.frameMat || 'plasterExt')); p += post;
      if (k === null) break;
      const w = k * NAKO + joint * (k + 1);
      nakoField({ horiz, s0, c }, p, p + w, nb.z + sill, nb.z + nb.h, k, nb.rows, M(nb.mat || 'nako'), box, add);
      p += w;
    }
  }

  // ---------- stairs ----------
  for (const st of data.stairs || []) {
    if (!show.level(st.level)) continue;
    const z = lz(st.level), m = M(st.mat || 'oak');
    for (const f of st.flights) {
      const [x0, y0, x1, y1] = norm(f.rect);
      const n = f.steps, rise = (f.z1 - f.z0) / n;
      for (let i = 0; i < n; i++) {
        const top = z + f.z0 + rise * (i + 1);
        if (f.dir === '-y') { const d = (y1 - y0) / n; box([x0, y1 - d * (i + 1), x1, y1 - d * i], top - 0.05, 0.05, m); }
        else if (f.dir === '+y') { const d = (y1 - y0) / n; box([x0, y0 + d * i, x1, y0 + d * (i + 1)], top - 0.05, 0.05, m); }
        else if (f.dir === '+x') { const d = (x1 - x0) / n; box([x0 + d * i, y0, x0 + d * (i + 1), y1], top - 0.05, 0.05, m); }
        else if (f.dir === '-x') { const d = (x1 - x0) / n; box([x1 - d * (i + 1), y0, x1 - d * i, y1], top - 0.05, 0.05, m); }
      }
    }
    for (const l of st.landings || []) box(l.rect, z + l.z - 0.08, 0.08, m);
    for (const w of st.winders || []) for (const t of winderPolys(w)) {
      // wedge tread: plan polygon extruded 5 cm; shape y = −plan y so that rotating −90° about X lands it on plan y
      const shape = new THREE.Shape(t.pts.map(([x, y]) => new THREE.Vector2(x, -y)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
      if (m.map) meterUV(geo, new THREE.Vector3());
      const mesh = new THREE.Mesh(geo, m);
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = z + t.top - 0.05;
      add(mesh);
    }
    for (const r of st.rails || []) box(r.rect, z + r.z0, r.h, M('black'));
  }

  // ---------- furniture & small objects ----------
  for (let b of data.boxes || []) {
    if (!show.level(b.level)) continue;
    if (show.cutLevel === 'lt1' && ['hoistRack', 'clothesline'].includes(b.type)) continue;   // hung above the cut
    const z = lz(b.level) + (b.z || 0);
    if (b.type) {                                          // modeled furniture (src/furniture.js)
      let item = b;
      if (show.cutLevel === b.level) {                     // cut view: trim tall pieces like the walls
        if ((b.z || 0) >= CUT_HEIGHT) continue;
        if ((b.z || 0) + (b.h ?? 0.75) > CUT_HEIGHT) item = { ...b, h: CUT_HEIGHT - (b.z || 0) };
      }
      const g = buildItem(item, lz(b.level), M, meterUV);
      if (g) root.add(g);
      continue;
    }
    if (show.cutLevel === b.level && (b.z || 0) < CUT_HEIGHT && (b.z || 0) + b.h > CUT_HEIGHT) b = { ...b, h: CUT_HEIGHT - (b.z || 0) };
    else if (show.cutLevel === b.level && (b.z || 0) >= CUT_HEIGHT) continue;
    const mat = M(b.mat, b.opacity);
    if (b.legs) { tableLegs(b.rect, z, b.h, mat, box); continue; }
    if (b.slats) { slatWall(b.rect, z, b.h, mat, box); continue; }
    box(b.rect, z, b.h, mat);
    if (b.chair) chairBack(b, z, mat, box);
    if (b.slatsTop) deckLines(b.rect, z + b.h, M('teak'), box);
  }
  // ---------- lights (on in "Malam") ----------
  for (const l of data.lights || []) {
    if (!show.level(l.level)) continue;
    // a ceiling fitting is drawn only while the ceiling it hangs from is drawn (and not in a cut view)
    const ceilingShown = l.level === 'lt1' ? show.slabs
      : l.level === 'lt2' ? state.view === 'all' && state.roof
      : state.view !== 'lt1';                                  // site: carport canopy
    const wallLamp = l.kind === 'up' || l.kind === 'updown';
    const cutAway = !wallLamp && (!ceilingShown || show.cutLevel === l.level);
    const [x, y] = l.at, z = lz(l.level) + l.z;
    const glow = lampMaterial();
    if (cutAway || l.kind === 'strip') { /* light only: hidden LED strip or cut view */ } else if (l.kind === 'pendant') {
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.18, 24, 1, true), M('black'));
      shade.position.set(x, z + 0.09, y); add(shade, { shadow: false });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), glow);
      bulb.position.set(x, z + 0.03, y); bulb.userData.lamp = true; add(bulb, { shadow: false });
      const ceiling = lz(l.level) + (l.ceiling || 3.25);
      box([x - 0.005, y - 0.005, x + 0.005, y + 0.005], z + 0.18, ceiling - z - 0.18, M('black'), { noShadow: true });
    } else if (l.kind === 'updown') {                       // up-down wall washer on an outer wall face (-x side)
      box([x - 0.07, y - 0.035, x, y + 0.035], z - 0.08, 0.16, M('black'));
      for (const zz of [z + 0.075, z - 0.08]) {
        const g = box([x - 0.06, y - 0.025, x - 0.01, y + 0.025], zz, 0.005, glow, { noShadow: true }); g.userData.lamp = true;
      }
      for (const dir of [1, -1]) {
        const sp = new THREE.SpotLight(l.color || '#FFE9D0', l.power || 5, l.range || 3, 0.42, 0.6, 2);
        sp.position.set(x - 0.09, z + dir * 0.09, y);
        sp.target.position.set(x - 0.02, z + dir * 2, y);
        sp.userData.nightOnly = true; sp.visible = false;
        root.add(sp); root.add(sp.target);
      }
      continue;
    } else if (l.kind === 'up') {
      const spike = !!l.aim, m = new THREE.Mesh(new THREE.CylinderGeometry(spike ? 0.022 : 0.05, spike ? 0.022 : 0.05, spike ? 0.004 : 0.08, 12), glow);
      m.position.set(x, spike ? z + 0.052 : z, y); m.userData.lamp = true; add(m, { shadow: false });
      if (spike) { const body = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.09, 14), M('black')); body.position.set(x, z + 0.005, y); add(body, { shadow: false }); }
      if (l.aim) {                                            // spike spot: narrow beam to a point [x, y, z]
        const sp = new THREE.SpotLight(l.color || '#FFE3B8', l.power || 4, l.range || 3.5, l.beam || 0.42, 0.7, 2);
        sp.position.set(x, z + 0.06, y); sp.target.position.set(l.aim[0], lz(l.level) + l.aim[2], l.aim[1]);
        sp.userData.nightOnly = true; sp.visible = false; root.add(sp); root.add(sp.target);
        continue;
      }
    } else {                                                  // ceiling downlight
      for (const [fx, fy] of l.fixtures || [l.at]) {          // several fittings can share one light in the middle of the room
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.015, 16), glow);
        m.position.set(fx, z, fy); m.userData.lamp = true; add(m, { shadow: false });
      }
    }
    const light = new THREE.PointLight(l.color || '#FFE9D0', l.power || 12, l.range || 7, 2);
    light.position.set(x, l.kind === 'up' ? z + 0.3 : l.kind === 'strip' ? z : z - 0.12, y);
    light.userData.nightOnly = true; light.visible = false;
    root.add(light);
  }

  if (show.level('lt1')) for (const p of data.prayerMats || []) {
    const [w, d] = p.size;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), M('prayerMat'));
    m.position.set(p.c[0], lz('lt1') + 0.03, p.c[1]);
    m.rotation.y = -THREE.MathUtils.degToRad(p.rot || 0);
    add(m, { shadow: false });
  }

  // ---------- roofs ----------
  for (const r of data.roofs || []) {
    if (!show.roof(r)) continue;
    if (r.type === 'gable') {
      gable(r, M(r.mat), M('teak'), M('charcoal'), root, add, box);
      if (r.gableFront === 'grooves' && data.facade) groovedGable(r, data, M, add);
    }
    else if (r.type === 'flat') {
      const sky = r.skylight;                                   // one strip [x0,y0,x1,y1] cut out of the slab
      if (!sky && r.fall) {                                     // slopes down to the front by `fall` m; r.z = underside at the back edge
        const [x0, y0, x1, y1] = norm(r.rect), run = y1 - y0, len = Math.hypot(run, r.fall);
        const geo = new THREE.BoxGeometry(x1 - x0, r.t, len), m = new THREE.Mesh(geo, M(r.mat));
        m.position.set((x0 + x1) / 2, r.z + r.t / 2 - r.fall / 2, (y0 + y1) / 2); if (m.material.map) meterUV(geo, m.position);
        m.rotation.x = Math.atan2(r.fall, run); add(m);
      } else if (!sky) box(r.rect, r.z, r.t, M(r.mat));
      else {
        const [x0, y0, x1, y1] = norm(r.rect), [s0, t0, s1, t1] = norm(sky);
        for (const piece of [[x0, y0, s0, y1], [s1, y0, x1, y1], [s0, y0, s1, t0], [s0, t1, s1, y1]])
          if (piece[2] - piece[0] > 0.001 && piece[3] - piece[1] > 0.001) box(piece, r.z, r.t, M(r.mat));
        const c = 0.06;                                         // upstand around the opening
        for (const e of [[s0 - c, t0 - c, s1 + c, t0], [s0 - c, t1, s1 + c, t1 + c], [s0 - c, t0, s0, t1], [s1, t0, s1 + c, t1]])
          box(e, r.z + r.t, 0.12, M('charcoal'));
        box([s0, t0, s1, t1], r.z + r.t + 0.1, 0.02, M('glass'));
      }
      for (const p of r.posts || []) box([p[0] - 0.05, p[1] - 0.05, p[0] + 0.05, p[1] + 0.05], 0, r.z - (r.fall ? r.fall * (p[1] - r.rect[1]) / (r.rect[3] - r.rect[1]) : 0), M('charcoal'));
    } else if (r.type === 'glass') glassCanopy(r, M, box);
    else if (r.type === 'yard') yardCanopy(r, M, box, add);
  }

  if (data.drains) drainage(data.drains, state.pipes, show.cutLevel === 'lt1' ? CUT_HEIGHT : 9, M, box, add);

  if (data.rainwater) {
    const top = show.cutLevel ? lz(show.cutLevel) + CUT_HEIGHT : state.view === 'lt1' ? 2.8 : 99;
    rainwater(data.rainwater, state.pipes, top, (id) => { const r = data.roofs.find((q) => q.id === id); return !r || show.roof(r); }, M, box, add);
  }

  // ---------- cars, plants, context ----------
  for (const c of data.cars || []) root.add(buildCar(c, M));
  for (const p of data.plants || []) root.add(buildPlant(p, M));
  if (state.context && data.context) {                       // green strip and trees outside the lot
    for (const g of data.context.ground || []) box(g.rect, g.z, g.h, M(g.mat), { noShadow: true });
    if (state.view === 'all') for (const p of data.context.trees || []) root.add(buildPlant(p, M));   // not in the cutaways: the crown would hide the garden
  }
  if (state.context) for (const h of (data.context && data.context.houses) || []) {
    box(h.rect, 0, h.eave, M('neighbor'));
    gable({ rect: h.rect, eave: h.eave, rise: h.rise, over: { side: 0.4, end: 0.5, ...(h.over || {}) } }, M('neighborRoof'), null, M('neighbor'), root, add, box);
  }

  mergeStatic(root);

  // ---------- labels ----------
  root.userData.labels = [];
  if (state.labels) for (const f of data.floors || []) {
    if (!f.name || !show.labelLevel(f.level)) continue;
    const [x0, y0, x1, y1] = norm(f.rect);
    const s = label(f.name);
    s.position.set((x0 + x1) / 2, lz(f.level) + 0.35, (y0 + y1) / 2);
    root.add(s); root.userData.labels.push(s);
  }
  return root;
}

// ---------------------------------------------------------------------------
function visibility(state) {
  const v = state.view; // 'all' | 'lt1' | 'lt2'
  return {
    level: (lv) => lv === 'site' || lv === 'lt1' || (lv === 'lt2' && v !== 'lt1'),
    labelLevel: (lv) => (v === 'lt1' && (lv === 'lt1' || lv === 'site')) || (v === 'lt2' && lv === 'lt2'),
    slabs: v !== 'lt1',
    cutLevel: state.cut ? (v === 'lt1' ? 'lt1' : v === 'lt2' ? 'lt2' : null) : null,
    roof: (r) => {
      if (r.type === 'gable') return v === 'all' && state.roof;
      if (v === 'lt1') return false;           // cutaway: see inside musholla, carport, deck
      return true;
    },
  };
}

// Thousands of small parts → one mesh per material, so phones draw a few dozen meshes instead of thousands.
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map(), done = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.lamp || o.userData.overlay || Array.isArray(o.material)) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.clearGroups();
    geo.applyMatrix4(o.matrixWorld);
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, list: [] });
    buckets.get(key).list.push(geo);
    done.push(o);
  });
  for (const o of done) { o.parent.remove(o); o.geometry.dispose(); }
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.list, false);
    b.list.forEach((x) => x.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
    root.add(mesh);
  }
}

// smooth plaster disc of the round wall recess: lit from its rim, fading to the centre
let moonMat = null;
function moonMaterial() {
  if (moonMat) return moonMat;
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, '#5a5142'); gr.addColorStop(0.5, '#6d6250'); gr.addColorStop(0.82, '#a8977a'); gr.addColorStop(1, '#fff0d2');
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return moonMat = new THREE.MeshStandardMaterial({ color: '#EDE7DB', roughness: 0.95, emissive: new THREE.Color('#5a5146'), emissiveMap: t, emissiveIntensity: 0 });
}

// one shared glowing material for light fixtures (interior 4000K); the viewer turns its glow on at night
let lampMat = null;
function lampMaterial() {
  if (!lampMat) lampMat = new THREE.MeshStandardMaterial({ color: '#F4EFE6', emissive: new THREE.Color('#FFE9D0'), emissiveIntensity: 0, roughness: 0.4 });
  return lampMat;
}

function norm([a, b, c, d]) { return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; }

// Materials are built once per distinct "materials" block and reused on every rebuild.
let matCache = { key: null, mats: null };
function makeMaterials(defs) {
  const key = JSON.stringify(defs);
  if (matCache.key === key) return matCache.mats;
  const out = {};
  for (const [k, d] of Object.entries(defs)) {
    const op = d.opacity ?? 1;
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(d.color), roughness: d.rough ?? 0.8, metalness: d.metal ?? 0,
      transparent: op < 1, opacity: op, depthWrite: op >= 1,
    });
    if (op < 1) m.userData.castShadow = false;
    m.envMapIntensity = d.env ?? 0.4;                     // sky reflections: subtle, the sun does the main lighting
    if (d.emissive) { m.emissive = new THREE.Color(d.emissive); m.emissiveIntensity = 0; }   // glows only at night (LED strips)
    const t = d.tex && patternTexture(d.tex);
    if (t) {
      const rep = 1 / (d.scale || 1);
      m.map = t.map.clone(); m.map.repeat.set(rep, rep); m.map.needsUpdate = true;
      m.color.multiplyScalar(1 / t.mean);                 // the pattern darkens on average; keep the specified color
      if (d.bump) { m.bumpMap = t.bump.clone(); m.bumpMap.repeat.set(rep, rep); m.bumpMap.needsUpdate = true; m.bumpScale = d.bump; }
    }
    out[k] = m;
  }
  matCache = { key, mats: out };
  return out;
}

// UVs in meters from world position, so a texture's scale is the same on every box and patterns run on across boxes.
function meterUV(geo, offset) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offset.x, y = pos.getY(i) + offset.y, z = pos.getZ(i) + offset.z;
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i));
    if (ax > 0.5) uv.setXY(i, z, y); else if (ay > 0.5) uv.setXY(i, x, z); else uv.setXY(i, x, y);
  }
  uv.needsUpdate = true;
}
function opacityMat(mats, key, op) {
  const id = `${key}@${op}`;
  if (!mats[id]) {
    const m = mats[key].clone(); m.transparent = true; m.opacity = op; m.depthWrite = false; m.userData.castShadow = false; mats[id] = m;
  }
  return mats[id];
}

// Wall along an axis-aligned centerline with openings (doors, windows, bifold, gates).
function buildWall(w, z, h, t, mat, M, box) {
  const horiz = Math.abs(w.a[1] - w.b[1]) < 1e-6;
  const s0 = horiz ? Math.min(w.a[0], w.b[0]) : Math.min(w.a[1], w.b[1]);
  const len = horiz ? Math.abs(w.b[0] - w.a[0]) : Math.abs(w.b[1] - w.a[1]);
  const c = horiz ? w.a[1] : w.a[0];
  // rect for a piece along the wall from p0..p1 (meters along the wall), thickness tt, offset off
  const rect = (p0, p1, tt = t, off = 0) => horiz
    ? [s0 + p0, c - tt / 2 + off, s0 + p1, c + tt / 2 + off]
    : [c - tt / 2 + off, s0 + p0, c + tt / 2 + off, s0 + p1];
  const seg = (p0, p1, zb, zt) => { if (p1 - p0 > 0.001 && zt - zb > 0.001) box(rect(p0, p1), z + zb, zt - zb, mat); };

  const ops = [...(w.open || [])].sort((a, b) => a.at - b.at);
  let cur = 0;
  for (const o of ops) {
    const p0 = o.at, p1 = o.at + o.w;
    seg(cur, p0, 0, h);
    const sill = o.type === 'window' ? (o.sill ?? 0.9) : 0;
    const head = Math.min(o.head ?? 2.1, h);
    if (sill >= h) { seg(p0, p1, 0, h); cur = p1; continue; }
    seg(p0, p1, 0, sill);
    seg(p0, p1, head, h);
    const top = head;
    if (o.type === 'door' && o.hinge) {
      // hinged leaf drawn open 90°: hinge 'start'/'end' of the opening, swinging to side +1/−1 of the wall
      const lt = 0.04, side = o.side || 1;
      const a0 = o.hinge === 'start' ? p0 : p1 - lt, a1 = a0 + lt;
      const n0 = side * (t / 2), n1 = side * (t / 2 + o.w - 0.03);
      const r = horiz ? [s0 + a0, c + n0, s0 + a1, c + n1] : [c + n0, s0 + a0, c + n1, s0 + a1];
      box(r, z + 0.01, top - 0.02, M(o.leaf || 'oak'));
      const hn = side * (t / 2 + o.w - 0.1);
      const hr = horiz ? [s0 + a0 - 0.02, c + hn - 0.02, s0 + a1 + 0.02, c + hn + 0.02] : [c + hn - 0.02, s0 + a0 - 0.02, c + hn + 0.02, s0 + a1 + 0.02];
      if (top > 1.1) box(hr, z + 1.0, 0.03, M('black'));    // handle near the free edge
    } else if (o.type === 'window') {
      box(rect(p0, p1, 0.03), z + sill, top - sill, M('glass'));
      box(rect(p0, p1, 0.06), z + sill, 0.04, M('black'));
      if (top - sill > 0.1) box(rect(p0, p1, 0.06), z + top - 0.04, 0.04, M('black'));
      if (o.lites) {
        // split window: transom at lites.split (m above floor); lites.top / lites.bottom list the panes
        // left→right ('awning' = jungkit, 'fixed' = kaca mati); black frame on jambs, transom and mullions.
        // Without lites.split there is one row (lites.top) from sill to head. lites.grid [cols, rows]
        // adds glazing bars (kisi kaca) inside every pane.
        const blk = M('black'), one = o.lites.split == null;
        const split = one ? sill : Math.min(o.lites.split, top);       // cut view (wall cut below the transom): bottom row only
        const hasTop = one || o.lites.split < top - 0.05;
        for (const e of [p0, p1 - 0.04]) box(rect(e, e + 0.04, 0.06), z + sill, top - sill, blk);
        if (hasTop && !one) box(rect(p0, p1, 0.06), z + split - 0.02, 0.04, blk);
        const [gc, gr] = o.lites.grid || [1, 1];
        for (const [row, z0, z1] of [[hasTop ? o.lites.top || [] : [], split, top], [one ? [] : o.lites.bottom || [], sill, split]]) {
          const pw = o.w / Math.max(row.length, 1);
          for (let i = 1; i < row.length; i++) box(rect(p0 + i * pw - 0.02, p0 + i * pw + 0.02, 0.06), z + z0, z1 - z0, blk);
          row.forEach((k, i) => {                                   // awning leaf: its own sash frame, slightly proud
            if (k !== 'awning') return;
            const a0 = p0 + i * pw + 0.04, a1 = p0 + (i + 1) * pw - 0.04;
            for (const zz of [z0 + 0.02, z1 - 0.06]) box(rect(a0, a1, 0.07), z + zz, 0.04, blk);
            for (const e of [a0, a1 - 0.03]) box(rect(e, e + 0.03, 0.07), z + z0 + 0.02, z1 - z0 - 0.04, blk);
          });
          row.forEach((k, i) => {                                   // glazing bars inside the pane
            const x0 = p0 + i * pw + (k === 'awning' ? 0.07 : 0.04), x1 = p0 + (i + 1) * pw - (k === 'awning' ? 0.07 : 0.04);
            const g0 = z0 + (k === 'awning' ? 0.06 : 0.02), g1 = z1 - (k === 'awning' ? 0.06 : 0.02);
            if (g1 - g0 < 0.1) return;                              // cut view: pane mostly hidden
            for (let j = 1; j < gc; j++) { const x = x0 + (x1 - x0) * j / gc; box(rect(x - 0.011, x + 0.011, 0.05), z + g0, g1 - g0, blk); }
            for (let j = 1; j < gr; j++) { const zz = g0 + (g1 - g0) * j / gr; box(rect(x0, x1, 0.05), z + zz - 0.011, 0.022, blk); }
          });
        }
      }
      if ((o.note || '').includes('kisi')) {
        const out = c < 0.5 || c > 6.5 ? (c < 0.5 ? -1 : 1) : -1;
        for (let zz = sill + 0.06; zz < top - 0.04; zz += 0.12) box(rect(p0 - 0.05, p1 + 0.05, 0.03, out * (t / 2 + 0.06)), z + zz, 0.05, M('teak'));
      }
    } else if (o.type === 'slide' && o.leafW) {
      // one framed glass leaf hanging on a rail on wall face `side`, wider than the opening; it parks toward
      // `park` ('start'/'end') and is drawn with `gap` m of the opening free
      const { a0, a1, r0, r1, off } = hungLeaf(o, t), zt = top + (top < h ? 0.02 : 0);
      const frame = M('black'), y0 = z + 0.012, H = zt - 0.012;
      box(rect(a0, a1, 0.012, off), y0, H, M('glass'));
      for (const e of [a0, a1 - 0.035]) box(rect(e, e + 0.035, 0.036, off), y0, H, frame);
      box(rect(a0, a1, 0.036, off), y0, 0.05, frame);
      if (top < h) {                                               // not in the cutaway: top stile and rail cover
        box(rect(a0, a1, 0.036, off), z + zt - 0.035, 0.035, frame);
        box(rect(r0, r1, 0.06, off), z + zt, 0.06, frame);
      }
      const e = o.park === 'end' ? a0 + 0.035 : a1 - 0.047;        // slim flush pull beside the leading stile
      if (top > 1.25) box(rect(e, e + 0.012, 0.03, off), z + 0.9, 0.3, frame);
    } else if (o.type === 'slide') {
      const mm = o.panel === 'glass' ? M('glass') : M(o.panel || 'oak');
      if (o.panel === 'glass') {
        box(rect(p0, p1, 0.03), z, top, mm);
        box(rect(p0, p1, 0.06), z + top - 0.05, 0.05, M('black'));
        box(rect(p0 + o.w / 2 - 0.02, p0 + o.w / 2 + 0.02, 0.06), z, top, M('black'));
      } else box(rect(p0, p0 + o.w * 0.5, 0.04, t / 2 - 0.03), z, top, mm);   // half-open panel
    } else if (o.type === 'gate') {
      for (let p = p0 + 0.04; p < p1 - 0.02; p += 0.13) box(rect(p, p + 0.07, 0.05), z, top, M('teak'));
      box(rect(p0, p1, 0.06), z + top - 0.05, 0.05, M('black'));
    } else if (o.type === 'sliding') {
      // aluminium sliding: 'fixed' panes on the outer track, 'slide' panes on the inner track,
      // drawn open, i.e. parked behind the neighbouring fixed pane.
      const kinds = o.leaves || ['fixed', 'slide'], n = kinds.length, pw = o.w / n, out = o.out || 1;
      const frame = M('black'), glass = M('glass'), outer = out * 0.03, inner = -out * 0.03;
      box(rect(p0, p1, 0.1), z + top - 0.05, 0.05, frame);
      box(rect(p0, p1, 0.1), z, 0.03, frame);
      const pane = (r0, r1, off) => {
        box(rect(r0, r1, 0.02, off), z + 0.03, top - 0.08, glass);
        for (const e of [r0, r1 - 0.04]) box(rect(e, e + 0.04, 0.04, off), z + 0.03, top - 0.08, frame);
        box(rect(r0, r1, 0.04, off), z + 0.03, 0.05, frame);
        box(rect(r0, r1, 0.04, off), z + top - 0.1, 0.05, frame);
      };
      kinds.forEach((k, i) => {
        const q0 = p0 + i * pw;
        if (k === 'fixed') { pane(q0, q0 + pw, outer); return; }
        const j = kinds[i - 1] === 'fixed' ? i - 1 : i + 1;
        const lap = (i > j ? 1 : -1) * 0.04;                    // overlaps the fixed pane's edge (interlock)
        pane(p0 + j * pw + lap, p0 + (j + 1) * pw + lap, inner);
      });
    } else if (o.type === 'swing') {
      // aluminium glass doors: 'fixed' panes stay in the wall plane; 'swing' leaves are drawn
      // opened 180° outward, lying flat in front of the neighbouring fixed pane (hooked open).
      const kinds = o.leaves || ['swing', 'swing'], n = kinds.length, pw = o.w / n, out = o.out || 1;
      const frame = M('black'), glass = M('glass');
      box(rect(p0, p1, 0.07), z + top - 0.05, 0.05, frame);
      box(rect(p0, p1, 0.07), z, 0.03, frame);
      for (let i = 0; i <= n; i++) { const q = Math.min(p0 + i * pw, p1 - 0.04); box(rect(q, q + 0.04, 0.07), z, top, frame); }
      kinds.forEach((k, i) => {
        const q0 = p0 + i * pw, q1 = q0 + pw;
        if (k === 'fixed') { box(rect(q0, q1, 0.03), z, top, glass); return; }
        const j = kinds[i - 1] === 'fixed' ? i - 1 : i + 1;      // hinge on the side of the fixed pane
        const r0 = p0 + j * pw, r1 = r0 + pw, off = out * (t / 2 + 0.05);
        box(rect(r0, r1, 0.03, off), z + 0.03, top - 0.06, glass);
        box(rect(r0, r1, 0.05, off), z + top - 0.07, 0.04, frame);
        box(rect(r0, r1, 0.05, off), z + 0.03, 0.04, frame);
        for (const e of [r0, r1 - 0.04]) box(rect(e, e + 0.04, 0.05, off), z + 0.03, top - 0.06, frame);
      });
    } else if (o.type === 'bifold') {
      // folded stack at one jamb ('end' by default, or o.stack = 'start'), swung to side `out`;
      // glass panels with black frames, or solid panels when o.leaf names a material
      const n = o.panels || 4, pw = o.w / n, out = o.out || 1, atStart = o.stack === 'start';
      const pm = o.leaf ? M(o.leaf) : M('glass');
      box(rect(p0, p1, 0.08), z + top - 0.06, 0.06, M('black'));          // top track
      for (let i = 0; i < n; i++) {
        const pp = atStart ? p0 + 0.085 + i * 0.075 : p1 - 0.05 - i * 0.075;
        const r = horiz
          ? [s0 + pp - 0.035, c, s0 + pp, c + out * pw]
          : [c, s0 + pp - 0.035, c + out * pw, s0 + pp];
        box(r, z + 0.02, top - 0.08, pm);
        if (!o.leaf) { box(r, z + top - 0.1, 0.04, M('black')); box(r, z + 0.02, 0.04, M('black')); }
      }
    }
    cur = p1;
  }
  seg(cur, len, 0, h);
}

// Breeze-block (roster) screen: solid plinth, a grid of open blocks above, a top beam.
function rosterWall(w, z, h, M, box) {
  const horiz = Math.abs(w.a[1] - w.b[1]) < 1e-6;
  const s0 = horiz ? Math.min(w.a[0], w.b[0]) : Math.min(w.a[1], w.b[1]);
  const len = horiz ? Math.abs(w.b[0] - w.a[0]) : Math.abs(w.b[1] - w.a[1]);
  const c = horiz ? w.a[1] : w.a[0], t = THICK.roster;
  const rect = (p0, p1) => horiz ? [s0 + p0, c - t / 2, s0 + p1, c + t / 2] : [c - t / 2, s0 + p0, c + t / 2, s0 + p1];
  const plinth = w.plinth ?? 0.6, beam = 0.15, cell = w.cell ?? 0.2, bar = 0.07;
  const mat = M(w.mat || 'plasterExt'), base = M(w.baseMat || 'plasterExt');
  box(rect(0, len), z + h - beam, beam, mat);
  const top = h - beam;
  // openings (doors/gates) in the screen: full-height gap up to `head`, a lintel and solid jambs around it
  const ops = [...(w.open || [])].sort((a, b) => a.at - b.at);
  const spans = []; let cur = 0;
  for (const o of ops) { if (o.at > cur) spans.push([cur, o.at]); cur = o.at + o.w; }
  if (cur < len) spans.push([cur, len]);
  for (const [a, b] of spans) {
    if (b - a < 0.01) continue;
    box(rect(a, b), z, plinth, base);
    for (let p = a; p <= b - bar + 1e-6; p += cell) box(rect(p, Math.min(p + bar, b)), z + plinth, top - plinth, mat);
    box(rect(b - bar, b), z + plinth, top - plinth, mat);
    for (let zz = plinth + cell; zz < top - bar / 2; zz += cell) box(rect(a, b), z + zz - bar / 2, bar, mat);
  }
  for (const o of ops) {
    const p0 = o.at, p1 = o.at + o.w, head = Math.min(o.head ?? 2.1, top);
    box(rect(p0 - 0.06, p0), z, top, base); box(rect(p1, p1 + 0.06), z, top, base);   // jambs
    box(rect(p0, p1), z + head, 0.12, base);                                              // lintel
    if (top - head - 0.12 > 0.05) for (let p = p0; p <= p1 - bar + 1e-6; p += cell) box(rect(p, Math.min(p + bar, p1)), z + head + 0.12, top - head - 0.12, mat);
    if (o.type === 'gate' && o.leaf === 'roster') {                                       // roster-pattern leaf: steel frame + grid, same colour as the screen
      const leaf = horiz ? (pa, pb) => [s0 + pa, c - 0.03, s0 + pb, c + 0.03] : (pa, pb) => [c - 0.03, s0 + pa, c + 0.03, s0 + pb];
      const fr = 0.05, lb = 0.05, lc = 0.18;
      box(leaf(p0 + 0.01, p0 + 0.01 + fr), z + 0.02, head - 0.04, mat); box(leaf(p1 - 0.01 - fr, p1 - 0.01), z + 0.02, head - 0.04, mat);
      box(leaf(p0 + 0.01, p1 - 0.01), z + 0.02, fr, mat); box(leaf(p0 + 0.01, p1 - 0.01), z + head - 0.02 - fr, fr, mat);
      box(leaf(p0 + 0.01, p1 - 0.01), z + 0.55, fr, mat);                                 // kick rail level with the plinth line
      const n = Math.max(1, Math.round((p1 - p0 - 2 * fr) / lc)), step = (p1 - p0 - 0.02 - 2 * fr) / n;
      for (let i = 1; i < n; i++) { const p = p0 + 0.01 + fr + i * step; box(leaf(p - lb / 2, p + lb / 2), z + 0.55 + fr, head - 0.6 - 2 * fr, mat); }
      for (let zz = 0.55 + fr + lc; zz < head - 0.1; zz += lc) box(leaf(p0 + 0.01, p1 - 0.01), z + zz, lb, mat);
      box(leaf(p0 + 0.06, p1 - 0.06), z + 0.08, 0.45, base);                               // solid lower panel
      const hx = o.hinge === 'right' ? p0 + 0.09 : p1 - 0.09;
      box(horiz ? [s0 + hx - 0.015, c - 0.06, s0 + hx + 0.015, c + 0.06] : [c - 0.06, s0 + hx - 0.015, c + 0.06, s0 + hx + 0.015], z + 0.98, 0.14, M('black'));
    } else if (o.type === 'gate') {                                                       // closed slatted leaf, black frame
      const slat = horiz ? (pa, pb) => [s0 + pa, c - 0.025, s0 + pb, c + 0.025] : (pa, pb) => [c - 0.025, s0 + pa, c + 0.025, s0 + pb];
      for (let p = p0 + 0.03; p < p1 - 0.05; p += 0.11) box(slat(p, Math.min(p + 0.07, p1 - 0.03)), z + 0.05, head - 0.08, M(o.leaf || 'teak'));
      for (const zz of [0.03, head - 0.06]) box(rect(p0, p1), z + zz, 0.03, M('black'));
      box(rect(p0, p0 + 0.03), z, head, M('black')); box(rect(p1 - 0.03, p1), z, head, M('black'));
    }
  }
}

// Field of nako blocks from p0..p1 along a wall, z0..z1 high: straight grid (stack bond), two slots per block
// with one vertical fin between them, turned FIN from the wall line. All fins lean the same way.
function nakoField(ax, p0, p1, z0, z1, cols, rows, mat, box, add) {
  const t = THICK.nako, f = 0.014, dp = (p1 - p0) / cols, dz = (z1 - z0) / rows;
  const rect = (a, b) => ax.horiz ? [ax.s0 + a, ax.c - t / 2, ax.s0 + b, ax.c + t / 2] : [ax.c - t / 2, ax.s0 + a, ax.c + t / 2, ax.s0 + b];
  for (let i = 0; i <= cols; i++) box(rect(Math.max(p0 + i * dp - f, p0), Math.min(p0 + i * dp + f, p1)), z0, z1 - z0, mat);
  for (let j = 0; j <= rows; j++) { const a = Math.max(z0 + j * dz - f, z0), b = Math.min(z0 + j * dz + f, z1); box(rect(p0, p1), a, b - a, mat); }
  for (let i = 0; i < cols; i++) fin(ax, p0 + (i + 0.5) * dp, z0, z1 - z0, 0.13, 0.024, mat, add);
}
// one vertical blade, `w` wide and `d` thick, turned FIN from the wall line
function fin(ax, p, z, h, w, d, mat, add) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (mat.map) meterUV(geo, new THREE.Vector3(p, z, 0));
  const m = new THREE.Mesh(geo, mat);
  m.position.set(ax.horiz ? ax.s0 + p : ax.c, z + h / 2, ax.horiz ? ax.c : ax.s0 + p);
  m.rotation.y = FIN;
  add(m);
}
// Nako screen: solid plinth, one unbroken block field up to `h`, slim plastered posts at both ends, and a gate whose
// steel leaf repeats the turned fins. The grid is fixed by `grid: [start, cols]` (m along the wall, block columns).
function nakoWall(w, z, h, M, box, add) {
  const horiz = Math.abs(w.a[1] - w.b[1]) < 1e-6;
  const s0 = horiz ? Math.min(w.a[0], w.b[0]) : Math.min(w.a[1], w.b[1]);
  const len = horiz ? Math.abs(w.b[0] - w.a[0]) : Math.abs(w.b[1] - w.a[1]);
  const c = horiz ? w.a[1] : w.a[0], ax = { horiz, s0, c }, t = THICK.roster;
  const rect = (a, b, tt = t) => horiz ? [s0 + a, c - tt / 2, s0 + b, c + tt / 2] : [c - tt / 2, s0 + a, c + tt / 2, s0 + b];
  const [g0, cols] = w.grid, g1 = g0 + cols * NAKO, base = M(w.baseMat || 'plasterExt'), mat = M(w.mat || 'nako');
  const plinth = w.plinth, rows = Math.round((h - plinth) / NAKO), o = (w.open || [])[0];
  box(rect(0, g0), z, h, base); box(rect(g1, len), z, h, base);                          // end posts
  if (w.beam) box(rect(0, len, 0.16), z + h, w.beam, M('black'));                         // steel beam carrying the garden roof
  if (!o) { if (plinth) box(rect(g0, g1), z, plinth, base); nakoField(ax, g0, g1, z + plinth, z + h, cols, rows, mat, box, add); return; }
  const p0 = o.at, p1 = o.at + o.w, head = o.head, lintel = plinth + Math.ceil((head - plinth) / NAKO - 1e-6) * NAKO;
  const k = Math.floor((p0 - 0.05 - g0) / NAKO + 1e-6), kr = Math.round((lintel - plinth) / NAKO);   // block columns beside the gate, rows up to the lintel top
  if (plinth) box(rect(g0, g0 + k * NAKO), z, plinth, base);
  nakoField(ax, g0, g0 + k * NAKO, z + plinth, z + lintel, k, kr, mat, box, add);
  box(rect(g0 + k * NAKO, p0), z, lintel, base);                                          // gate post
  if (g1 - p1 > 0.005) box(rect(p1, g1), z, lintel, base);
  box(rect(p0, p1), z + head, lintel - head, base);                                       // lintel
  nakoField(ax, g0, g1, z + lintel, z + h, cols, rows - kr, mat, box, add);
  // gate leaf: steel frame, turned slats; a solid lower panel only when the screen has a solid plinth
  const fr = 0.05, kick = plinth ? plinth - 0.05 : 0.02, a = p0 + 0.01, b = p1 - 0.01;
  box(rect(a, a + fr, 0.05), z + 0.02, head - 0.04, mat); box(rect(b - fr, b, 0.05), z + 0.02, head - 0.04, mat);
  for (const zz of plinth ? [0.02, kick, head - 0.02 - fr] : [0.02, 1.0, head - 0.02 - fr]) box(rect(a, b, 0.05), z + zz, fr, mat);
  if (plinth) box(rect(a + fr, b - fr, 0.03), z + 0.07, kick - 0.07, mat);
  const n = Math.round((b - a - 2 * fr) / 0.1), st = (b - a - 2 * fr) / n;
  for (let i = 0; i < n; i++) fin(ax, a + fr + (i + 0.5) * st, z + kick + fr, head - 0.02 - 2 * fr - kick, 0.095, 0.016, mat, add);
  box(rect(a + 0.015, a + 0.035, 0.13), z + 0.98, 0.16, M('black'));
}

function tableLegs(rect, z, h, mat, box) {
  const [x0, y0, x1, y1] = norm(rect), s = 0.05;
  for (const [x, y] of [[x0, y0], [x1 - s, y0], [x0, y1 - s], [x1 - s, y1 - s]]) box([x, y, x + s, y + s], z, h, mat);
}
function slatWall(rect, z, h, mat, box) {
  const [x0, y0, x1, y1] = norm(rect);
  const alongY = (y1 - y0) > (x1 - x0);
  const len = alongY ? y1 - y0 : x1 - x0;
  for (let p = 0; p < len - 0.03; p += 0.1) {
    box(alongY ? [x0, y0 + p, x1, y0 + p + 0.06] : [x0 + p, y0, x0 + p + 0.06, y1], z, h, mat);
  }
}
function chairBack(b, z, mat, box) {
  const [x0, y0, x1, y1] = norm(b.rect);
  // back sits opposite the direction the chair faces
  const r = { '+y': [x0, y0, x1, y0 + 0.05], '-y': [x0, y1 - 0.05, x1, y1],
              '+x': [x0, y0, x0 + 0.05, y1], '-x': [x1 - 0.05, y0, x1, y1] }[b.chair];
  box(r, z + b.h, 0.4, mat);
}
function deckLines(rect, ztop, mat, box) {
  const [x0, y0, x1, y1] = norm(rect);
  for (let y = y0 + 0.14; y < y1 - 0.05; y += 0.14) box([x0, y - 0.006, x1, y + 0.006], ztop, 0.004, mat, { noShadow: true });
}

function gable(r, roofMat, slatMat, backMat, root, add, box) {
  const [x0, y0, x1, y1] = norm(r.rect);
  const W = (x1 - x0) / 2, xm = (x0 + x1) / 2;
  const sideAll = r.over?.side ?? 0.5, end = r.over?.end ?? 0.6;
  const back = r.over?.back ?? end, front = r.over?.front ?? end;   // over.front / over.back override over.end
  const tan = r.rise / W, ang = Math.atan(tan);
  const ridge = r.eave + r.rise;
  const depth = (y1 - y0) + back + front;
  const tl = r.tile, baseMat = tl ? backMat : roofMat;      // tiled roof: thinner deck with the tiles laid on top
  const thick = tl ? 0.09 : 0.12;
  if (tl) roofTiles({ xm, ridge, tan, ang, W, sideAll, over: r.over, y0: y0 - back, y1: y1 + front, thick }, tl, roofMat, add);
  for (const sgn of [-1, 1]) {
    // per-side eave overhang: over.west / over.east override over.side (e.g. no overhang on a boundary wall)
    const side = (sgn < 0 ? r.over?.west : r.over?.east) ?? sideAll;
    const lenSlope = (W + side) / Math.cos(ang);
    const geo = new THREE.BoxGeometry(lenSlope, thick, depth);
    if (baseMat.map) meterUV(geo, new THREE.Vector3());
    const m = new THREE.Mesh(geo, baseMat);
    const cx = xm + sgn * (W + side) / 2;
    const cy = ridge - (W + side) / 2 * tan + thick / 2 / Math.cos(ang);
    m.position.set(cx, cy, (y0 - back + y1 + front) / 2);
    m.rotation.z = -sgn * ang;
    add(m);
  }
  // gable end triangles
  const tri = new THREE.Shape();
  const xe = x1 + ((r.over?.east ?? 0) < 0 ? r.over.east - 0.03 : 0);               // roof stops short of a boundary wall: the gable stops there too, the gutter runs past
  tri.moveTo(x0, r.eave); tri.lineTo(xe, r.eave); if (xe < x1) tri.lineTo(xe, ridge - (xe - xm) * tan); tri.lineTo(xm, ridge); tri.closePath();
  for (const [yy, isFront] of [[y0, false], [y1, true]]) {
    if (isFront && r.gableFront === 'grooves') continue;       // plastered gable wall: groovedGable()
    const g = new THREE.ShapeGeometry(tri);
    const mesh = new THREE.Mesh(g, backMat);
    mesh.material = backMat.clone(); mesh.material.side = THREE.DoubleSide;
    mesh.position.z = yy + (isFront ? -0.02 : 0);
    add(mesh);
    if (isFront && r.gableFront === 'slats' && slatMat) {
      for (let x = x0 + 0.12; x < x1 - 0.1; x += 0.16) {
        const hh = r.rise * (1 - Math.abs(x + 0.03 - xm) / W) - 0.08;
        if (hh > 0.05) box([x, yy + 0.0, x + 0.07, yy + 0.07], r.eave, hh, slatMat);
      }
    }
  }
}

// Flat interlocking ceramic tiles, laid one by one: `w` × `l` is the visible face (cover width × batten spacing),
// every other course shifted half a tile. Each tile tips up a little so its lower edge rests on the course below.
function roofTiles(g, tl, mat, add) {
  const { w, l } = tl, lap = tl.lap ?? 0.068, t = tl.t ?? 0.014, gap = 0.004, geos = [];
  const depth = g.y1 - g.y0, tip = Math.asin(t / l), cos = Math.cos(g.ang), sin = Math.sin(g.ang);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const put = (geo, sgn, along, up, y, twist) => {           // along = distance down the slope from the ridge, up = height above the deck
    const u = (Math.floor(rnd() * 8) + 0.5) / 8, v = (Math.floor(rnd() * 8) + 0.5) / 8, uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v);                                  // one tone per tile (texture 'glaze')
    geo.rotateZ(-sgn * (g.ang - twist));
    const h = g.thick + up;                                                                // measured square to the slope
    geo.translate(g.xm + sgn * (along * cos + h * sin), g.ridge - along * sin + h * cos, y);
    geos.push(geo);
  };
  for (const sgn of [-1, 1]) {
    const side = (sgn < 0 ? g.over?.west : g.over?.east) ?? g.sideAll, slope = (g.W + side) / cos + 0.03;
    const n = Math.ceil(slope / l);
    for (let i = 0; i < n; i++) {
      const low = slope - i * l, high = Math.max(low - l - lap, 0.02), len = low - high;   // courses start at the eave
      for (let y = i % 2 ? -w / 2 : 0; y < depth - 0.01; y += w) {
        const a = Math.max(y, 0), b = Math.min(y + w, depth);
        if (b - a < 0.03) continue;
        put(new THREE.BoxGeometry(len, t, b - a - gap), sgn, (low + high) / 2, t / 2 + 0.004 + (len / 2) * Math.sin(tip), g.y0 + (a + b) / 2, tip);
      }
    }
    // ridge caps (one leg per slope) and verge tiles along both gable ends
    for (let y = 0; y < depth - 0.01; y += tl.ridge ?? 0.3) {
      const b = Math.min(y + (tl.ridge ?? 0.3), depth);
      put(new THREE.BoxGeometry(0.15, 0.016, b - y - gap), sgn, 0.045, 0.05, g.y0 + (y + b) / 2, 0);
    }
    for (const e of [g.y0 - 0.008, g.y1 + 0.008]) put(new THREE.BoxGeometry(slope, 0.13, 0.016), sgn, slope / 2, -0.03, e, 0);
  }
  const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
  geos.forEach((x) => x.dispose());
  add(m);
}

// front gable as a plastered wall in the same plane as the wall below, with the horizontal grooves running on
function groovedGable(r, data, M, add) {
  const g = data.facade.grooves, L = roofLine(r), mat = M(g.mat), half = (z) => (L.ridge - z) / L.tan;
  const prism = (z0, z1, y, d, m, shadow) => {
    const s = new THREE.Shape(), a = half(z0), b = Math.max(half(z1), 0);
    const cut = L.xm + L.W + ((r.over?.east ?? 0) < 0 ? r.over.east - 0.03 : 0), hi = L.ridge - (cut - L.xm) * L.tan;   // see gable(): stop at the gutter
    s.moveTo(L.xm - a, z0); s.lineTo(Math.min(L.xm + a, cut), z0); if (L.xm + a > cut && hi < z1) s.lineTo(cut, hi); s.lineTo(Math.min(L.xm + b, cut), z1); if (b > 0.001) s.lineTo(L.xm - b, z1); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), mesh = new THREE.Mesh(geo, m);
    mesh.position.z = y; if (m.map) meterUV(geo, mesh.position);
    add(mesh, { shadow });
  };
  prism(r.eave, L.ridge, g.face - 0.15, 0.15, mat, true);
  let z = r.eave + (data.facade.band || g.plain ? 0 : g.w / 2);
  for (const l of [...gableLines(data), null]) {
    const top = l ? l.z - g.w / 2 : L.ridge - 0.002;
    prism(z, top, g.face, g.d, mat, false);
    if (l) { prism(l.z - g.w / 2, l.z + g.w / 2, g.face, 0.002, M(g.grooveMat), false); z = l.z + g.w / 2; }
  }
}

function glassCanopy(r, M, box) {
  const [x0, y0, x1, y1] = norm(r.rect);
  box(r.rect, r.z, 0.025, M(r.mat || 'glass'));
  const f = 0.05, blk = M('black');
  box([x0, y0, x1, y0 + f], r.z - 0.04, 0.06, blk);
  box([x0, y1 - f, x1, y1], r.z - 0.04, 0.06, blk);
  box([x0, y0, x0 + f, y1], r.z - 0.04, 0.06, blk);
  box([x1 - f, y0, x1, y1], r.z - 0.04, 0.06, blk);
  for (let y = y0 + (r.frame || 1); y < y1 - 0.2; y += (r.frame || 1)) box([x0, y - 0.025, x1, y + 0.025], r.z - 0.04, 0.05, blk);
  for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.22) box([x, y0 + 0.05, x + 0.04, y1 - 0.05], r.z - 0.09, 0.04, M('teak'));
}

// Service-area canopy: lean-to sloping down to the rear wall. The frame runs the full length; the first `sheets`
// polycarbonate sheets are roofed, the rest is an open bay under a security grille with a hinged part (`hatch`).
function yardCanopy(r, M, box, add) {
  const [X0, y0, X1, y1] = norm(r.rect), blk = M('black'), wall = M('plasterExt'), end = X0 + r.sheets * r.sheet;
  const run = y1 - y0, rise = r.zHouse - r.zRear, ang = Math.atan2(rise, run), zAt = (y) => r.zRear + rise * (y - y0) / run;
  const slab = (xa, xb, ya, yb, off, t, mat, opts) => {                     // piece lying in the roof plane
    const m = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, t, (yb - ya) / Math.cos(ang)), mat);
    m.position.set((xa + xb) / 2, (zAt(ya) + zAt(yb)) / 2 + off, (ya + yb) / 2); m.rotation.x = -ang; add(m, opts);
  };
  for (let i = 0; i < r.sheets; i++) slab(X0 + i * r.sheet + 0.004, X0 + (i + 1) * r.sheet - 0.004, y0, y1, 0.035, 0.012, M(r.mat || 'frost'), { shadow: false });
  for (let i = 0; i <= r.sheets; i++) slab(X0 + i * r.sheet - (i ? 0.02 : 0), X0 + i * r.sheet + (i ? 0.02 : 0.04), y0, y1, 0, 0.06, blk);
  for (const y of [y0 + 0.04, (y0 + y1) / 2, y1 - 0.02]) slab(X0, X1, y - 0.02, y + 0.02, -0.005, 0.05, blk);
  const n = Math.round((X1 - end) / r.gap), g = (X1 - end) / n;
  for (let i = 1; i < n; i++) slab(end + i * g - 0.006, end + i * g + 0.006, y0 + 0.05, y1 - 0.03, 0.02, 0.012, wall);
  if (r.hatch) {                                                            // hinged frame inside the grille
    const [h0, h1] = r.hatch;
    for (const x of [h0 + 0.015, h1 - 0.015]) slab(x - 0.015, x + 0.015, y0 + 0.07, y1 - 0.05, 0.03, 0.03, wall);
    for (const y of [y0 + 0.085, y1 - 0.065]) slab(h0, h1, y - 0.015, y + 0.015, 0.03, 0.03, wall);
  }
  box([X0, y0 - 0.06, end, y0 + 0.04], r.zRear - 0.03, 0.09, M('charcoal'));   // gutter over the own wall
}

// Waste-water and rainwater runs of the service area. Lids, drains and the parts above the floor are always drawn;
// with the "Pipa buangan" switch on, every run shows through the floor (blue = rain, orange = grey water).
const DRAIN_COLOR = { bekas: '#D9772B', hujan: '#2F7FC1' };
function drainage(dr, xray, top, M, box, add) {
  for (const n of dr.nodes) {
    const h = n.size / 2, [x, y] = n.at, lid = [x - h, y - h, x + h, y + h];
    box(lid, 0.004, 0.006, M(n.type === 'fd' ? 'steel' : 'steelDark'), { noShadow: true });
    if (n.type !== 'fd') box([x - h + 0.012, y - h + 0.012, x + h - 0.012, y + h - 0.012], 0.006, 0.007, M('tile'), { noShadow: true });
  }
  for (const l of dr.lines) {
    const rad = l.d * 0.0127, pts = l.pts.map(([x, y, z]) => new THREE.Vector3(x, Math.min(z + rad, top), y));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], above = Math.max(a.y, b.y) > 0.1;
      if (!above && !xray) continue;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, a.distanceTo(b), 14), xray ? drainMat(l.kind) : M(l.pts[0][2] > 1.5 ? 'charcoal' : 'white'));
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      if (xray) { m.renderOrder = 20; m.userData.overlay = true; }
      add(m, { shadow: !xray });
    }
  }
}
// Roof gutters, downpipes and the soakaway. With "Pipa buangan" on they turn blue and the buried runs show through the floor.
function rainwater(rw, xray, top, roofShown, M, box, add) {
  const t = 0.012, blue = drainMat('hujanAtas');
  for (const g of rw.gutters) {                                                    // open trough: bottom + four sides
    if (!roofShown(g.roof)) continue;
    const [x0, y0, x1, y1] = g.rect, m = xray ? blue : M('black');
    box(g.rect, g.z, t, m);
    for (const e of [[x0, y0, x0 + t, y1], [x1 - t, y0, x1, y1], [x0, y0, x1, y0 + t], [x0, y1 - t, x1, y1]]) box(e, g.z, g.h, m);
    if (g.back) box([x0 - 0.02, y0, x0, y1], g.z, g.back, M('charcoal'));               // fascia between the trough and the tiles
  }
  const run = (l, mat, buried) => {
    const rad = l.d * 0.0127, pts = l.pts.map(([x, y, z]) => new THREE.Vector3(x, buried ? z + rad : z, y));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1].clone(), b = pts[i].clone();
      if (Math.min(a.y, b.y) >= top) continue;
      if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 1e-6) { a.y = Math.min(a.y, top); b.y = Math.min(b.y, top); } else if (Math.max(a.y, b.y) > top) continue;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, a.distanceTo(b), 18), mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      const elbow = i < pts.length - 1 ? new THREE.Mesh(new THREE.SphereGeometry(rad, 16, 10), mat) : null;
      if (elbow) elbow.position.copy(pts[i]);
      for (const q of [m, elbow]) if (q) { if (buried) { q.renderOrder = 20; q.userData.overlay = true; } add(q, { shadow: !buried }); }
    }
  };
  for (const l of rw.pipes) run(l, xray ? blue : M(l.mat || 'white'), false);
  const w = rw.well, disc = (r, z, h, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 40), m); c.position.set(w.at[0], z, w.at[1]); return c; };
  add(disc(w.lid / 2, 0.022, 0.006, M('steelDark')), { shadow: false });           // manhole cover on the terrace
  add(disc(w.lid / 2 - 0.02, 0.024, 0.006, M('concrete')), { shadow: false });
  if (!xray) return;
  for (const l of rw.ground) run(l, drainMat('hujan'), true);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(w.d / 2, 0.035, 10, 48), drainMat('hujan'));
  ring.rotation.x = Math.PI / 2; ring.position.set(w.at[0], 0.03, w.at[1]); ring.renderOrder = 20; ring.userData.overlay = true; add(ring, { shadow: false });
}
const drainMats = {};
function drainMat(kind) {
  if (kind === 'hujanAtas') return drainMats[kind] ||= new THREE.MeshStandardMaterial({ color: DRAIN_COLOR.hujan, roughness: 0.5, emissive: '#0d4f96', emissiveIntensity: 0.3 });
  return drainMats[kind] ||= new THREE.MeshBasicMaterial({ color: DRAIN_COLOR[kind], transparent: true, opacity: 0.92, depthTest: false });
}

function label(text) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = '600 44px "Albert Sans", system-ui, sans-serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 40;
  c.width = w; c.height = 72;
  ctx.font = font;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  roundRect(ctx, 2, 2, w - 4, 68, 30); ctx.fill();
  ctx.fillStyle = '#232220'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, 38);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.renderOrder = 10;
  const k = 0.006; s.scale.set(w * k, 72 * k, 1);
  return s;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// cove band widths per side from a number or a {"-x", "+x", "-y", "+y"} object (missing sides use .all or 0.5)
export function coveBands(b) {
  if (typeof b === 'number') return { '-x': b, '+x': b, '-y': b, '+y': b };
  const d = b.all ?? 0.5;
  return { '-x': b['-x'] ?? d, '+x': b['+x'] ?? d, '-y': b['-y'] ?? d, '+y': b['+y'] ?? d };
}
