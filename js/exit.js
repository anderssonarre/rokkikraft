// Utkörning efter målgång och depåområdet (depå = grusplan med teamens depåplatser i rader längs körgångar).
// Efter mållinjen kör bilarna till slutet av målrakan, svänger av banan i en U-sväng och kör tillbaka på en mindre väg
// vid sidan av banan. Bredvid mållinjen står en funktionär vid STOP-skylten som visar straffet; sedan fortsätter vägen till
// depåplanen där varje bil kör ända fram till sitt teams depåplats. Före start kör bilarna samma väg från depån upp på
// startsträckan till startrutorna (formationen). Banor kan ange var depån ligger (data.js: paddock), annars letar koden
// upp en ledig plats bakom startområdet på banans utsida. Allt kontrolleras mot andra banpartier, byggnader och flaggposter.

import { START_AUTO } from './startvagar.js';

export const EXIT = { hw: 2.6, step: 0.5, vTurn: 6.2, vRoad: 8.5, vField: 5, vSlot: 2.2, vForm: 9, vRev: 1.7, aBrake: 6.5, aHard: 11, aStop: 2.8, aGo: 2.4, aLat: 3.2, gap: 7.5, dwell: 2.8, dwellClean: 1.0, slotW: 14, rowOff: 6.5,
  turnR: 5.2, portIn: 3.4, portC: 6.8, cusp: 0.7 }; // depåplatsen: svängradie in under tältet, tältets framkant (rak bit före den) och tältets mitt, från gångens mitt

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
// jämnar ut en tät väg (0,5 m mellan punkterna): öglor och bakåtsteg tas bort, sedan mjukas riktningen upp (ändpunkterna ligger kvar)
function smoothPath(P, it = 40) {
  let Q = [P[0]]; for (let k = 1; k < P.length; k++) { const a = Q[Q.length - 1], b = P[k], d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 0.2) continue;
    if (Q.length > 1) { const z = Q[Q.length - 2], dot = (a.x - z.x) * (b.x - a.x) + (a.z - z.z) * (b.z - a.z); if (dot < 0) { Q.pop(); k--; continue; } } Q.push({ x: b.x, z: b.z }); }
  for (let r = 0; r < it; r++) { const N = Q.map(p => ({ x: p.x, z: p.z })); for (let k = 1; k < Q.length - 1; k++) { N[k].x = 0.5 * Q[k].x + 0.25 * (Q[k - 1].x + Q[k + 1].x); N[k].z = 0.5 * Q[k].z + 0.25 * (Q[k - 1].z + Q[k + 1].z); } Q = N; }
  // jämnt avstånd igen
  const rs = Q => { const c = cumOf(Q), L = c[c.length - 1], n = Math.max(2, Math.round(L / EXIT.step)), out = [];
    for (let k = 0; k <= n; k++) { const [x, z] = along(Q, c, L * k / n); out.push({ x, z }); } return out; };
  Q = rs(Q);
  // ingen sväng snävare än Rmin: där kurvan är för skarp jämnas den ut lokalt (ändarna ligger kvar)
  const Rmin = 6.5, h = 4;
  for (let r = 0; r < 600; r++) { const bad = new Uint8Array(Q.length); let any = false;
    for (let k = 1; k < Q.length - 1; k++) { const i0 = Math.max(0, k - h), i2 = Math.min(Q.length - 1, k + h), a = Q[i0], b = Q[k], c = Q[i2], d1 = Math.atan2(b.z - a.z, b.x - a.x), d2 = Math.atan2(c.z - b.z, c.x - b.x);
      if (Math.abs(Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1))) > (i2 - i0) / 2 * EXIT.step / Rmin) { any = true; for (let j = Math.max(1, k - 8); j <= Math.min(Q.length - 2, k + 8); j++) bad[j] = 1; } }
    if (!any) break; const N = Q.map(p => ({ x: p.x, z: p.z }));
    for (let k = 1; k < Q.length - 1; k++) if (bad[k]) { N[k].x = 0.5 * Q[k].x + 0.25 * (Q[k - 1].x + Q[k + 1].x); N[k].z = 0.5 * Q[k].z + 0.25 * (Q[k - 1].z + Q[k + 1].z); }
    Q = N; if (r % 40 === 39) Q = rs(Q); }
  return rs(Q);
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
  // färdig väg: egen startväg om banan saknar en ritad (från depåvägen in på startsträckan bakom startrutorna), sedan flyttas hus ur vägen
  const done = ex => { if (ex.field && !ex.start) { ex.start = autoStart(trk, ex, bdTrack, blocked); ex.startWhy = autoStart.why; } levelStart(trk, ex); clearBuildings(trk, ex, bdAt); return ex; };
  // Banans egen returväg och depåplan, spårade ur flygbilden: exit = vägen från banan (efter mål) genom U-svängen,
  // förbi mållinjen och fram till depåplanens kant; field = planen (mitt, vinkel, längd, bredd)
  if (hint.exit && hint.field) { const ex = fromHint(trk, hint, { f0, i0, T0, N0, O, out, H, V, yAt }); if (ex) return done(ex); }
  const tries = [];
  if (hint.back != null) tries.push({ back: hint.back, lat: hint.lat, ang: hint.ang || 0, L: hint.L || 70, W: hint.W || 40, vias: (hint.via || []).map(([b, l]) => frame(b, l)) });
  for (const [L, W] of [[70, 56], [64, 46], [58, 44]]) for (const back of [85, 110, 65, 140, 50, 170, 30, 200]) for (const lat of [34, 46, 60, 78, 100]) for (const ang of [0, Math.PI / 2]) tries.push({ back, lat, ang, L, W, vias: [] });
  for (const exitM of exits) for (const side of [out, -out]) for (const extra of [12, 9, 15, 18]) {
    const rb = roadBack(side, extra, exitM); if (!rb) continue;
    for (const t of tries) {
      if (side !== out && t === tries[0] && hint.back != null) continue; // banans egen depå gäller bara på den angivna sidan
      const c = frame(t.back, side === out ? t.lat : -t.lat), F = fieldAt(c, Math.atan2(-T0.z, -T0.x) + t.ang, t.L, t.W);
      if (!fieldOk(F)) continue; const rt = roadTo(rb, F, t.vias); if (!rt) continue;
      return done(finish(trk, rb, F, rt, yAt));
    }
    // ingen plats för en depåplan: vägen slutar en bit efter funktionären som förut
    const tail = []; for (let k = 1; k <= 50; k++) { const [x, z] = trk.point(f0 - k * EXIT.step / ds, side * rb.D); if (bdAt(x, z) < H + 1.5 || blocked(x, z)) break; tail.push({ x, z }); }
    if (tail.length >= 16) return finish(trk, rb, null, { pts: tail, es: 1, E: tail[tail.length - 1] }, yAt);
  }
  return null;
}

