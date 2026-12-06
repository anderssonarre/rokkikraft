// Flyttar flaggposter och byggnader till de nya banorna (samma läge längs varvet och samma sida), fritt från vägarna
globalThis.window = { location: { search: '' }, addEventListener() { } }; globalThis.document = {}; globalThis.localStorage = { getItem() { return null; }, setItem() { } };
import fs from 'fs';
const T = await import('/home/claude/rokkikraft/js/track.js');
const OLD = JSON.parse(fs.readFileSync('/tmp/trk/oldmap.json')), G = JSON.parse(fs.readFileSync('/tmp/trk/geo.json'));
for (const id of Object.keys(G)) {
  const k = T.getTrack(id), J = k.joker, n = k.n, old = OLD[id];
  const clear = (x, z, r) => { for (let i = 0; i < n; i++) if (Math.hypot(x - k.X[i], z - k.Z[i]) < k.HW[i] + r) return false;
    for (let q = 0; q < J.JM; q++) if (Math.hypot(x - J.JX[q], z - J.JZ[q]) < J.w / 2 + r) return false; return true; };
  const placed = [];
  const place = (f, lat, r, minOff) => { const i = k.w(Math.round(f * n)), sg = Math.sign(lat) || 1;
    for (const s of [sg, -sg]) for (let d = Math.max(Math.abs(lat), k.hwAt(i) + minOff); d < k.hwAt(i) + minOff + 40; d += 2) { const [x, z] = k.point(i, s * d);
      if (clear(x, z, r) && placed.every(p => Math.hypot(p[0] - x, p[1] - z) > p[2] + r + 2)) { placed.push([x, z, r]); return [Math.round(x * 10) / 10, Math.round(z * 10) / 10]; } }
    return null; };
  const posts = [], bld = [];
  for (const p of old.posts) { const q = place(p.f, p.lat, 2.5, 3.5); if (q) posts.push({ n: p.n, x: q[0], z: q[1] }); }
  for (const b of old.buildings) { const r = Math.hypot(b.sx, b.sz) / 2 + 2.5, q = place(b.f, b.lat, r, 4 + r); if (q) { const { f, lat, ...rest } = b; bld.push({ ...rest, x: q[0], z: q[1] }); } }
  G[id].posts = posts; G[id].buildings = bld;
  console.log(id, 'posts', posts.length + '/' + old.posts.length, 'bld', bld.length + '/' + old.buildings.length);
}
fs.writeFileSync('/tmp/trk/geo.json', JSON.stringify(G));
