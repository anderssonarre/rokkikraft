// Anticheat: bilens körlinje är beviset.
// Medan man kör sparas bilens läge tio gånger i sekunden. Samma kontroll körs på två ställen: i det egna spelet när loppet är slut
// (fuskat lopp räknas inte), och hos ALLA andra spelare när en varvtid kommer in från topplistan. En tid utan en körlinje som
// håller för fysiken visas aldrig – det hjälper alltså inte att ändra i sitt eget spel.
// Kontrollen: hela banan är körd i rätt ordning, tiden stämmer med körlinjen, bilen har inte flyttat sig orimligt och inte svängt,
// bromsat eller accelererat hårdare än däck kan (gränserna är uppmätta med spelets starkaste bilar på alla 26 banor, med marginal).
export const STEP = 0.1, Q = 0.05;                          // sekunder mellan punkterna, upplösning i meter
const VMAX = 92, G = 9.81, LIM = { grus: 2.3, asfalt: 2.3, is: 1.4 };   // m/s · g per underlag (uppmätt som mest 1,6 / 1,5 / 0,8 g i 90 % av tiden)

// ---------- körlinjen som text: första punkten, sedan skillnader (zigzag + 7 bitar i taget), base64 ----------
export function pack(P) { const B = []; let px = 0, pz = 0; const put = v => { v = v < 0 ? -v * 2 - 1 : v * 2; while (v > 127) { B.push((v & 127) | 128); v = Math.floor(v / 128); } B.push(v); };
  for (const [x, z] of P) { const a = Math.round(x / Q), b = Math.round(z / Q); put(a - px); put(b - pz); px = a; pz = b; }
  let s = ''; for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode(...B.slice(i, i + 8192)); return btoa(s); }
export function unpack(t) { const s = atob(t), P = [], L = []; let v = 0, m = 1; for (let i = 0; i < s.length; i++) { const b = s.charCodeAt(i); v += (b & 127) * m; if (b & 128) { m *= 128; if (m > 2 ** 42) return []; continue; } L.push(v % 2 ? -(v + 1) / 2 : v / 2); v = 0; m = 1; }
  let x = 0, z = 0; for (let i = 0; i + 1 < L.length; i += 2) { x += L[i]; z += L[i + 1]; P.push([x * Q, z * Q]); } return P; }

// ---------- fysiken: P = punkter med STEP s mellanrum, cut = index där spelet självt ställt tillbaka bilen på vägen ----------
export function checkPhysics(trk, P, cut = []) {
  const n = P.length, near = i => cut.some(c => Math.abs(c - i) <= 6); let fast = 0, hard = 0, m = 0, li = -1;
  for (let i = 1; i < n; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (!Number.isFinite(d)) return 'trasig körlinje'; if (near(i)) continue; if (d > VMAX * STEP * 1.5) return 'bilen hoppade'; if (d > VMAX * STEP) fast++; }
  if (fast > 3) return 'för hög fart';
  for (let i = 4; i < n - 4; i++) { if (near(i)) continue; const a = Math.hypot(P[i + 4][0] - 2 * P[i][0] + P[i - 4][0], P[i + 4][1] - 2 * P[i][1] + P[i - 4][1]) / (16 * STEP * STEP) / G;
    if (i % 5 === 0 || li < 0) li = (li < 0 ? trk.locateFull(P[i][0], P[i][1]) : trk.locate(P[i][0], P[i][1], li, 14)).i; m++; if (a > (LIM[trk.surfTypeAt ? trk.surfTypeAt(li) : trk.surface] || LIM.grus)) hard++; }
  return m >= 40 && hard / m > 0.08 ? 'för bra grepp' : ''; }