function fromHint(trk, hint, { f0, i0, T0, N0, O, H, yAt }) {
  const Q0 = hint.exit.map(([x, z]) => ({ x, z })), l0 = trk.locateFull(Q0[0].x, Q0[0].z), side = Math.sign(l0.lat) || 1;
  // bilen svänger av i färdriktningen: vägen börjar 8 m före den första ritade punkten, med två punkter längs banan
  const e = l0.i + l0.f - 8 / trk.ds, a = Math.min(Math.abs(l0.lat), trk.hwAt(l0.i) - 1.3), [sx0, sz0] = trk.point(e, side * a), [sx1, sz1] = trk.point(e + 4 / trk.ds, side * Math.max(a, Math.min(Math.abs(l0.lat), a + 1.5)));
  const etx = trk.TX[trk.w(e)], etz = trk.TZ[trk.w(e)], Q = Q0.filter(q => (q.x - sx1) * etx + (q.z - sz1) * etz > 3 || Math.hypot(q.x - sx1, q.z - sz1) > 9);
  const P = smoothPath(spline([{ x: sx0, z: sz0 }, { x: sx1, z: sz1 }, ...Q]), 60);
  // U-svängen är klar när vägen pekar bakåt längs banan
  const te = { x: trk.TX[trk.w(e)], z: trk.TZ[trk.w(e)] }; let iTurn = Math.round(P.length / 4);
  for (let k = 1; k < P.length; k++) { const dx = P[k].x - P[k - 1].x, dz = P[k].z - P[k - 1].z, L = Math.hypot(dx, dz) || 1; if ((dx * te.x + dz * te.z) / L < -0.5) { iTurn = k; break; } }
  // funktionären: där vägen passerar mållinjen (vid sidan av banan)
  let iOff = -1, bo = 1e9; const hw0 = trk.hwAt(i0);
  for (let k = iTurn; k < P.length; k++) { const dx = P[k].x - O.x, dz = P[k].z - O.z, al = Math.abs(dx * T0.x + dz * T0.z), lat = Math.abs(dx * N0.x + dz * N0.z); if (lat > hw0 + 4 && lat < 75 && al + 0.15 * lat < bo) { bo = al + 0.15 * lat; iOff = k; } }
  if (iOff < 0 || bo > 35) iOff = Math.min(P.length - 1, iTurn + 20);
  if (hint.official) { const [ox, oz] = hint.official; let bk = iOff, bdk = 1e9; for (let k = 8; k < P.length - 2; k++) { const d = Math.hypot(P[k].x - ox, P[k].z - oz); if (d < bdk) { bdk = d; bk = k; } } iOff = bk; if (iTurn >= iOff - 2) iTurn = Math.max(2, iOff - 6); } // banan anger var funktionären står (kan stå innan vägen vänt helt)
  if (!hint.official) { const cP = cumOf(P), lim = cP[P.length - 1] - 22; while (iOff > iTurn + 4 && cP[iOff] > lim) iOff--; } // funktionären står en bit före planen: bilen hinner rätta upp sig innan den svänger in
  const po = P[iOff], pn = P[Math.min(P.length - 1, iOff + 1)], pp = P[Math.max(0, iOff - 1)], tx = pn.x - pp.x, tz = pn.z - pp.z, tl = Math.hypot(tx, tz) || 1;
  // utåt = bort från banan
  let nx = -tz / tl, nz = tx / tl; if ((po.x - O.x) * nx + (po.z - O.z) * nz < 0) { nx = -nx; nz = -nz; }
  const off = { x: po.x + nx * (H + 1), z: po.z + nz * (H + 1), face: Math.atan2(-nx + 0.75 * tx / tl, -nz + 0.75 * tz / tl) };
  const ps = P[Math.max(0, iOff - 6)], stop = { x: ps.x + nx * (H + 1.4), z: ps.z + nz * (H + 1.4), ry: Math.atan2(tx / tl, tz / tl) };
  const D = Math.abs((po.x - O.x) * N0.x + (po.z - O.z) * N0.z), exitM = (((e - f0) % trk.n + trk.n) % trk.n) * trk.ds;
  const f = hint.field, ang = f.ang, F = { x: f.x, z: f.z, ux: Math.cos(ang), uz: Math.sin(ang), vx: -Math.sin(ang), vz: Math.cos(ang), L: f.L, W: f.W };
  const E = P[P.length - 1], es = ((E.x - F.x) * F.ux + (E.z - F.z) * F.uz) >= 0 ? 1 : -1;
  const rb = { side, D, e, a, R: 0, exitM, P: P.slice(0, iOff + 1), iTurn, iOff, off, stop };
  // egen startväg (paddock.start): bilarna lämnar planen i den ände där den börjar och kör den ritade vägen ner till banan
  let S0 = null; if (hint.start?.length > 1) { S0 = hint.start.map(([x, z]) => ({ x, z })); const q = ((S0[0].x - F.x) * F.ux + (S0[0].z - F.z) * F.uz) >= 0 ? 1 : -1;
    F.es2 = q; F.E2 = { x: F.x + F.ux * q * (F.L / 2 + 2), z: F.z + F.uz * q * (F.L / 2 + 2) }; }
  const ex = finish(trk, rb, F, { pts: P.slice(iOff + 1), es, E }, yAt); ex.hinted = true;
  if (S0) ex.start = startRoad(trk, F, S0, !!hint.startSide);
  return ex;
}
// startvägen: från planens grind (rakt ut 8 m) längs de ritade punkterna till banan; höjden går mjukt från planen till banan
// side = vägen får gå längs planens långsida (Tammisaari): då behålls alla ritade punkter som ligger utanför planen
function startRoad(trk, F, S0, side = false) {
  const q = F.es2, G = F.E2, G1 = { x: G.x + F.ux * q * 8, z: G.z + F.uz * q * 8 }, last = S0[S0.length - 1];
  const outside = p => { const a = (p.x - F.x) * F.ux + (p.z - F.z) * F.uz, b = (p.x - F.x) * F.vx + (p.z - F.z) * F.vz; return a * q > F.L / 2 + 6 || (side && Math.abs(b) > F.W / 2 + 1.5); };
  const Q = S0.filter(p => Math.hypot(p.x - G1.x, p.z - G1.z) > 6 && outside(p));
  const P = smoothPath(spline([G, G1, ...Q.filter(p => p !== last), last]), 40), cum = cumOf(P), n = P.length, Lp = cum[n - 1];
  const l = trk.locateFull(last.x, last.z), ty = trk.yAt ? trk.yAt(l.i + l.f) : 0, fy = F.y;
  for (let k = 0; k < n; k++) { const lk = trk.locateFull(P[k].x, P[k].z), raw = trk.yAt ? trk.yAt(lk.i + lk.f) : 0, t = ss(cum[k] / Lp), off = Math.abs(lk.lat) - trk.hwAt(lk.i);
    let y = fy + (ty - fy) * t; y += (raw - y) * ss(1 - off / 10); P[k].y = y; }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return { pts: P, cum, L: Lp, box: [x0 - 9, x1 + 9, z0 - 9, z1 + 9] };
}

// Startvägen när banan inte har en ritad: en egen väg som tar av från depåvägen och svänger in på banan BAKOM startrutorna,
// snett framåt i färdriktningen (som en påfart). Bilarna kör sedan banan fram till sina rutor – ingen kör över gräs, diken
// eller andra banpartier. Alla avtag längs depåvägen och påfarter 20–110 m bakom startlinjen provas; kortaste och
// rakaste vägen som håller sig fri från banan, lisälenkkin, depåvägen, planen, husen och flaggposterna vinner.
const GRID_FREE = 10; // påfarten minst 10 m bakom bilens startruta (bilen hinner räta upp sig på banan)
// startvägen får depåvägens höjd där de ligger intill varandra – annars blir det ett trappsteg i förgreningen
function levelStart(trk, ex) { const Q = ex.start?.pts; if (!Q) return; const P = ex.pts, H = EXIT.hw;
  for (const q of Q) { let bd = 1e9, by = 0; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1e-9))), d = Math.hypot(q.x - a.x - dx * t, q.z - a.z - dz * t); if (d < bd) { bd = d; by = a.y + (b.y - a.y) * t; } }
    const l = trk.locateFull(q.x, q.z), off = Math.abs(l.lat) - trk.hwAt(l.i); q.y += (by - q.y) * (1 - ss((bd - 2 * H) / 9)) * ss(off / 6); } }
