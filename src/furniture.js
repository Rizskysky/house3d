// Parametric furniture, fixtures, cars and plants. Every item is sized from its plan rect in house.json,
// so moving or resizing a piece of furniture is still a change of numbers in one place.
//
// Local frame of an item: x across its width (−W/2…W/2), z through its depth with the FRONT at +D/2,
// y up from its base. `face` in the data says which way the front points in the plan: +y, -y, +x, -x.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const FACE_ROT = { '+y': 0, '-y': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

export function buildItem(item, baseZ, M, meterUV) {
  const [x0, y0, x1, y1] = norm(item.rect);
  const face = item.face || '+y';
  const side = face === '+x' || face === '-x';
  const W = side ? y1 - y0 : x1 - x0, D = side ? x1 - x0 : y1 - y0;
  const fn = BUILDERS[item.type];
  if (!fn) { console.warn('jenis furnitur tidak dikenal:', item.type); return null; }
  const g = new THREE.Group();
  fn(kit(g, M, meterUV), W, D, item.h ?? 0.75, item);
  g.position.set((x0 + x1) / 2, baseZ + (item.z || 0), (y0 + y1) / 2);
  g.rotation.y = FACE_ROT[face] ?? 0;
  return g;
}

// ---------------------------------------------------------------------------
// building blocks, all in the item's local frame
function kit(g, M, meterUV) {
  const add = (geo, mat, x, y, z) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (mat.map && meterUV) meterUV(geo, mesh.position);
    mesh.castShadow = !mat.transparent; mesh.receiveShadow = true;
    g.add(mesh); return mesh;
  };
  const mat = (m) => (typeof m === 'string' ? M(m) : m);
  return {
    M: mat,
    // box from extents [xa,xb] [ya,yb] [za,zb]; r > 0 rounds the edges
    box(m, [xa, xb], [ya, yb], [za, zb], r = 0) {
      const w = Math.max(Math.abs(xb - xa), 0.002), h = Math.max(Math.abs(yb - ya), 0.002), d = Math.max(Math.abs(zb - za), 0.002);
      const rr = Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005);
      const geo = rr > 0.001 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d);
      return add(geo, mat(m), (xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2);
    },
    // vertical cylinder at (x, z) from ya to yb; rb = bottom radius
    cyl(m, x, z, ya, yb, r, rb = r, seg = 20) {
      return add(new THREE.CylinderGeometry(r, rb, Math.max(yb - ya, 0.002), seg), mat(m), x, (ya + yb) / 2, z);
    },
    // horizontal rod along x
    rodX(m, xa, xb, y, z, r) {
      const mesh = add(new THREE.CylinderGeometry(r, r, Math.abs(xb - xa), 10), mat(m), (xa + xb) / 2, y, z);
      mesh.rotation.z = Math.PI / 2; return mesh;
    },
    rodZ(m, x, y, za, zb, r, seg = 10) {
      const mesh = add(new THREE.CylinderGeometry(r, r, Math.abs(zb - za), seg), mat(m), x, y, (za + zb) / 2);
      mesh.rotation.x = Math.PI / 2; return mesh;
    },
    ball(m, x, y, z, r, sx = 1, sy = 1, sz = 1, detail = 1) {
      const mesh = add(new THREE.IcosahedronGeometry(r, detail), mat(m), x, y, z);
      mesh.scale.set(sx, sy, sz); return mesh;
    },
    torus(m, x, y, z, r, tube, rotX = Math.PI / 2) {
      const mesh = add(new THREE.TorusGeometry(r, tube, 8, 28), mat(m), x, y, z);
      mesh.rotation.x = rotX; return mesh;
    },
    // extruded 2D shape (drawn in the x/y plane), extruded toward +z from z0
    extrude(m, shape, depth, z0, bevel = 0) {
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 18 });
      return add(geo, mat(m), 0, 0, z0);
    },
    group: g,
  };
}

// a flat plate (worktop, sink rim) with a rectangular hole [xa, xb, za, zb] (corner radius r), top at yTop, `thick` down
function plateWithHole(k, m, [x0, x1], [z0, z1], [xa, xb, za, zb], yTop, thick, r) {
  const plate = new THREE.Shape(), hole = new THREE.Path();
  plate.moveTo(x0, z0); plate.lineTo(x1, z0); plate.lineTo(x1, z1); plate.lineTo(x0, z1); plate.closePath();
  hole.moveTo(xa + r, za); hole.lineTo(xb - r, za); hole.quadraticCurveTo(xb, za, xb, za + r); hole.lineTo(xb, zb - r);
  hole.quadraticCurveTo(xb, zb, xb - r, zb); hole.lineTo(xa + r, zb); hole.quadraticCurveTo(xa, zb, xa, zb - r);
  hole.lineTo(xa, za + r); hole.quadraticCurveTo(xa, za, xa + r, za);
  plate.holes.push(hole);
  const mesh = k.extrude(m, plate, thick, 0);
  mesh.rotation.x = Math.PI / 2; mesh.position.y = yTop;          // shape (x, z) lies in plan; extrudes down from yTop
  return mesh;
}

// a run of cabinet doors (or drawers) on the front face
function fronts(k, m, W, D, ya, yb, n, { handle = 'v', gap = 0.004, inset = 0.003, proud = 0.018, handles = true } = {}) {
  const dw = (W - inset * 2) / n;
  for (let i = 0; i < n; i++) {
    const xa = -W / 2 + inset + i * dw + gap, xb = xa + dw - gap * 2;
    k.box(m, [xa, xb], [ya + gap, yb - gap], [D / 2, D / 2 + proud], 0.003);
    if (!handles) continue;
    if (handle === 'v') {
      const hx = i % 2 === 0 ? xb - 0.035 : xa + 0.035;
      const hy = Math.min(yb - 0.25, ya + 1.05);
      k.box('black', [hx - 0.006, hx + 0.006], [hy - 0.16, hy + 0.16], [D / 2 + proud, D / 2 + proud + 0.022], 0.003);
    } else if (handle === 'h') {
      k.box('black', [xa + dw * 0.3, xb - dw * 0.3], [yb - 0.045, yb - 0.033], [D / 2 + proud, D / 2 + proud + 0.022], 0.003);
    } else if (handle === 'hb') {                                     // wall cabinets: pull at the bottom edge
      k.box('black', [xa + dw * 0.3, xb - dw * 0.3], [ya + 0.033, ya + 0.045], [D / 2 + proud, D / 2 + proud + 0.022], 0.003);
    }
  }
}

function legs4(k, m, W, D, ya, yb, inset, r, rb = r, round = true) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W / 2 - inset), z = sz * (D / 2 - inset);
    if (round) k.cyl(m, x, z, ya, yb, r, rb, 12);
    else k.box(m, [x - r, x + r], [ya, yb], [z - r, z + r]);
  }
}

// IKEA EKTORP-style sofa (`type: "sofa"`, `style: "ektorp"`): rolled arms, thick loose seat and back cushions,
// slipcover down to small hidden feet. `arm` = armrest width (EKTORP 3-seat 0.22: seat 174 cm between the arms;
// 2-seat 0.24: 131 cm), `seats`, `pillows` = throw-pillow materials (left arm first), seat 45 cm high, 49 cm deep.
function ektorp(k, W, D, h, it) {
  const m = it.mat || 'linen', a = it.arm ?? 0.22, seat = 0.45, armTop = 0.64, back = 0.17;
  for (const x of [-W / 2 + 0.06, W / 2 - 0.06]) for (const z of [-D / 2 + 0.06, D / 2 - 0.06]) k.cyl('black', x, z, 0, 0.025, 0.02, 0.02, 8);
  k.box(m, [-W / 2 + a - 0.02, W / 2 - a + 0.02], [0.025, 0.34], [-D / 2 + 0.01, D / 2], 0.03);        // seat deck
  k.box(m, [-W / 2 + a - 0.02, W / 2 - a + 0.02], [0.025, h - 0.08], [-D / 2, -D / 2 + back], 0.05);  // back frame
  for (const s of [-1, 1]) {                                                                              // rolled arms
    const out = s * W / 2, inn = s * (W / 2 - a), rr = a * 0.46, body = out - s * 0.022;
    k.box(m, [Math.min(body, inn), Math.max(body, inn)], [0.025, armTop - rr], [-D / 2, D / 2 - 0.005], 0.03);
    k.rodZ(m, out - s * rr, armTop - rr, -D / 2, D / 2 - 0.005, rr, 32);
  }
  const n = it.seats || 3, sw = (W - 2 * a) / n;
  for (let i = 0; i < n; i++) {
    const xa = -W / 2 + a + i * sw;
    k.box(m, [xa + 0.006, xa + sw - 0.006], [0.33, seat + 0.025], [-D / 2 + back, D / 2 + 0.01], 0.065);       // seat cushion
    k.box(m, [xa + 0.008, xa + sw - 0.008], [seat, h], [-D / 2 + back - 0.02, -D / 2 + back + 0.22], 0.1)
      .rotation.x = -0.1;                                                                                        // back cushion
  }
  (it.pillows ?? ['sage', 'clay']).forEach((pm, i) => {
    const s = i % 2 === 0 ? -1 : 1, x0 = s * (W / 2 - a - 0.05);
    k.box(pm, [s < 0 ? x0 : x0 - 0.42, s < 0 ? x0 + 0.42 : x0], [seat + 0.01, seat + 0.4], [-D / 2 + back + 0.2, -D / 2 + back + 0.33], 0.07)
      .rotation.z = -s * 0.12;
  });
}

