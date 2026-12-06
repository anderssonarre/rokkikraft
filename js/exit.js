// Utkörning efter målgång och depåområdet (depå = grusplan med teamens depåplatser i rader längs körgångar).
// Efter mållinjen kör bilarna till slutet av målrakan, svänger av banan i en U-sväng och kör tillbaka på en mindre väg
// vid sidan av banan. Bredvid mållinjen står en funktionär vid STOP-skylten som visar straffet; sedan fortsätter vägen till
// depåplanen där varje bil kör ända fram till sitt teams depåplats. Före start kör bilarna samma väg från depån upp på
// startsträckan till startrutorna (formationen). Banor kan ange var depån ligger (data.js: paddock), annars letar koden
// upp en ledig plats bakom startområdet på banans utsida. Allt kontrolleras mot andra banpartier, byggnader och flaggposter.

export const EXIT = { hw: 2.6, step: 0.5, vTurn: 6.2, vRoad: 8.5, vField: 5, vSlot: 2.2, vForm: 9, aBrake: 6.5, aHard: 11, aStop: 2.8, aGo: 2.4, aLat: 3.2, gap: 7.5, dwell: 2.8, dwellClean: 1.0, slotW: 14, rowOff: 6.5 };

const ss = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
// mjuk kurva (Catmull-Rom) genom punkterna, samplad var step:e meter
function spline(V, step = EXIT.step) {
  if (V.length < 2) return V.map(p => ({ x: p.x, z: p.z }));
  const out = [], E = [V[0], ...V, V[V.length - 1]];
  for (let k = 1; k < E.length - 2; k++) { const a = E[k], b = E[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), m = Math.max(1, Math.ceil(L / step));
    for (let q = 0; q < m; q++) { const t = q / m; out.push({ x: cr(E[k - 1].x, a.x, b.x, E[k + 2].x, t), z: cr(E[k - 1].z, a.z, b.z, E[k + 2].z, t) }); } }
  out.push({ x: V[V.length - 1].x, z: V[V.length - 1].z }); return out;
}
const cumOf = P => { const c = [0]; for (let k = 1; k < P.length; k++) c.push(c[k - 1] + Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z)); return c; };
function along(P, cum, u) {
  const n = P.length; if (n < 2) return [P[0].x, P[0].z, 0];
  if (u <= 0) { const a = P[0], b = P[1]; return [a.x, a.z, Math.atan2(b.z - a.z, b.x - a.x)]; }
  let lo = 0, hi = n - 1; if (u >= cum[hi]) { const a = P[hi - 1], b = P[hi]; return [b.x, b.z, Math.atan2(b.z - a.z, b.x - a.x)]; }
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= u) lo = m; else hi = m; }
  const a = P[lo], b = P[hi], t = (u - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
  return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, Math.atan2(b.z - a.z, b.x - a.x)];
}