// ---------- varvet: hela banan i ordning, och tiden mellan passagerna av mållinjen ----------
// laps = antal varv, standing = tiden börjar vid startljuset (stillastående start) i stället för vid mållinjen
export function checkLaps(trk, P, t, laps = 1, standing = false) {
  const n = trk.n, ds = trk.ds; if (P.length < 20 || P.length > 12000) return 'trasig körlinje';
  // läget längs banan: huvudspåret, eller motsvarande punkt när bilen är på lisälenkkin
  const J = trk.joker, onJ = J?.JX ? p => { let b = -1, bd = (J.w / 2 + 4) ** 2; for (let k = 0; k < J.JM; k++) { const d = (J.JX[k] - p[0]) ** 2 + (J.JZ[k] - p[1]) ** 2; if (d < bd) { bd = d; b = k; } } return b < 0 ? null : { f: J.iOf(b), d: Math.sqrt(bd) }; } : () => null;
  let l = trk.locateFull(P[0][0], P[0][1]), u = l.i + (l.f || 0), out = 0; if (u > n / 2) u -= n; const U = [u];
  for (let i = 1; i < P.length; i++) { let o = trk.locate(P[i][0], P[i][1], l.i, 16), f = o.i + (o.f || 0); const w = trk.hwAt ? trk.hwAt(o.i) : trk.HW[o.i], jo = Math.abs(o.lat) > w * 0.6 ? onJ(P[i]) : null; if (jo && Math.abs(o.lat) > w) { f = jo.f; o = trk.locate(P[i][0], P[i][1], trk.w(Math.round(f)), 30); o = { ...o, i: trk.w(Math.round(f)) }; } let d = f - (((u % n) + n) % n); if (d > n / 2) d -= n; if (d < -n / 2) d += n;
    if (Math.abs(d) * ds > (jo ? 40 : 22)) return 'genade'; u += d; U.push(u); l = o; if (!jo && Math.abs(o.lat) > w + 8) out++; }
  if (out / P.length > 0.3) return 'körde inte på banan';
  const cross = k => { for (let i = 1; i < U.length; i++) if (U[i - 1] < k && U[i] >= k) return (i - 1 + (k - U[i - 1]) / (U[i] - U[i - 1])) * STEP; return NaN; };
  const a = standing ? 0 : cross(0), b = cross(laps * n); if (standing && (U[0] > 4 / ds || U[0] < -90 / ds || Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) > 0.6)) return 'fel start';
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 'inte ett helt varv';
  return Math.abs(b - a - t) > 0.08 ? 'tiden stämmer inte' : ''; }

// En inskickad tid: { t, tr, s: 1 om varvet är det första (stillastående start) } → '' om den håller, annars varför inte
export function checkEntry(trk, e, laps = 1, standing = !!e?.s) {
  if (!(e?.t > 5 && e.t < 3600) || typeof e.tr !== 'string' || e.tr.length > 60000) return 'ingen körlinje';
  let P; try { P = unpack(e.tr); } catch (x) { return 'trasig körlinje'; }
  if (P.length * STEP > e.t + 3) return 'trasig körlinje';
  return checkLaps(trk, P, e.t, laps, standing) || checkPhysics(trk, P); }