// ---------------------------------------------------------------------------
const BUILDERS = {
  bed(k, W, D, h, it) {
    const frame = it.mat || 'oak';
    legs4(k, frame, W - 0.04, D - 0.04, 0, 0.12, 0.05, 0.025, 0.02);
    k.box(frame, [-W / 2, W / 2], [0.12, 0.3], [-D / 2 + 0.05, D / 2], 0.012);                 // platform
    k.box(it.headboard || frame, [-W / 2, W / 2], [0.12, it.headH || 1.0], [-D / 2, -D / 2 + 0.06], 0.015);
    k.box('white', [-W / 2 + 0.03, W / 2 - 0.03], [0.3, 0.52], [-D / 2 + 0.08, D / 2 - 0.03], 0.05);  // mattress
    k.box(it.duvet || 'duvet', [-W / 2 + 0.01, W / 2 - 0.01], [0.48, 0.56], [-D / 2 + 0.62, D / 2 - 0.01], 0.035);
    k.box(it.duvet || 'duvet', [-W / 2 + 0.01, W / 2 - 0.01], [0.5, 0.6], [-D / 2 + 0.55, -D / 2 + 0.78], 0.04); // turn-down
    const n = W > 1.3 ? 2 : 1, pw = (W - 0.16) / n;
    for (let i = 0; i < n; i++) {
      const xa = -W / 2 + 0.08 + i * pw + 0.03;
      k.box('pillow', [xa, xa + pw - 0.06], [0.5, 0.65], [-D / 2 + 0.1, -D / 2 + 0.47], 0.06);
    }
    if (it.throw !== false) k.box(it.throw || 'sage', [-W / 2 + 0.005, W / 2 - 0.005], [0.555, 0.575], [D / 2 - 0.5, D / 2 - 0.18], 0.008);
  },

  wardrobe(k, W, D, h, it) {
    const m = it.mat || 'oak';
    k.box('charcoal', [-W / 2 + 0.03, W / 2 - 0.03], [0, 0.08], [-D / 2, D / 2 - 0.05]);         // recessed plinth
    k.box(m, [-W / 2, W / 2], [0.08, h], [-D / 2, D / 2 - 0.02]);
    const n = it.doors || Math.max(1, Math.round(W / 0.5));
    // `upper` (m): a separate row of top doors under the ceiling (full-height cupboard), pull at the bottom edge
    const split = it.upper ? h - it.upper : h;
    fronts(k, m, W, D - 0.04, 0.08, split, n, { handle: 'v' });
    if (it.upper) fronts(k, m, W, D - 0.04, split, h, n, { handle: 'hb' });
  },

  // walk-in hanging rail: open frame, rail with clothes, a shelf above, shoes below
  openWardrobe(k, W, D, h, it) {
    const m = it.mat || 'oak';
    for (const x of [-W / 2 + 0.01, W / 2 - 0.01]) k.box(m, [x - 0.01, x + 0.01], [0, h], [-D / 2, D / 2]);
    k.box(m, [-W / 2, W / 2], [h - 0.02, h], [-D / 2, D / 2]);
    k.box(m, [-W / 2, W / 2], [1.75, 1.77], [-D / 2, D / 2]);
    k.box(m, [-W / 2, W / 2], [0.2, 0.22], [-D / 2, D / 2]);
    k.box(m, [-W / 2, W / 2], [0, 0.04], [-D / 2, D / 2]);
    k.rodX('steel', -W / 2 + 0.02, W / 2 - 0.02, 1.68, 0, 0.012);
    const cols = ['cloth1', 'cloth2', 'cloth3', 'linen', 'cloth1', 'cloth3'];
    let x = -W / 2 + 0.06, i = 0;
    while (x < W / 2 - 0.06) {
      const long = i % 3 === 1, t = 0.04 + ((i * 7) % 3) * 0.015;
      k.box(cols[i % cols.length], [x, x + t], [long ? 0.6 : 0.95, 1.64], [-D / 2 + 0.08, D / 2 - 0.08], 0.01);
      x += t + 0.025; i++;
    }
    for (let s = 0; s < Math.floor((W - 0.1) / 0.3); s++) {           // shoes on the bottom shelf
      const sx = -W / 2 + 0.08 + s * 0.3;
      k.box(s % 2 ? 'charcoal' : 'white', [sx, sx + 0.1], [0.22, 0.3], [-0.12, 0.15], 0.03);
      k.box(s % 2 ? 'charcoal' : 'white', [sx + 0.12, sx + 0.22], [0.22, 0.3], [-0.12, 0.15], 0.03);
    }
    for (let b = 0; b < 3; b++) k.box(['cloth2', 'linen', 'sage'][b], [-W / 2 + 0.06 + b * 0.16, -W / 2 + 0.2 + b * 0.16], [1.77, 1.9], [-D / 2 + 0.06, D / 2 - 0.1], 0.02);
  },

  // base cabinets with worktop; doors sized ~60 cm. `flush`: worktop flush with the doors (no 2 cm lip), so the
  // rect depth is the worktop depth. `sinkAt` (m from the left end to the sink centre) cuts a `sinkCut` [w, d]
  // hole for a topmount sink, centred in the worktop depth; the carcass under it drops by `sinkDepth`.
  kitchen(k, W, D, h, it) {
    const m = it.mat || 'oak', top = it.top || 'white', lip = it.flush ? 0 : 0.02;
    k.box('charcoal', [-W / 2, W / 2], [0, 0.1], [-D / 2, D / 2 - 0.06]);
    const n = it.doors || Math.max(1, Math.round(W / 0.6));
    if (it.sinkAt == null) {
      k.box(m, [-W / 2, W / 2], [0.1, h - 0.04], [-D / 2, D / 2 - 0.02]);
      k.box(top, [-W / 2, W / 2], [h - 0.04, h], [-D / 2, D / 2 + lip], 0.004);
    } else {
      const [cw, cd] = it.sinkCut || [0.788, 0.488], cx = -W / 2 + it.sinkAt, cz = lip / 2;
      const xa = cx - cw / 2, xb = cx + cw / 2, za = cz - cd / 2, zb = cz + cd / 2;
      k.box(m, [-W / 2, xa], [0.1, h - 0.04], [-D / 2, D / 2 - 0.02]);
      k.box(m, [xb, W / 2], [0.1, h - 0.04], [-D / 2, D / 2 - 0.02]);
      k.box(m, [xa, xb], [0.1, h - (it.sinkDepth ?? 0.26)], [-D / 2, D / 2 - 0.02]);     // room for the bowl
      plateWithHole(k, top, [-W / 2, W / 2], [-D / 2, D / 2 + lip], [xa, xb, za, zb], h, 0.04, 0.008);   // worktop in one piece
    }
    fronts(k, m, W, D - 0.04, 0.1, h - 0.04, n, { handle: 'h' });
    if (it.backsplash) k.box(it.backsplash, [-W / 2, W / 2 + (it.backsplashExt || 0)], [h, h + (it.backsplashH ?? 0.55)], [-D / 2, -D / 2 + 0.012]);   // `backsplashExt` runs it on past the right end (into a corner)
  },

  // wall-hung upper cabinet
  wallCabinet(k, W, D, h, it) {
    const m = it.mat || 'oak';
    k.box(m, [-W / 2, W / 2], [0, h], [-D / 2, D / 2 - 0.02]);
    fronts(k, m, W, D - 0.04, 0, h, it.doors || Math.max(1, Math.round(W / 0.45)), { handle: 'hb' });
  },

  lowCabinet(k, W, D, h, it) {
    const m = it.mat || 'oak';
    legs4(k, 'black', W, D, 0, 0.12, 0.05, 0.012, 0.012);
    k.box(m, [-W / 2, W / 2], [0.12, h], [-D / 2, D / 2 - 0.02], 0.006);
    fronts(k, m, W, D - 0.04, 0.12, h, it.doors || Math.max(1, Math.round(W / 0.45)), { handle: 'h' });
  },

  // floating TV console with slatted fronts
  tvConsole(k, W, D, h, it) {
    const m = it.mat || 'oak', y0 = it.lift ?? 0.18;
    k.box(m, [-W / 2, W / 2], [y0, h], [-D / 2, D / 2 - 0.02], 0.006);
    const n = it.doors || 3, dw = W / n;
    for (let i = 0; i < n; i++) {
      for (let x = -W / 2 + i * dw + 0.02; x < -W / 2 + (i + 1) * dw - 0.03; x += 0.035) {
        k.box(m, [x, x + 0.022], [y0 + 0.02, h - 0.02], [D / 2 - 0.02, D / 2 + 0.006]);
      }
    }
    k.box('plant', [W / 2 - 0.3, W / 2 - 0.14], [h, h + 0.02], [-0.08, 0.08]);                 // a small plant on top
    k.cyl('clay', W / 2 - 0.22, 0, h, h + 0.14, 0.06, 0.05);
    k.ball('leaf', W / 2 - 0.22, h + 0.24, 0, 0.11, 1, 1.1, 1);
    k.box('books', [-W / 2 + 0.2, -W / 2 + 0.45], [h, h + 0.05], [-0.1, 0.12], 0.004);
  },

  tv(k, W, D, h) {
    k.box('screen', [-W / 2, W / 2], [0, h], [-D / 2, D / 2], 0.006);
    k.box('black', [-W / 2 + 0.3, W / 2 - 0.3], [0.2, h - 0.2], [-D / 2 - 0.02, -D / 2], 0);    // wall bracket
  },

  sofa(k, W, D, h, it) {
    if (it.style === 'ektorp') return ektorp(k, W, D, h, it);
    const m = it.mat || 'linen', arm = 0.16, seatTop = 0.45;
    for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) for (const z of [-D / 2 + 0.08, D / 2 - 0.08]) k.cyl('teak', x, z, 0, 0.1, 0.025, 0.018, 10);
    k.box(m, [-W / 2, W / 2], [0.1, 0.32], [-D / 2, D / 2], 0.04);                              // base
    for (const s of [-1, 1]) k.box(m, [s * W / 2 - (s > 0 ? arm : 0), s * W / 2 + (s < 0 ? arm : 0)], [0.1, 0.62], [-D / 2, D / 2], 0.06);
    k.box(m, [-W / 2 + arm - 0.02, W / 2 - arm + 0.02], [0.1, 0.78], [-D / 2, -D / 2 + 0.16], 0.06); // back frame
    const n = it.seats || 3, sw = (W - 2 * arm) / n;
    for (let i = 0; i < n; i++) {
      const xa = -W / 2 + arm + i * sw;
      k.box(m, [xa + 0.008, xa + sw - 0.008], [0.32, seatTop + 0.02], [-D / 2 + 0.16, D / 2 - 0.01], 0.06);     // seat cushion
      const back = k.box(m, [xa + 0.01, xa + sw - 0.01], [seatTop, 0.84], [-D / 2 + 0.12, -D / 2 + 0.3], 0.08); // back cushion
      back.rotation.x = -0.12;
    }
    k.box('sage', [-W / 2 + arm + 0.06, -W / 2 + arm + 0.46], [seatTop, seatTop + 0.36], [-D / 2 + 0.3, -D / 2 + 0.42], 0.07).rotation.z = 0.12;
    k.box('clay', [W / 2 - arm - 0.46, W / 2 - arm - 0.06], [seatTop, seatTop + 0.34], [-D / 2 + 0.3, -D / 2 + 0.42], 0.07).rotation.z = -0.12;
  },

  coffeeTable(k, W, D, h, it) {
    const m = it.mat || 'teak';
    k.box(m, [-W / 2, W / 2], [h - 0.035, h], [-D / 2, D / 2], 0.015);
    k.box(m, [-W / 2 + 0.06, W / 2 - 0.06], [0.1, 0.12], [-D / 2 + 0.06, D / 2 - 0.06], 0.006);
    legs4(k, m, W, D, 0, h - 0.035, 0.05, 0.022, 0.022, false);
    k.box('books', [-0.15, 0.1], [h, h + 0.04], [-0.12, 0.08], 0.004);
    k.cyl('ceramic', 0.18, 0.12, h, h + 0.08, 0.05, 0.04);
  },

  diningTable(k, W, D, h, it) {
    const m = it.mat || 'teak';
    k.box(m, [-W / 2, W / 2], [h - 0.035, h], [-D / 2, D / 2], 0.01);
    k.box(m, [-W / 2 + 0.07, W / 2 - 0.07], [h - 0.11, h - 0.035], [-D / 2 + 0.07, -D / 2 + 0.09]);
    k.box(m, [-W / 2 + 0.07, W / 2 - 0.07], [h - 0.11, h - 0.035], [D / 2 - 0.09, D / 2 - 0.07]);
    k.box(m, [-W / 2 + 0.07, -W / 2 + 0.09], [h - 0.11, h - 0.035], [-D / 2 + 0.07, D / 2 - 0.07]);
    k.box(m, [W / 2 - 0.09, W / 2 - 0.07], [h - 0.11, h - 0.035], [-D / 2 + 0.07, D / 2 - 0.07]);
    legs4(k, m, W, D, 0, h - 0.035, 0.07, 0.026, 0.018);
    k.cyl('ceramic', 0, 0, h, h + 0.12, 0.055, 0.04);                                             // vase with a sprig
    k.ball('leafLight', 0, h + 0.2, 0, 0.07, 1, 1.4, 1, 0);
  },

  diningChair(k, W, D, h, it) {
    const frame = it.frame || 'teak', seat = 0.45;
    legs4(k, frame, W, D, 0, seat - 0.02, 0.025, 0.016, 0.013);
    k.box(frame, [-W / 2 + 0.01, W / 2 - 0.01], [seat - 0.04, seat], [-D / 2 + 0.01, D / 2 - 0.01], 0.008);
    k.box(it.mat || 'rattan', [-W / 2 + 0.03, W / 2 - 0.03], [seat, seat + 0.012], [-D / 2 + 0.03, D / 2 - 0.03]);
    for (const x of [-W / 2 + 0.025, W / 2 - 0.025]) k.cyl(frame, x, -D / 2 + 0.025, seat, 0.84, 0.015, 0.016, 10);
    k.box(frame, [-W / 2 + 0.01, W / 2 - 0.01], [0.8, 0.84], [-D / 2 + 0.01, -D / 2 + 0.045], 0.008);
    k.box(it.mat || 'rattan', [-W / 2 + 0.04, W / 2 - 0.04], [0.56, 0.79], [-D / 2 + 0.018, -D / 2 + 0.03]);
  },

  desk(k, W, D, h, it) {
    const m = it.mat || 'oak';
    k.box(m, [-W / 2, W / 2], [h - 0.03, h], [-D / 2, D / 2], 0.006);
    legs4(k, it.legs || 'black', W, D, 0, h - 0.03, 0.04, 0.015, 0.015, false);
    k.box(m, [-W / 2 + 0.05, W / 2 - 0.05], [h - 0.3, h - 0.03], [-D / 2 + 0.02, -D / 2 + 0.04]);
    if (W > 1.1) {                                                     // drawer pedestal
      k.box(m, [W / 2 - 0.45, W / 2 - 0.05], [h - 0.17, h - 0.03], [-D / 2 + 0.05, D / 2 - 0.04]);
      k.box('black', [W / 2 - 0.3, W / 2 - 0.2], [h - 0.1, h - 0.09], [D / 2 - 0.04, D / 2 - 0.025]);
    }
    if (it.lamp !== false) {
      k.cyl('black', -W / 2 + 0.15, -D / 2 + 0.12, h, h + 0.02, 0.06);
      k.cyl('black', -W / 2 + 0.15, -D / 2 + 0.12, h + 0.02, h + 0.38, 0.008);
      k.cyl('linen', -W / 2 + 0.15, -D / 2 + 0.12, h + 0.32, h + 0.45, 0.06, 0.1);
    }
    k.box('books', [0, 0.22], [h, h + 0.03], [-0.05, 0.15], 0.004);
  },

  monitor(k, W, D, h) {
    k.box('black', [-0.12, 0.12], [0, 0.012], [-0.09, 0.09], 0.004);
    k.box('black', [-0.02, 0.02], [0, 0.14], [-0.03, 0.0]);
    k.box('screen', [-W / 2, W / 2], [0.1, h], [-D / 2 + 0.02, D / 2], 0.006);
    k.box('black', [-0.25, 0.25], [h - 0.65, h - 0.64], [D / 2 + 0.06, D / 2 + 0.2], 0.004);      // keyboard
  },

  officeChair(k, W, D, h, it) {
    const m = it.mat || 'charcoal';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, r = Math.min(W, D) / 2 - 0.03;
      const spoke = k.box('black', [-0.015, 0.015], [0.04, 0.07], [0, r]);
      spoke.position.set(Math.sin(a) * r / 2, 0.055, Math.cos(a) * r / 2); spoke.rotation.y = a;
      k.ball('black', Math.sin(a) * r, 0.025, Math.cos(a) * r, 0.025);
    }
    k.cyl('steel', 0, 0, 0.07, 0.42, 0.022);
    k.box(m, [-0.24, 0.24], [0.42, 0.5], [-0.22, 0.24], 0.04);
    k.box('black', [-0.02, 0.02], [0.45, 0.62], [-0.27, -0.24]);
    const back = k.box(m, [-0.22, 0.22], [0.58, 1.0], [-0.3, -0.24], 0.04); back.rotation.x = -0.1;
  },

  shelf(k, W, D, h, it) {
    const m = it.mat || 'oak';
    for (const x of [-W / 2 + 0.01, W / 2 - 0.01]) k.box(m, [x - 0.01, x + 0.01], [0, h], [-D / 2, D / 2]);
    const n = Math.max(2, Math.round(h / 0.36));
    const books = ['cloth1', 'cloth2', 'cloth3', 'linen', 'sage', 'clay'];
    for (let i = 0; i <= n; i++) {
      const y = i * (h - 0.02) / n;
      k.box(m, [-W / 2, W / 2], [y, y + 0.02], [-D / 2, D / 2]);
      if (i === n) break;
      if (it.items === 'shoes') {                                     // pairs of shoes instead of books
        for (let x = -W / 2 + 0.05, j = i; x < W / 2 - 0.22; x += 0.24, j++) {
          const c = ['charcoal', 'white', 'clay', 'linen', 'cloth3'][j % 5];
          k.box(c, [x, x + 0.09], [y + 0.02, y + 0.1], [-D / 2 + 0.04, D / 2 - 0.03], 0.03);
          k.box(c, [x + 0.1, x + 0.19], [y + 0.02, y + 0.1], [-D / 2 + 0.04, D / 2 - 0.03], 0.03);
        }
        continue;
      }
      let x = -W / 2 + 0.03, j = i * 3;
      const fill = (i % 2 ? 0.55 : 0.8) * (W - 0.06);
      while (x < -W / 2 + 0.03 + fill) {
        const t = 0.025 + ((j * 5) % 4) * 0.008, bh = 0.2 + ((j * 3) % 4) * 0.025;
        k.box(books[j % books.length], [x, x + t], [y + 0.02, y + 0.02 + bh], [-D / 2 + 0.03, D / 2 - 0.04]);
        x += t + 0.003; j++;
      }
      if (i % 2) k.cyl('ceramic', W / 2 - 0.1, 0, y + 0.02, y + 0.16, 0.05, 0.04);
    }
  },

  bench(k, W, D, h, it) {
    const m = it.mat || 'oak', n = Math.max(3, Math.round(D / 0.07));
    for (let i = 0; i < n; i++) {
      const za = -D / 2 + i * D / n + 0.006;
      k.box(m, [-W / 2, W / 2], [h - 0.03, h], [za, za + D / n - 0.012], 0.004);
    }
    for (const x of [-W / 2 + 0.06, W / 2 - 0.06]) {
      k.box(it.frame || 'black', [x - 0.015, x + 0.015], [0, h - 0.03], [-D / 2 + 0.03, -D / 2 + 0.06]);
      k.box(it.frame || 'black', [x - 0.015, x + 0.015], [0, h - 0.03], [D / 2 - 0.06, D / 2 - 0.03]);
      k.box(it.frame || 'black', [x - 0.015, x + 0.015], [0.08, 0.11], [-D / 2 + 0.03, D / 2 - 0.03]);
    }
  },

  toilet(k, W, D, h, it) {                     // cistern fills W and `tank` deep; the 45 cm seat ends at the front of the rect
    const c = 'ceramic', a = 0.225, r = 0.1875, cz = D / 2 - a, t = it.tank || 0.17;
    const bowl = k.cyl(c, 0, cz, 0, 0.36, r - 0.01, 0.13, 28); bowl.scale.z = a / r;
    k.box(c, [-0.13, 0.13], [0, 0.36], [-D / 2 + 0.06, cz], 0.03);                                // skirt back to the drain
    k.box(c, [-r + 0.01, r - 0.01], [0.33, 0.385], [-D / 2 + 0.03, cz], 0.02);                    // deck under the cistern
    const seat = k.cyl('white', 0, cz, 0.36, 0.4, r, r, 28); seat.scale.z = a / r;
    k.box(c, [-W / 2, W / 2], [0.385, h - 0.015], [-D / 2, -D / 2 + t], 0.04);                    // cistern
    k.box('steel', [-0.04, 0.04], [h - 0.015, h], [-D / 2 + t / 2 - 0.03, -D / 2 + t / 2 + 0.03], 0.004);
  },

  vanity(k, W, D, h, it) {
    const cab = it.mat || 'teak', top = it.top || 'terrazzo';
    k.box(cab, [-W / 2, W / 2], [h - 0.4, h - 0.04], [-D / 2, D / 2 - 0.02], 0.006);
    if (W > 0.55) fronts(k, cab, W, D - 0.04, h - 0.4, h - 0.04, Math.round(W / 0.45), { handle: 'h' });
    k.box(top, [-W / 2, W / 2], [h - 0.04, h], [-D / 2, D / 2], 0.004);
    const r = Math.min(0.17, W * 0.38, D * 0.4);
    k.cyl('ceramic', 0, 0.02, h, h + 0.12, r, r * 0.75, 28);
    k.cyl(it.tap || 'black', 0, -D / 2 + 0.06, h, h + 0.26, 0.012);
    k.box(it.tap || 'black', [-0.012, 0.012], [h + 0.24, h + 0.26], [-D / 2 + 0.06, -D / 2 + 0.16]);
    const mw = Math.min(W - 0.08, 0.6);
    // mirror height can be pinned so it stays clear of a part-height wall tile edge (mirrorTop / mirrorBottom, metres from floor)
    const mBot = it.mirrorBottom ?? (it.mirrorTop != null ? it.mirrorTop - 0.6 : h + 0.25), mTop = it.mirrorTop ?? mBot + 0.7;
    k.box('mirror', [-mw / 2, mw / 2], [mBot, mTop], [-D / 2 - 0.005, -D / 2 + 0.012], 0.01);
  },

  fridge(k, W, D, h, it) {
    const m = it.mat || 'white';
    k.box(m, [-W / 2, W / 2], [0.02, h], [-D / 2, D / 2 - 0.03], 0.02);
    const split = h * 0.68;
    k.box(m, [-W / 2 + 0.005, W / 2 - 0.005], [0.04, split - 0.006], [D / 2 - 0.03, D / 2], 0.012);
    k.box(m, [-W / 2 + 0.005, W / 2 - 0.005], [split + 0.006, h - 0.01], [D / 2 - 0.03, D / 2], 0.012);
    k.box('steel', [W / 2 - 0.07, W / 2 - 0.05], [split - 0.45, split - 0.08], [D / 2, D / 2 + 0.03], 0.006);
    k.box('steel', [W / 2 - 0.07, W / 2 - 0.05], [split + 0.08, split + 0.3], [D / 2, D / 2 + 0.03], 0.006);
  },

  // built-in gas hob: glass top W × D on the worktop, `burners` (default 2) evenly spaced across the width, each with
  // a square cast-iron pan support; one knob per burner at the front centre
  cooktop(k, W, D, h, it) {
    const n = it.burners || 2, zc = -0.02, t = 0.009, top = 0.045;
    const g = Math.min(W / n - 0.1, D - 0.18) / 2;                                      // half size of a pan support
    k.box(it.glass || 'screen', [-W / 2, W / 2], [0, 0.008], [-D / 2, D / 2], 0.006);
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (W / n) * (i + 0.5);
      k.cyl('steelDark', x, zc, 0.008, 0.02, 0.07);                                    // burner bowl + cap
      k.torus('black', x, 0.022, zc, 0.058, 0.007);
      k.cyl('black', x, zc, 0.02, 0.032, 0.04);
      for (const s of [-1, 1]) {
        k.box('black', [x - g, x + g], [top - 0.01, top], [zc + s * g - t / 2, zc + s * g + t / 2]);   // frame
        k.box('black', [x + s * g - t / 2, x + s * g + t / 2], [top - 0.01, top], [zc - g, zc + g]);
        k.box('black', [x + s * g - s * 0.075, x + s * g], [top - 0.013, top], [zc - t / 2, zc + t / 2]); // fingers
        k.box('black', [x - t / 2, x + t / 2], [top - 0.013, top], [zc + s * g - s * 0.075, zc + s * g]);
        for (const r of [-1, 1]) k.box('black', [x + s * g - t / 2, x + s * g + t / 2], [0.008, top], [zc + r * g - t / 2, zc + r * g + t / 2]);
      }
    }
    const kn = Math.min(0.05, W / (2 * n));                                             // knobs, front centre
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 2 * kn;
      k.cyl('black', x, D / 2 - 0.05, 0.008, 0.03, 0.02);
      k.cyl('steel', x, D / 2 - 0.05, 0.03, 0.033, 0.017);
    }
  },

  // topmount sink: rim W × D, one bowl `bowl` [w, d, depth] dropped into the worktop cutout (kitchen `sinkAt`),
  // a tap ledge notch `notch` [w, d] at the back of the bowl (centre offset `tapAt`), the tap on that ledge.
  // Without `bowl` it is drawn flat (a plate on the worktop).
  sink(k, W, D, h, it) {
    const tx = it.tapAt ?? 0, tz = -D / 2 + (it.tapFromBack ?? 0.05);
    if (!it.bowl) {
      k.box('steel', [-W / 2, W / 2], [-0.002, 0.008], [-D / 2, D / 2], 0.004);
      k.box('steelDark', [-W / 2 + 0.03, W / 2 - 0.03], [-0.001, 0.009], [-D / 2 + 0.03, D / 2 - 0.03]);
    } else {
      const [bw, bd, dep] = it.bowl, [nw, nd] = it.notch || [0, 0], bx = bw / 2, bz = bd / 2, t = 0.006, rim = 0.008;
      plateWithHole(k, 'steel', [-W / 2, W / 2], [-D / 2, D / 2], [-bx, bx, -bz, bz], rim, rim, 0.05);  // rim around the bowl
      k.box('steel', [-bx, bx], [-dep - t, -dep], [-bz, bz]);                           // bowl: bottom + four walls
      k.box('steel', [-bx - t, -bx], [-dep - t, rim], [-bz, bz]);
      k.box('steel', [bx, bx + t], [-dep - t, rim], [-bz, bz]);
      k.box('steel', [-bx - t, bx + t], [-dep - t, rim], [bz, bz + t]);
      k.box('steel', [-bx - t, bx + t], [-dep - t, rim], [-bz - t, -bz]);
      if (nw) k.box('steel', [tx - nw / 2, tx + nw / 2], [-dep, rim], [-bz, -bz + nd], 0.01);   // tap ledge notch
      k.cyl('steelDark', 0, -0.04, -dep, -dep + 0.004, 0.055);                           // 3½" waste
      k.cyl('black', 0, -0.04, -dep + 0.001, -dep + 0.005, 0.03);
    }
    const tap = it.tapMat || 'black', th = 0.3;                                         // gooseneck tap on the ledge
    k.cyl(tap, tx, tz, 0.008, 0.03, 0.025);
    k.cyl(tap, tx, tz, 0.03, th, 0.013);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 8, 20, Math.PI), k.M(tap));
    arc.position.set(tx, th, tz + 0.1); arc.rotation.y = Math.PI / 2; arc.castShadow = true;
    k.group.add(arc);
    k.cyl(tap, tx, tz + 0.2, th - 0.06, th, 0.015);
    k.box(tap, [tx + 0.012, tx + 0.075], [0.2, 0.213], [tz - 0.007, tz + 0.007], 0.004);  // lever
  },

  hood(k, W, D, h, it) {
    const m = it.mat || 'steel';
    k.box(m, [-W / 2, W / 2], [0, 0.06], [-D / 2, D / 2], 0.006);
    k.box(m, [-W / 2 + 0.08, W / 2 - 0.08], [0.06, 0.22], [-D / 2, D / 2 - 0.12], 0.006);
    k.box(m, [-0.14, 0.14], [0.22, h], [-D / 2, -D / 2 + 0.26], 0.004);
  },

  microwave(k, W, D, h) {
    k.box('charcoal', [-W / 2, W / 2], [0, h], [-D / 2, D / 2], 0.01);
    k.box('screen', [-W / 2 + 0.03, W / 2 - 0.12], [0.04, h - 0.04], [D / 2, D / 2 + 0.005]);
    k.box('steel', [W / 2 - 0.09, W / 2 - 0.03], [0.05, h - 0.05], [D / 2, D / 2 + 0.005]);
  },

  riceCooker(k, W, D, h) {
    k.cyl('white', 0, 0, 0, h * 0.8, Math.min(W, D) / 2, Math.min(W, D) / 2 * 0.9, 24);
    k.cyl('white', 0, 0, h * 0.8, h, Math.min(W, D) / 2 * 0.85, Math.min(W, D) / 2, 24);
    k.box('black', [-0.04, 0.04], [h * 0.3, h * 0.45], [D / 2 - 0.01, D / 2 + 0.005]);
  },

  nightstand(k, W, D, h, it) {
    const m = it.mat || 'oak';
    legs4(k, 'black', W, D, 0, 0.14, 0.03, 0.01, 0.01);
    k.box(m, [-W / 2, W / 2], [0.14, h], [-D / 2, D / 2 - 0.02], 0.008);
    fronts(k, m, W, D - 0.04, h - 0.18, h, 1, { handle: 'h' });
    k.cyl('ceramic', 0, -0.03, h, h + 0.22, 0.05, 0.07, 16);
    k.cyl('linen', 0, -0.03, h + 0.2, h + 0.36, 0.08, 0.12, 20);
  },

  // dressing table: slim top with two drawers, tapered legs, arched mirror on the wall behind
  dressingTable(k, W, D, h, it) {
    const m = it.mat || 'oak';
    legs4(k, m, W, D, 0, h - 0.03, 0.04, 0.018, 0.013);
    k.box(m, [-W / 2, W / 2], [h - 0.03, h], [-D / 2, D / 2], 0.006);
    k.box(m, [-W / 2 + 0.03, W / 2 - 0.03], [h - 0.15, h - 0.03], [-D / 2 + 0.02, D / 2 - 0.03]);
    fronts(k, m, W - 0.06, D - 0.05, h - 0.15, h - 0.03, 2, { handle: 'h' });
    const mw = Math.min(W * 0.7, 0.6), mh = it.mirrorH || 0.9, my = h + 0.12;
    const arch = new THREE.Shape();
    arch.moveTo(-mw / 2, my); arch.lineTo(mw / 2, my); arch.lineTo(mw / 2, my + mh - mw / 2);
    arch.absarc(0, my + mh - mw / 2, mw / 2, 0, Math.PI, false); arch.lineTo(-mw / 2, my);
    k.extrude(it.frame || 'oak', arch, 0.02, -D / 2);
    const glass = new THREE.Shape(), gw = mw - 0.05;
    glass.moveTo(-gw / 2, my + 0.025); glass.lineTo(gw / 2, my + 0.025); glass.lineTo(gw / 2, my + mh - mw / 2);
    glass.absarc(0, my + mh - mw / 2, gw / 2, 0, Math.PI, false); glass.lineTo(-gw / 2, my + 0.025);
    k.extrude('mirror', glass, 0.005, -D / 2 + 0.021);
    k.cyl('ceramic', W / 2 - 0.12, -0.05, h, h + 0.1, 0.04, 0.035);                          // a few bottles and a tray
    k.cyl('clay', W / 2 - 0.2, -0.02, h, h + 0.14, 0.022, 0.022);
    k.box('white', [-W / 2 + 0.08, -W / 2 + 0.3], [h, h + 0.015], [-0.12, 0.06], 0.004);
  },

  // upholstered stool / pouf
  stool(k, W, D, h, it) {
    const r = Math.min(W, D) / 2;
    k.cyl(it.legs || 'oak', 0, 0, 0, 0.04, r * 0.85, r * 0.85, 24);
    k.cyl(it.mat || 'linen', 0, 0, 0.04, h, r, r * 0.9, 28);
  },

  // pull-out drawer box on castors (under-stair storage), front at +z
  drawerUnit(k, W, D, h, it) {
    const m = it.mat || 'oak';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.ball('black', sx * (W / 2 - 0.05), 0.025, sz * (D / 2 - 0.06), 0.025);
    k.box(m, [-W / 2 + 0.005, W / 2 - 0.005], [0.05, h], [-D / 2, D / 2 - 0.02]);
    k.box(m, [-W / 2, W / 2], [0.03, h], [D / 2 - 0.02, D / 2], 0.004);
    k.box('black', [-Math.min(0.12, W / 3), Math.min(0.12, W / 3)], [h - 0.06, h - 0.045], [D / 2, D / 2 + 0.022], 0.003);
  },

  // cupboard shelving with storage bins and a suitcase (under the stair landing)
  storageShelf(k, W, D, h, it) {
    const m = it.mat || 'oak', n = Math.max(2, Math.round(h / 0.42));
    const bins = ['linen', 'clay', 'cloth1', 'sage', 'linen', 'cloth2'];
    for (let i = 1; i <= n; i++) k.box(m, [-W / 2, W / 2], [i * h / n - 0.02, i * h / n], [-D / 2, D / 2]);
    k.box('charcoal', [-W / 2 + 0.06, -W / 2 + 0.5], [0.02, h / n - 0.06], [-D / 2 + 0.1, D / 2 - 0.08], 0.03);   // suitcase
    k.box('black', [-W / 2 + 0.2, -W / 2 + 0.36], [h / n - 0.06, h / n - 0.03], [D / 2 - 0.1, D / 2 - 0.08]);
    for (let i = 1; i < n; i++) {
      const y = i * h / n, bh = h / n - 0.1;
      for (let j = 0; j < 2; j++) {
        const xa = -W / 2 + 0.04 + j * (W - 0.08) / 2;
        k.box(bins[(i * 2 + j) % bins.length], [xa + 0.01, xa + (W - 0.08) / 2 - 0.02], [y, y + bh], [-D / 2 + 0.06, D / 2 - 0.04], 0.02);
      }
    }
  },

  // hard-shell suitcase standing upright, wheels and handle
  suitcase(k, W, D, h, it) {
    const m = it.mat || 'charcoal';
    k.box(m, [-W / 2, W / 2], [0.05, h], [-D / 2, D / 2], 0.04);
    for (let i = 1; i < 4; i++) k.box(m, [-W / 2 + i * W / 4 - 0.006, -W / 2 + i * W / 4 + 0.006], [0.08, h - 0.03], [D / 2 - 0.005, D / 2 + 0.004]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.ball('black', sx * (W / 2 - 0.04), 0.03, sz * (D / 2 - 0.04), 0.03);
    k.box('black', [-0.12, -0.1], [h, h + 0.12], [-D / 2 + 0.02, -D / 2 + 0.04]);
    k.box('black', [0.1, 0.12], [h, h + 0.12], [-D / 2 + 0.02, -D / 2 + 0.04]);
    k.box('black', [-0.12, 0.12], [h + 0.1, h + 0.12], [-D / 2 + 0.02, -D / 2 + 0.04]);
  },

  // stacked storage bins / boxes
  bins(k, W, D, h, it) {
    const cols = ['linen', 'clay', 'cloth1', 'sage'], n = Math.max(1, Math.round(h / 0.32)), bh = h / n;
    for (let i = 0; i < n; i++) k.box(cols[i % cols.length], [-W / 2 + 0.01 * i, W / 2 - 0.01 * i], [i * bh + 0.005, (i + 1) * bh - 0.005], [-D / 2, D / 2], 0.02);
  },

  // built-in garden bench: rendered base recessed at the front, WPC/teak seat slab, LED strip under the overhang
  builtInBench(k, W, D, h, it) {
    k.box(it.base || 'plasterExt', [-W / 2, W / 2], [0, h - 0.06], [-D / 2, D / 2 - 0.09]);
    k.box(it.mat || 'teak', [-W / 2, W / 2], [h - 0.06, h], [-D / 2, D / 2], 0.006);
    for (let i = 1; i < 4; i++) k.box('black', [-W / 2 + 0.01, W / 2 - 0.01], [h - 0.001, h + 0.001], [-D / 2 + i * D / 4 - 0.002, -D / 2 + i * D / 4 + 0.002]);
    const led = k.box('led', [-W / 2 + 0.02, W / 2 - 0.02], [h - 0.075, h - 0.062], [D / 2 - 0.11, D / 2 - 0.095]);
    led.userData.lamp = true; led.castShadow = false;
  },

  // tall round garden pot (ribbed terracotta/cement look) with soil and white pebbles on top; the plant itself is a `plants` entry
  pot(k, W, D, h, it) {
    const r = Math.min(W, D) / 2;
    k.cyl(it.mat || 'clay', 0, 0, 0, h * 0.12, r * 0.72, r * 0.62, 28);
    k.cyl(it.mat || 'clay', 0, 0, h * 0.12, h * 0.7, r, r * 0.72, 28);
    k.cyl(it.mat || 'clay', 0, 0, h * 0.7, h, r * 0.9, r, 28);
    k.cyl('soil', 0, 0, h - 0.04, h - 0.02, r * 0.84, r * 0.84, 24);
    for (let i = 0; i < 9; i++) { const a = i * 0.7, rr = r * (0.25 + (i % 3) * 0.2); k.ball('white', Math.cos(a) * rr, h - 0.015, Math.sin(a) * rr, 0.025, 1, 0.6, 1, 0); }
  },

  // raised planter box with soil and a mix of tropical plants
  planter(k, W, D, h, it) {
    const wall = 0.06, base = it.mat || 'plasterExt';
    k.box(base, [-W / 2, W / 2], [0, h], [-D / 2, -D / 2 + wall]);
    k.box(base, [-W / 2, W / 2], [0, h], [D / 2 - wall, D / 2]);
    k.box(base, [-W / 2, -W / 2 + wall], [0, h], [-D / 2, D / 2]);
    k.box(base, [W / 2 - wall, W / 2], [0, h], [-D / 2, D / 2]);
    k.box('soil', [-W / 2 + wall, W / 2 - wall], [0, h - 0.05], [-D / 2 + wall, D / 2 - wall]);
    const kinds = it.plants || ['bird', 'snake', 'monstera', 'snake', 'bird'];
    const n = Math.max(1, Math.round((W - 0.1) / 0.28)), y0 = h - 0.05;
    let seed = Math.round((it.rect[0] * 13 + it.rect[1] * 7) * 100);
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.08 + (i + 0.5) * (W - 0.16) / n, kind = kinds[i % kinds.length];
      if (kind === 'bird') {                                         // strelitzia / bird of paradise: tall paddle leaves
        for (let j = 0; j < 5; j++) {
          const a = j * 1.3 + rnd(), tilt = 0.25 + rnd() * 0.35, hgt = 0.7 + rnd() * 0.5;
          const stem = k.cyl('leafDark', x, 0, y0, y0 + hgt * 0.6, 0.008, 0.012, 6);
          stem.rotation.set(Math.sin(a) * tilt, 0, Math.cos(a) * tilt);
          const leaf = k.ball(j % 2 ? 'leaf' : 'leafDark', x + Math.cos(a) * tilt * hgt * 0.45, y0 + hgt * 0.75, Math.sin(a) * tilt * hgt * 0.3, 0.1, 1.1, 2.6, 0.12, 1);
          leaf.rotation.set(Math.sin(a) * tilt, a, Math.cos(a) * tilt);
        }
      } else if (kind === 'snake') {                                 // sansevieria: upright sword leaves
        for (let j = 0; j < 7; j++) {
          const a = j * 0.9, r = 0.02 + rnd() * 0.04, hgt = 0.35 + rnd() * 0.3;
          const s = k.cyl(j % 3 ? 'leafDark' : 'leafLight', x + Math.cos(a) * r, Math.sin(a) * r * 0.7, y0, y0 + hgt, 0.002, 0.025, 4);
          s.rotation.set(Math.sin(a) * 0.12, a, Math.cos(a) * 0.12); s.scale.z = 0.35;
        }
      } else {                                                       // monstera: broad round leaves on arching stems
        for (let j = 0; j < 5; j++) {
          const a = j * 1.25 + rnd(), r = 0.12 + rnd() * 0.08, hgt = 0.35 + rnd() * 0.25;
          const leaf = k.ball(j % 2 ? 'leaf' : 'leafLight', x + Math.cos(a) * r, y0 + hgt, Math.sin(a) * r * 0.6, 0.13, 1.2, 0.12, 1.0, 1);
          leaf.rotation.set(0.35 * Math.sin(a), a, 0.35 * Math.cos(a));
        }
      }
    }
  },

  // recessed soap niche seen from the room: darker tile-lined back, matte black trim around the opening,
  // LED strip tucked under the top edge (glows at night). The wall stays solid, so the depth is suggested only.
  niche(k, W, D, h) {
    const tr = 0.012;
    k.box('nicheBack', [-W / 2, W / 2], [0, h], [-D / 2, D / 2 - 0.004]);
    k.box('black', [-W / 2 - tr, W / 2 + tr], [h, h + tr], [-D / 2, D / 2]);
    k.box('black', [-W / 2 - tr, W / 2 + tr], [-tr, 0], [-D / 2, D / 2]);
    k.box('black', [-W / 2 - tr, -W / 2], [0, h], [-D / 2, D / 2]);
    k.box('black', [W / 2, W / 2 + tr], [0, h], [-D / 2, D / 2]);
    k.box('led', [-W / 2 + 0.02, W / 2 - 0.02], [h - 0.014, h - 0.004], [-D / 2, D / 2 - 0.002]);
  },

  // electric storage water heater, box type, wall-mounted (front at +z), two pipes down to the wall
  waterHeater(k, W, D, h) {
    k.box('white', [-W / 2, W / 2], [0, h], [-D / 2, D / 2], 0.03);
    k.box('steelDark', [-0.06, 0.06], [h * 0.55, h * 0.63], [D / 2 - 0.002, D / 2 + 0.004], 0.004);
    for (const x of [-0.08, 0.08]) k.cyl('steel', x, -D / 2 + 0.06, -0.14, 0, 0.011);
  },

  // wall-mounted split AC indoor unit (front at +z, louver at the bottom front)
  acIndoor(k, W, D, h) {
    k.box('white', [-W / 2, W / 2], [0, h], [-D / 2, D / 2], 0.03);
    k.box('ceramic', [-W / 2 + 0.01, W / 2 - 0.01], [h * 0.35, h - 0.02], [D / 2 - 0.005, D / 2 + 0.004], 0.01);
    k.box('charcoal', [-W / 2 + 0.04, W / 2 - 0.04], [0.02, 0.06], [D / 2 - 0.05, D / 2 - 0.01]);
    k.box('steelDark', [W / 2 - 0.1, W / 2 - 0.06], [h * 0.4, h * 0.4 + 0.012], [D / 2 + 0.004, D / 2 + 0.006]);
  },

  // split AC outdoor unit on a wall bracket, fan grille on the front
  acOutdoor(k, W, D, h) {
    k.box('white', [-W / 2, W / 2], [0, h], [-D / 2 + 0.03, D / 2], 0.015);
    const r = Math.min(h, W * 0.6) * 0.38, cx = -W * 0.12;
    k.torus('charcoal', cx, h / 2, D / 2 + 0.005, r, 0.012, 0);
    k.torus('charcoal', cx, h / 2, D / 2 + 0.005, r * 0.55, 0.008, 0);
    const disc = k.cyl('screen', 0, 0, 0, 0.01, r * 0.95, r * 0.95, 24); disc.rotation.x = Math.PI / 2; disc.position.set(cx, h / 2, D / 2 - 0.004);
    for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) k.box('black', [x - 0.015, x + 0.015], [-0.04, 0], [-D / 2, D / 2 + 0.05]);   // bracket arms
    k.box('steelDark', [W / 2 - 0.12, W / 2 - 0.02], [h * 0.2, h * 0.8], [D / 2 - 0.005, D / 2 + 0.003]);
  },

  sideTable(k, W, D, h, it) {
    const m = it.mat || 'teak', r = Math.min(W, D) / 2;
    k.cyl(m, 0, 0, h - 0.03, h, r, r, 28);
    k.cyl(m, 0, 0, 0.02, h - 0.03, 0.035, 0.05, 12);
    k.cyl(m, 0, 0, 0, 0.02, r * 0.6, r * 0.6, 24);
    k.cyl('ceramic', 0.05, 0, h, h + 0.09, 0.04, 0.035);
  },

  // floor lamp: round base, thin pole, drum shade; the shade glows in Malam (material with `emissive`),
  // the light itself is a `lights` entry
  floorLamp(k, W, D, h, it) {
    const r = Math.min(W, D) / 2;
    k.cyl('black', 0, 0, 0, 0.02, r * 0.7, r * 0.75, 24);
    k.cyl('black', 0, 0, 0.02, h - 0.12, 0.01, 0.01, 8);
    const shade = k.cyl(it.mat || 'shade', 0, 0, h - 0.32, h, r * 0.85, r, 28);
    shade.userData.lamp = true; shade.castShadow = false;
  },

  loungeChair(k, W, D, h, it) {
    const frame = it.frame || 'teak';
    legs4(k, frame, W, D, 0, 0.3, 0.03, 0.016, 0.014);
    k.box(frame, [-W / 2, W / 2], [0.28, 0.32], [-D / 2, D / 2], 0.008);
    k.box(it.mat || 'rattan', [-W / 2 + 0.03, W / 2 - 0.03], [0.32, 0.34], [-D / 2 + 0.03, D / 2 - 0.03]);
    k.box('linen', [-W / 2 + 0.04, W / 2 - 0.04], [0.34, 0.42], [-D / 2 + 0.08, D / 2 - 0.03], 0.04);
    const back = k.box(it.mat || 'rattan', [-W / 2 + 0.02, W / 2 - 0.02], [0.32, 0.78], [-D / 2, -D / 2 + 0.04], 0.01);
    back.rotation.x = -0.2;
    k.box('sage', [-0.14, 0.14], [0.42, 0.68], [-D / 2 + 0.08, -D / 2 + 0.2], 0.06).rotation.x = -0.2;
  },

  washer(k, W, D, h) {
    k.box('white', [-W / 2, W / 2], [0.02, h], [-D / 2, D / 2], 0.02);
    k.box('steel', [-W / 2 + 0.03, W / 2 - 0.03], [h - 0.1, h - 0.03], [D / 2, D / 2 + 0.006], 0.004);
    k.torus('charcoal', 0, h * 0.45, D / 2 + 0.01, Math.min(W, h) * 0.27, 0.025, 0);
    const glass = k.cyl('screen', 0, 0, 0, 0.012, Math.min(W, h) * 0.25, Math.min(W, h) * 0.25, 28);
    glass.rotation.x = Math.PI / 2; glass.position.set(0, h * 0.45, D / 2 + 0.004);
  },

  laundrySink(k, W, D, h, it) {
    const m = it.mat || 'terrazzo';
    for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) k.box(m, [x - 0.04, x + 0.04], [0, h - 0.25], [-D / 2 + 0.05, D / 2 - 0.05]);
    k.box(m, [-W / 2, W / 2], [h - 0.25, h], [-D / 2, D / 2], 0.02);
    k.box('steelDark', [-W / 2 + 0.05, W / 2 - 0.05], [h - 0.005, h + 0.001], [-D / 2 + 0.05, D / 2 - 0.05]);
    k.cyl('black', 0, -D / 2 + 0.03, h, h + 0.3, 0.012);
    k.box('black', [-0.012, 0.012], [h + 0.28, h + 0.3], [-D / 2 + 0.03, -D / 2 + 0.16]);
  },

  dryingRack(k, W, D, h) {
    for (const x of [-W / 2 + 0.02, W / 2 - 0.02]) {
      const a = k.box('steel', [x - 0.012, x + 0.012], [0, h * 1.05], [-0.012, 0.012]); a.position.z = -D / 4; a.rotation.x = 0.25;
      const b = k.box('steel', [x - 0.012, x + 0.012], [0, h * 1.05], [-0.012, 0.012]); b.position.z = D / 4; b.rotation.x = -0.25;
    }
    for (const z of [-D / 4, 0, D / 4]) k.rodX('steel', -W / 2, W / 2, h - Math.abs(z) * 0.5, z * 0.4, 0.008);
    const cols = ['cloth1', 'white', 'cloth3', 'sage', 'cloth2'];
    for (let i = 0; i < 5; i++) {
      const x = -W / 2 + 0.12 + i * (W - 0.24) / 4;
      k.box(cols[i], [x - 0.09, x + 0.09], [h - 0.45, h], [-0.005, 0.005]).position.z = (i % 2 ? -1 : 1) * D * 0.1;
    }
  },

  // ceiling hoist rack: five bars on two cross rails, hung from the canopy frame, with laundry
  hoistRack(k, W, D, h) {
    const st = 'steel', bars = 5, cols = ['white', 'cloth1', 'cloth3', 'white', 'sage', 'cloth2'];
    for (let i = 0; i < bars; i++) {
      const z = -D / 2 + 0.03 + i * (D - 0.06) / (bars - 1);
      k.rodX(st, -W / 2, W / 2, h, z, 0.009);
      for (let j = 0, x = -W / 2 + 0.08; x + 0.34 < W / 2; j++, x += 0.42) if ((i + j) % 2 === 0) {
        const l = Math.min(0.5 + ((i * 7 + j * 3) % 3) * 0.1, h - 0.1);
        k.box(cols[(i * 2 + j) % 6], [x, x + 0.34], [h - l, h + 0.01], [z - 0.011, z + 0.011]);
      }
    }
    for (const x of [-W / 2 + 0.14, W / 2 - 0.14]) {
      k.rodZ(st, x, h + 0.02, -D / 2, D / 2, 0.009);
      if (h > 1.5) k.cyl(st, x, 0, h, 2.9, 0.003, 0.003, 6);
    }
  },

  // retractable clothesline between two walls
  clothesline(k, W, D, h) {
    k.box('white', [W / 2 - 0.07, W / 2], [h - 0.06, h + 0.05], [-D / 2, D / 2], 0.02);
    for (const z of [-D / 2 + 0.05, 0, D / 2 - 0.05]) k.rodX('white', -W / 2, W / 2 - 0.07, h, z, 0.003);
  },

  // mihrab: green fabric panel inside an oak frame with an arched opening
  mihrab(k, W, D, h, it) {
    k.box(it.mat || 'mihrab', [-W / 2 + 0.02, W / 2 - 0.02], [0.02, h - 0.02], [-D / 2, D / 2 - 0.05]);
    const outer = new THREE.Shape();
    outer.moveTo(-W / 2, 0); outer.lineTo(W / 2, 0); outer.lineTo(W / 2, h); outer.lineTo(-W / 2, h); outer.closePath();
    const r = W / 2 - 0.07, spring = h - 0.12 - r;
    const hole = new THREE.Path();
    hole.moveTo(-r, 0.06); hole.lineTo(r, 0.06); hole.lineTo(r, spring);
    hole.absarc(0, spring, r, 0, Math.PI, false); hole.lineTo(-r, 0.06);
    outer.holes.push(hole);
    k.extrude(it.frame || 'oak', outer, 0.04, D / 2 - 0.05);
  },

  faucet(k, W, D, h) {
    k.box('black', [-0.04, 0.04], [0, h], [-D / 2, -D / 2 + 0.01], 0.004);
    k.rodZ('black', 0, h * 0.6, -D / 2, D / 2 + 0.12, 0.012);
    k.cyl('black', 0, D / 2 + 0.12, h * 0.6 - 0.05, h * 0.6, 0.014);
  },

  // ---------- bathroom fixtures & accessories: `z` of the item = mounting height, -D/2 = wall face, `mat` = finish
  // shower column. `model`: "zanru" (ZN652MPRI, maker's drawing) or "onda" (RS RENEW: arm, head and pole from the maker's
  // picture; mixer width and depth are estimates until the unit is measured). z = mixer axis, h = pole above it
  showerSet(k, W, D, h, it) {
    const m = it.mat || 'black', onda = it.model === 'onda', zb = -D / 2, ax = zb + 0.0775, hc = ax + (onda ? 0.35 : 0.37);
    const R = onda ? 0.1125 : 0.125, dr = 0.139, brk = onda ? 0.70 : 0.75;
    k.rodX(m, -0.1385, 0.1385, 0, ax, 0.0185);
    for (const x of [-0.075, 0.075]) { k.rodZ(m, x, 0, zb, ax, 0.014, 14); k.rodZ(m, x, 0, zb, zb + 0.02, 0.033, 24); }
    if (onda) {                                                   // spout on the left end, single lever on the right end
      k.box(m, [-0.155, -0.11], [-0.03, 0.02], [ax - 0.02, ax + 0.07], 0.008);
      k.rodX(m, 0.10, 0.145, 0, ax, 0.026); k.box(m, [0.115, 0.14], [-0.10, 0.01], [ax + 0.02, ax + 0.045], 0.006);
    }
    k.cyl(m, 0, ax, 0, h, 0.012);
    if (h < 0.8) return;                                          // cut view: only the mixer and the pole stub
    k.rodZ(m, 0, brk, zb, ax, 0.012, 14); k.rodZ(m, 0, brk, zb, zb + 0.02, 0.027, 24);
    k.rodZ(m, 0, h, ax, hc, 0.011); k.cyl(m, 0, hc, h - dr + 0.01, h, 0.012); k.cyl(m, 0, hc, h - dr, h - dr + 0.01, R, R, 40);
    k.rodX(m, -0.03, 0.06, 0.45, ax, 0.016); k.cyl(m, 0.05, ax + 0.03, 0.42, 0.60, 0.012); k.rodZ(m, 0.05, 0.63, ax + 0.025, ax + 0.05, 0.05, 28);
  },
  grabBar(k, W, D, h, it) {
    const m = it.mat || 'black', z = D / 2 - 0.016;
    k.rodX(m, -W / 2, W / 2, 0, z, 0.016);
    for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) { k.rodZ(m, x, 0, -D / 2, z, 0.014, 14); k.rodZ(m, x, 0, -D / 2, -D / 2 + 0.006, 0.036, 24); }
  },
  // rail with folded towels: `towels` [[x, width, material, drop front, drop back], ...]
  towelRail(k, W, D, h, it) {
    const m = it.mat || 'black', zb = -D / 2, zr = zb + 0.07;
    k.rodX(m, -W / 2, W / 2, 0, zr, 0.009);
    for (const x of [-W / 2 + 0.01, W / 2 - 0.01]) { k.rodZ(m, x, 0, zb, zr, 0.009, 14); k.rodZ(m, x, 0, zb, zb + 0.008, 0.024, 24); }
    for (const [x, w, t, a, b] of it.towels || []) {
      k.box(t, [x - w / 2, x + w / 2], [-a, 0.012], [zr + 0.009, zr + 0.026], 0.006);
      k.box(t, [x - w / 2, x + w / 2], [-b, 0.012], [zr - 0.026, zr - 0.009], 0.006);
      k.box(t, [x - w / 2, x + w / 2], [0, 0.02], [zr - 0.026, zr + 0.026], 0.008);
    }
  },
  // three swing arms on one pivot; `pivot` -1 / 1 = end of the rect, `ang` = degrees off the wall, `towels` = one material per arm
  swivelRack(k, W, D, h, it) {
    const m = it.mat || 'black', zb = -D / 2, p = it.pivot || -1, px = p * (W / 2 - 0.02), pz = zb + 0.035, L = W - 0.03;
    k.box(m, [px - 0.02, px + 0.02], [-0.075, 0.075], [zb, zb + 0.01], 0.003); k.cyl(m, px, pz, -0.07, 0.07, 0.008);
    (it.ang || [4, 24, 44]).forEach((deg, i) => {
      const a = deg * Math.PI / 180, y = 0.055 - i * 0.055, dx = -p * Math.cos(a), dz = Math.sin(a);
      const put = (q, w0, w1, y0, y1, off, t) => {
        const me = k.box(q, [-(w1 - w0) / 2, (w1 - w0) / 2], [y0, y1], [-t / 2, t / 2], 0.003), u = (w0 + w1) / 2;
        me.position.set(px + u * dx - off * dz, me.position.y, pz + u * dz + off * dx); me.rotation.y = -Math.atan2(dz, dx);
      };
      put(m, 0, L, y - 0.006, y + 0.006, 0, 0.012);
      const t = (it.towels || [])[i];
      if (t) { put(t, 0.03, L - 0.01, y - 0.60, y + 0.012, 0.015, 0.014); put(t, 0.03, L - 0.01, y - 0.54, y + 0.012, -0.015, 0.014); }
    });
  },
  wallHook(k, W, D, h, it) {                   // `n` pegs, on a slim plate when more than one
    const m = it.mat || 'black', zb = -D / 2, n = it.n || 1;
    if (n > 1) k.box(m, [-W / 2, W / 2], [-0.02, 0.02], [zb, zb + 0.012], 0.003);
    for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : -W / 2 + W * (i + 0.5) / n; k.rodZ(m, x, 0, zb, zb + 0.045, 0.007, 14); k.rodZ(m, x, 0, zb + 0.04, zb + 0.048, 0.013, 20); }
  },
  towelRing(k, W, D, h, it) {
    const m = it.mat || 'black', zb = -D / 2;
    k.rodZ(m, 0, 0, zb, zb + 0.05, 0.009, 14); k.rodZ(m, 0, 0, zb, zb + 0.008, 0.022, 24); k.rodX(m, -0.09, 0.09, -0.02, zb + 0.05, 0.006);
    k.box(it.towel || 'linen', [-0.075, 0.075], [-0.34, -0.008], [zb + 0.036, zb + 0.064], 0.006);
  },
  ledge(k, W, D, h, it) {                      // thin wall shelf, top at z; `rolls` = rolled towels, one material each
    k.box(it.mat || 'teak', [-W / 2, W / 2], [-0.022, 0], [-D / 2, D / 2], 0.003);
    (it.rolls || []).forEach((t, i) => k.rodZ(t, -W / 2 + 0.07 + i * 0.094, 0.045, -D / 2 + 0.005, D / 2 - 0.005, 0.045, 24));
    k.cyl('ceramic', W / 2 - 0.07, 0, 0, 0.09, 0.032, 0.036, 28);
  },
  toiletBrush(k, W, D, h, it) {
    const m = it.mat || 'black', zb = -D / 2, z = zb + 0.065;
    k.box(m, [-0.015, 0.015], [0.18, 0.21], [zb, zb + 0.05], 0.002); k.cyl(m, 0, z, 0, 0.22, 0.04, 0.04, 28); k.cyl(m, 0, z, 0.22, 0.42, 0.006); k.cyl(m, 0, z, 0.40, 0.42, 0.012);
  },
  squeegee(k, W, D, h, it) {
    const m = it.mat || 'black', zb = -D / 2;
    k.rodZ(m, 0, 0, zb, zb + 0.03, 0.006, 12); k.cyl(m, 0, zb + 0.03, -0.20, 0, 0.008); k.box(m, [-0.12, 0.12], [-0.225, -0.20], [zb + 0.02, zb + 0.04], 0.003);
  },
  bidetSeat(k, W, D, h, it) {                  // same rect as its toilet; washer bar + flat lever on the sitter's right hand
    const zs = -D / 2 + 0.24, m = it.mat || 'black';
    k.box('white', [-0.185, 0.185], [0.385, 0.435], [zs - 0.05, zs + 0.05], 0.012);
    k.box('white', [-0.215, -0.18], [0.39, 0.425], [zs - 0.03, zs + 0.1], 0.008);
    k.cyl(m, -0.2, zs + 0.04, 0.425, 0.44, 0.015, 0.014, 24); k.box(m, [-0.206, -0.194], [0.434, 0.444], [zs + 0.04, zs + 0.1], 0.003);
  },
  bathMat(k, W, D, h, it) { k.box(it.mat || 'linen', [-W / 2, W / 2], [0, h], [-D / 2, D / 2], 0.004); },
  showerStool(k, W, D, h, it) {
    const m = it.mat || 'white';
    k.box(m, [-W / 2, W / 2], [h - 0.03, h], [-D / 2, D / 2], 0.012);
    for (const x of [-W / 2 + 0.035, W / 2 - 0.035]) for (const z of [-D / 2 + 0.035, D / 2 - 0.035]) k.cyl(m, x, z, 0, h - 0.03, 0.013, 0.013, 16);
  },
  wudhuTap(k, W, D, h) {                       // gunmetal wall spout, quarter-turn lever on the right
    const g = 'gunmetal';
    k.rodZ(g, 0, 0, -D / 2, -D / 2 + 0.008, 0.028, 28);
    k.rodZ(g, 0, 0, -D / 2, D / 2, 0.011, 20);
    k.cyl(g, 0, D / 2 - 0.011, -0.03, 0.011, 0.011);
    k.rodZ(g, 0.085, 0, -D / 2, -D / 2 + 0.008, 0.028, 28);
    k.rodZ(g, 0.085, 0, -D / 2, -D / 2 + 0.05, 0.014, 20);
    k.box(g, [0.079, 0.091], [0, 0.065], [-D / 2 + 0.038, -D / 2 + 0.05], 0.004);
  },
  hoseTap(k, W, D, h) {
    k.rodZ('gunmetal', 0, 0, -D / 2, -D / 2 + 0.006, 0.024, 24);
    k.rodZ('gunmetal', 0, 0, -D / 2, D / 2, 0.01, 16);
    k.cyl('gunmetal', 0, D / 2 - 0.01, -0.05, 0.01, 0.011);
    k.box('gunmetal', [-0.005, 0.005], [0.01, 0.05], [-0.005, 0.005], 0.002);
  },
  wudhuStone(k, W, D, h) {                     // foot stone: top leans to the wall, two set-back legs
    const m = 'andesitBakar', t = 0.07, dr = 0.04;
    const top = k.box(m, [-W / 2, W / 2], [h - t - dr / 2, h - dr / 2], [-D / 2, D / 2], 0.006); top.rotation.x = -Math.atan(dr / D);
    for (const x of [-W / 2 + 0.05, W / 2 - 0.11]) k.box(m, [x, x + 0.06], [0, h - t - 0.02], [-D / 2 + 0.05, D / 2 - 0.05], 0.003);
  },
  slotDrain(k, W, D, h, it) {
    k.box(it.mat || 'gunmetal', [-W / 2, W / 2], [0, h], [-D / 2, D / 2], 0.002);
    for (let i = 0; i < 3; i++) k.box('black', [-W / 2 + 0.01, W / 2 - 0.01], [h, h + 0.001], [-D / 2 + 0.014 + i * 0.018, -D / 2 + 0.02 + i * 0.018]);
  },
  wudhuBench(k, W, D, h) {                     // tiled back upstand + end panel, slatted seat, open below
    const g = 'granitAbu', m = 'wpcJati', n = 4;
    k.box(g, [-W / 2, W / 2], [0, h - 0.03], [-D / 2, -D / 2 + 0.09], 0.003);
    k.box(g, [-W / 2, -W / 2 + 0.07], [0, h - 0.03], [-D / 2, D / 2 - 0.02], 0.003);
    k.box('black', [-W / 2 + 0.07, W / 2], [h - 0.06, h - 0.03], [D / 2 - 0.07, D / 2 - 0.04]);
    for (let i = 0; i < n; i++) { const w = (D - 0.008 * (n - 1)) / n, z = -D / 2 + i * (w + 0.008); k.box(m, [-W / 2, W / 2], [h - 0.03, h], [z, z + w], 0.005); }
  },
  wudhuShelf(k, W, D, h) {                     // teak ledge, two pegs + towels, LED line under the back edge
    k.box('wpcJati', [-W / 2, W / 2], [0, h], [-D / 2, D / 2], 0.005);
    const led = k.box('led', [-W / 2 + 0.03, W / 2 - 0.03], [-0.008, 0], [-D / 2 + 0.012, -D / 2 + 0.022]); led.userData.lamp = true; led.castShadow = false;
    for (const x of [-0.13, 0.13]) k.rodZ('wpcJati', x, -0.06, -D / 2, -D / 2 + 0.075, 0.009, 14);
    k.box('linen', [-0.13 - 0.075, -0.13 + 0.075], [-0.42, -0.05], [-D / 2 + 0.03, -D / 2 + 0.05], 0.008);
    k.box('sage', [0.13 - 0.075, 0.13 + 0.075], [-0.36, -0.05], [-D / 2 + 0.03, -D / 2 + 0.05], 0.008);
    k.cyl('ceramic', 0.17, 0, h, h + 0.035, 0.045, 0.03);
  },
  sunoko(k, W, D, h) {                         // slatted duckboard at the door
    const n = 6, w = (D - 0.012 * (n - 1)) / n;
    for (const x of [-W / 2 + 0.08, 0, W / 2 - 0.08]) k.box('wpcJati', [x - 0.02, x + 0.02], [0, h - 0.022], [-D / 2 + 0.02, D / 2 - 0.02]);
    for (let i = 0; i < n; i++) { const z = -D / 2 + i * (w + 0.012); k.box('wpcJati', [-W / 2, W / 2], [h - 0.022, h], [z, z + w], 0.004); }
  },
  steppingStone(k, W, D, h, it) {
    const s = k.cyl(it.mat || 'stone', 0, 0, 0, h, 0.5, 0.5, 9);
    s.scale.set(W, 1, D); s.rotation.y = (it.rect[0] * 7.3) % 3;
  },

  // glass balustrade with a slim top rail
  railing(k, W, D, h, it) {
    k.box('glass', [-W / 2, W / 2], [0.02, h - 0.03], [-0.006, 0.006]);
    k.box(it.mat || 'black', [-W / 2, W / 2], [h - 0.03, h], [-0.02, 0.02], 0.006);
    for (const x of [-W / 2 + 0.02, W / 2 - 0.02]) k.box(it.mat || 'black', [x - 0.015, x + 0.015], [0, h], [-0.015, 0.015]);
  },
};

