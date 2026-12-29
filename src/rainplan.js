// Site plan of gutters, downpipes and underground drains (finishing guide). Positions come from `rainwater` and `drains` in house.json.
import { planSVG } from './plan.js';
const COL = { hujan: '#2468A8', bekas: '#C8641E' };
export const RAIN_LABELS = [
  ['Talang timur 20 × 15 cm', [8.85, 3.6]], ['Pipa turun timur Ø4"', [8.42, 8.66]], ['Talang barat ±15 cm', [1.31, 2.1]], ['Pipa turun barat Ø4"', [2.3, 3.9]],
  ['Talang + pipa atap taman Ø3"', [0.17, 8.1]], ['Talang + pipa kanopi carport Ø3"', [2.65, 13.5]], ['Sumur resapan Ø1 m, dalam ±3 m', [1, 10.3]],
  ['Luapan sumur ke saluran depan Ø4"', [1, 12.8]], ['Air hujan belakang Ø3", ke saluran samping', [6, 0.5]], ['Air bekas Ø4", ke saluran samping', [5.6, 1.3]],
];
export function rainPlanSVG(data) {
  const { gutters, pipes, ground, well } = data.rainwater, out = [];
  const path = (pts, c, w, dash = '') => out.push(`<polyline points="${pts.map(([x, y]) => `${x},${y}`).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"${dash && ` stroke-dasharray="${dash}"`}/>`);
  out.push('<rect x="-0.1" y="-0.1" width="9.2" height="14.2" fill="#fff" opacity="0.55"/>');
  for (const { rect: [a, b, c, d] } of gutters) out.push(`<rect x="${a}" y="${b}" width="${c - a}" height="${d - b}" fill="#9CC7E8" stroke="${COL.hujan}" stroke-width="0.03"/>`);
  for (const g of ground) path(g.pts, COL.hujan, g.d * 0.022, '0.22 0.1');
  for (const l of data.drains.lines) path(l.pts, COL[l.kind], l.d * 0.022, '0.22 0.1');
  for (const n of data.drains.nodes) out.push(`<rect x="${n.at[0] - n.size / 2}" y="${n.at[1] - n.size / 2}" width="${n.size}" height="${n.size}" fill="#fff" stroke="${n.at[1] > 0.9 ? COL.bekas : COL.hujan}" stroke-width="0.04"/>`);
  for (const p of pipes) { const [x, y] = p.pts.at(-1); out.push(`<circle cx="${x}" cy="${y}" r="0.13" fill="#fff" stroke="${COL.hujan}" stroke-width="0.07"/>`); }
  out.push(`<circle cx="${well.at[0]}" cy="${well.at[1]}" r="${well.d / 2}" fill="#D3E6F5" stroke="${COL.hujan}" stroke-width="0.05"/>`);
  RAIN_LABELS.forEach(([, [x, y]], i) => out.push(`<circle cx="${x}" cy="${y}" r="0.21" fill="${i === 9 ? COL.bekas : COL.hujan}"/><text x="${x}" y="${y + 0.09}" font-size="0.25" font-weight="700" fill="#fff" text-anchor="middle">${i + 1}</text>`));
  RAIN_LABELS.forEach(([t], i) => {
    const x = -1.2 + (i > 4 ? 6 : 0), y = 16.35 + (i % 5) * 0.52;
    out.push(`<circle cx="${x}" cy="${y}" r="0.19" fill="${i === 9 ? COL.bekas : COL.hujan}"/><text x="${x}" y="${y + 0.08}" font-size="0.22" font-weight="700" fill="#fff" text-anchor="middle">${i + 1}</text><text x="${x + 0.32}" y="${y + 0.09}" font-size="0.25" fill="#232220">${t}</text>`);
  });
  out.push('<text x="-1.2" y="19.05" font-size="0.22" fill="#6B665E">Garis putus-putus = pipa di bawah tanah. Kotak = bak lemak, bak kontrol, floor drain.</text><text x="-1.2" y="19.35" font-size="0.22" fill="#6B665E">Jalan samping di kiri, jalan depan di bawah.</text>');
  return planSVG(data, 'lt1').replace(/<text[^>]*>skala [^<]*<\/text>/, '').replace(/viewBox="(\S+) (\S+) (\S+) \S+" width="\S+" height="\S+"/, 'viewBox="$1 $2 $3 21.1" width="1240" height="2110"').replace(/<\/svg>\s*$/, out.join('\n') + '</svg>');
}