// ---------- vakten i loppet ----------
const KL = () => globalThis.document?.timeline?.currentTime ?? performance.now(); // en andra klocka: fuskprogram som skruvar upp hastigheten ändrar sällan båda
const print = s => JSON.stringify(Object.entries(s).filter(([, v]) => typeof v === 'number' || typeof v === 'string' || Array.isArray(v)));
export class Vakt {
  constructor(race) { this.P = []; this.cut = []; this.laps = []; this.sim = 0; this.start(); this.spec = race.player?.spec; this.fp = this.spec ? print(this.spec) : ''; this.lt = -1; }
  start() { this.p0 = performance.now(); this.d0 = KL(); } // klockan börjar vid startljuset; bilens värden låses redan när loppet byggs
  step(c, t, dt) { this.sim += dt; if (this.lt < 0) { this.lt = t; this.x = c.x; this.z = c.z; this.P.push([c.x, c.z]); this.T0 = t; return; }
    while (this.T0 + this.P.length * STEP <= t && this.P.length < 12000) { const k = t > this.lt ? (this.T0 + this.P.length * STEP - this.lt) / (t - this.lt) : 1; this.P.push([this.x + (c.x - this.x) * k, this.z + (c.z - this.z) * k]); }
    this.lt = t; this.x = c.x; this.z = c.z; }
  stracka() { let d = 0; for (let i = 1; i < this.P.length; i++) d += Math.hypot(this.P[i][0] - this.P[i - 1][0], this.P[i][1] - this.P[i - 1][1]); return d; }
  reset() { this.cut.push(this.P.length); }                   // spelet ställde tillbaka bilen på vägen
  lap(t, end) { this.laps.push({ t, a: end - t, b: end }); }
  part(a, b) { const i = Math.max(0, Math.floor((a - this.T0) / STEP) - 3), j = Math.min(this.P.length, Math.ceil((b - this.T0) / STEP) + 4); return this.cut.some(c => c >= i - 1 && c <= j) ? null : this.P.slice(i, j); }
  // clock = false i testerna (de kör loppet snabbare än verkligheten)
  result(trk, { clock = true, finishT = null, laps = 1, spec = this.spec } = {}) {
    let why = ''; const wall = Math.min(KL() - this.d0 + 250, performance.now() - this.p0) / 1000;
    if (this.spec && (spec !== this.spec || print(this.spec) !== this.fp)) why = 'bilen ändrades under loppet'; else if (clock && this.sim > wall * 1.05 + 2) why = 'spelet kördes för snabbt'; else if (finishT && this.stracka() < laps * trk.n * trk.ds * 0.75) why = 'gick i mål utan att köra klart'; else why = checkPhysics(trk, this.P, this.cut);
    const out = { ok: !why, why, lap: null, run: null }; if (why) return out;
    for (const L of [...this.laps].sort((a, b) => a.t - b.t).slice(0, 3)) { const P = this.part(L.a, L.b); if (P) { const e = { t: Math.round(L.t * 1000) / 1000, tr: pack(P), ...(L.a < 0.01 ? { s: 1 } : {}) }; if (!checkEntry(trk, e)) { out.lap = e; break; } } }
    if (finishT && Math.abs(this.T0) < 0.05) { const P = this.part(0, finishT); if (P) { const e = { t: Math.round(finishT * 1000) / 1000, tr: pack(P) }; if (!checkEntry(trk, e, laps, true)) out.run = e; } }
    return out; }
}
Object.freeze(Vakt.prototype); Object.freeze(Vakt);

// ---------- motståndarna online: lägesrapporterna måste hänga ihop ----------
// prev/now = { t (ms, avsändarens klocka), x, z, vx, vy, prog, wall (ms, vår klocka) }. Returnerar orsaken när det blivit för många fel.
export function checkRemote(A, now, race, claim) {
  const p = A.p; A.p = now; if (!p) { A.t0 = now.t - now.wall; return ''; } const dt = (now.t - p.t) / 1000; if (!(dt > 0.02)) return '';
  if (!claim) { if (Math.hypot(now.x - p.x, now.z - p.z) > VMAX * dt + 12) A.n = (A.n || 0) + 1; if (Math.hypot(now.vx, now.vy) > VMAX + 3) A.n = (A.n || 0) + 1; }
  if (now.t - now.wall - A.t0 > 4000) return 'spelet kördes för snabbt';
  if (A.n >= 4) return 'orimliga förflyttningar';
  if (claim && !A.done) { A.done = 1; const L = race.laps * race.n; if ((L - p.prog) * race.ds > VMAX * dt + 40) return 'gick i mål utan att köra klart'; if (claim.finishT < L * race.ds / 75) return 'omöjlig tid'; }
  if (claim?.bestLap && claim.bestLap < race.n * race.ds / 75) return 'omöjlig varvtid';
  return ''; }