// ---------------------------------------------------------------------------
// cars: an extruded side profile, so MPV and hatchback read as cars, not boxes
export function buildCar(c, M) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.3, metalness: 0.55, envMapIntensity: 0.9 });
  const glassM = M('carGlass'), tyre = M('tyre'), rim = M('steel'), dark = M('black');
  const L = c.length || 4.75, Wd = c.width || 1.85, H = c.height || 1.8;
  // profile in (z along length, y up); front of the car points to −z (toward the house in the carport)
  const s = new THREE.Shape();
  const p = [[-L / 2, 0.32], [-L / 2, 0.78], [-L / 2 + 0.12, 0.92], [-L / 2 + 1.05, 1.02], [-L / 2 + 1.9, H - 0.05],
             [L / 2 - 0.3, H - 0.02], [L / 2 - 0.05, H - 0.3], [L / 2, 0.9], [L / 2, 0.32]];
  s.moveTo(p[0][0], p[0][1]); for (const q of p.slice(1)) s.lineTo(q[0], q[1]); s.closePath();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: Wd - 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }), paint);
  body.rotation.y = -Math.PI / 2; body.position.x = (Wd - 0.12) / 2; g.add(body);   // shape x (length) → world z, front at −z
  // side windows (one long glass band each side) and windscreens
  const w = new THREE.Shape();
  const wp = [[-L / 2 + 1.2, 1.1], [-L / 2 + 1.92, H - 0.13], [L / 2 - 0.35, H - 0.13], [L / 2 - 0.14, 1.1]];
  w.moveTo(wp[0][0], wp[0][1]); for (const q of wp.slice(1)) w.lineTo(q[0], q[1]); w.closePath();
  for (const sx of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.ExtrudeGeometry(w, { depth: 0.01, bevelEnabled: false }), glassM);
    win.rotation.y = -Math.PI / 2; win.position.x = sx > 0 ? Wd / 2 + 0.012 : -Wd / 2 - 0.002; g.add(win);
  }
  for (const sx of [-1, 1]) for (const zc of [-L / 2 + 2.25, L / 2 - 1.05]) {         // B and C pillars split the glass band
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.02, H - 1.12, 0.1), paint);
    pil.position.set(sx * (Wd / 2 + 0.014), (1.1 + H - 0.13) / 2, zc); g.add(pil);
  }
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(Wd + 0.01, 0.12, L - 0.2), dark);  // dark lower trim
  skirt.position.set(0, 0.36, 0); g.add(skirt);
  const ws = new THREE.Mesh(new THREE.BoxGeometry(Wd - 0.22, 0.98, 0.02), glassM);         // windscreen on the sloped front
  ws.position.set(0, (1.02 + H) / 2 + 0.04, -L / 2 + 1.47 - 0.04); ws.rotation.x = 0.82; g.add(ws);
  const rw = new THREE.Mesh(new THREE.BoxGeometry(Wd - 0.25, 0.5, 0.02), glassM);          // rear window
  rw.position.set(0, H - 0.42, L / 2 + 0.03); rw.rotation.x = -0.07; g.add(rw);
  for (const sx of [-1, 1]) {                                                        // lights
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.04), M('white')); hl.position.set(sx * (Wd / 2 - 0.3), 0.82, -L / 2 - 0.07); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.04), M('tailLight')); tl.position.set(sx * (Wd / 2 - 0.08), 1.1, L / 2 + 0.07); g.add(tl);
  }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(Wd - 0.6, 0.2, 0.04), dark); grille.position.set(0, 0.6, -L / 2 - 0.07); g.add(grille);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const wz = z * (L / 2 - 0.85), wx = x * (Wd / 2 - 0.12);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.23, 24), tyre); t.rotation.z = Math.PI / 2; t.position.set(wx, 0.34, wz); g.add(t);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.24, 16), rim); r.rotation.z = Math.PI / 2; r.position.set(wx + x * 0.005, 0.34, wz); g.add(r);
  }
  g.position.set(c.c[0], 0, c.c[1]);
  g.rotation.y = c.rot || 0;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------------------------------------------------------------------------
