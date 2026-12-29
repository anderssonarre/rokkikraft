// Motormodell: MEP-kedjan FUELMEP → QMEP → IMEPg → BMEP samt klass- och besiktningskontroll enligt Sääntökirja 2026.
import { TYRES, CARS, ENGINES, UPG, BUILD, FUELS, DIESEL, CLASS_RULES, GEARBOXES } from './data.js';

export const carById = id => CARS.find(c => c.id === id) || CARS[0];
export const engById = id => ENGINES[id] || null;
export const fuelById = id => FUELS.find(f => f.id === id) || FUELS[0];

export const SETUP_DEF = { awdSplit: 45, spring: 5, damper: 5, camber: -1.5, toeF: 0, toeR: 0.1, rideF: 14, rideR: 14, rake: 0, gearSpread: 1, brakeF: 1, rim: 38, width: 20, press: 2.0, tyre: 'std' };
export function defaultTune() { return { lambda: 0.95, ign: 0, fuel: 'b95', finalScale: 1, bias: 0.70, ...SETUP_DEF }; }
const hpCache = {};
// Ombyggnad av drivlinan i garaget: pris, viktändring och ändrad viktfördelning (andel på framaxeln)
export const DRV_CONV = { rwd: { price: 890, kg: 55, front: -0.04 }, fwd: { price: 690, kg: -35, front: 0.04 } };