export const startAutoOf = ex => ex?.start?.auto ? { kB: ex.start.kB, m: ex.start.mBack, side: ex.start.side, p: ex.start.pts.filter((_, k, a) => k % 4 === 0 || k === a.length - 1).map(p => [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100]) } : null;
function autoStart(trk, ex, bdTrack, blocked) {
  // förberäknad (js/startvagar.js, tools/startvagar.mjs) om den passar banans depåväg – annars söks den fram här (tar en stund)
  const pre = !globalThis.EXIT_NOCACHE && START_AUTO[trk.id], P0 = ex.pts;
  const F0 = ex.field, G0 = F0 && { x: F0.x - F0.ux * F0.es * (F0.L / 2 + 2), z: F0.z - F0.uz * F0.es * (F0.L / 2 + 2) }, B0 = pre && (pre.kB < 0 ? G0 : P0[pre.kB]);
  if (pre && B0 && pre.kB < P0.length && Math.hypot(B0.x - pre.p[0][0], B0.z - pre.p[0][1]) < 0.6) {
    const Q = smoothPath(spline(pre.p.map(([x, z]) => ({ x, z }))), 4); Q[0] = { x: B0.x, z: B0.z };
    return startOut(trk, ex, { Q, kB: pre.kB, sm: trk.n - pre.m / trk.ds, m: pre.m, side: pre.side });
  }
  const r = searchStart(trk, ex, bdTrack, blocked); return r ? startOut(trk, ex, r) : null;
}
function searchStart(trk, ex, bdTrack, blocked) {
  const P = ex.pts, n = P.length, cum = ex.cum, H = EXIT.hw, F = ex.field, J = trk.joker, ds = trk.ds, N = trk.n, why = autoStart.why = {};
  const inField = (x, z, m) => { const dx = x - F.x, dz = z - F.z; return Math.abs(dx * F.ux + dz * F.uz) < F.L / 2 + m && Math.abs(dx * F.vx + dz * F.vz) < F.W / 2 + m; };
  const jk = J?.JX ? [Math.round(J.iOf(0)), Math.round(J.iOf(J.JM - 1))] : [];
  const nearJ = (x, z) => { if (!J?.JX) return false; for (let k = 1; k < J.JM - 1; k++) if (Math.hypot(J.JX[k] - x, J.JZ[k] - z) < J.w / 2 + H + 0.8) return true; return false; };
  const sDist = (a, b) => { const d = ((a - b) % N + N) % N; return Math.min(d, N - d) * ds; };
  const no = r => { why[r] = (why[r] || 0) + 1; why.last = r; return false; }, dbg = autoStart.dbg = [];
  const iTurn = Math.round(ex.gTurn / EXIT.step), rough = []; for (let k = 0; k < n; k += 6) rough.push(k);
  // alla kombinationer av påfart och avtag; prövas i ordning efter en undre gräns för kostnaden (bäst först)
  const C = [];
  for (let m = 20; m <= 110; m += 4) {
    const sm = N - m / ds; if (jk.some(j => sDist(sm, j) < 8)) continue;
    const im = trk.w(Math.round(sm)), Tm = { x: trk.TX[im], z: trk.TZ[im] }, Nm = { x: trk.NX[im], z: trk.NZ[im] }, hw = trk.hwAt(im);
    for (const side of [1, -1]) {
      const [mx, mz] = trk.point(sm, side * (hw - 1.2));
      if (J?.JX) { let dj = 1e9; for (let k = 0; k < J.JM; k += 2) dj = Math.min(dj, Math.hypot(J.JX[k] - mx, J.JZ[k] - mz)); if (dj < J.w / 2 + H + 6) { no('joker'); continue; } }
      // påfartens vinkel mot banan: flack påfart eller en vanlig korsning (upp till ca 70°)
      for (const ang of [0.35, 0.55, 0.2, 0.9, 1.25]) { const dM = { x: Tm.x * Math.cos(ang) - Nm.x * side * Math.sin(ang), z: Tm.z * Math.cos(ang) - Nm.z * side * Math.sin(ang) };
        for (let kB = n - 1; kB >= -1; kB = kB === -1 ? -2 : kB - 8 > iTurn + 12 ? kB - 8 : -1) { // -1 = egen grind i depåplanens andra ände
          let B, dB; if (kB < 0) { const q = -F.es; B = { x: F.x + F.ux * q * (F.L / 2 + 2), z: F.z + F.uz * q * (F.L / 2 + 2) }; dB = { x: F.ux * q, z: F.uz * q }; }
          else { B = P[kB]; const a = P[Math.max(0, kB - 2)], b = P[Math.min(n - 1, kB + 2)], tl = Math.hypot(a.x - b.x, a.z - b.z) || 1; dB = { x: (a.x - b.x) / tl, z: (a.z - b.z) / tl }; }
          const D = Math.hypot(mx - B.x, mz - B.z); if (D < 15 || D > 240) continue;
          const toM = { x: (mx - B.x) / D, z: (mz - B.z) / D }, road = kB < 0 ? 0 : cum[n - 1] - cum[kB], pen = Math.max(0, 46 - m) * 2.6 + ({ 0.35: 0, 0.55: 4, 0.2: 4, 0.9: 10, 1.25: 18 })[ang] + (side === ex.side ? 0 : 6);
          if (toM.x * dM.x + toM.z * dM.z >= 0.1) C.push({ lb: road + D + pen + 10 * Math.acos(Math.max(-1, Math.min(1, toM.x * dB.x + toM.z * dB.z))), m, sm, side, ang, mx, mz, dM, kB, B, dB, D, road, pen });
          else if (ang === 0.35) for (const u of [12, 20, 30]) for (const r of [9, 11, 14]) { // depån ligger framför startrutorna: vägen går förbi dem utanför banan och vänder i en ögla in mot påfarten
            const sa = sm - u / ds, ia = trk.w(Math.round(sa)), ha = trk.hwAt(ia), Ta = { x: trk.TX[ia], z: trk.TZ[ia] }, Na = { x: trk.NX[ia] * side, z: trk.NZ[ia] * side }, [cx, cz] = trk.point(sa, side * (ha + 2 + r));
            const U = []; for (let q = 0; q <= Math.ceil(Math.PI * r / EXIT.step); q++) { const th = Math.PI * q / Math.ceil(Math.PI * r / EXIT.step); U.push({ x: cx + Na.x * r * Math.cos(th) - Ta.x * r * Math.sin(th), z: cz + Na.z * r * Math.cos(th) - Ta.z * r * Math.sin(th) }); }
            const U0 = U[0], D1 = Math.hypot(U0.x - B.x, U0.z - B.z); if (D1 < 10) continue;
            C.push({ lb: road + D1 + Math.PI * r + u + pen + 18 * Math.PI, m, sm, side, ang, mx, mz, dM, kB, B, dB, D: D1, road, U, Ta, pen }); }
        }
      }
    }
  }
  C.sort((a, b) => a.lb - b.lb);
  let best = null, tried = 0;
  for (const cd of C) {
    if (best && cd.lb >= best.cost) break; if (++tried > 6000) break;
    const { B, dB, mx, mz, dM, D, kB, sm } = cd;
    // Hermite-kurva mellan två punkter med givna riktningar (tangentlängd k × avståndet)
    const herm = (A, dA, Z, dZ, k, out) => { const d = Math.hypot(Z.x - A.x, Z.z - A.z), L0 = d * k, M = Math.max(8, Math.ceil(d * 1.4 / EXIT.step));
      for (let q = out.length ? 1 : 0; q <= M; q++) { const t = q / M, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        out.push({ x: h00 * A.x + h10 * L0 * dA.x + h01 * Z.x + h11 * L0 * dZ.x, z: h00 * A.z + h10 * L0 * dA.z + h01 * Z.z + h11 * L0 * dZ.z }); } return out; };
    const Mp = { x: mx, z: mz }, Z0 = cd.U ? cd.U[0] : Mp, dZ = cd.U ? { x: -cd.Ta.x, z: -cd.Ta.z } : dM, dj = { x: (Z0.x - B.x) / cd.D, z: (Z0.z - B.z) / cd.D }, jA = Math.acos(Math.max(-1, Math.min(1, dj.x * dB.x + dj.z * dB.z)));
    for (const [d1, kk] of [[dB, 0.5], [dB, 0.8], [dB, 1.1], ...(jA < 1.75 ? [[dj, 0.4], [dj, 0.7]] : [])]) { // fortsätter längs depåvägen eller tar av i en korsning
      const Q = herm(B, d1, Z0, dZ, kk, []); if (cd.U) { for (const p of cd.U.slice(1)) Q.push(p); herm(cd.U[cd.U.length - 1], cd.Ta, Mp, dM, 0.5, Q); }
      const c = cumOf(Q), L = c[c.length - 1]; let ok = true, turn = 0, kmax = 0;
      // billigaste kontrollerna först: krökning, sedan hus, bana, plan och depåvägen
      for (let q = 4; q < Q.length - 4 && ok; q++) { const u = Q[q - 4], p = Q[q], v = Q[q + 4], d1 = Math.atan2(p.z - u.z, p.x - u.x), d2 = Math.atan2(v.z - p.z, v.x - p.x), da = Math.abs(Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1)));
        const kap = da / Math.max(0.5, c[q + 4] - c[q - 4]) * 2; if (kap > 1 / 6.5) ok = no('kurva'); kmax = Math.max(kmax, kap); if (q % 4 === 0) turn += da; }
      if (!ok) { if (globalThis.EXIT_DEBUG && dbg.length < 3000 && (!globalThis.EXIT_DEBUG_U || cd.U)) dbg.push({ Q, r: why.last, U: !!cd.U, m: cd.m }); continue; } const cost = cd.road + L + 18 * turn + cd.pen + (d1 === dB ? 0 : 18 * jA) + 840 * Math.max(0, kmax - 1 / 14); if (best && cost >= best.cost) continue;
      let hus = 0; // ett hus i vägen flyttas undan efteråt (clearBuildings) – går men kostar; flaggposterna står kvar
      for (let q = 0; q < Q.length && ok; q += 2) { const p = Q[q], toEnd = L - c[q];
        if ((trk.posts || []).some(o => Math.hypot(p.x - o.x, p.z - o.z) < 2.5 + 1.6)) ok = no('post');
        else if (!hus && blocked(p.x, p.z, 1.6)) hus = 1;
        else if (toEnd > 3 && bdTrack(p.x, p.z) < H + 1.2) { const l = trk.locateFull(p.x, p.z), ahead = (((sm - l.i - l.f) % N) + N) % N * ds; // nära banan bara längs påfartens egen bit (bredvid banan, strax före påfarten)
          if (!(ahead < 44 || ahead > N * ds - 4) || Math.sign(l.lat) !== cd.side || Math.abs(l.lat) < trk.hwAt(l.i) - 1.5) ok = no('bana'); else if (nearJ(p.x, p.z)) ok = no('joker'); }
        else if (c[q] > 12 && inField(p.x, p.z, 2)) ok = no('plan');
        if (ok && q % 6 === 0 && c[q] > 12) for (const k of rough) { if (kB >= 0 && Math.abs(cum[k] - cum[kB]) < 18) continue; if (Math.hypot(P[k].x - p.x, P[k].z - p.z) < 2 * H + 1.5) { ok = no('depåväg'); break; } } }
      if (!ok) { if (globalThis.EXIT_DEBUG && dbg.length < 3000 && (!globalThis.EXIT_DEBUG_U || cd.U)) dbg.push({ Q, r: why.last, U: !!cd.U, m: cd.m }); continue; }
      if (hus && best && cost + 25 >= best.cost) continue;
      best = { cost: cost + 25 * hus, Q, kB, gate: kB < 0 ? B : null, m: cd.m, sm, side: cd.side, M: { x: mx, z: mz } };
    }
  }
  why.tried = tried; why.cands = C.length;
  return best;
}
// höjd: från depåvägens höjd vid avtaget mjukt till banans höjd vid påfarten (närmast banan exakt banans höjd)
function startOut(trk, ex, best) {
  if (best.kB < 0) { const F = ex.field; F.es2 = -F.es; F.E2 = { x: F.x + F.ux * F.es2 * (F.L / 2 + 2), z: F.z + F.uz * F.es2 * (F.L / 2 + 2) }; ex.slots = makeSlots(F); best.Q[0] = { x: F.E2.x, z: F.E2.z }; }
  const P = ex.pts, Q = best.Q, c = cumOf(Q), L = c[c.length - 1], yB = best.kB < 0 ? ex.field.y : P[best.kB].y, yM = trk.yAt ? trk.yAt(best.sm) : 0;
  for (let k = 0; k < Q.length; k++) { const lk = trk.locateFull(Q[k].x, Q[k].z), raw = trk.yAt ? trk.yAt(lk.i + lk.f) : 0, off = Math.abs(lk.lat) - trk.hwAt(lk.i); let y = yB + (yM - yB) * ss(c[k] / L); y += (raw - y) * ss(1 - off / 8); Q[k].y = y; }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of Q) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return { pts: Q, cum: c, L, box: [x0 - 9, x1 + 9, z0 - 9, z1 + 9], auto: true, kB: best.kB, sm: best.sm, mBack: best.m, side: best.side };
}
// Hus som står i vägen för depåvägen, startvägen eller depåplanen flyttas kortaste möjliga sträcka åt sidan (annars tas de bort)
function clearBuildings(trk, ex, bdAt) {
  if (!trk.buildings?.length) return; const B = trk.buildings = trk.buildings.map(b => ({ ...b }));
  const hits = (b, x, z, m) => { for (let u = -0.5; u <= 0.5; u += 0.125) for (let v = -0.5; v <= 0.5; v += 0.125) { const px = x + u * (b.sx + 2 * m), pz = z + v * (b.sz + 2 * m), r = exitNear(ex, px, pz); if (r && r.d < EXIT.hw + 0.3) return true; } return false; };
  const free = (b, x, z, others) => !hits(b, x, z, 2.5) && bdAt(x, z) > Math.max(b.sx, b.sz) / 2 + 6 && !others.some(o => Math.abs(x - o.x) < (b.sx + o.sx) / 2 + 2 && Math.abs(z - o.z) < (b.sz + o.sz) / 2 + 2)
    && !(trk.posts || []).some(p => Math.abs(x - p.x) < b.sx / 2 + 4 && Math.abs(z - p.z) < b.sz / 2 + 4);
  for (let i = 0; i < B.length; i++) { const b = B[i]; if (!hits(b, b.x, b.z, 1)) continue; const others = B.filter(o => o !== b); let to = null;
    for (let d = 2; d <= 60 && !to; d += 2) for (let a = 0; a < 24; a++) { const x = b.x + Math.cos(a / 24 * 2 * Math.PI) * d, z = b.z + Math.sin(a / 24 * 2 * Math.PI) * d; if (free(b, x, z, others)) { to = { x, z }; break; } }
    if (to) { b.x = to.x; b.z = to.z; } else { B.splice(i, 1); i--; } }
}