// plants: layered foliage clusters instead of a single blob
export function buildPlant(p, M) {
  const g = new THREE.Group();
  const rnd = seeded(Math.round((p.c[0] * 31 + p.c[1] * 17) * 100));
  const leafMats = [M('leaf'), M('leafLight'), M('leafDark')];
  if (p.type === 'tree') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, p.h * 0.6, 8), M('trunk'));
    trunk.position.y = p.h * 0.3; g.add(trunk);
    for (let b = 0; b < 3; b++) {                                                     // branches
      const a = b * 2.1 + rnd();
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, p.h * 0.32, 6), M('trunk'));
      br.position.set(Math.cos(a) * 0.12, p.h * 0.62, Math.sin(a) * 0.12); br.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); g.add(br);
    }
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, rr = p.r * (0.2 + rnd() * 0.65);
      const y = p.h * (0.7 + rnd() * 0.25);
      const s = p.r * (0.35 + rnd() * 0.3);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), leafMats[i % 3]);
      m.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); m.scale.set(1, 0.7, 1); m.rotation.set(rnd(), rnd(), rnd()); g.add(m);
    }
  } else if (p.type === 'bamboo') {
    for (let i = 0; i < 6; i++) {
      const hh = 2.3 + rnd() * 0.9, dx = (rnd() - 0.5) * 0.18, dz = (rnd() - 0.5) * 0.14;
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, hh, 6), M('bambooCulm'));
      s.position.set(dx, hh / 2, dz); s.rotation.z = (rnd() - 0.5) * 0.08; g.add(s);
      for (let k = 0; k < 3; k++) {
        const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13 + rnd() * 0.08, 0), leafMats[(i + k) % 3]);
        lf.position.set(dx + (rnd() - 0.5) * 0.25, hh - 0.15 - k * 0.45, dz + (rnd() - 0.5) * 0.25); lf.scale.set(1, 1.7, 0.6); lf.rotation.y = rnd() * 3; g.add(lf);
      }
    }
  } else if (p.type === 'rhapis') {                                                    // lady palm: thin canes, fan leaves
    const fans = [[], [], []], xmin = p.wallX != null ? p.wallX - p.c[0] : -9, n = 11;
    for (let i = 0; i < n; i++) {
      const hh = p.h * (0.5 + 0.5 * ((i * 7) % n) / (n - 1)), a = rnd() * 6.28, rr = 0.03 + rnd() * 0.09;
      const bx = Math.cos(a) * rr, bz = Math.sin(a) * rr * 1.5, tx = bx + 0.05 + (rnd() - 0.4) * 0.12, tz = bz + (rnd() - 0.5) * 0.3;
      g.add(limb([bx, 0, bz], [tx, hh * 0.86, tz], 0.011, 0.009, M('leafDark')));
      for (let k = 0; k < 4; k++) {
        const t = 0.86 - k * 0.16, y = hh * t, az = a + k * 2.4 + rnd(), len = 0.2 + rnd() * 0.07;
        const px = bx + (tx - bx) * t / 0.86, pz = bz + (tz - bz) * t / 0.86, sx = px + Math.cos(az) * 0.13, sz = pz + Math.sin(az) * 0.13;
        for (let q = -3; q <= 3; q++) fans[(i + k) % 3].push({ at: [sx, y + 0.09, sz], az: az + q * 0.36, len: len * (1 - Math.abs(q) * 0.05), from: 0.95, to: 1.95, w: 0.034 });
      }
    }
    fans.forEach((f, i) => g.add(new THREE.Mesh(bladeGeo(f, 3, xmin), [M('leafDark'), M('leaf'), M('leafDark')][i])));
  } else if (p.type === 'liriope') {                                                   // lilyturf clump: arching grass-like leaves, a few flower spikes
    const l = [[], []];
    for (let i = 0; i < 64; i++) l[i % 2].push({ at: [(rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.06], az: rnd() * 6.28, len: p.h * (0.95 + rnd() * 0.45), from: 0.1 + rnd() * 0.35, to: 1.5 + rnd() * 0.7, w: 0.013 });
    l.forEach((f, i) => g.add(new THREE.Mesh(bladeGeo(f, 4, p.wallX != null ? p.wallX - p.c[0] : -9), M(i ? 'leaf' : 'leafDark'))));
    for (let i = 0; i < 3; i++) { const a = rnd() * 6.28; g.add(limb([0, 0, 0], [Math.cos(a) * 0.05, p.h * 0.95, Math.sin(a) * 0.05], 0.003, 0.003, M('leaf'))); g.add(limb([Math.cos(a) * 0.04, p.h * 0.75, Math.sin(a) * 0.04], [Math.cos(a) * 0.055, p.h * 1.08, Math.sin(a) * 0.055], 0.009, 0.005, M('lilac'))); }
  } else if (p.type === 'mondo') {                                                     // dwarf mondo strip: rows of small dense tufts
    const [x0, y0, x1, y1] = norm(p.strip), gap = p.mound ? 0.03 : 0.05, nx = Math.max(1, Math.round((x1 - x0) / gap)), ny = Math.round((y1 - y0) / (gap * 1.1)), l = [[], []];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * (x1 - x0) / nx + (rnd() - 0.5) * 0.02 - p.c[0], z = y0 + (j + 0.5) * (y1 - y0) / ny + (rnd() - 0.5) * 0.02 - p.c[1];
      let up = 0; if (p.mound) { const e = Math.hypot(x / ((x1 - x0) / 2), z / ((y1 - y0) / 2)); if (e > 1 || Math.hypot(x, z) < (p.clear || 0)) continue; up = p.mound * (1 - e * e); }   // low oval mound
      for (let k = 0; k < 9; k++) l[(i + j + k) % 2].push({ at: [x, up, z], az: rnd() * 6.28, len: p.h * (0.85 + rnd() * 0.5), from: 0.15 + rnd() * 0.4, to: 1.3 + rnd() * 0.6, w: 0.008 });
    }
    if (p.mound) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('soil')); m.scale.set((x1 - x0) / 2, p.mound, (y1 - y0) / 2); g.add(m); }
    l.forEach((f, i) => g.add(new THREE.Mesh(bladeGeo(f, 2), M(i ? 'leaf' : 'leafDark'))));
  } else if (p.type === 'rock') {
    const geo = new THREE.IcosahedronGeometry(p.r, 2), pos = geo.attributes.position, k = [rnd() * 6, rnd() * 6, rnd() * 6];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), s = 1 + 0.13 * Math.sin(x * 21 + k[0]) * Math.cos(z * 17 + k[1]) + 0.08 * Math.sin(y * 25 + k[2]);
      const [sx, sy, sz] = p.shape || [1, 0.72, 1.2]; pos.setXYZ(i, x * s * sx, y * s * sy, z * s * sz);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M('rock')); m.position.y = p.r * 0.35; g.add(m);
  } else if (p.type === 'niwaki') {                                                    // artificial cloud-pruned pine: S-shaped trunk, flat needle pads, wide side along the wall
    const k = p.r / 0.9, hk = p.h / 1.5, V = (x, y, z) => new THREE.Vector3(x, y * hk, -z * k);          // z: + = right when seen from the house
    const tube = (pts, r0, r1, n = 26) => { const c = new THREE.CatmullRomCurve3(pts), q = c.getPoints(n); for (let i = 0; i < n; i++) { const a = q[i], b = q[i + 1], w = 1 + 0.16 * Math.sin(i * 1.9) * (1 - i / n); g.add(limb(a.toArray(), b.toArray(), (r0 + (r1 - r0) * i / n) * w, (r0 + (r1 - r0) * (i + 1) / n) * w, M('pineBark'), 9)); } };
    tube([V(0, 0, 0), V(0.02, 0.16, 0.05), V(0, 0.34, 0.07), V(-0.02, 0.49, -0.05), V(0, 0.64, -0.21), V(0.01, 0.8, -0.25), V(0, 0.95, -0.15), V(-0.01, 1.08, 0.03), V(0, 1.27, 0.05)], 0.062, 0.024, 40);
    tube([V(-0.01, 1.07, 0.02), V(0, 1.12, 0.17), V(0.01, 1.03, 0.36), V(0, 0.95, 0.6), V(0, 0.89, 0.86)], 0.03, 0.01);
    tube([V(0, 0.98, -0.12), V(-0.01, 1.08, -0.24), V(0, 1.16, -0.36)], 0.02, 0.01, 12); tube([V(0, 0.84, -0.24), V(0.01, 0.86, -0.36), V(0, 0.87, -0.5)], 0.02, 0.01, 12);
    const pads = [[0.05, 1.36, 0.27, 0.13, 0.2], [0.03, 1.26, 0.3, 0.06, 0.19], [-0.36, 1.19, 0.26, 0.06, 0.18], [-0.27, 1.1, 0.19, 0.05, 0.16], [-0.46, 0.96, 0.27, 0.06, 0.19], [-0.4, 0.86, 0.29, 0.06, 0.2], [0.42, 1.14, 0.24, 0.05, 0.18], [0.5, 1.02, 0.29, 0.06, 0.2], [0.82, 0.92, 0.21, 0.05, 0.16]];
    const tufts = [[], [], []];
    for (const [cz, cy, a, t, d] of pads) {
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), M('needleDark')); blob.scale.set(d * 0.84, t * 0.6 * hk, a * 0.86 * k); blob.position.copy(V(0, cy - 0.006, cz)); g.add(blob);
      const n = Math.round(a * d * 4300);
      for (let i = 0; i < n; i++) {
        const an = i * 2.39996, rr = Math.pow((i + 0.5) / n, 0.42), wob = 0.9 + 0.12 * Math.sin(an * 3 + cz * 9), c = V(0, cy, cz);
        const px = Math.cos(an) * rr * d * wob, pz = Math.sin(an) * rr * a * k * wob, py = t * hk * (0.72 * Math.sqrt(Math.max(0, 1 - rr * rr)) - (rr > 0.9 ? 0.3 * rnd() : 0) + rnd() * 0.08);
        for (let q = 0; q < 9; q++) tufts[(i + (q > 6 ? 1 : 0)) % 3].push({ at: [c.x + px, c.y + py, c.z + pz], az: rr > 0.55 && q < 6 ? an + (rnd() - 0.5) * 1.7 : q * 0.7 + rnd(), len: 0.036 + rnd() * 0.022, from: 0.1 + rr * rr * 0.95 + rnd() * 0.45, to: 0.4 + rr * rr * 1.1 + rnd() * 0.5, w: 0.009 });
      }
    }
    tufts.forEach((f, i) => g.add(new THREE.Mesh(bladeGeo(f, 1), M(['needle', 'needleDark', 'needle'][i]))));
  } else if (p.type === 'fern') {                                                      // bird's nest fern: broad glossy fronds in a rosette
    const f = [[], []], n = 19; for (let i = 0; i < n; i++) f[i % 2].push({ at: [0, 0.01, 0], az: i * 2.4 + rnd() * 0.3, len: p.h * (0.95 + rnd() * 0.35), from: 0.25 + (i / n) * 0.55, to: 0.8 + (i / n) * 0.8, w: 0.085 });
    f.forEach((l, i) => g.add(new THREE.Mesh(bladeGeo(l, 5, p.wallX != null ? p.wallX - p.c[0] : -9), M(i ? 'leaf' : 'leafLight'))));
  } else if (p.type === 'pebbles') {                                                   // rounded river pebbles over a rect, left out inside `keep` circles [x, y, r]
    const [x0, y0, x1, y1] = norm(p.strip), parts = [[], [], []], st = p.size || 0.042, nx = Math.ceil((x1 - x0) / st), ny = Math.ceil((y1 - y0) / st), src = new THREE.IcosahedronGeometry(1, 1);
    const P = src.attributes.position;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5 + (j % 2 ? 0.25 : -0.25) + (rnd() - 0.5) * 0.5) * (x1 - x0) / nx, y = y0 + (j + 0.5 + (rnd() - 0.5) * 0.5) * (y1 - y0) / ny;
      if (x < x0 + 0.012 || x > x1 - 0.012 || (p.keep || []).some(([a, b, r]) => Math.hypot(x - a, y - b) < r)) continue;
      const a = rnd() * 3.14, L = st * (0.5 + rnd() * 0.2), W = L * (0.65 + rnd() * 0.2), T = L * (0.45 + rnd() * 0.15), dst = parts[Math.floor(rnd() * 3)], h = rnd() * 0.012;
      for (let v = 0; v < P.count; v++) { const u = P.getX(v), q = P.getY(v), w = P.getZ(v), ca = Math.cos(a), sa = Math.sin(a); dst.push([x - p.c[0] + u * L * ca - w * W * sa, h + q * T, y - p.c[1] + u * L * sa + w * W * ca, u * ca - w * sa, q * 1.4, u * sa + w * ca]); }
    }
    parts.forEach((l, i) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(l.flatMap((q) => q.slice(0, 3)), 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(l.flatMap((q) => q.slice(3)), 3)); geo.normalizeNormals();
      g.add(new THREE.Mesh(geo, M(['pebbleA', 'pebbleB', 'pebbleC'][i])));
    });
  } else if (p.type === 'raked') {                                                     // raked dry-garden gravel over the union of `areas`: rings around `islands` [x, y, rx, ry, ringWidth], straight lines elsewhere
    const st = p.step || 0.0085, wl = p.wave || 0.052, amp = p.amp || 0.0125, isl = p.islands || [], A = p.areas.map(norm);
    const X0 = Math.min(...A.map((a) => a[0])), Y0 = Math.min(...A.map((a) => a[1])), X1 = Math.max(...A.map((a) => a[2])), Y1 = Math.max(...A.map((a) => a[3]));
    const nx = Math.round((X1 - X0) / st), ny = Math.round((Y1 - Y0) / (st * 1.5)), dx = (X1 - X0) / nx, dy = (Y1 - Y0) / ny;
    const inside = (x, y) => A.some((a) => x >= a[0] - 1e-6 && x <= a[2] + 1e-6 && y >= a[1] - 1e-6 && y <= a[3] + 1e-6);
    const H = (x, y) => {
      let d = 9, w = 0; for (const [a, b, rx, ry, rw] of isl) { const q = Math.hypot((x - a) / rx, (y - b) / ry), e = (q - 1) * Math.min(rx, ry) * (0.5 + 0.5 * Math.max(rx, ry) / Math.min(rx, ry)); if (e - rw < d - w) { d = e; w = rw; } }
      const v = d < w ? d : x - X0, r = Math.abs(((v / wl) % 1 + 1) % 1 - 0.5) * 2;                              // sharp furrow, round ridge
      return amp * (Math.pow(r, 0.7) * 2 - 1) + (rnd() - 0.5) * 0.0022;
    };
    const P = [], hs = new Float32Array((nx + 1) * (ny + 1)); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) hs[j * (nx + 1) + i] = H(X0 + i * dx, Y0 + j * dy);
    const idx = [], C = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { P.push(X0 + i * dx - p.c[0], hs[j * (nx + 1) + i], Y0 + j * dy - p.c[1]); C.push((X0 + i * dx) / 0.4, (Y0 + j * dy) / 0.4); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (inside(X0 + (i + 0.5) * dx, Y0 + (j + 0.5) * dy)) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(C, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, M(p.mat || 'zenGravel')));
  } else if (p.type === 'streetTree') {                                                // broad multi-stemmed shade tree with leaf whorls at the branch tips
    const R = p.r, H = p.h, off = p.lean || 0, nodes = [], leaves = [[], [], []];
    const tips = []; for (let i = 0; tips.length < 360 && i < 6000; i++) {
      const u = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1], d = Math.hypot(...u);
      if (d > 1 || d < 0.35) continue;
      const t = [off + u[0] * R, H - 0.35 - R * 0.95 + u[1] * R * 0.95, u[2] * R];
      const wx = t[0] + p.c[0];                                                        // kept clear of the garden roof and the house wall
      if (p.clear && ((wx > p.clear.x - 0.35 && t[1] < p.clear.z + 0.35) || wx > p.clear.max)) continue;
      tips.push(t);
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + rnd() * 0.5, r0 = 0.06, r1 = R * (0.3 + rnd() * 0.12), kn = [off * 0.4 + Math.cos(a) * r1 * 0.45, H * 0.27 + rnd() * 0.15, Math.sin(a) * r1 * 0.45], tp = [off * 0.8 + Math.cos(a) * r1, H * (0.5 + rnd() * 0.08), Math.sin(a) * r1];
      if (p.clear && tp[0] + p.c[0] > p.clear.x - 0.2) tp[0] = p.clear.x - 0.2 - p.c[0];
      g.add(limb([Math.cos(a) * r0, 0, Math.sin(a) * r0], kn, 0.085, 0.06, M('bark'))); g.add(limb(kn, tp, 0.06, 0.035, M('bark')));
      nodes.push(kn, tp);
    }
    for (const t of tips) {
      let best = nodes[1], bd = 1e9; for (const q of nodes) { const d = Math.hypot(q[0] - t[0], (q[1] - t[1]) * 0.8, q[2] - t[2]) + (q[1] > t[1] ? 0.8 : 0); if (d < bd) { bd = d; best = q; } }
      g.add(limb(best, t, 0.02, 0.008, M('bark'), 5));
      const s = rnd() * 6.28, k = Math.floor(rnd() * 3);
      for (let i = 0; i < 12; i++) leaves[(k + (i > 8 ? 1 : 0)) % 3].push({ at: t, az: s + i * 2.4, len: 0.3 + rnd() * 0.13, from: 0.35 + (12 - i) * 0.07, to: 1.2 + (12 - i) * 0.09, w: 0.1 });
    }
    leaves.forEach((f, i) => g.add(new THREE.Mesh(bladeGeo(f, 3), leafMats[i])));
  } else {
    const r = p.r || 0.3;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rnd(), rr = i === 0 ? 0 : r * 0.45;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (i === 0 ? 0.75 : 0.55), 1), leafMats[i % 3]);
      m.position.set(Math.cos(a) * rr, r * (i === 0 ? 0.75 : 0.5), Math.sin(a) * rr); m.scale.y = 0.8; g.add(m);
    }
  }
  g.position.set(p.c[0], p.z || 0, p.c[1]);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// Many arching leaf blades in one geometry. Each: at [x, y, z], az (heading), len, from/to (angle off vertical at base/tip), w (width).
