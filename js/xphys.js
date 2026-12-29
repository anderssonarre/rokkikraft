// Extrem bilfysik (Inställningar → Realism → "Extrem bilfysik", på som standard).
// Läggs ovanpå den vanliga fysiken i race.js – styrningen och däckens grundform är desamma, men:
//  • Fjädring per hjul: fjäder, dämpare, krängningshämmare och bump-stopp i varje hörn. Karossen har höjd, nick och krängning
//    som drivs av hjulkrafterna, så viktöverföringen fram/bak/vänster/höger byggs upp och svänger in som på en riktig bil.
//    Varje hjul känner sina egna gupp och hjulspår, hjul kan lätta, och efter hopp landar hjulen ett i taget.
//  • Grepp per hjul: eget underlag, egen temperatur, eget tryck (stiger med värmen), slitage per axel, vattenplaning och spår.
//  • Däcken deformeras: sidokraften byggs upp över en relaxationslängd, och däcken trycks ihop/lutar synligt under last.
//  • Turbo med laddtryck och turbolagg, kopplingstemperatur (varm/sliten koppling slirar), bromsvärme ur bromsenergin,
//    bränslevikt, och mekaniska fel: skadad fjädring, turboskada och sliten koppling (följer med bilen till garaget).
import { torqueTable } from './engine.js';
const G = 9.81, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ZERO4 = [0, 0, 0, 0];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
// mjukt 2D-brus för gupp: s = meter längs banan, lat = meter i sidled (vänster och höger hjul får olika gupp)
function vnoise(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1); return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy; }
export const bumpAt = (s, lat, amp) => amp ? (vnoise(s / 1.9, lat / 0.7) * 0.65 + vnoise(s / 0.6 + 40, lat / 0.45) * 0.35) * amp : 0;
export const ROUGH = { grus: 0.014, is: 0.007, asfalt: 0.0035, off: 0.028 };
// vattenpölar på asfalten i regn (0 = torrt, 1 = djup pöl)
export const puddleAt = (s, lat) => clamp((vnoise(s / 11 + 90, lat / 2.6) - 0.3) * 1.8, 0, 1);

export function xpInit(c) {
  const s = c.spec, t = s.setup || {}, m = s.mass, L = s.wb || 2.6, fr = s.front || 0.55, tw = 1.5;
  const sp = t.spring ?? 5, dm = t.damper ?? 5, hz = 1.05 + sp * 0.1, zeta = 0.18 + dm * 0.045, w = 2 * Math.PI * hz;
  const Fs = [m * G * fr / 2, m * G * fr / 2, m * G * (1 - fr) / 2, m * G * (1 - fr) / 2];
  const k = Fs.map(f => f / G * w * w), cd = Fs.map((f, i) => 2 * zeta * Math.sqrt(k[i] * f / G));
  // krängningshämmare: rollstyvheten fördelas som i grundmodellen (framhjulsdrift lite mer fram) så balansen i kurvorna är densamma
  const kRollF = s.drv === 'fwd' ? 0.58 : s.drv === 'awd' ? 0.54 : 0.5, KsF = k[0] * tw * tw / 2, KsR = k[2] * tw * tw / 2, K = (KsF + KsR) * 1.7;
  const ride = ((t.rideF ?? 14) + (t.rideR ?? 14)) / 2;
  const X = c.X = { a: L * (1 - fr), b: L * fr, tw, Fs, k, cd, arb: [Math.max(0, K * kRollF - KsF) / (tw * tw), Math.max(0, K * (1 - kRollF) - KsR) / (tw * tw)],
    bump: 0.05 + ride * 0.0045, droop: 0.1, kbs: k[0] * 14, Ip: m * (L * L) * 0.26, Ir: m * tw * tw * 0.2, cg: 0.52,
    h: 0, hv: 0, p: 0, pv: 0, r: 0, rv: 0, d: [0, 0, 0, 0], F: Fs.slice(), dmg: [0, 0, 0, 0], bt: [0, 0, 0, 0], fyF: 0, fyR: 0, fyN: [0, 0, 0, 0],
    bst: 0, turboDmg: s.turboDmg0 || 0, tD0: s.turboDmg0 || 0, clT: 45, clWear: s.clutchWear0 || 0, clSlip: 0, Pb: 0, wG: [1, 1, 1, 1] };
  if (s.suspDmg0) X.dmg[s.suspDmg0.k & 3] = s.suspDmg0.v;
  if (s.boost > 0) X.tqNA = torqueTable({ ...s, boost: 0 });
  { let tp = 0; for (let r = 1000; r <= s.redline; r += 250) tp = Math.max(tp, c.tq(r)); X.tqPeak = tp || 150; }
  c.xp = true;
}