function finish(trk, rb, F, rt, yAt) {
  const P = [...rb.P, ...rt.pts], cum = cumOf(P);
  // vägens höjd: banans höjd vid närmaste punkt, utjämnad längs vägen (σ 7 m) så att bilen inte hoppar i trappsteg;
  // första biten är exakt banans höjd (där bilen svänger av) och sista biten tonas in mot depåplanens höjd
  { const offT = [], raw = P.map(p => { const l = trk.locateFull(p.x, p.z); offT.push(Math.abs(l.lat) - trk.hwAt(l.i)); return trk.yAt ? trk.yAt(l.i + l.f) : 0; }), n = P.length, sg = 7;
    const fy = F ? yAt(F.x, F.z) : null, Lp = cum[n - 1], Lb = fy == null ? 25 : Math.min(Lp * 0.6, Math.max(25, Math.abs(fy - raw[n - 1]) * 12)); // högst ca 8 % lutning upp till planen
    for (let k = 0; k < n; k++) { let sw = 0, sy = 0; for (let j = k; j >= 0 && cum[k] - cum[j] < 3 * sg; j--) { const w = Math.exp(-0.5 * ((cum[k] - cum[j]) / sg) ** 2); sw += w; sy += w * raw[j]; }
      for (let j = k + 1; j < n && cum[j] - cum[k] < 3 * sg; j++) { const w = Math.exp(-0.5 * ((cum[j] - cum[k]) / sg) ** 2); sw += w; sy += w * raw[j]; }
      // på och nära banan: exakt banans höjd (annars blir det ett trappsteg vid vägkanten)
      let y = sy / sw; const t0 = Math.max(ss(1 - cum[k] / 10), ss(1 - offT[k] / 10)); y += (raw[k] - y) * t0;
      if (fy != null) { const t1 = ss(1 - (Lp - cum[k]) / Lb); y += (fy - y) * t1; } P[k].y = y; } }
  const ex = { side: rb.side, D: rb.D, e: rb.e, a: rb.a, R: rb.R, exitM: rb.exitM, pts: P, cum, L: cum[cum.length - 1], gTurn: cum[rb.iTurn], gOff: cum[rb.iOff] - 0.4, gEnd: cum[cum.length - 1],
    off: { ...rb.off, y: yAt(rb.off.x, rb.off.z) }, stop: { ...rb.stop, y: yAt(rb.stop.x, rb.stop.z) }, field: null, slots: [] };
  if (F) { F.y = yAt(F.x, F.z); F.es = rt.es; F.E = rt.E; ex.field = F; ex.slots = makeSlots(F); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const grow = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  for (const p of P) grow(p.x, p.z); if (F) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) grow(F.x + F.ux * u * F.L / 2 + F.vx * v * F.W / 2, F.z + F.uz * u * F.L / 2 + F.vz * v * F.W / 2);
  ex.box = [x0 - 9, x1 + 9, z0 - 9, z1 + 9];
  const G = ex.grid = new Map(), C = ex.cell = 8, M = 10;
  for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k];
    for (let gx = Math.floor((Math.min(a.x, b.x) - M) / C); gx <= Math.floor((Math.max(a.x, b.x) + M) / C); gx++) for (let gz = Math.floor((Math.min(a.z, b.z) - M) / C); gz <= Math.floor((Math.max(a.z, b.z) + M) / C); gz++) {
      const key = gx + ',' + gz; let L = G.get(key); if (!L) G.set(key, L = []); if (L[L.length - 1] !== k) L.push(k); } }
  return ex;
}