// bdAt(x, z): avstånd till närmaste körbara yta (huvudspår, lisälenkki, startfålla); bdTrack: samma utan startfållan
export function buildExit(trk, bdAt, bdTrack = bdAt) {
  const { n, ds, w } = trk, f0 = trk.finishIdx || 0, V = trk.verge || 4.5, H = EXIT.hw, out = trk.outSign || 1, hint = trk.paddock || {};
  const i0 = w(Math.round(f0)), T0 = { x: trk.TX[i0], z: trk.TZ[i0] }, N0 = { x: trk.NX[i0], z: trk.NZ[i0] }, O = { x: trk.X[i0], z: trk.Z[i0] };
  const frame = (back, lat) => ({ x: O.x - T0.x * back + N0.x * out * lat, z: O.z - T0.z * back + N0.z * out * lat }); // målramen: bakåt längs rakan, lat > 0 = banans utsida
  const blocked = (x, z, m = 1.5) => (trk.buildings || []).some(b => Math.abs(x - b.x) < b.sx / 2 + m && Math.abs(z - b.z) < b.sz / 2 + m)
    || (trk.posts || []).some(p => Math.hypot(x - p.x, z - p.z) < 2.5 + m);
  const nearIdx = (x, z) => { let bi = 0, bd = 1e18; for (let i = 0; i < n; i += 2) { const d = (trk.X[i] - x) ** 2 + (trk.Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; };
  const yAt = (x, z) => trk.yAt ? trk.yAt(nearIdx(x, z)) : 0;
  // var målrakan tar slut: första kurvan efter mål (bilarna svänger av strax innan den)
  const autoExit = () => { for (let m = 30; m <= 120; m += 2) { const i = Math.round(f0 + m / ds); let k = 0; for (let q = 0; q <= 24 / ds; q++) k = Math.max(k, Math.abs(trk.K[w(i + q)])); if (k > 1 / 70) return Math.max(30, m - 6); } return 100; };
  const exits = [...new Set([hint.exitM, autoExit(), 45, 30, 70, 100].filter(Boolean))];

  // U-svängen och vägen tillbaka längs rakan förbi mållinjen (där funktionären står)
  const roadBack = (side, extra, exitM) => {
    const e = f0 + exitM / ds, hwE = trk.hwAt(Math.round(e)), a = hwE - 1.3, D = hint.D && extra === 12 ? hint.D : Math.max(hwE + V + extra, a + 12), R = (D - a) / 2, P = []; let lastDir = null;
    const push = (s, l, chk) => { const [x, z] = trk.point(s, l); if (chk && (bdAt(x, z) < Math.min(Math.abs(l) - trk.hwAt(Math.round(s)) - 0.8, H + 1.5) || blocked(x, z))) return false;
      if (P.length) { const q = P[P.length - 1], dx = x - q.x, dz = z - q.z, L = Math.hypot(dx, dz); if (L < 0.05) return true; const d = [dx / L, dz / L];
        if (lastDir && d[0] * lastDir[0] + d[1] * lastDir[1] < 0.6) return false; lastDir = d; }
      P.push({ x, z }); return true; };
    const nT = Math.ceil(Math.PI * R / EXIT.step);
    for (let k = 0; k <= nT; k++) { const th = Math.PI * k / nT; if (!push(e + R * Math.sin(th) / ds, side * (a + R * (1 - Math.cos(th))), th > 1.1)) return null; }
    const iTurn = P.length - 1, nB = Math.ceil(exitM / EXIT.step);
    for (let k = 1; k <= nB; k++) if (!push(e - exitM * k / nB / ds, side * D, true)) return null;
    const iOff = P.length - 1, lo = side * D + H + 1.0, [ox, oz] = trk.point(f0, lo), [sx, sz] = trk.point(f0 + 3 / ds, lo + 0.4);
    if (bdAt(ox, oz) < 1.5 || blocked(ox, oz, 0.3)) return null;
    return { side, D, e, a, R, exitM, P, iTurn, iOff, off: { x: ox, z: oz, face: Math.atan2(-trk.NX[i0] + 0.75 * trk.TX[i0], -trk.NZ[i0] + 0.75 * trk.TZ[i0]) }, stop: { x: sx, z: sz, ry: Math.atan2(trk.TX[i0], trk.TZ[i0]) } };
  };
  // depåplanen: rektangel med körgångar på längden och depåplatser på båda sidor om varje gång
  const fieldAt = (c, ang, L, W) => { const ux = Math.cos(ang), uz = Math.sin(ang); return { x: c.x, z: c.z, ux, uz, vx: -uz, vz: ux, L, W }; };
  const inField = (F, x, z, m = 0) => { const dx = x - F.x, dz = z - F.z, u = dx * F.ux + dz * F.uz, v = dx * F.vx + dz * F.vz; return Math.abs(u) < F.L / 2 + m && Math.abs(v) < F.W / 2 + m; };
  const fieldOk = F => { for (let u = -F.L / 2 - 3; u <= F.L / 2 + 3; u += 4) for (let v = -F.W / 2 - 3; v <= F.W / 2 + 3; v += 4) { const x = F.x + F.ux * u + F.vx * v, z = F.z + F.uz * u + F.vz * v;
    if (bdTrack(x, z) < 3.5 || (Math.abs(u) <= F.L / 2 && Math.abs(v) <= F.W / 2 && bdAt(x, z) < 0.5) || blocked(x, z, 1)) return false; } return true; }; // får ligga intill startfållan (därifrån kör bilarna till start)
  const roadTo = (rb, F, vias) => {
    const R0 = rb.P[rb.P.length - 1], R1f = frame(22, rb.side === out ? rb.D : -rb.D), R1 = [R1f.x, R1f.z], es = ((R0.x - F.x) * F.ux + (R0.z - F.z) * F.uz) >= 0 ? 1 : -1;
    const E = { x: F.x + F.ux * es * (F.L / 2 + 2), z: F.z + F.uz * es * (F.L / 2 + 2) }, Eo = { x: E.x + F.ux * es * 14, z: E.z + F.uz * es * 14 };
    const pts = spline([R0, { x: R1[0], z: R1[1] }, ...vias, Eo, E]);
    for (const p of pts.slice(8)) if (bdTrack(p.x, p.z) < H + 1.2 || blocked(p.x, p.z, 0.8) || (inField(F, p.x, p.z, -1) && Math.hypot(p.x - E.x, p.z - E.z) > 3)) return null;
    for (let k = 2; k < pts.length; k++) { const a = pts[k - 2], b = pts[k - 1], c = pts[k], d1 = Math.atan2(b.z - a.z, b.x - a.x), d2 = Math.atan2(c.z - b.z, c.x - b.x);
      if (Math.abs(Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1))) > 0.5) return null; } // inga tvära knyckar
    return { pts: pts.slice(1), es, E };
  };
  // Banans egen returväg och depåplan, spårade ur flygbilden: exit = vägen från banan (efter mål) genom U-svängen,
  // förbi mållinjen och fram till depåplanens kant; field = planen (mitt, vinkel, längd, bredd)
  if (hint.exit && hint.field) { const ex = fromHint(trk, hint, { f0, i0, T0, N0, O, out, H, V, yAt }); if (ex) return ex; }
  const tries = [];
  if (hint.back != null) tries.push({ back: hint.back, lat: hint.lat, ang: hint.ang || 0, L: hint.L || 70, W: hint.W || 40, vias: (hint.via || []).map(([b, l]) => frame(b, l)) });
  for (const [L, W] of [[70, 56], [64, 46], [58, 44]]) for (const back of [85, 110, 65, 140, 50, 170, 30, 200]) for (const lat of [34, 46, 60, 78, 100]) for (const ang of [0, Math.PI / 2]) tries.push({ back, lat, ang, L, W, vias: [] });
  for (const exitM of exits) for (const side of [out, -out]) for (const extra of [12, 9, 15, 18]) {
    const rb = roadBack(side, extra, exitM); if (!rb) continue;
    for (const t of tries) {
      if (side !== out && t === tries[0] && hint.back != null) continue; // banans egen depå gäller bara på den angivna sidan
      const c = frame(t.back, side === out ? t.lat : -t.lat), F = fieldAt(c, Math.atan2(-T0.z, -T0.x) + t.ang, t.L, t.W);
      if (!fieldOk(F)) continue; const rt = roadTo(rb, F, t.vias); if (!rt) continue;
      return finish(trk, rb, F, rt, yAt);
    }
    // ingen plats för en depåplan: vägen slutar en bit efter funktionären som förut
    const tail = []; for (let k = 1; k <= 50; k++) { const [x, z] = trk.point(f0 - k * EXIT.step / ds, side * rb.D); if (bdAt(x, z) < H + 1.5 || blocked(x, z)) break; tail.push({ x, z }); }
    if (tail.length >= 16) return finish(trk, rb, null, { pts: tail, es: 1, E: tail[tail.length - 1] }, yAt);
  }
  return null;
}