// Fjädring per hjul + kaross (höjd, nick, krängning). Returnerar hjullasterna [FL, FR, RL, RR] i N.
// k jämnt = vänster sida i bilens lokala −z, k udda = +z (samma ordning som hjulspåren i race.js)
export function xpSusp(c, dt, m, ax, ay, gRoad, airY) {
  const X = c.X, hw = X.tw / 2, xs = [X.a, X.a, -X.b, -X.b], ys = [-hw, hw, -hw, hw], road = c.wRoad || ZERO4, D = X.d, F = X.F, air = airY > 0.015;
  const dl = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) dl[k] = Math.max(-X.droop, road[k] - airY - (X.h + X.p * xs[k] + X.r * ys[k])); // kompression (+) mot statiskt läge
  if (c.xpLand) { X.hv -= c.xpLand * 0.85; c.xpLand = 0; } // landning efter hopp: karossen fortsätter neråt – hjulen tar emot i den ordning karossen lutar
  let Fh = 0, Mp = 0, Mr = 0;
  for (let k = 0; k < 4; k++) {
    const dv = (dl[k] - D[k]) / dt, dg = X.dmg[k], o = k ^ 1, arb = X.arb[k < 2 ? 0 : 1];
    let f = X.Fs[k] * (1 - 0.25 * dg) + X.k[k] * (1 - 0.35 * dg) * dl[k] + X.cd[k] * (1 - 0.65 * dg) * clamp(dv, -4, 4) + arb * (dl[k] - dl[o]);
    if (dl[k] > X.bump) { f += X.kbs * (dl[k] - X.bump); // bump-stopp: bilen bottnar
      if (dv > 0.9 && X.bt[k] <= 0) { X.bt[k] = 0.35; c.bottomEv = Math.max(c.bottomEv || 0, dv); if (dv > 2.2) X.dmg[k] = Math.min(1, dg + (dv - 2.2) * 0.12); } }
    if (dl[k] <= -X.droop + 1e-4 || air && dl[k] < 0) f = 0;
    f = Math.max(0, f); F[k] = f; D[k] = dl[k]; X.bt[k] -= dt;
    const fe = f - X.Fs[k]; Fh += fe; Mp += fe * xs[k]; Mr += fe * ys[k];
  }
  // karossens rörelse: hjulkrafterna + tröghet (acceleration/broms → nick, sidoacceleration → krängning)
  if (air) { X.hv *= 1 - Math.min(1, 3 * dt); X.h += (0.03 - X.h) * Math.min(1, 4 * dt); }
  else { X.hv += (Fh / m + (G - gRoad) * 0.6) * dt; X.h = clamp(X.h + X.hv * dt, -0.16, 0.12); }
  X.pv += (Mp + m * ax * X.cg * (air ? 0 : 1)) / X.Ip * dt; X.p = clamp(X.p + X.pv * dt, -0.16, 0.16);
  X.rv += (Mr + m * ay * X.cg * (air ? 0 : 1)) / X.Ir * dt; X.r = clamp(X.r + X.rv * dt, -0.14, 0.14);
  if (air) { X.rv *= 1 - Math.min(1, 1.5 * dt); X.pv *= 1 - Math.min(1, 0.6 * dt); }
  return F;
}