// depåplatser: körgångar längs planens långsida (1 eller 2), platser på båda sidor om gången var 14:e meter; närmast infarten först.
// Varje teamplats: ett tält som rallybilen kör in under (nosen först, rakt in), husbilen/bussen bakom tältet och ibland ett tält till bredvid.
// Lokala mått: a längs gången (positivt mot infarten), b tvärs (positivt mot platsen). Bilen kör längs gångens andra halva (b0),
// svänger in med radien turnR så att den står rak vid tältets framkant (portIn) och rullar rakt in till sin plats (rowOff).
function arcPts(cx, cz, r, a0, a1, step = EXIT.step) { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * r / step)), o = []; for (let q = 0; q <= n; q++) { const t = a0 + (a1 - a0) * q / n; o.push({ x: cx + Math.cos(t) * r, z: cz + Math.sin(t) * r }); } return o; }
function line(a, b, step = EXIT.step) { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step)), o = []; for (let q = 0; q <= n; q++) o.push({ x: a.x + (b.x - a.x) * q / n, z: a.z + (b.z - a.z) * q / n }); return o; }
const join = (...L) => { const o = []; for (const l of L) for (const p of l) { const q = o[o.length - 1]; if (!q || Math.hypot(p.x - q.x, p.z - q.z) > 0.05) o.push(p); } return o; };
function makeSlots(F) {
  const R = EXIT.turnR, bIn = EXIT.portIn, b0 = bIn - R, lead = R + 3, first = lead + 8.5; // första platsen så långt in att bilen hinner ställa sig i gången före svängen
  const lanes = F.W >= 92 ? [-F.W / 4, F.W / 4] : [0], nk = Math.max(1, Math.floor((F.L - 2 - first - 7) / EXIT.slotW) + 1), S = [];
  const P = (u, v) => ({ x: F.x + F.ux * u + F.vx * v, z: F.z + F.uz * u + F.vz * v });
  for (let li = 0; li < lanes.length; li++) for (let k = 0; k < nk; k++) for (const sg of [-1, 1]) {
    const lv = lanes[li], u = F.es * (F.L / 2 - first - k * EXIT.slotW), A = (a, b) => P(u + F.es * a, lv + sg * b), pose = A(0, EXIT.rowOff);
    // vinkel i världen för en punkt (a, b) relativt en cirkels mitt: räknas om från lokala riktningar
    const ang = (da, db) => { const x = F.ux * F.es * da + F.vx * sg * db, z = F.uz * F.es * da + F.vz * sg * db; return Math.atan2(z, x); };
    // in: från infarten in i gången (spline, jämnas ut), sedan exakt: rakt längs gången, kvartscirkel och rakt in under tältet
    const Cin = A(R, bIn), aS = ang(0, -R), aE = ang(-R, 0), dA = Math.atan2(Math.sin(aE - aS), Math.cos(aE - aS));
    const path = spline([F.E, P(F.es * (F.L / 2 - 1), lanes.length > 1 ? lv * 0.35 : 0), P(F.es * (F.L / 2 - 6), lv + sg * b0 * 0.5), A(lead + 6, b0), A(lead, b0)]);
    const tail = join(line(A(lead, b0), A(R, b0)), arcPts(Cin.x, Cin.z, R, aS, aS + dA), line(A(0, bIn), pose));
    // ut (formationen): backar rakt ut ur tältet och svänger bakåt in i gången så att nosen pekar mot infarten
    const Cout = A(-R, bIn), oS = ang(R, 0), oE = ang(0, -R), dO = Math.atan2(Math.sin(oE - oS), Math.cos(oE - oS));
    const rev = join(line(pose, A(0, bIn)), arcPts(Cout.x, Cout.z, R, oS, oS + dO));
    const out = spline([A(-R, b0), A(lead + 6, b0), P(F.es * (F.L / 2 - 6), lv + sg * b0 * 0.5), P(F.es * (F.L / 2 - 1), lanes.length > 1 ? lv * 0.35 : 0), F.E]);
    // egen startväg i planens andra ände: backar ut åt andra hållet (nosen mot den änden) och kör dit
    let rev2 = null, out2 = null;
    if (F.E2) { const q = F.es2 === F.es ? 1 : -1, C2 = A(-q * R, bIn), s2 = ang(q * R, 0), e2 = ang(0, -R), d2 = Math.atan2(Math.sin(e2 - s2), Math.cos(e2 - s2));
      rev2 = join(line(pose, A(0, bIn)), arcPts(C2.x, C2.z, R, s2, s2 + d2));
      out2 = spline([A(-q * R, b0), A(q * (5 - R), b0), P(F.es2 * (F.L / 2 - 6), lv + sg * b0 * 0.5), P(F.es2 * (F.L / 2 - 1), lanes.length > 1 ? lv * 0.35 : 0), F.E2]); }
    const a2 = tail[tail.length - 2], h = Math.atan2(pose.z - a2.z, pose.x - a2.x);
    S.push({ x: pose.x, z: pose.z, h, u, v: lv + sg * EXIT.rowOff, sg, lane: li, k, path, tail, rev, out, rev2, out2, port: { ...A(0, EXIT.portC), h }, side: [A(4.6, EXIT.portC + 0.2), A(-4.6, EXIT.portC + 0.2)],
      veh: A(0, EXIT.portC + 5.6), laneH: Math.atan2(F.uz, F.ux), lanePt: P(u, lv) });
  }
  S.sort((a, b) => a.k - b.k || a.lane - b.lane || a.sg - b.sg);
  return S;
}