function fromHint(trk, hint, { f0, i0, T0, N0, O, H, yAt }) {
  const Q = hint.exit.map(([x, z]) => ({ x, z })), l0 = trk.locateFull(Q[0].x, Q[0].z), side = Math.sign(l0.lat) || 1;
  const e = l0.i + l0.f, a = Math.min(Math.abs(l0.lat), trk.hwAt(l0.i) - 1.3), [sx0, sz0] = trk.point(e, side * a);
  const P = spline([{ x: sx0, z: sz0 }, ...Q]);
  // U-svängen är klar när vägen pekar bakåt längs banan
  const te = { x: trk.TX[trk.w(e)], z: trk.TZ[trk.w(e)] }; let iTurn = Math.round(P.length / 4);
  for (let k = 1; k < P.length; k++) { const dx = P[k].x - P[k - 1].x, dz = P[k].z - P[k - 1].z, L = Math.hypot(dx, dz) || 1; if ((dx * te.x + dz * te.z) / L < -0.5) { iTurn = k; break; } }
  // funktionären: där vägen passerar mållinjen (vid sidan av banan)
  let iOff = -1, bo = 1e9; const hw0 = trk.hwAt(i0);
  for (let k = iTurn; k < P.length; k++) { const dx = P[k].x - O.x, dz = P[k].z - O.z, al = Math.abs(dx * T0.x + dz * T0.z), lat = Math.abs(dx * N0.x + dz * N0.z); if (lat > hw0 + 4 && lat < 75 && al + 0.15 * lat < bo) { bo = al + 0.15 * lat; iOff = k; } }
  if (iOff < 0 || bo > 35) iOff = Math.min(P.length - 1, iTurn + 20);
  const po = P[iOff], pn = P[Math.min(P.length - 1, iOff + 1)], pp = P[Math.max(0, iOff - 1)], tx = pn.x - pp.x, tz = pn.z - pp.z, tl = Math.hypot(tx, tz) || 1;
  // utåt = bort från banan
  let nx = -tz / tl, nz = tx / tl; if ((po.x - O.x) * nx + (po.z - O.z) * nz < 0) { nx = -nx; nz = -nz; }
  const off = { x: po.x + nx * (H + 1), z: po.z + nz * (H + 1), face: Math.atan2(-nx + 0.75 * tx / tl, -nz + 0.75 * tz / tl) };
  const ps = P[Math.max(0, iOff - 6)], stop = { x: ps.x + nx * (H + 1.4), z: ps.z + nz * (H + 1.4), ry: Math.atan2(tx / tl, tz / tl) };
  const D = Math.abs((po.x - O.x) * N0.x + (po.z - O.z) * N0.z), exitM = (((e - f0) % trk.n + trk.n) % trk.n) * trk.ds;
  const f = hint.field, ang = f.ang, F = { x: f.x, z: f.z, ux: Math.cos(ang), uz: Math.sin(ang), vx: -Math.sin(ang), vz: Math.cos(ang), L: f.L, W: f.W };
  const E = P[P.length - 1], es = ((E.x - F.x) * F.ux + (E.z - F.z) * F.uz) >= 0 ? 1 : -1;
  const rb = { side, D, e, a, R: 0, exitM, P: P.slice(0, iOff + 1), iTurn, iOff, off, stop };
  const ex = finish(trk, rb, F, { pts: P.slice(iOff + 1), es, E }, yAt); ex.hinted = true; return ex;
}