// Slår ihop grundbil + motorval/motorbyte + bygge + uppgraderingar + trimning till en färdig specifikation.
export function buildSpec(carId, cs, tune) {
  const c = carById(carId);
  cs = cs || { build: {}, upg: {} };
  tune = { ...defaultTune(), ...(tune || {}) };
  const eng = engById(cs.eng || c.defaultEng);
  // drivlinan kan byggas om i garaget: framhjulsdrift (etuveto → Vetari) eller bakhjulsdrift (takaveto/kardaani → Kardaani)
  const baseDrv = c.drv || (c.cls === 'vetari' ? 'fwd' : 'rwd'), drv = cs.drv === 'fwd' || cs.drv === 'rwd' ? cs.drv : baseDrv, conv = drv !== baseDrv ? drv : '';
  const s = {
    id: c.id, name: c.name, cls: conv && (c.cls === 'vetari' || c.cls === 'kardaani') ? (drv === 'fwd' ? 'vetari' : 'kardaani') : c.cls, drv, baseDrv, conv, body: c.body,
    engId: eng ? eng.id : (c.defaultEng || ''),
    engName: eng ? eng.name : `${c.Vd} L R${c.cyl}`,
    Vd: eng ? eng.Vd : c.Vd,
    cyl: eng ? eng.cyl : c.cyl,
    redline: eng ? eng.redline : c.redline,
    rc: eng ? eng.rc : c.rc,
    etaPeak: eng ? eng.etaPeak : c.etaPeak,
    peakRpm: eng ? eng.peakRpm : c.peakRpm,
    low: 0,
    mass: c.mass + 75 + (eng ? (eng.w != null ? eng.w - (engById(c.defaultEng)?.w ?? 140) : (eng.kg || 0)) : 0) + (DRV_CONV[conv]?.kg || 0), regMass: c.regMass || (c.mass + 90),
    wb: c.wb, front: c.front, final: c.final, gears: c.gears,
    CdA: c.CdA, cool: c.cool, boost: eng ? (eng.boost || 0) : (c.boost || 0),
    bs: eng?.bs || c.boostStart || 2500, bf: eng?.bf || c.boostFull || 3800, ic: eng?.ic ?? c.ic ?? 0, pmepF: 1, vtec: eng?.vtec || 0,
    ignMax: 5, knockCtl: 0, radSafe: 0, shift: eng?.shift || 0.28, eff: 0.88, trac: 0, mu: 1, susp: 0, brake: 1, dmg: 1,
    superReady: c.cls === 'super' ? 1 : 0, rallyTire: 0, chop: 0, tqS: 1, tqUp: 0,
    // fordonets yttermått (krockkropparna och kamerorna; bussen är 12 m lång), förarplatsens läge och hur långt hjulen kan styra
    len: c.len || 4.4, wid: c.wid || 1.75, camF: c.camF || 0, camY: c.camY || 0, lockK: c.lock || 1,
    // motorns egenskaper ur drivlineregistret (se js/drivlina.js)
    heatK: eng?.heat || 1, engTough: eng?.robust ? 0.6 : 1, engRisk: eng?.risk || 0, resp: eng?.resp ? 1 : 0, trimMax: eng?.trimMax || 0, sot: eng?.sot || 0, diesel: eng?.diesel || 0, // sot: dieselmotor som ryker svart på gas (js/race.js)
  };
  // växellåda ur drivlineregistret (bara bakhjulsdrivna bilar – framhjulsdrivna har lådan ihopbyggd med slutväxeln)
  const box = cs.box && drv !== 'fwd' ? GEARBOXES[cs.box] : null;
  if (box) { s.gears = box.gears.slice(); s.mass += box.w - 35; s.shift = box.shift; s.eff += box.effD || 0; s.boxCap = box.cap; s.boxId = box.id; s.boxName = box.name; if (box.pop3) s.pop3 = 1; }
  for (const b of BUILD) if (cs.build && cs.build[b.id]) s.mass += b.kg;
  for (const u of UPG) {
    const lvl = (cs.upg && cs.upg[u.id]) || 0; if (!lvl) continue;
    const fx = u.levels[lvl - 1].fx;
    if (fx.eta) s.etaPeak += fx.eta; if (fx.peak) s.peakRpm += fx.peak; if (fx.red) s.redline += fx.red; if (fx.low) s.low += fx.low;
    if (fx.pmep) s.pmepF = fx.pmep;
    if (fx.boost) { s.boost = Math.max(s.boost, 0) + fx.boost; const kv = s.diesel ? eng.redline / 9600 : 1; /* dieseln varvar lågt: turbosatserna laddar tidigare */ s.bs = Math.max(s.bs, fx.bs * kv); s.bf = Math.max(s.bf, fx.bf * kv); }
    if (fx.ic) s.ic = Math.max(s.ic, fx.ic); if (fx.ignMax) s.ignMax = fx.ignMax; if (fx.knockCtl) s.knockCtl = 1;
    if (fx.cool) s.cool += fx.cool; if (fx.radSafe) s.radSafe = 1;
    if (fx.final) s.final *= fx.final; if (fx.shift) s.shift = fx.shift; if (fx.eff) s.eff += fx.eff;
    if (fx.trac) s.trac = 1; if (fx.kg) s.mass += fx.kg; if (fx.mu) s.mu += fx.mu; if (fx.susp) s.susp = fx.susp;
    if (fx.brake) s.brake += fx.brake; if (fx.dmg) s.dmg = Math.min(s.dmg, fx.dmg);
    if (fx.superReady) s.superReady = 1;
    if (fx.awd) s.drv = 'awd';
    if (fx.halfGear) s.halfGear = 1;
    if (fx.fourlink) s.fourlink = 1;
    if (fx.rallyTire) s.rallyTire = 1;
    if (fx.chop) s.chop = 1;
    if (fx.tq) s.tqUp += fx.tq;
  }
  // Om bilen fått turbo, rallydäck/slicks eller lukkoperä på framhjulsdrift klassas den som Super-bil om superReady är monterad
  if ((s.boost > 0 || s.rallyTire || s.drv === 'awd' || (s.trac && s.drv === 'fwd')) && s.superReady) {
    s.cls = 'super';
  }
  s.final *= tune.finalScale; s.lambda = tune.lambda; s.ign = Math.min(tune.ign, s.ignMax); s.fuel = s.diesel ? DIESEL : fuelById(tune.fuel); s.bias = tune.bias;
  s.rw = 0.29; s.idle = 900;
  // Motorer med angiven effekt kalibreras så att standardtrimmet ger exakt den effekten
  if (eng && eng.hp) {
    if (!hpCache[eng.id]) { const b = { ...s, etaPeak: eng.etaPeak, peakRpm: eng.peakRpm, redline: eng.redline, low: eng.low || 0, boost: eng.boost || 0, bs: eng.bs || 2500, bf: eng.bf || 3800, ic: eng.ic || 0, vtec: eng.vtec || 0, pmepF: 1, ign: 0, lambda: 0.95, fuel: eng.diesel ? DIESEL : fuelById('b95'), tqS: 1, tqUp: 0 };
      hpCache[eng.id] = eng.hp / curve(b).hp; }
    s.tqS = hpCache[eng.id];
  }
  s.tqS *= 1 + s.tqUp;
  if (eng && eng.low) s.low += eng.low;
  // specialkod: Stage 3 (dubbel effekt) och 300 kW kylare – sitter på just den bilen
  if (cs?.perks?.stage3) s.tqS *= 2;
  if (cs?.perks?.cool300) s.cool = Math.max(s.cool, 300);
  // tyngre/lättare motor flyttar vikt fram/bak (motorn sitter fram): mer grepp på framaxeln men mer understyrning
  if (eng && eng.w != null) { const dw = eng.w - (engById(c.defaultEng)?.w ?? 140); s.front = Math.min(0.72, Math.max(0.45, (s.front * (s.mass - dw) + dw * 0.95) / s.mass)); }
  if (eng?.long) s.front = Math.min(0.72, s.front + 0.015); // lång motor (rak sexa/femma): tyngdpunkten hamnar längre fram
  if (conv) s.front = Math.min(0.72, Math.max(0.45, s.front + DRV_CONV[conv].front)); // ombyggd drivlina: kardanaxel och bakaxel flyttar vikt bakåt, transaxel framåt
  // 2½-växel: femmans plats får ett drev mellan tvåan och trean (växlas 2 → 5 → 3 i utväxlingsordning)
  if (s.halfGear && s.gears.length >= 5) {
    const g = s.gears, half = Math.sqrt(g[1] * g[2]), rest = g.filter((_, i) => i !== 4);
    s.gears = [rest[0], rest[1], half, ...rest.slice(2)]; s.gearLabels = ['1', '2', '5', ...rest.slice(2).map((_, i) => String(i < 2 ? i + 3 : i + 4))];
  }
  applySetup(s, tune);
  // specialkod-bil: exakt 3000 hk, 250 kW kylare
  if (cs?.perks?.cool250) s.cool = Math.max(s.cool, 250);
  // trimpotential: motorn kan inte trimmas över sitt tak (drivlineregistrets "Trim max")
  // Trimtaket (registrets trimMax) är borttaget 13.12.2026: alla motorer man kan köpa går att trimma fritt
  // dolda/kända fel på begagnade bilar (se FAULTS i data.js) – påverkar bilen tills de lagas
  const F = cs?.faults || {};
  if (F.motor && !F.motor.fixed) { s.tqS *= 0.8; s.cool = (s.cool || 0) * 0.9; }
  if (F.rost && !F.rost.fixed) { s.dmg *= 1.4; s.mass += 18; }
  if (F.vaxel && !F.vaxel.fixed) { s.shift *= 1.7; s.gearLoss0 = 1; }
  if (F.hjul && !F.hjul.fixed) s.pull0 = F.hjul.sign * 0.035 || 0.035;
  if (F.kylare && !F.kylare.fixed) s.cool = (s.cool || 0) * 0.78;
  if (F.koppling && !F.koppling.fixed) s.clutchWear0 = 0.6;
  if (F.turbo && !F.turbo.fixed && s.boost > 0) s.turboDmg0 = 0.5;
  if (F.fjadring && !F.fjadring.fixed) s.suspDmg0 = { k: (F.fjadring.corner || 1) - 1, v: 0.6 };
  if (cs?.perks?.hpT) { const h0 = curve(s).hp; if (h0 > 0) s.tqS *= cs.perks.hpT / h0; if (cs.perks.hpT > 200) s.cool = Math.max(s.cool, 40 + cs.perks.hpT * 0.12); } // spec-bil: exakt effekt + kylning som räcker
  if (cs?.perks?.hp3000) { const h0 = curve(s).hp; if (h0 > 0) s.tqS *= 3000 / h0; }
  return s;
}