// närmaste punkt på vägen eller depåplanen: { d: avstånd från vägens mitt (≤ vägens halva bredd på planen), y: höjd } (null långt ifrån)
export function exitNear(ex, x, z) {
  if (!ex) return null; const sb = ex.start?.box; if ((x < ex.box[0] || x > ex.box[1] || z < ex.box[2] || z > ex.box[3]) && !(sb && x > sb[0] && x < sb[1] && z > sb[2] && z < sb[3])) return null;
  const P = ex.pts; let bd = 1e9, by = 0;
  const seg = ex.grid ? ex.grid.get(Math.floor(x / ex.cell) + ',' + Math.floor(z / ex.cell)) || [] : null, cnt = seg ? seg.length : P.length - 1;
  for (let q = 0; q < cnt; q++) { const k = seg ? seg[q] : q + 1, a = P[k - 1], b = P[k], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; by = a.y + (b.y - a.y) * t; } }
  const SR = ex.start; if (SR && x > SR.box[0] && x < SR.box[1] && z > SR.box[2] && z < SR.box[3]) { const Q = SR.pts;
    for (let k = 1; k < Q.length; k++) { const a = Q[k - 1], b = Q[k], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      if (d < bd) { bd = d; by = a.y + (b.y - a.y) * t; } } }
  const F = ex.field;
  if (F) { const dx = x - F.x, dz = z - F.z, u = Math.abs(dx * F.ux + dz * F.uz) - F.L / 2, v = Math.abs(dx * F.vx + dz * F.vz) - F.W / 2;
    const o = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0), d = Math.max(0, o + EXIT.hw); if (d < bd) { bd = d; by = F.y; } }
  return { d: bd, y: by };
}

// fartgräns längs en väg: krökning + angivna gränser, bakåt så att bilen hinner bromsa (slutet = stopp)
function speedProfile(P, cum, vmax, kPre = 0) {
  const n = P.length, Vb = new Float32Array(n);
  for (let k = 0; k < n; k++) { const a = P[Math.max(0, k - 4)], b = P[k], c = P[Math.min(n - 1, k + 4)], d1 = Math.atan2(b.z - a.z, b.x - a.x), d2 = Math.atan2(c.z - b.z, c.x - b.x);
    const L = Math.max(0.5, cum[Math.min(n - 1, k + 4)] - cum[Math.max(0, k - 4)]), kap = Math.abs(Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1))) / L * 2;
    Vb[k] = Math.min(vmax[k], Math.sqrt(EXIT.aLat / Math.max(kap, 1e-4))); }
  Vb[n - 1] = 0;
  for (let k = n - 2; k >= 0; k--) Vb[k] = Math.min(Vb[k], Math.sqrt(Vb[k + 1] ** 2 + 2 * (k < kPre ? EXIT.aBrake * 0.8 : EXIT.aStop) * (cum[k + 1] - cum[k])));
  return Vb;
}
// jämnar ut en sammansatt väg från index i0 och framåt (fartgränserna följer med efter sträckan)
function smoothFrom(P, vmax, i0, it = 40) {
  if (P.length - i0 < 8) return [P, vmax]; const A = P.slice(i0), cA = cumOf(A), S = smoothPath(A, it), cS = cumOf(S), LA = cA[cA.length - 1] || 1, LS = cS[cS.length - 1] || 1, V = vmax.slice(i0);
  let j = 0; const vS = S.map((p, k) => { const u = cS[k] / LS * LA; while (j < cA.length - 2 && cA[j + 1] < u) j++; return V[j]; });
  return [[...P.slice(0, i0), ...S.slice(1)], [...vmax.slice(0, i0), ...vS.slice(1)]];
}
// rätar upp de sista (eller första) L metrarna av en utjämnad väg mot en rak linje (punkt A, riktning d) så att den möter
// den exakta biten (svängen in under tältet / backningen) utan knyck i riktningen
function alignTo(P, i0, i1, A, d, L, atEnd) { const n = Math.hypot(d.x, d.z) || 1, dx = d.x / n, dz = d.z / n; let acc = 0;
  for (let q = 0; q <= i1 - i0; q++) { const k = atEnd ? i1 - q : i0 + q, p = P[k]; if (q) { const o = P[atEnd ? k + 1 : k - 1]; acc += Math.hypot(p.x - o.x, p.z - o.z); } if (acc > L) break;
    const t = (p.x - A.x) * dx + (p.z - A.z) * dz, w = ss(1 - acc / L); P[k] = { x: p.x + (A.x + dx * t - p.x) * w, z: p.z + (A.z + dz * t - p.z) * w }; } }
function mkPath(c, P, vmax, extra) {
  const cum = cumOf(P), Vb = speedProfile(P, cum, vmax, extra.kPre || 0), a0 = along(P, cum, 0), a1 = along(P, cum, 1.2), h0 = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]); // samma riktning som stepExit räknar fram (±1,2 m)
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
  // efter funktionären: vägen in på planen jämnas ut (ingen knyck vid infarten); sista biten in under tältet följs exakt
  const cut = pre + Math.min(ex.pts.length - 1, Math.ceil(ex.gOff / EXIT.step) + 8); let [P2, v2] = S ? smoothFrom(P, vmax, cut, 40) : [P, vmax];
  if (S) { P2 = P2.slice(); v2 = v2.slice(); const t0 = S.tail[0], t1 = S.tail[1]; alignTo(P2, cut, P2.length - 1, t0, { x: t1.x - t0.x, z: t1.z - t0.z }, 9, true);
    for (const p of S.tail.slice(1)) { P2.push({ x: p.x, z: p.z }); v2.push(EXIT.vSlot + 0.6); } }
  else for (let q = Math.max(0, P2.length - 14); q < P2.length; q++) v2[q] = Math.min(v2[q], EXIT.vSlot + 1);
  mkPath(c, P2, v2, { order, kind: 'exit', slot, kPre: pre });
  const E = c.exit; E.pre = E.cum[pre]; E.uOff = E.pre + ex.gOff;
  return true;
}