function finish(trk, rb, F, rt, yAt) {
  const P = [...rb.P, ...rt.pts], cum = cumOf(P);
  for (const p of P) p.y = yAt(p.x, p.z);
  const ex = { side: rb.side, D: rb.D, e: rb.e, a: rb.a, R: rb.R, exitM: rb.exitM, pts: P, cum, L: cum[cum.length - 1], gTurn: cum[rb.iTurn], gOff: cum[rb.iOff] - 0.4, gEnd: cum[cum.length - 1],
    off: { ...rb.off, y: yAt(rb.off.x, rb.off.z) }, stop: { ...rb.stop, y: yAt(rb.stop.x, rb.stop.z) }, field: null, slots: [] };
  if (F) { F.y = yAt(F.x, F.z); F.es = rt.es; F.E = rt.E; ex.field = F; ex.slots = makeSlots(F); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const grow = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  for (const p of P) grow(p.x, p.z); if (F) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) grow(F.x + F.ux * u * F.L / 2 + F.vx * v * F.W / 2, F.z + F.uz * u * F.L / 2 + F.vz * v * F.W / 2);
  ex.box = [x0 - 9, x1 + 9, z0 - 9, z1 + 9];
  return ex;
}

// depåplatser: körgångar längs planens långsida (1 eller 2), platser på båda sidor om gången var 8:e meter; närmast infarten först
// Varje teamplats (14 m bred längs gången): rallybilen närmast gången, tälten bakom den och husbilen/bussen längst bak.
function makeSlots(F) {
  const lanes = F.W >= 92 ? [-F.W / 4, F.W / 4] : [0], nk = Math.max(1, Math.floor((F.L - 16) / EXIT.slotW) + 1), S = [];
  const P = (u, v) => ({ x: F.x + F.ux * u + F.vx * v, z: F.z + F.uz * u + F.vz * v });
  for (let li = 0; li < lanes.length; li++) for (let k = 0; k < nk; k++) for (const sg of [-1, 1]) {
    const lv = lanes[li], u = F.es * (F.L / 2 - 9 - k * EXIT.slotW), pose = P(u, lv + sg * EXIT.rowOff);
    // väg från infarten: in i gången, längs den, och snett in på platsen (nosen mot tältet)
    const V = [F.E, P(F.es * (F.L / 2 - 1), lanes.length > 1 ? lv * 0.35 : 0), P(F.es * (F.L / 2 - 6), lv), P(u + F.es * 6.5, lv), P(u + F.es * 2.6, lv + sg * 2.4), pose];
    const path = spline(V), a = path[path.length - 2], b = path[path.length - 1];
    S.push({ x: pose.x, z: pose.z, h: Math.atan2(b.z - a.z, b.x - a.x), u, v: lv + sg * EXIT.rowOff, sg, lane: li, k, path, tent: P(u, lv + sg * (EXIT.rowOff + 5.6)), veh: P(u, lv + sg * (EXIT.rowOff + 11.4)), laneH: Math.atan2(F.uz, F.ux) });
  }
  S.sort((a, b) => a.k - b.k || a.lane - b.lane || a.sg - b.sg);
  return S;
}