// Kontrollerar exakt mot Sääntökirja 21.04.2026 om bilen är godkänd för vald klass.
export function checkInspection(carId, cs, driverCls = 'auto') {
  const s = buildSpec(carId, cs, cs?.tune);
  const actCls = (driverCls && driverCls !== 'auto') ? driverCls : s.cls;
  const rules = CLASS_RULES[actCls] || CLASS_RULES.vetari;
  const issues = [];
  for (const b of BUILD) {
    if (!cs?.build?.[b.id]) issues.push(`Saknar besiktningspunkt: ${b.name}`);
  }
  if (rules.drv === 'fwd' && s.drv !== 'fwd') issues.push(`${rules.name} tillåter endast framhjulsdrivna (etuveto) bilar.`);
  if (rules.drv === 'rwd' && s.drv !== 'rwd') issues.push(`${rules.name} tillåter endast bakhjulsdrivna (takaveto) bilar.`);
  if (!rules.turbo && s.boost > 0) issues.push(`Turbo är förbjudet i ${rules.name} (endast tillåtet i Super Rock / Super Senior!).`);
  if (!rules.diffFwd && s.trac && s.drv === 'fwd') issues.push(`Lukkoperä (svetsad diff) på framhjulsdriven bil är endast tillåten i Super Rock!`);
  if (!rules.rallyTires && s.rallyTire) issues.push(`Rallydäck/slicks på sommaren är endast tillåtna i Super Rock!`);
  if (s.regMass > rules.maxMass) issues.push(`Tjänstevikt enligt regbevis (${s.regMass} kg) överstiger maxgränsen 1 800 kg i myyntiluokat.`);
  if (s.drv === 'awd' && actCls !== 'super') issues.push('Fyrhjulsdrift är bara tillåten i Super-klassen.');
  if ((actCls === 'super' || actCls === 'supersenior') && !s.superReady) {
    issues.push(`${rules.name} kräver Super-luokan kaaret (8 fästpunkter & takkryss), 6-punktsbälte och sidospeglar.`);
  }
  return { ok: issues.length === 0, issues, cls: actCls, rules, spec: s };
}