// Formationen: från depåplatsen ut på depåvägen, upp på startsträckan bakom startrutorna och fram till bilens startruta
export function startForm(c, trk, ex, order, slot, grid) {
  const S = ex.slots[slot]; if (!S) return false;
  if (ex.start && S.rev2) return startFormRoad(c, trk, ex, order, slot, grid);
  if (ex.start?.auto) return startFormAuto(c, trk, ex, order, slot, grid);
  // först backar bilen ut ur tältet in i gången (stannar), sedan kör den framåt mot infarten
  const P = S.rev.map(p => ({ x: p.x, z: p.z })), vmax = P.map(() => EXIT.vRev), nRev = P.length; vmax[nRev - 1] = 0;
  for (const p of S.out.slice(1)) { P.push({ x: p.x, z: p.z }); vmax.push(EXIT.vField); }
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
  const [P2, v2] = smoothFrom(P, vmax, nRev - 1, 40), o0 = S.out[0], o1 = S.out[1]; alignTo(P2, nRev - 1, P2.length - 1, o0, { x: o1.x - o0.x, z: o1.z - o0.z }, 9, false);
  mkPath(c, P2, v2, { order, kind: 'form', slot, v: 0 }); const E = c.exit; E.revL = E.cum[nRev - 1];
  // för riktningen under backningen: backningsbiten förlängd rakt ut förbi vändpunkten (annars släpar riktningen i slutet av svängen)
  { const a = P[nRev - 2], b = P[nRev - 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; E.hFwd = Math.atan2(o1.z - o0.z, o1.x - o0.x); E.PR = P.slice(0, nRev); for (let q = 1; q <= 4; q++) E.PR.push({ x: b.x + (b.x - a.x) / L * q * 0.5, z: b.z + (b.z - a.z) / L * q * 0.5 }); E.cumR = cumOf(E.PR); }
  { const a = along(E.P, E.cum, E.revL), b = along(E.P, E.cum, E.revL + 1.2); E.hFwd = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  const r0 = along(E.PR || E.P, E.cumR || E.cum, 0), r1 = along(E.PR || E.P, E.cumR || E.cum, 1.2), h0 = Math.atan2(r1[1] - r0[1], r1[0] - r0[0]) + Math.PI; E.hOff = Math.atan2(Math.sin(c.h - h0), Math.cos(c.h - h0)); // bilen står med nosen in i tältet och backar ut
  return true;
}

// Formationen med den automatiska startvägen: backar ut ur tältet, kör gången till infarten, depåvägen tillbaka till avtaget,
// startvägen in på banan bakom startrutorna och sedan banan rakt fram till startrutan (sidoläget glider jämnt över)
function startFormAuto(c, trk, ex, order, slot, grid) {
  const S = ex.slots[slot], R = ex.pts, SR = ex.start, P = S.rev.map(p => ({ x: p.x, z: p.z })), vmax = P.map(() => EXIT.vRev), nRev = P.length; vmax[nRev - 1] = 0;
  const e = SR.pts[SR.pts.length - 1], l = trk.locateFull(e.x, e.z), s0 = l.i + l.f, dS = ((grid.f - s0) % trk.n + trk.n) % trk.n, L = dS * trk.ds;
  if (L < GRID_FREE || L > 160) return false; // startrutan ligger bakom påfarten: ingen väg dit (formationen körs då utan depån)
  for (const p of S.out.slice(1)) { P.push({ x: p.x, z: p.z }); vmax.push(EXIT.vField); }
  for (let k = R.length - 2; k > SR.kB; k--) { P.push({ x: R[k].x, z: R[k].z }); vmax.push(EXIT.vRoad); }
  for (const p of SR.pts) { P.push({ x: p.x, z: p.z }); vmax.push(EXIT.vForm); }
  const lat0 = Math.max(-trk.hwAt(l.i) + 1.6, Math.min(trk.hwAt(l.i) - 1.6, l.lat)), V = [];
  for (let m = 5; m < L - 9; m += 3) { const t = ss((m - 2) / Math.max(4, L - 14)); V.push(trk.point(s0 + m / trk.ds, lat0 + (grid.lat - lat0) * t)); }
  const [bx, bz] = trk.point(grid.f - 9 / trk.ds, grid.lat), [gx, gz] = trk.point(grid.f, grid.lat);
  const tail = spline([e, ...V.map(([x, z]) => ({ x, z })), { x: bx, z: bz }, { x: gx, z: gz }]);
  for (const p of tail.slice(1)) { P.push(p); vmax.push(EXIT.vForm); }
  for (let q = Math.max(0, P.length - 10); q < P.length; q++) vmax[q] = 3;
  const [P2, v2] = smoothFrom(P, vmax, nRev - 1, 24), o0 = S.out[0], o1 = S.out[1]; alignTo(P2, nRev - 1, P2.length - 1, o0, { x: o1.x - o0.x, z: o1.z - o0.z }, 9, false);
  mkPath(c, P2, v2, { order, kind: 'form', slot, v: 0 }); const E = c.exit; E.revL = E.cum[nRev - 1];
  { const a = P[nRev - 2], b = P[nRev - 1], Lr = Math.hypot(b.x - a.x, b.z - a.z) || 1; E.hFwd = Math.atan2(o1.z - o0.z, o1.x - o0.x); E.PR = P.slice(0, nRev); for (let q = 1; q <= 4; q++) E.PR.push({ x: b.x + (b.x - a.x) / Lr * q * 0.5, z: b.z + (b.z - a.z) / Lr * q * 0.5 }); E.cumR = cumOf(E.PR); }
  { const a = along(E.P, E.cum, E.revL), b = along(E.P, E.cum, E.revL + 1.2); E.hFwd = Math.atan2(b[1] - a[1], b[0] - a[0]); } // vändpunkten: backningen landar exakt i riktningen framåt (ingen knyck)
  const r0 = along(E.PR || E.P, E.cumR || E.cum, 0), r1 = along(E.PR || E.P, E.cumR || E.cum, 1.2), h0 = Math.atan2(r1[1] - r0[1], r1[0] - r0[0]) + Math.PI; E.hOff = Math.atan2(Math.sin(c.h - h0), Math.cos(c.h - h0));
  return true;
}
// Formationen på en bana med egen startväg: backar ut mot planens andra ände, kör ut genom grinden, startvägen ner till banan
// och sedan längs banan fram till startrutan
function startFormRoad(c, trk, ex, order, slot, grid) {
  const S = ex.slots[slot], R = ex.start.pts, P = S.rev2.map(p => ({ x: p.x, z: p.z })), vmax = P.map(() => EXIT.vRev), nRev = P.length; vmax[nRev - 1] = 0;
  for (const p of S.out2.slice(1)) { P.push({ x: p.x, z: p.z }); vmax.push(EXIT.vField); }
  // ligger startrutan strax bakom startvägens påfart (bakersta raden på Akaa) svänger bilen in på banan tidigare – inte ett helt varv runt
  const e0 = R[R.length - 1], l0 = trk.locateFull(e0.x, e0.z), bak = (((l0.i + l0.f - grid.f) % trk.n + trk.n) % trk.n) * trk.ds; let kS = R.length;
  if (bak < 60 && !ex.start.auto) { const [mx, mz] = trk.point(grid.f - 18 / trk.ds, l0.lat); let bd = 1e9; for (let k = 1; k < R.length; k++) { const d = Math.hypot(R[k].x - mx, R[k].z - mz); if (d < bd) { bd = d; kS = k + 1; } } }
  for (const p of R.slice(1, kS)) { P.push({ x: p.x, z: p.z }); vmax.push(EXIT.vForm); }
  // från startvägens slut längs banan: sidoläget glider över till startrutans
  const e = R[kS - 1], l = trk.locateFull(e.x, e.z), s0 = l.i + l.f, dS = ((grid.f - s0) % trk.n + trk.n) % trk.n, L = dS * trk.ds, lat0 = Math.max(-trk.hwAt(l.i) + 2, Math.min(trk.hwAt(l.i) - 2, l.lat));
  if (ex.start.auto && (L < GRID_FREE || L > 160)) return false;
  const V = []; for (let m = 6; m < L - 9; m += 4) { const t = m / L; V.push(trk.point(s0 + dS * t, lat0 + (grid.lat - lat0) * ss(t))); }
  const [bx, bz] = trk.point(grid.f - 9 / trk.ds, grid.lat), [gx, gz] = trk.point(grid.f, grid.lat);
  const tail = spline([e, ...V.map(([x, z]) => ({ x, z })), { x: bx, z: bz }, { x: gx, z: gz }]);
  for (const p of tail.slice(1)) { P.push(p); vmax.push(EXIT.vForm); }
  for (let q = Math.max(0, P.length - 10); q < P.length; q++) vmax[q] = 3;
  const [P2, v2] = smoothFrom(P, vmax, nRev - 1, 40), o0 = S.out2[0], o1 = S.out2[1]; alignTo(P2, nRev - 1, P2.length - 1, o0, { x: o1.x - o0.x, z: o1.z - o0.z }, 9, false);
  mkPath(c, P2, v2, { order, kind: 'form', slot, v: 0 }); const E = c.exit; E.revL = E.cum[nRev - 1];
  { const a = P[nRev - 2], b = P[nRev - 1], Lr = Math.hypot(b.x - a.x, b.z - a.z) || 1; E.hFwd = Math.atan2(o1.z - o0.z, o1.x - o0.x); E.PR = P.slice(0, nRev); for (let q = 1; q <= 4; q++) E.PR.push({ x: b.x + (b.x - a.x) / Lr * q * 0.5, z: b.z + (b.z - a.z) / Lr * q * 0.5 }); E.cumR = cumOf(E.PR); }
  { const a = along(E.P, E.cum, E.revL), b = along(E.P, E.cum, E.revL + 1.2); E.hFwd = Math.atan2(b[1] - a[1], b[0] - a[0]); } // vändpunkten: backningen landar exakt i riktningen framåt (ingen knyck)
  const r0 = along(E.PR || E.P, E.cumR || E.cum, 0), r1 = along(E.PR || E.P, E.cumR || E.cum, 1.2), h0 = Math.atan2(r1[1] - r0[1], r1[0] - r0[0]) + Math.PI; E.hOff = Math.atan2(Math.sin(c.h - h0), Math.cos(c.h - h0));
  return true;
}

// Ett steg för alla bilar som kör efter en förberäknad väg: fart, kö (avstånd i världen), stopp hos funktionären.
export function stepExit(cars, ex, dt) {
  const ev = [], list = cars.filter(c => c.exit && c.exit.phase !== 'parked').sort((a, b) => a.exit.order - b.exit.order);
  for (let k = 0; k < list.length; k++) {
    const c = list[k], E = c.exit; E.t += dt; E.v0 = E.v;
    if (E.phase === 'wait') { if (E.t < E.wait) { E.v = 0; continue; } E.phase = 'drive'; } // formationen: bilarna lämnar depån en och en
    if (E.phase === 'stop') { E.v = 0; E.a = 0; if (E.t - E.stopT >= (E.dwell ?? EXIT.dwellClean)) { E.phase = 'go'; ev.push({ c, type: 'go' }); } }
    else if (E.phase === 'cusp') { E.v = 0; E.a = 0; if (E.t - E.cuspT >= EXIT.cusp) E.phase = 'drive'; } // stannar i gången och lägger i ettan
    else {
      let lo = 0, hi = E.cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (E.cum[m] <= E.u) lo = m; else hi = m; }
      let vA = E.Vb[lo] + (E.Vb[hi] - E.Vb[lo]) * Math.min(1, (E.u - E.cum[lo]) / ((E.cum[hi] - E.cum[lo]) || 1)) + 0.25;
      if (E.phase === 'drive' && E.uOff != null) vA = Math.min(vA, Math.sqrt(2 * EXIT.aStop * 0.8 * Math.max(0, E.uOff - E.u - 0.25)) + (E.u < E.uOff - 0.4 ? 0.3 : 0));
      // kön: håll avstånd till bilar framför (de som körde iväg tidigare)
      const back = E.revL != null && E.u < E.revL, hx = Math.cos(c.h) * (back ? -1 : 1), hz = Math.sin(c.h) * (back ? -1 : 1); // färdriktningen (bakåt när den backar)
      for (let j = 0; j < list.length; j++) { const o = list[j]; if (o === c || o.exit.order > E.order || o.exit.phase === 'wait') continue; const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); if (d > 16 || (dx * hx + dz * hz) < d * 0.35) continue; vA = Math.min(vA, Math.sqrt(2 * 3.5 * Math.max(0, d - EXIT.gap))); }
      if (E.v < 0.05) E.blk = (E.blk || 0) + dt; else if (E.v > 1) E.blk = 0; // har den stått stilla i 6 s bakom en parkerad bil kör den förbi
      if (!(E.blk > 6)) for (const o of cars) if (o !== c && o.exit?.phase === 'parked') { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); if (d < 9 && (dx * hx + dz * hz) > d * 0.6 && E.cum[E.cum.length - 1] - E.u > 12) vA = Math.min(vA, Math.sqrt(2 * 3.5 * Math.max(0, d - 6))); }
      // mjuk fart: önskad acceleration mot målfarten, och accelerationen ändras gradvis (ingen ryckig gas/broms)
      const want = Math.max(-(vA < E.v - 2.5 ? EXIT.aHard : EXIT.aBrake), Math.min(EXIT.aGo, (vA - E.v) * 2.4)), jerk = (want < (E.a || 0) && vA < E.v - 1) ? 28 : 9;
      E.a = (E.a || 0) + Math.max(-jerk * dt, Math.min(jerk * dt, want - (E.a || 0))); E.v += E.a * dt; if (E.v < 0) { E.v = 0; E.a = Math.max(0, E.a); }
      E.u += E.v * dt;
      if (E.revL != null && !E.cusped && E.u >= E.revL - 0.02) { E.u = E.revL; E.v = 0; E.a = 0; E.cusped = true; E.phase = 'cusp'; E.cuspT = E.t; }
      // bilen stannar ALLTID hos funktionären: rullar den fram till honom stannar den där, oavsett fart
      if (E.phase === 'drive' && E.uOff != null && E.u >= E.uOff - 0.15 && (E.v < 0.4 || E.u >= E.uOff)) { E.u = Math.min(E.u, E.uOff); E.phase = 'stop'; E.stopT = E.t; E.v = 0; ev.push({ c, type: 'stop' }); }
      const L = E.cum[E.cum.length - 1]; if (E.u >= L - 0.08 && E.phase !== 'stop') { E.u = L; E.v = 0; E.phase = 'parked'; ev.push({ c, type: 'parked' }); }
    }
    // riktningen ur vägen (central skillnad); backningen och körningen framåt räknas var för sig så att vändpunkten inte suddas ut
    const rv = E.revL, rev = rv != null && E.u < rv - 1e-3 && E.phase !== 'cusp', lo = rev || rv == null ? 0 : rv, hi = rev ? rv : Infinity;
    const [x, z] = along(E.P, E.cum, E.u), hd = u => { const Q = rev && E.PR ? E.PR : E.P, C = rev && E.PR ? E.cumR : E.cum, h2 = rev && E.PR ? Infinity : hi, a = along(Q, C, Math.max(lo, u - 1.2)), b = along(Q, C, Math.min(h2, u + 1.2)); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    let hp = hd(E.u); const hp2 = hd(Math.min(hi, E.u + 2.5)); E.rev = rev; // i vändpunkten pekar backningen och körningen framåt åt samma håll
    if (rev && E.hFwd != null && rv - E.u < 1.5) { const w = ss(1 - (rv - E.u) / 1.5), tgt = E.hFwd + Math.PI; hp += Math.atan2(Math.sin(tgt - hp), Math.cos(tgt - hp)) * w; } // landar exakt i körriktningen framåt
    E.hOff *= Math.exp(-3.2 * dt); const hPrev = c.h; c.x = x; c.z = z; c.h = (E.rev ? hp + Math.PI : hp) + E.hOff;
    const dh = Math.atan2(Math.sin(hp2 - hp), Math.cos(hp2 - hp)) * (E.rev ? -1 : 1); c.steer += (Math.max(-1, Math.min(1, dh * 2.2)) - c.steer) * Math.min(1, 6 * dt);
    c.vx = E.rev ? -E.v : E.v; c.vy = 0; c.r = Math.atan2(Math.sin(c.h - hPrev), Math.cos(c.h - hPrev)) / Math.max(dt, 1e-4);
  }
  return ev;
}
// Kön ut ur depån: bilarna har olika långt till utfarten (platsen är fast, startrutan byts). Varje bil släpps ut så sent att bilarna före den i
// startordningen har lämnat varje punkt som de har gemensam (gången, utfarten, vägen till start) innan den själv kommer dit. Då kör ingen
// igenom någon annan, och ingen på bakre raden hinner före och ställer sig i vägen. cars: i startordning, efter startForm
export function formKo(cars, ex) {
  // bilens tidtabell: [x, z, tid] ungefär varannan meter, räknat från att den börjar backa
  const tab = c => { const E = c.exit, n = E.P.length, T = []; let t = 0, v = 0, sist = -9; for (let i = 0; i < n; i++) { if (i) { const ds = E.cum[i] - E.cum[i - 1]; v = Math.max(0.5, Math.min(Math.sqrt(v * v + 2 * EXIT.aGo * 0.8 * ds), E.Vb[i])); t += ds / v; if (E.cum[i - 1] < E.revL && E.cum[i] >= E.revL) { v = 0; t += EXIT.cusp + 0.4; } }
      if (i === n - 1 || E.cum[i] - sist >= 1.8) { sist = E.cum[i]; T.push([E.P[i].x, E.P[i].z, t]); } } return T; };
  const T = cars.map(tab), W = []; cars.forEach((c, k) => { let w = k ? -1e9 : 0; for (let o = 0; o < k; o++) for (const a of T[k]) for (const b of T[o]) { const dx = a[0] - b[0], dz = a[1] - b[1]; if (dx * dx + dz * dz < KO_NARA * KO_NARA) w = Math.max(w, W[o] + b[2] + KO_LUCKA - a[2]); } W.push(w > -1e8 ? w : W[k - 1] + 2.4); });
  const m = Math.min(...W); cars.forEach((c, i) => { c.exit.wait = W[i] - m; c.exit.phase = 'wait'; }); return Math.max(...T.map((t, i) => W[i] - m + t[t.length - 1][2])); } // → hela köns tid i sekunder
const KO_NARA = 3.6, KO_LUCKA = 1.1; // meter mellan bilarnas mitt som räknas som samma punkt, och sekunder tills nästa får komma dit
export const autoStartDbg = () => autoStart.dbg;
