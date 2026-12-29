// Vältning: när en bil snubblar på sidan (sladd ut i mjuk mark, vall, hård smäll) räknas den som en stel kropp i tvärsnitt – hjul, dörrar,
// bälteslinje och tak tar i marken var för sig med fjädring och friktion. Därför kan bilen gå upp på två hjul och falla tillbaka, rulla
// ett eller flera varv och landa på hjulen, eller bli liggande på sidan eller taket. Vanlig körning (phys i race.js) rörs inte: så fort
// bilen står på hjulen igen lämnas den tillbaka dit.
// f = rullvinkel (rad, + = åt höger), om = rullhastighet, y = tyngdpunktens höjd över havet, u = i sidled (+ höger), v = uppåt
const G = 9.81, H = 0.52, K2 = 0.40, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// punkter på bilens tvärsnitt räknat från tyngdpunkten: [i sidled, höjd, hjul?]
const shape = c => { const w = (c.spec.wid || 1.7) / 2, top = clamp((c.spec.hgt || 1.42), 1.3, 3.2) - H, p = []; for (const s of [-1, 1]) p.push([s * (w - 0.09), -H, 1], [s * w, -0.26, 0], [s * w, 0.36, 0], [s * w * 0.74, top, 0]); p.push([0, top + 0.02, 0]); return p; };

export const VALT = { side: 14, need: 2.5, dig: 0.18, hit: 8 }; // sidfart (m/s), sidokraft (g), hur fort hjulen gräver ner sig och smäll (m/s) som krävs innan en vältning ens provas

