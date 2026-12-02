// Utkörning efter målgång: ca 30 m efter mållinjen svänger bilarna av banan, gör en U-sväng och kör tillbaka mot mållinjen
// på en mindre väg vid sidan av banan. Ungefär bredvid mållinjen står en funktionär (vid STOP-skylten) som visar straffet.
// Bilarna kör en och en i kö i den ordning de gick i mål. Vägen läggs där den inte krockar med andra banpartier,
// byggnader eller flaggposter; marken planas ut längs vägen (terrain.js) och landskapet hålls borta från den (view3.js).

export const EXIT = { m: 30, hw: 2.6, step: 0.5, vTurn: 6.2, vRoad: 8.5, aBrake: 6.5, aHard: 11, aStop: 2.8, aGo: 2.4, gap: 7.8, dwell: 2.8, dwellClean: 1.0 };

const ss = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// bdAt(x, z): avstånd till närmaste körbara yta (huvudspår, lisälenkki, startfålla), negativt = på den
export function buildExit(trk, bdAt) {
  const { n, ds, w } = trk, f0 = trk.finishIdx || 0, V = trk.verge || 4.5, H = EXIT.hw;
  const blocked = (x, z, m = 1.5) => (trk.buildings || []).some(b => Math.abs(x - b.x) < b.sx / 2 + H + m && Math.abs(z - b.z) < b.sz / 2 + H + m)
    || (trk.posts || []).some(p => Math.hypot(x - p.x, z - p.z) < H + 2.5);
  const tryOne = (side, extra, exitM) => {
    const e = f0 + exitM / ds, hwE = trk.hwAt(Math.round(e)), a = hwE - 1.3, D = hwE + V + extra, R = (D - a) / 2;
    const P = []; let lastDir = null;
    const push = (s, l, chk) => { const [x, z] = trk.point(s, l); if (chk && (bdAt(x, z) < Math.min(Math.abs(l) - trk.hwAt(Math.round(s)) - 0.8, H + 1.5) || blocked(x, z))) /* närmast ska vara den egna banan, på rätt avstånd */ return false;
      if (P.length) { const q = P[P.length - 1], dx = x - q.x, dz = z - q.z, L = Math.hypot(dx, dz); if (L < 0.05) return true; const d = [dx / L, dz / L];
        if (lastDir && d[0] * lastDir[0] + d[1] * lastDir[1] < 0.6) return false; lastDir = d; } // vägen får inte vika tvärt (kurva innanför vägen)
      P.push({ x, z, s, l }); return true; };
    // U-svängen: från bankanten ut och runt, så att bilen kör tillbaka parallellt med banan
    const nT = Math.ceil(Math.PI * R / EXIT.step);
    for (let k = 0; k <= nT; k++) { const th = Math.PI * k / nT; if (!push(e + R * Math.sin(th) / ds, side * (a + R * (1 - Math.cos(th))), th > 1.1)) return null; }
    const uTurn = P.length - 1;
    // vägen tillbaka mot mållinjen, förbi funktionären och vidare en bit (där bilarna kör iväg till depån)
    const nB = Math.ceil(exitM / EXIT.step);
    for (let k = 1; k <= nB; k++) if (!push(e - exitM * k / nB / ds, side * D, true)) return null;
    const iOff = P.length - 1; let more = 0;
    for (let k = 1; k <= 25 / EXIT.step; k++) { if (!push(f0 - k * EXIT.step / ds, side * D, true)) break; more = k * EXIT.step; }
    if (more < 8) return null;
    // funktionären på förarsidan (bilen kör bakåt längs banan → förarsidan är banans +normal), STOP-skylten strax före honom
    const lo = side * D + H + 1.0, [ox, oz] = trk.point(f0, lo), [sx, sz] = trk.point(f0 + 3 / ds, lo + 0.4);
    if (bdAt(ox, oz) < 1.5 || blocked(ox, oz, 0.3)) return null;
    const cum = [0]; for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z));
    const yAt = s => trk.yAt ? trk.yAt(((s % n) + n) % n) : 0; for (const p of P) p.y = yAt(p.s);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const i0 = w(Math.round(f0));
    return { side, D, e, a, R, pts: P, cum, L: cum[cum.length - 1], gTurn: cum[uTurn], gOff: cum[iOff] - 0.4, gEnd: cum[cum.length - 1] - 2,
      off: { x: ox, z: oz, y: yAt(f0), face: Math.atan2(-trk.NZ[i0], -trk.NX[i0]) }, stop: { x: sx, z: sz, y: yAt(f0), ry: Math.atan2(trk.TX[i0], trk.TZ[i0]) },
      box: [x0 - 8, x1 + 8, z0 - 8, z1 + 8] };
  };
  const sides = [trk.outSign || 1, -(trk.outSign || 1)];
  for (const exitM of [EXIT.m, 38, 46]) for (const side of sides) for (const extra of [12, 9, 15, 18]) { const r = tryOne(side, extra, exitM); if (r) return r; }
  return null;
}

// närmaste punkt på vägen: { d: avstånd från vägens mittlinje, y: vägens höjd } (null långt ifrån vägen)
export function exitNear(ex, x, z) {
  if (!ex || x < ex.box[0] || x > ex.box[1] || z < ex.box[2] || z > ex.box[3]) return null;
  const P = ex.pts; let bd = 1e9, by = 0;
  for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; by = a.y + (b.y - a.y) * t; } }
  return { d: bd, y: by };
}