// Motorns moment med turbolagg: laddtrycket byggs upp med tiden (snabbare på höga varv) och släpps direkt när gasen släpps.
// Varm eller sliten koppling klarar inte hela momentet – den slirar (varvet rusar, kraften uteblir).
export function xpTorque(c, rpm, thr, dt) {
  const X = c.X, s = c.spec; let T = c.tq(rpm);
  if (X.tqNA) {
    const full = s.boost * smooth(s.bs, s.bf, rpm), tgt = full * (1 - 0.6 * X.turboDmg) * Math.pow(clamp(thr, 0, 1), 1.3);
    const tau = tgt > X.bst ? (0.3 + 0.8 * s.boost) * clamp(3600 / Math.max(1200, rpm), 0.55, 2.4) : 0.12;
    X.bst += (tgt - X.bst) * Math.min(1, dt / tau);
    const na = X.tqNA(rpm); T = na + (T - na) * (full > 0.01 ? clamp(X.bst / full, 0, 1) : 0);
  }
  const cap = X.tqPeak * 1.3 * (1 - clamp((X.clT - 260) / 200, 0, 0.5)) * (1 - 0.42 * X.clWear);
  X.clCut = 0; if (T * thr > cap) { X.clCut = 1 - cap / (T * thr); T = cap / Math.max(0.05, thr); }
  return T;
}

// Värme per hjul/broms/koppling + turboskada. Körs för alla bilar varje fysiksteg (billigt).
export function xpThermal(c, dt, wet) {
  const X = c.X, s = c.spec, v = Math.abs(c.vx), F = X.F, T = c.tireTemp, press = s.press ?? 2.0;
  const slide = Math.abs(c.vy) * 0.8, drvF = s.drv !== 'rwd', drvR = s.drv !== 'fwd', amb = wet ? 40 : 50;
  for (let k = 0; k < 4; k++) {
    const load = F[k] / X.Fs[k], front = k < 2, heat = load * (slide + (front ? Math.abs(c.steer) * 8 : 0) + ((front ? drvF : drvR) ? (c.slip || 0) * 12 + c.thr * 4 : 0) + (c.lock ? 6 : 0) + Math.min(v, 30) * 0.18);
    const pK = 1 + 0.5 * Math.max(0, 2 - press) - 0.25 * Math.max(0, press - 2); // lågt tryck: mer valk → varmare däck
    T[k] += (amb + 5 + heat * pK - T[k]) * dt * (heat * pK + 5 > T[k] - amb ? 0.8 : 0.35) * (wet ? 1.4 : 1);
  }
  // bromsar: bromsenergin värmer skivorna, fartvinden kyler. Över ca 420 °C bleknar de.
  c.brakeTemp += (X.Pb / (7.5 * s.mass) - (c.brakeTemp - 35) * (0.025 + 0.006 * v)) * dt;
  c.fade = 1 - clamp((c.brakeTemp - 420) / 380, 0, 0.45);
  // koppling: slirning värmer (start, halvkoppling, överbelastning), svalnar långsamt. Över 230 °C slits lamellen.
  X.clT += (X.clSlip / 3500 - (X.clT - 45) * 0.04) * dt; if (X.clT > 230) X.clWear = Math.min(1, X.clWear + (X.clT - 230) * 3e-5 * dt);
  // turbo: het motor med högt laddtryck skadar turbon
  if (X.tqNA && c.temp > 116 && X.bst > 0.2) X.turboDmg = Math.min(1, X.turboDmg + (c.temp - 116) * 0.004 * dt);
}

// Greppfaktor per hjul (relativt bilens grundgrepp): temperaturfönster, tryck, slitage per axel, underlag, vattenplaning och spår
export function xpGrip(c, k, surfRel, aq, rut) {
  const s = c.spec, T = c.tireTemp[k], press = s.press ?? 2.0, front = k < 2, w = front ? c.tireWearF : c.tireWearR, st = c.wSt ? c.wSt[k] : 'grus';
  const gT = clamp(1 - 0.004 * Math.max(0, 58 - T) - 0.006 * Math.max(0, T - 98), 0.82, 1);
  const pHot = press * (1 + (T - 20) * 0.0022), gP = clamp(1 - 0.35 * Math.max(0, pHot / press - 1.17), 0.86, 1) * (st === 'grus' ? 1 + 0.04 * (2 - press) : st === 'asfalt' ? 1 - 0.03 * (2 - press) : 1);
  const gW = 1 - 0.0009 * w - 0.1 * Math.max(0, (w - 65) / 35) ** 2;
  return gT * gP * gW * surfRel * (1 - 0.75 * aq) * rut;
}