// närmaste punkt på vägen eller depåplanen: { d: avstånd från vägens mitt (≤ vägens halva bredd på planen), y: höjd } (null långt ifrån)
export function exitNear(ex, x, z) {
  if (!ex || x < ex.box[0] || x > ex.box[1] || z < ex.box[2] || z > ex.box[3]) return null;
  const P = ex.pts; let bd = 1e9, by = 0;
  for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; by = a.y + (b.y - a.y) * t; } }
  const F = ex.field;
  if (F) { const dx = x - F.x, dz = z - F.z, u = Math.abs(dx * F.ux + dz * F.uz) - F.L / 2, v = Math.abs(dx * F.vx + dz * F.vz) - F.W / 2;
    const o = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0), d = Math.max(0, o + EXIT.hw); if (d < bd) { bd = d; by = F.y; } }
  return { d: bd, y: by };
}

// fartgräns längs en väg: krökning + angivna gränser, bakåt så att bilen hinner bromsa (slutet = stopp)
function speedProfile(P, cum, vmax) {
  const n = P.length, Vb = new Float32Array(n);
  for (let k = 0; k < n; k++) { const a = P[Math.max(0, k - 4)], b = P[k], c = P[Math.min(n - 1, k + 4)], d1 = Math.atan2(b.z - a.z, b.x - a.x), d2 = Math.atan2(c.z - b.z, c.x - b.x);
    const L = Math.max(0.5, cum[Math.min(n - 1, k + 4)] - cum[Math.max(0, k - 4)]), kap = Math.abs(Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1))) / L * 2;
    Vb[k] = Math.min(vmax[k], Math.sqrt(EXIT.aLat / Math.max(kap, 1e-4))); }
  Vb[n - 1] = 0;
  for (let k = n - 2; k >= 0; k--) Vb[k] = Math.min(Vb[k], Math.sqrt(Vb[k + 1] ** 2 + 2 * EXIT.aStop * (cum[k + 1] - cum[k])));
  return Vb;
}
function mkPath(c, P, vmax, extra) {
  const cum = cumOf(P), Vb = speedProfile(P, cum, vmax), h0 = along(P, cum, 0)[2];
  c.exit = { P, cum, Vb, u: 0, v: Math.max(0, Math.hypot(c.vx || 0, c.vy || 0)), phase: 'drive', hOff: Math.atan2(Math.sin(c.h - h0), Math.cos(c.h - h0)), t: 0, ...extra };
  return true;
}