export function formatCarNum(num, cls) {
  const p = CLASS_RULES[cls]?.prefix || '';
  return p + num;
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Alla MEP-poster vid ett varvtal (fullgas). Tryck i bar.
// Chassi- och däckinställningar → fysikparametrar (allt är gratis att ändra)
export function applySetup(s, t) {
  const ty = TYRES[t.tyre] || TYRES.std;
  const rimR = t.rim / 200, side = Math.min(0.16, t.width / 100 * 0.55); // däckradie = fälgradie + däcksida
  s.rw = Math.max(0.16, rimR + side);
  const wF = Math.pow(t.width / 20, 0.22) * (t.width < 12 ? 0.85 + t.width / 80 : 1);          // bredare = mer grepp (avtagande)
  const camF = 1 + 0.035 - 0.012 * (t.camber + 2) ** 2;                                         // optimum ca −2°
  const lowCG = 1 + (16 - (t.rideF + t.rideR) / 2) * 0.004;                                     // lägre = lite mer grepp
  // däcktryck (2,0 bar = neutralt): lägre ger större kontaktyta och mer grepp men slarvigare styrning, mer slitage och rullmotstånd
  const pr = t.press ?? 2.0, dp = 2.0 - pr, prF = 1 + 0.06 * dp - 0.05 * dp * dp;
  const base = ty.grip * wF * camF * lowCG * prF;
  const rake = (t.rideR + t.rake - t.rideF) * 0.006;                                            // högre bak = mer överstyrning
  s.muF = base * (1 + rake) * (1 - Math.abs(t.toeF) * 0.04);
  s.muR = base * (1 - rake) * (1 + t.toeR * 0.05 - Math.max(0, -t.toeR) * 0.08);
  s.steerK = (1 - t.toeF * 0.12) * (1 - 0.08 * dp) * (s.lockK || 1);                                                                 // toe-out fram = skarpare instyrning
  // fjädring/dämpning: mjukt på grus och is, styvt på asfalt. Låg bil skrapar på grus.
  const sp = t.spring, dm = t.damper, scrape = Math.max(0, 9 - Math.min(t.rideF, t.rideR)) * 0.02;
  s.surfK = { grus: 1 + 0.03 - 0.006 * (sp - 3.5) ** 2 / 2 - 0.004 * (dm - 4) ** 2 / 2 - scrape, asfalt: 1 + 0.03 - 0.004 * (sp - 7) ** 2 / 2 - 0.004 * (dm - 7) ** 2 / 2, is: 1 + 0.02 - 0.005 * (sp - 3) ** 2 / 2 - scrape };
  s.roll = 1.15 - sp * 0.03; s.yawD = 0.8 + dm * 0.04; s.awdF = (t.awdSplit ?? 45) / 100; // fyrhjulsdrift: grundfördelning fram i mittdiffen
  s.brake *= t.brakeF; s.tyreWear = ty.wear * (t.width / 20) ** 0.3 * (1 + 0.35 * Math.max(0, dp) + 0.15 * Math.max(0, -dp)); s.tyre = ty.name;
  s.mass += (t.width - 20) * 0.4 + (t.rim - 38) * 0.15;                                          // tyngre hjul
  s.CdA += (t.width - 20) * 0.002; s.CdA += Math.max(0, dp) * 0.012; s.press = pr; // rullmotstånd vid lågt tryck
  // växellåda: spridning kring 2:an (1 = original)
  if (t.gearSpread !== 1) { const g = s.gears, mid = g[Math.min(1, g.length - 1)]; s.gears = g.map(x => mid * Math.pow(x / mid, t.gearSpread)); }
  s.setup = t;
}

export function engineAt(s, rpm) {
  const f = s.fuel, x = (rpm - s.peakRpm) / s.peakRpm;
  let etaV = s.etaPeak * (1 - (x < 0 ? 0.42 + s.low * 4 : 0.62) * x * x);
  etaV = Math.max(0.45, etaV);
  if (s.vtec) etaV *= 0.97 + 0.09 * smooth(s.vtec - 250, s.vtec + 250, rpm); // kamkick: kammen byter till den vassa profilen – tydlig kick över omslagsvarvet
  const boost = s.boost > 0 ? s.boost * smooth(s.bs, s.bf, rpm) : 0;
  const T0 = 293, pi = 1.0 + boost;
  let Ti = T0;
  if (boost > 0) { const T2 = T0 * (1 + (Math.pow(pi, 0.286) - 1) / 0.68); Ti = T2 - s.ic * (T2 - T0); }
  Ti -= f.cool / Math.max(s.lambda, 0.75);
  const rho = pi * 1e5 / (287 * Ti);
  const lam = s.lambda;
  const fuelmep = etaV * rho * f.lhv * 1e6 / (lam * f.afs) / 1e5;
  const etaC = lam >= 1 ? 0.98 : 0.98 * (lam + 0.35 * (1 - lam));
  const qmep = fuelmep * etaC;
  let fLam = lam >= 1 ? 1 + 0.10 * Math.min(lam - 1, 0.15) - (lam > 1.15 ? 18 * (lam - 1.15) ** 2 : 0) : 1 - 2.5 * (1 - lam) ** 2;
  // knack
  const knockIdx = (ign) => s.rc * Math.pow(pi, 0.5) * Math.pow(Ti / 293, 1.3) * (1 + 0.022 * ign) * (lam < 1 ? 1 - 0.35 * (1 - lam) : 1 + 0.2 * (lam - 1));
  let ign = s.ign, margin = f.knock - knockIdx(ign); if (s.diesel) margin = Math.max(margin, 1.5); // diesel tänder av trycket och knackar inte som bensin
  if (s.knockCtl && margin < 0) { while (margin < 0 && ign > -18) { ign -= 0.5; margin = f.knock - knockIdx(ign); } }
  const fTim = 1 - 0.0005 * ign * ign;
  const knockLoss = margin < 0 ? Math.max(0.7, 1 + 0.06 * margin) : 1;
  const etaOtto = 1 - Math.pow(s.rc, -0.3);
  const imep = qmep * etaOtto * 0.85 * fLam * fTim * knockLoss;
  const htmep = 0.172 * qmep, exmep = qmep - imep - htmep;
  const n = rpm / 1000;
  const pmep = (0.05 + 0.16 * (rpm / 6500) ** 2) * s.pmepF + (boost > 0 ? boost * 0.55 - boost * 0.75 : 0);
  const fmep = 0.97 + 0.15 * n + 0.005 * n * n;
  const bmep = imep - pmep - fmep;
  const Vd = s.Vd * 1e-3;
  const T = bmep * 1e5 * Vd / (4 * Math.PI) * (s.tqS || 1);
  const P = T * rpm * 2 * Math.PI / 60 / 1000;
  const cps = rpm / 120;                      // arbetscykler per sekund
  const Qb = fuelmep * 1e5 * Vd * cps / 1000;  // kW
  const mf = Qb / (f.lhv * 1000);              // kg/s
  const qCool = htmep * 1e5 * Vd * cps / 1000;
  // Uppskattad ljudnivå vid 4500 rpm (max 110 dB enligt Sääntökirja!)
  const db4500 = Math.round(98 + (1 - s.pmepF) * 14);
  return { rpm, T, P, bmep, imep, pmep, fmep, fuelmep, qmep, clmep: fuelmep - qmep, exmep, htmep, etaV, boost, Ti: Ti - 273,
    margin, ign, etab: bmep / fuelmep, bsfc: P > 0 ? mf * 3600 * 1000 / P : 0, qCool, mf, Qb, af: lam * f.afs, db4500 };
}

export function curve(s) {
  const pts = []; let pk = { P: 0 }, tk = { T: 0 }, minMargin = 99, maxCool = 0;
  for (let r = 1000; r <= s.redline + 1; r += 250) {
    const e = engineAt(s, r); pts.push(e);
    if (e.P > pk.P) pk = e; if (e.T > tk.T) tk = e; if (e.margin < minMargin) minMargin = e.margin; if (e.qCool > maxCool) maxCool = e.qCool;
  }
  const e4500 = engineAt(s, 4500);
  return { pts, peakP: pk, peakT: tk, minMargin, maxCool, hp: pk.P * 1.36, kgHp: s.mass / (pk.P * 1.36), db4500: e4500.db4500 };
}

// Momenttabell för körfysiken.
export function torqueTable(s) {
  const tab = []; for (let r = 0; r <= s.redline + 500; r += 250) tab.push(Math.max(0, engineAt(s, Math.max(r, 800)).T));
  return rpm => { const x = Math.max(0, Math.min(tab.length - 1.001, rpm / 250)); const i = x | 0; return tab[i] + (tab[i + 1] - tab[i]) * (x - i); };
}

export const fmt = (v, d = 0) => v.toLocaleString('sv-SE', { minimumFractionDigits: d, maximumFractionDigits: d });

// Spec-bilar 1–5 (alla kör samma bil): Matsula Kuusikko med fast effekt och inställningar
export const SPEC_CARS = [null,
  { hp: 150, tune: {} },
  { hp: 220, tune: { toeF: 0.40 } },
  { hp: 473, tune: { toeF: -1.0, camber: -1.8 } },
  { hp: 849, tune: { toeF: -1.2, rake: 7, camber: -1.8, width: 60, rim: 38, finalScale: 1.20, bias: 0.64 } },
  { hp: 1478, tune: { toeF: -1.5, width: 70, rim: 30, bias: 0.67, rake: 7, finalScale: 1.80, gearSpread: 0.50, rideR: 14, rideF: 15 } },
];
const specCache = {};
export function specCar(lvl) {
  lvl = Math.max(1, Math.min(5, Math.round(lvl))); if (specCache[lvl]) return specCache[lvl];
  const d = SPEC_CARS[lvl], sp = buildSpec('mazda626_gd', { build: { strip: 1, cage: 1, seat: 1, net: 1, switch: 1 }, upg: {}, perks: { hpT: d.hp } }, { ...defaultTune(), ...d.tune });
  sp.specLvl = lvl; return specCache[lvl] = sp;
}
