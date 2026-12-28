// Terräng: banan får en höjdprofil och marken runt omkring formas efter den.
// Höjdskillnaden per bana kommer från banfakta där den är känd (Kouvola 20 m, Pihtipudas "lite");
// övriga är antagna. Själva kullarnas läge är genererat – det finns ingen uppmätt höjddata i spelet.
import { hash, mulberry } from './gl.js';
import { buildExit, exitNear, EXIT } from './exit.js';

const ELEV = { kouvola: 20, hyvinkaa: 8, joutsa: 6, rantasalmi: 6, pieksamaki: 8, pihtipudas: 3, akaa: 5, tammisaari: 5 };
const MAX_SLOPE = 0.11; // brantaste lutning längs banan (11 %) – brantare ger hopp och studsar i backkrönen
const CELL = 14;

export function ensureTerrain(trk) {
  if (trk.Y) return trk;
  const { n, X, Z, NX, NZ, w } = trk, rnd = mulberry(hash(trk.id + 'terr')), target = ELEV[trk.id.replace('-is', '')] ?? 5;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ext = Math.max(x1 - x0, z1 - z0);
  // tre långa vågor + en lutning ger mjuka backar
  const waves = []; for (let k = 0; k < 3; k++) { const th = rnd() * 6.283, lam = ext * (0.55 + rnd() * 0.7); waves.push([Math.cos(th) * 6.283 / lam, Math.sin(th) * 6.283 / lam, rnd() * 6.283, 1 / (k + 1)]); }
  const tilt = [(rnd() - 0.5) * 2 / ext, (rnd() - 0.5) * 2 / ext];
  const base = (x, z) => { let h = (x - cx) * tilt[0] + (z - cz) * tilt[1]; for (const [a, b, p, amp] of waves) h += amp * Math.sin(x * a + z * b + p); return h; };
  let Y = new Float32Array(n); for (let i = 0; i < n; i++) Y[i] = base(X[i], Z[i]);
  let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { lo = Math.min(lo, Y[i]); hi = Math.max(hi, Y[i]); }
  const f = target / Math.max(0.2, hi - lo), mid = (lo + hi) / 2;
  const H0 = (x, z) => (base(x, z) - mid) * f;
  for (let i = 0; i < n; i++) Y[i] = (Y[i] - mid) * f;
  // ritad höjdprofil (elev: höjd i meter per vägpunkt i data.js) går före den genererade
  if (trk.elevDef && trk.wpts && trk.elevDef.length === trk.wpts.length) {
    const K = trk.wpts.length, at = trk.wpts.map(p => trk.locateFull(p[0], p[1]).i), E = trk.elevDef, m0 = (Math.max(...E) + Math.min(...E)) / 2;
    for (let k = 0; k < K; k++) { const i0 = at[k], i1 = at[(k + 1) % K], len = ((i1 - i0) % n + n) % n || n;
      for (let q = 0; q < len; q++) { const t = q / len, s = (1 - Math.cos(Math.PI * t)) / 2; Y[w(i0 + q)] = E[k] + (E[(k + 1) % K] - E[k]) * s - m0; } }
  }
  // utjämning + lutningsspärr: krönen blir mjuka och ingen backe blir brantare än MAX_SLOPE
  const smooth = (R, passes) => { for (let pass = 0; pass < passes; pass++) { const B = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let q = -R; q <= R; q++) s += Y[w(i + q)]; B[i] = s / (2 * R + 1); } Y = B; } };
  smooth(6, 3);
  for (let it = 0; it < 6; it++) { const m = MAX_SLOPE * trk.ds;
    for (let i = 1; i < 2 * n; i++) { const a = w(i - 1), b = w(i); if (Y[b] - Y[a] > m) Y[b] = Y[a] + m; else if (Y[a] - Y[b] > m) Y[b] = Y[a] - m; }
    smooth(4, 1); }
  // startfållan är plan: banan runt anslutningen planas ut mot fållans höjd
  if (trk.startChute) { const ch = trk.startChute, j = trk.locateFull(ch.x1, ch.z1).i, yj = Y[j];
    const Lc = Math.hypot(ch.x1 - ch.x0, ch.z1 - ch.z0) || 1, ux = (ch.x1 - ch.x0) / Lc, uz = (ch.z1 - ch.z0) / Lc, over = i => { const dx = X[i] - ch.x0, dz = Z[i] - ch.z0, a = dx * ux + dz * uz, b = Math.abs(-dx * uz + dz * ux); return a > -3 - trk.HW[i] && a < Lc + 3 && b < (ch.w || 14) / 2 + trk.HW[i] + 1; };
    let f = 8; for (let q = 1; q <= 45; q++) if (over(w(j + q)) || over(w(j - q))) f = Math.max(f, q + 2);
    for (let q = -f - 47; q <= f + 47; q++) { const t = Math.min(1, Math.max(0, (Math.abs(q) - f) / 47)), s = t * t * (3 - 2 * t); Y[w(j + q)] = yj + (Y[w(j + q)] - yj) * s; }
    const m = MAX_SLOPE * trk.ds; for (let it = 0; it < 3; it++) for (let i = 1; i < 2 * n; i++) { const a = w(i - 1), b = w(i); if (Y[b] - Y[a] > m) Y[b] = Y[a] + m; else if (Y[a] - Y[b] > m) Y[b] = Y[a] - m; } }
  const SL = new Float32Array(n); for (let i = 0; i < n; i++) SL[i] = (Y[w(i + 2)] - Y[w(i - 2)]) / (4 * trk.ds);
  trk.Y = Y; trk.SL = SL; trk.elevRange = target; trk.bbox = { x0, x1, z0, z1, cx, cz, ext };
  trk.yAt = fi => { const i = w(Math.floor(fi)), t = fi - Math.floor(fi); return Y[i] + (Y[w(i + 1)] - Y[i]) * t; };

  // rumsligt index över alla körbara ytor: huvudbanan, lisälenkkin och startfållan
  const grid = new Map(), add = (x, z, hw, y, idx = -1) => { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(x, z, hw, y, idx); };
  for (let i = 0; i < n; i++) add(X[i], Z[i], trk.HW[i], Y[i], i);
  // lisälenkkin: egen mittlinje. Höjden = huvudspårets höjd bredvid (viktat medel av de närmaste banpartierna), så att
  // lisälenkkin ligger i samma nivå som huvudspåret den går intill hela vägen – och exakt på huvudspårets höjd vid avtaget och påfarten
  { const J = trk.joker, M = J.JM, JY = J.JY = new Float32Array(M), H = new Float32Array(M);
    for (let k = 0; k < M; k++) { let sw = 0, sy = 0; for (let i = 0; i < n; i++) { const d2 = (X[i] - J.JX[k]) ** 2 + (Z[i] - J.JZ[k]) ** 2; if (d2 > 2500) continue; const wq = 1 / (d2 + 4) ** 2; sw += wq; sy += wq * Y[i]; }
      H[k] = sw > 0 ? sy / sw : trk.yAt(J.iOf(k)); }
    const e0 = trk.yAt(J.iOf(0)) - H[0], e1 = trk.yAt(J.iOf(M - 1)) - H[M - 1];
    for (let k = 0; k < M; k++) { const u = k / (M - 1); H[k] += e0 * (1 - u) + e1 * u; }
    for (let pass = 0; pass < 3; pass++) { const B = H.slice(); for (let k = 1; k < M - 1; k++) { let s = 0, c = 0; for (let q = -3; q <= 3; q++) { const j = k + q; if (j >= 0 && j < M) { s += B[j]; c++; } } H[k] = s / c; } }
    const m = MAX_SLOPE * J.jds; for (let it = 0; it < 4; it++) { for (let k = 1; k < M; k++) H[k] = Math.min(H[k - 1] + m, Math.max(H[k - 1] - m, H[k])); for (let k = M - 2; k >= 0; k--) H[k] = Math.min(H[k + 1] + m, Math.max(H[k + 1] - m, H[k])); }
    for (let k = 0; k < M; k++) { let b = -1, bd2 = 1e9; for (let i = 0; i < n; i++) { const d2 = (X[i] - J.JX[k]) ** 2 + (Z[i] - J.JZ[k]) ** 2; if (d2 < bd2) { bd2 = d2; b = i; } }
      const t = Math.min(1, Math.max(0, (Math.sqrt(bd2) - trk.HW[b] - J.w * 0.4) / 9)), sm = t * t * (3 - 2 * t), al = (J.JX[k] - X[b]) * trk.TX[b] + (J.JZ[k] - Z[b]) * trk.TZ[b]; H[k] = trk.yAt(b + al / trk.ds + n) * (1 - sm) + H[k] * sm; }
    for (let k = 0; k < M; k++) { JY[k] = H[k]; if (k > 0 && k < M - 1) add(J.JX[k], J.JZ[k], J.w / 2, JY[k], -2 - k); } } // -2-k: lisälenkkins punkt k (-1 = startfållan)
  const ch = trk.startChute;
  if (ch) { const L = Math.hypot(ch.x1 - ch.x0, ch.z1 - ch.z0), near = trk.locateFull(ch.x1, ch.z1), yj = Y[near.i]; trk.chuteY = yj;
    for (let d = 0; d <= L; d += 2) add(ch.x0 + (ch.x1 - ch.x0) * d / L, ch.z0 + (ch.z1 - ch.z0) * d / L, (ch.w || 14) / 2, yj); }
  // stora vallar längs banan: brant insida mot banan, flack baksida
  const winter = trk.winter, bermH = winter ? 2.1 : 1.8, verge = trk.verge;
  const noise = (x, z) => Math.sin(x * 0.071 + z * 0.043) * Math.sin(z * 0.089 - x * 0.031);
  // marken längre bort följer banans höjder (avståndsviktat medel) + lite egna kullar – så att terrängen hänger ihop med banan
  const SX = [], SZ = [], SY = []; for (let i = 0; i < n; i += 3) { SX.push(X[i]); SZ.push(Z[i]); SY.push(Y[i]); }
  const idw = (x, z) => { let sw = 0, sy = 0; for (let k = 0; k < SX.length; k++) { const d2 = (x - SX[k]) ** 2 + (z - SZ[k]) ** 2, wq = 1 / (d2 + 400); sw += wq; sy += wq * SY[k]; } return sy / sw; };
  const hills = trk.elevDef ? 0.15 : 0.3;
  // utkörningsvägen efter mål (exit.js): läggs där den inte krockar med något; marken planas ut längs den nedan
  const bdAt = (x, z) => { const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL); let bd = 1e9;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const c = grid.get((gx + a) + ',' + (gz + b)); if (!c) continue; for (let q = 0; q < c.length; q += 5) { const d = Math.hypot(x - c[q], z - c[q + 1]) - c[q + 2]; if (d < bd) bd = d; } }
    return bd; };
  const bdTrack = (x, z) => { const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL); let bd = 1e9; // som bdAt men utan startfållan (depåvägen får korsa den)
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const c = grid.get((gx + a) + ',' + (gz + b)); if (!c) continue; for (let q = 0; q < c.length; q += 5) { if (c[q + 4] === -1) continue; const d = Math.hypot(x - c[q], z - c[q + 1]) - c[q + 2]; if (d < bd) bd = d; } }
    return bd; };
  let EXR = null; try { EXR = trk.exit = buildExit(trk, bdAt, bdTrack); } catch (e) { console.warn('Utkörningsvägen kunde inte läggas:', e); trk.exit = null; }
  // höjd i en godtycklig punkt + avstånd till närmaste bankant (negativt = på banan)
  trk.heightAt = (x, z, out) => {
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL); let bd = 1e9, by = 0, bi = -1, bx = 0, bz = 0;
    let sw = 0, swy = 0;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const c = grid.get((gx + a) + ',' + (gz + b)); if (!c) continue;
      for (let q = 0; q < c.length; q += 5) { const d = Math.hypot(x - c[q], z - c[q + 1]) - c[q + 2];
        { const wq = 1 / Math.max(0.5, d) ** 4; sw += wq; swy += wq * c[q + 3]; } // viktat medel av alla närliggande banpartier
        // på själva banan vinner banans egna punkter över startfållan (som har konstant höjd) – annars blir det kanter där de överlappar
        const better = d < bd ? !(bi !== -1 && bd <= 0 && c[q + 4] === -1) : (c[q + 4] !== -1 && bi === -1 && d <= 0);
        if (better) { bd = d; by = c[q + 3]; bi = c[q + 4]; bx = c[q]; bz = c[q + 1]; } } }
    // Banans höjd interpoleras längs banan mellan provpunkterna (var 2 m) – annars går bilen "i trappor" i backarna
    if (bi <= -2) { // lisälenkkin: dess egen höjd, interpolerad längs dess mittlinje
      const J = trk.joker, kk = -2 - bi, f = Math.min(J.JM - 1, Math.max(0, kk + ((x - J.JX[kk]) * J.JTX[kk] + (z - J.JZ[kk]) * J.JTZ[kk]) / J.jds)), k0 = Math.min(J.JM - 2, Math.floor(f));
      by = J.JY[k0] + (J.JY[k0 + 1] - J.JY[k0]) * (f - k0); }
    else if (bi >= 0) { // projicera på segmentet mellan provpunkten och grannen åt rätt håll (samma segment oavsett vilken punkt som är närmast)
      // läget mellan två "snittplan" (vinkelräta mot banan i varje provpunkt) – kontinuerligt även i kurvor och vid sidan av mittlinjen.
      // På insidan av snäva kurvor är närmaste provpunkt ofta fel segment, så vi letar det segment vars snitt verkligen omsluter punkten.
      let found = false, bestLat = 1e9;
      for (let k = -8; k <= 7; k++) { const i0 = w(bi + k), i1 = w(i0 + 1), a0 = (x - X[i0]) * trk.TX[i0] + (z - Z[i0]) * trk.TZ[i0], a1 = (x - X[i1]) * trk.TX[i1] + (z - Z[i1]) * trk.TZ[i1];
        if (a0 < 0 || a1 > 0) continue; const lat = Math.abs((x - X[i0]) * NX[i0] + (z - Z[i0]) * NZ[i0]); if (lat >= bestLat) continue;
        bestLat = lat; found = true; by = Y[i0] + (Y[i1] - Y[i0]) * (a0 / ((a0 - a1) || 1e-6)); }
      if (!found) { const fw = (x - bx) * trk.TX[bi] + (z - bz) * trk.TZ[bi] >= 0, i0 = fw ? bi : w(bi - 1), i1 = w(i0 + 1);
        const a0 = (x - X[i0]) * trk.TX[i0] + (z - Z[i0]) * trk.TZ[i0], a1 = (x - X[i1]) * trk.TX[i1] + (z - Z[i1]) * trk.TZ[i1], t = Math.max(0, Math.min(1, a0 / ((a0 - a1) || 1e-6)));
        by = Y[i0] + (Y[i1] - Y[i0]) * t; } }
    let h;
    if (bd <= 0) h = by;
    else { if (sw > 0) by = swy / sw; /* utanför banan: mjuk övergång mellan banpartier på olika höjd (ingen klippkant mittemellan) */ const r = Math.hypot(x - cx, z - cz), far = Math.max(0, r - ext * 0.62 - 60);
      const wild = idw(x, z) + (H0(x, z) - idw(x, z)) * hills + noise(x, z) * 0.9 + Math.min(95, far * far * 0.0011) * (0.55 + 0.45 * Math.sin(Math.atan2(z - cz, x - cx) * 3 + waves[0][2]) ** 2);
      if (bd > 1e8) h = wild;
      else { const t = Math.min(1, Math.max(0, (bd - 2) / 30)), s = t * t * (3 - 2 * t); h = by + (wild - by) * s;
        const bermC = verge + 2.6, bb = (bd - bermC) / (bd < bermC ? 1.3 : 3.4); h += bermH * Math.exp(-bb * bb); }
      if (EXR?.field) { const F = EXR.field, dx = x - F.x, dz = z - F.z, u = Math.abs(dx * F.ux + dz * F.uz) - F.L / 2, v = Math.abs(dx * F.vx + dz * F.vz) - F.W / 2, fd = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
        if (fd < 22) { const t = Math.min(1, Math.max(0, fd / 22)), s = t * t * (3 - 2 * t), nw = Math.min(1, Math.max(0, (bd - verge - 6) / 8)); h += (F.y - h) * (1 - s) * nw; } }
      if (EXR) { const r = exitNear(EXR, x, z); if (r && r.d < EXIT.hw + 3.5) { const t = Math.max(0, (r.d - EXIT.hw) / 3.5), s = t * t * (3 - 2 * t); h = r.y + (h - r.y) * s; } } } // utkörningsvägen: plan väg genom vallen
    if (out) { out.d = bd; out.h = h; }
    return h; };
  return trk;
}