// En bil som gått i mål: först längs banan till U-svängen (glider ut mot kanten), sedan vägen förbi funktionären och in till depåplatsen
export function startExit(c, trk, ex, order, slot = null) {
  const s0 = c.pf ?? c.i, l0 = c.lat || 0, dS = ((ex.e - s0) % trk.n + trk.n) % trk.n, len = dS * trk.ds, k = Math.max(2, Math.ceil(len / EXIT.step));
  if (len > ex.exitM + 60) return false;
  const P = [], vmax = [];
  for (let q = 0; q < k; q++) { const t = q / k, [x, z] = trk.point(s0 + dS * t, l0 + (ex.side * ex.a - l0) * ss(t)); P.push({ x, z }); vmax.push(60); }
  const pre = P.length;
  ex.pts.forEach((p, q) => { P.push({ x: p.x, z: p.z }); vmax.push(ex.cum[q] < ex.gTurn ? EXIT.vTurn : EXIT.vRoad); });
  const S = slot != null && ex.slots[slot]; if (S) for (const p of S.path.slice(1)) { P.push({ x: p.x, z: p.z }); vmax.push(EXIT.vField); }
  for (let q = Math.max(0, P.length - 14); q < P.length; q++) vmax[q] = Math.min(vmax[q], EXIT.vSlot + 1);
  mkPath(c, P, vmax, { order, kind: 'exit', slot });
  const E = c.exit; E.pre = E.cum[pre]; E.uOff = E.pre + ex.gOff;
  return true;
}

// Formationen: från depåplatsen ut på depåvägen, upp på startsträckan bakom startrutorna och fram till bilens startruta
export function startForm(c, trk, ex, order, slot, grid) {
  const S = ex.slots[slot]; if (!S) return false;
  const P = [...S.path].reverse().map(p => ({ x: p.x, z: p.z })), vmax = P.map(() => EXIT.vField);
  // depåvägen tillbaka mot mål tills den ligger bredvid startområdet (ca 30 m bakom startlinjen), sedan snett upp på banan
  const sM = grid.f - 30 / trk.ds, [mx, mz] = trk.point(sM, ex.side * ex.D), R = ex.pts; let best = -1, bd = 1e9;
  const kOff = Math.min(R.length - 1, Math.ceil(ex.gOff / EXIT.step));
  for (let k = kOff; k < R.length; k++) { const d = Math.hypot(R[k].x - mx, R[k].z - mz); if (d < bd) { bd = d; best = k; } }
  // returvägen följer inte banan på konstant avstånd (spårad väg): ta vägen tillbaka till funktionären och kör upp på banan därifrån
  if (ex.hinted && best > 0) bd = 0; // spårad väg: kör närmaste vägen därifrån upp på banan, även om den ligger längre ut
  const Vv = [];
  if (best > 0 && bd < 14) for (let k = R.length - 1; k > best; k -= 4) Vv.push({ x: R[k].x, z: R[k].z });
  const [ax, az] = trk.point(sM + 14 / trk.ds, ex.side * Math.max(0, trk.hwAt(Math.round(sM)) - 2.5)), [bx, bz] = trk.point(grid.f - 9 / trk.ds, grid.lat), [gx, gz] = trk.point(grid.f, grid.lat);
  const tail = spline([P[P.length - 1], ...Vv, { x: ax, z: az }, { x: bx, z: bz }, { x: gx, z: gz }]);
  for (const p of tail.slice(1)) { P.push(p); vmax.push(EXIT.vForm); }
  for (let q = Math.max(0, P.length - 10); q < P.length; q++) vmax[q] = 3;
  return mkPath(c, P, vmax, { order, kind: 'form', slot, v: 0 });
}