// punkt + riktning på en polyline med kumulativ längd
function along(P, cum, u) {
  if (u <= 0) { const a = P[0], b = P[1]; return [a.x, a.z, Math.atan2(b.z - a.z, b.x - a.x)]; }
  let lo = 0, hi = cum.length - 1; if (u >= cum[hi]) { const a = P[hi - 1], b = P[hi]; return [b.x, b.z, Math.atan2(b.z - a.z, b.x - a.x)]; }
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= u) lo = m; else hi = m; }
  const a = P[lo], b = P[hi], t = (u - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
  return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, Math.atan2(b.z - a.z, b.x - a.x)];
}

// En bil som gått i mål börjar köra ut: en egen bit längs banan från där den är till U-svängen, sedan den gemensamma vägen.
export function startExit(c, trk, ex, order) {
  const s0 = c.pf ?? c.i, l0 = c.lat || 0, dS = ((ex.e - s0) % trk.n + trk.n) % trk.n, len = dS * trk.ds, k = Math.max(2, Math.ceil(len / EXIT.step)), P = [];
  if (len > 80) return false; // bilen är inte nära målet (borde inte hända)
  for (let q = 0; q < k; q++) { const t = q / k, [x, z] = trk.point(s0 + dS * t, l0 + (ex.side * ex.a - l0) * ss(t)); P.push({ x, z }); }
  const cum = [0]; for (let q = 1; q < P.length; q++) cum.push(cum[q - 1] + Math.hypot(P[q].x - P[q - 1].x, P[q].z - P[q - 1].z));
  const pre = cum[cum.length - 1] + Math.hypot(ex.pts[0].x - P[P.length - 1].x, ex.pts[0].z - P[P.length - 1].z);
  const h0 = along(P, cum, 0)[2];
  c.exit = { P, cum, pre, u: 0, v: Math.max(0, Math.hypot(c.vx, c.vy)), order, phase: 'drive', hOff: Math.atan2(Math.sin(c.h - h0), Math.cos(c.h - h0)), t: 0 };
  return true;
}

// Ett steg för alla utkörande bilar: fart efter vägen, kön och stoppet vid funktionären. Returnerar händelser (stopp/klar).
export function stepExit(cars, ex, dt) {
  const ev = [], list = cars.filter(c => c.exit && c.exit.phase !== 'gone').sort((a, b) => a.exit.order - b.exit.order);
  for (let k = 0; k < list.length; k++) {
    const c = list[k], E = c.exit, g = E.u - E.pre; E.t += dt;
    E.v0 = E.v;
    if (E.phase === 'stop') { E.v = 0; if (E.t - E.stopT >= (E.dwell ?? EXIT.dwellClean)) { E.phase = 'go'; ev.push({ c, type: 'go' }); } }
    else {
      let vA = g < 0 ? Math.sqrt(EXIT.vTurn ** 2 + 2 * EXIT.aBrake * (-g)) : g < ex.gTurn ? EXIT.vTurn : EXIT.vRoad;
      if (E.phase === 'drive') vA = Math.min(vA, Math.sqrt(2 * EXIT.aStop * Math.max(0, ex.gOff - g)) + (g < ex.gOff - 0.15 ? 0.35 : 0));
      const ah = list[k - 1]; if (ah && ah.exit.phase !== 'gone') { const gap = (ah.exit.u - ah.exit.pre) - g - EXIT.gap; vA = Math.min(vA, Math.sqrt(2 * 3.5 * Math.max(0, gap))); }
      E.v += Math.max(-(vA < E.v - 1.5 ? EXIT.aHard : EXIT.aBrake) * dt, Math.min(EXIT.aGo * dt, vA - E.v)); if (E.v < 0) E.v = 0; // för fort (t.ex. snabb målgång): hård inbromsning
      E.u += E.v * dt;
      // bilen stannar ALLTID hos funktionären: rullar den fram till honom stannar den där, oavsett fart
      if (E.phase === 'drive' && E.u - E.pre >= ex.gOff - 0.15 && (E.v < 0.4 || E.u - E.pre >= ex.gOff)) { E.u = Math.min(E.u, E.pre + ex.gOff); E.phase = 'stop'; E.stopT = E.t; E.v = 0; ev.push({ c, type: 'stop' }); }
      if (E.phase === 'go' && g >= ex.gEnd) { E.phase = 'gone'; ev.push({ c, type: 'gone' }); }
    }
    // läge och riktning på vägen; riktningen glider mjukt över från bilens egen (t.ex. i en sladd över mållinjen)
    const gg = E.u - E.pre, [x, z, hp] = gg < 0 ? along(E.P, E.cum, E.u) : along(ex.pts, ex.cum, gg), [x2, z2, hp2] = gg < 0 ? along(E.P, E.cum, E.u + 1.5) : along(ex.pts, ex.cum, gg + 1.5);
    E.hOff *= Math.exp(-3.2 * dt); const hPrev = c.h; c.x = x; c.z = z; c.h = hp + E.hOff;
    const dh = Math.atan2(Math.sin(hp2 - hp), Math.cos(hp2 - hp)); c.steer += (Math.max(-1, Math.min(1, dh * 2.2)) - c.steer) * Math.min(1, 6 * dt);
    c.vx = E.v; c.vy = 0; c.r = Math.atan2(Math.sin(c.h - hPrev), Math.cos(c.h - hPrev)) / Math.max(dt, 1e-4);
  }
  return ev;
}