function bladeGeo(list, seg = 3, xmin = -99) {
  const P = [], N = [];
  for (const b of list) {
    const ca = Math.cos(b.az), sa = Math.sin(b.az), L = [], Rr = [], nn = [];
    let [x, y, z] = b.at;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, th = b.from + (b.to - b.from) * t, hw = b.w / 2 * (i === seg ? 0.04 : Math.sin(Math.PI * (0.22 + 0.6 * t)));
      L.push([Math.max(xmin, x - sa * hw), y, z + ca * hw]); Rr.push([Math.max(xmin, x + sa * hw), y, z - ca * hw]);
      nn.push([-Math.cos(th) * ca * 0.6, 0.45 + Math.sin(th) * 0.6, -Math.cos(th) * sa * 0.6]);
      x += Math.sin(th) * ca * b.len / seg; y += Math.cos(th) * b.len / seg; z += Math.sin(th) * sa * b.len / seg;
    }
    for (let i = 0; i < seg; i++) for (const [q, m] of [[[L[i], Rr[i], L[i + 1]], [i, i, i + 1]], [[Rr[i], Rr[i + 1], L[i + 1]], [i, i + 1, i + 1]]])
      for (const o of [[0, 1, 2], [0, 2, 1]]) for (const v of o) { P.push(...q[v]); N.push(...nn[m[v]]); }     // both faces, same normal
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.normalizeNormals();
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
  return geo;
}
// tapered round limb between two points
function limb(a, b, r0, r1, mat, n = 7) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), n), mat);
  m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

function norm([a, b, c, d]) { return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; }
function seeded(seed) { let a = seed >>> 0 || 1; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