// Ett steg för alla bilar som kör efter en förberäknad väg: fart, kö (avstånd i världen), stopp hos funktionären.
export function stepExit(cars, ex, dt) {
  const ev = [], list = cars.filter(c => c.exit && c.exit.phase !== 'parked').sort((a, b) => a.exit.order - b.exit.order);
  for (let k = 0; k < list.length; k++) {
    const c = list[k], E = c.exit; E.t += dt; E.v0 = E.v;
    if (E.phase === 'wait') { if (E.t < E.wait) { E.v = 0; continue; } E.phase = 'drive'; } // formationen: bilarna lämnar depån en och en
    if (E.phase === 'stop') { E.v = 0; if (E.t - E.stopT >= (E.dwell ?? EXIT.dwellClean)) { E.phase = 'go'; ev.push({ c, type: 'go' }); } }
    else {
      let lo = 0, hi = E.cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (E.cum[m] <= E.u) lo = m; else hi = m; }
      let vA = E.Vb[lo] + (E.Vb[hi] - E.Vb[lo]) * Math.min(1, (E.u - E.cum[lo]) / ((E.cum[hi] - E.cum[lo]) || 1)) + 0.25;
      if (E.phase === 'drive' && E.uOff != null) vA = Math.min(vA, Math.sqrt(2 * EXIT.aStop * Math.max(0, E.uOff - E.u)) + (E.u < E.uOff - 0.15 ? 0.35 : 0));
      // kön: håll avstånd till bilar framför (de som körde iväg tidigare)
      const hx = Math.cos(c.h), hz = Math.sin(c.h);
      for (let j = 0; j < list.length; j++) { const o = list[j]; if (o === c || o.exit.order > E.order || o.exit.phase === 'wait') continue; const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); if (d > 16 || (dx * hx + dz * hz) < d * 0.35) continue; vA = Math.min(vA, Math.sqrt(2 * 3.5 * Math.max(0, d - EXIT.gap))); }
      for (const o of cars) if (o !== c && o.exit?.phase === 'parked') { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); if (d < 9 && (dx * hx + dz * hz) > d * 0.6 && E.cum[E.cum.length - 1] - E.u > 12) vA = Math.min(vA, Math.sqrt(2 * 3.5 * Math.max(0, d - 6))); }
      E.v += Math.max(-(vA < E.v - 1.5 ? EXIT.aHard : EXIT.aBrake) * dt, Math.min(EXIT.aGo * dt, vA - E.v)); if (E.v < 0) E.v = 0;
      E.u += E.v * dt;
      // bilen stannar ALLTID hos funktionären: rullar den fram till honom stannar den där, oavsett fart
      if (E.phase === 'drive' && E.uOff != null && E.u >= E.uOff - 0.15 && (E.v < 0.4 || E.u >= E.uOff)) { E.u = Math.min(E.u, E.uOff); E.phase = 'stop'; E.stopT = E.t; E.v = 0; ev.push({ c, type: 'stop' }); }
      const L = E.cum[E.cum.length - 1]; if (E.u >= L - 0.08 && E.phase !== 'stop') { E.u = L; E.v = 0; E.phase = 'parked'; ev.push({ c, type: 'parked' }); }
    }
    const [x, z, hp] = along(E.P, E.cum, E.u), [, , hp2] = along(E.P, E.cum, E.u + 1.5);
    E.hOff *= Math.exp(-3.2 * dt); const hPrev = c.h; c.x = x; c.z = z; c.h = hp + E.hOff;
    const dh = Math.atan2(Math.sin(hp2 - hp), Math.cos(hp2 - hp)); c.steer += (Math.max(-1, Math.min(1, dh * 2.2)) - c.steer) * Math.min(1, 6 * dt);
    c.vx = E.v; c.vy = 0; c.r = Math.atan2(Math.sin(c.h - hPrev), Math.cos(c.h - hPrev)) / Math.max(dt, 1e-4);
  }
  return ev;
}