// börja: o = { om, vup, mu } – rullhastighet, fart uppåt och hur hårt hjulen gräver i sidled
export function startValt(c, o = {}) {
  if (c.valt || c.exit || (c.spec.len || 4.4) > 7) return false; // bussen är för tung och lång för modellen
  c.valt = { f: 0, om: o.om || 0, y: null, vy: o.vup || 0, mu: o.mu || 1.2, t: 0, up: 0, still: 0, max: 0, turn: 0, down: 0, ev: [], P: shape(c), air: 0 }; return true;
}
// Ska bilen snubbla? Anropas efter trackStep. st = underlag, soft = utanför vägen (mjuk mark där hjulen gräver ner sig)
export function valtCheck(c, dt, st, trk) {
  const side = Math.abs(c.vy), off = !c.onSurf; c.valtCd = Math.max(0, (c.valtCd || 0) - dt);
  const tgt = side > 2.5 ? (off ? 1 : st === 'grus' ? 0.32 : 0) : 0; c.dig = clamp((c.dig || 0) + (tgt - (c.dig || 0)) * Math.min(1, dt * (tgt > (c.dig || 0) ? side * VALT.dig : 5)), 0, 1); // hjulen gräver ner sig ju längre de skjuts i sidled
  if (c.valtCd > 0 || c.rev || side < VALT.side || (c.airY || 0) > 0.6) return false;
  const s = Math.sign(c.vy), ch = Math.cos(c.h), sh = Math.sin(c.h);
  let bank = 0; if (off) { const y0 = trk.heightAt(c.x, c.z), y1 = trk.heightAt(c.x - sh * s * 1.3, c.z + ch * s * 1.3); bank = clamp((y1 - y0) / 1.3, -0.6, 0.6); } // uppförsslänt i sladdens riktning = vall att snubbla på; nedför = lättare att rulla vidare
  const trip = 0.75 + (st === 'is' && !off ? 0 : 1.0 * c.dig) + 0.9 * Math.abs(bank) + (c.landImpact || 0) * 0.8; // sidokraft i g
  if (trip * (0.8 + side * 0.028) < VALT.need) return false;
  return startValt(c, { mu: clamp(trip, 1.2, 2.3), om: s * side * 0.06, vup: Math.max(0, bank) * side * 0.35 });
}
// Smäll i sidled från en annan bil: dv = ändringen i sidfart
export function valtHit(c, dv) {
  if (c.valt || (c.valtCd || 0) > 0 || Math.abs(dv) < VALT.hit) return false; const k = Math.abs(dv) - VALT.hit;
  return startValt(c, { om: Math.sign(dv) * (1.0 + k * 0.42), vup: 0.4 + k * 0.16, mu: 1.35 + (c.dig || 0) * 0.6 });
}
// Ett steg. Händelser läggs i c.valt.ev: { v: fart mot marken, side, roof }. Returnerar 'upp' när bilen står på hjulen igen.
export function valtStep(c, dt, trk) {
  const V = c.valt, ch = Math.cos(c.h), sh = Math.sin(c.h), W = V.P[4][0] + 0.25; V.t += dt;
  const g0 = trk.heightAt(c.x, c.z), gL = trk.heightAt(c.x + sh * W, c.z - ch * W), gR = trk.heightAt(c.x - sh * W, c.z + ch * W);
  if (V.y == null) V.y = g0 + H; const gy = u => u < 0 ? g0 + (gL - g0) * Math.min(1.5, -u / W) : g0 + (gR - g0) * Math.min(1.5, u / W);
  const st = trk.surfTypeOf ? trk.surfTypeOf(c) : trk.surface, soft = !c.onSurf, ice = st === 'is' ? 0.45 : 1, cf = Math.cos(V.f), sf = Math.sin(V.f);
  let au = 0, av = 0, tq = 0, al = 0, wheels = 0, touch = 0; V.mu += ((soft ? 1.25 : 0.95) * ice - V.mu) * Math.min(1, dt * 1.6);
  V.P.forEach((p, i) => { const u = p[0] * cf + p[1] * sf, v = -p[0] * sf + p[1] * cf, pen = gy(u) - (V.y + v), hit = V.ev.hit ||= []; if (pen <= 0) { hit[i] = 0; return; }
    const Vu = c.vy + V.om * v, Vv = V.vy - V.om * u, w = p[2], Fn = clamp((w ? 170 : 620) * pen - (w ? 13 : 20) * Vv, 0, 95), m = w ? V.mu : (soft ? 0.72 : 0.5) * ice;
    if (!hit[i]) { hit[i] = 1; if (!w && Vv < -1.1) V.ev.push({ v: -Vv + Math.min(3, Math.abs(Vu)) * 0.25, side: Math.sign(p[0]), roof: i % 4 === 3 || i === 8 ? 1 : 0 }); }
    const Fu = -m * Fn * Math.tanh(Vu * 2.2); au += Fu; av += Fn; tq += Fu * v - Fn * u; al -= (w ? 0.10 : (soft ? 0.62 : 0.42) * ice) * Fn * Math.tanh(c.vx * 1.5); touch++; if (w) wheels++; });
  c.vy += au * dt; V.vy += (av - G) * dt; V.om += tq / K2 * dt; V.om = clamp(V.om * (1 - 0.12 * dt), -11, 11); c.vx += al * dt; const vx = c.vx;
  c.vx += c.vy * c.r * dt; c.vy -= vx * c.r * dt; c.r *= 1 - (touch ? 1.5 : 0.1) * dt; c.h += c.r * dt; V.f += V.om * dt; V.y += V.vy * dt; V.air = touch ? 0 : V.air + dt;
  c.x += (c.vx * ch - c.vy * sh) * dt; c.z += (c.vx * sh + c.vy * ch) * dt; V.max = Math.max(V.max, Math.abs(V.f)); V.turn = Math.round(V.f / (2 * Math.PI));
  if (V.y < g0 + 0.3) { V.y = g0 + 0.3; V.vy = Math.max(0, V.vy); }
  c.vf = V.f; c.vh = V.y - g0; c.airY = 0; c.airVy = 0; c.ax = c.ay = 0; c.slip = 0; c.lock = false; c.bodyRoll = c.bodyPitch = c.bRoll = c.bPitch = c.rollVel = c.pitchVel = 0; c.suspY = c.suspVy = 0;
  const upright = Math.cos(V.f) > 0.965 && wheels === 2; V.up = upright && Math.abs(V.om) < 0.9 && Math.abs(V.vy) < 0.8 ? V.up + dt : 0;
  V.still = !upright && Math.abs(V.om) < 0.35 && Math.hypot(c.vx, c.vy) < 0.8 ? V.still + dt : 0; if (V.still > 0.6) V.down += dt;
  if (V.up > 0.10 || V.t > 14) { endValt(c); return 'upp'; } return '';
}
export function endValt(c) { c.valt = null; c.vf = 0; c.vh = 0; c.valtCd = 1.0; c.dig = 0; }
