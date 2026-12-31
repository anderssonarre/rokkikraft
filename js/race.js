// Heatet: körfysik, AI, kollisioner, lisälenkki, varningskoder (A1–B9), Vi/Li/K/KA,
// autentisk 3D In-Car kupévy med roterande mockaratt samt Pro Telemetri-HUD inspirerad av referensbilden.
import { endValt, startValt, valtCheck, valtHit, valtStep } from './valt.js';
import { qualityLevel, rememberAuto, autoCap, setAutoCap } from './gfx.js';
import { SoftBody } from './softbody.js';
import { rutsFor, RUT_MAX, RUT_PASS } from './ruts.js';
import { xpInit, xpSusp, xpTorque, xpThermal, xpGrip, bumpAt, puddleAt, ROUGH } from './xphys.js';
import { getTrack } from './track.js';
import { M4, cockpitMesh, steerWheelMesh, pendantMesh } from './gl.js';
import { neonUnder, View3 } from './view3.js';
import { ensureTerrain } from './terrain.js';
import { Controls } from './input.js';
import { torqueTable, engineAt, fmt } from './engine.js';
import { LoppLjud } from './ljud.js';
import { depaPlan, depaHeat } from './depa.js';
import { CODES, MARKS } from './data.js';
import { startExit, startForm, stepExit, EXIT, formKo } from './exit.js';
import { SPEC_MUSIC } from './music.js';
import { LiveCast } from './net.js';
import { EventScene } from './event3d.js';
import { byEv } from './events.js';
import { Vakt, checkRemote } from './anticheat.js';
import { intygare } from './state.js';
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(globalThis.location?.hostname || ''); // testhjälpen ?auto och ?speed fungerar bara på utvecklarens dator
const VAKT = new WeakMap(), INTYG = intygare(); // vakten nås inte från loppet utifrån, och bara den här filen kan intyga ett kört lopp (js/state.js)
// Text som kan komma från andra spelare (namn, sanktionskoder) blir aldrig HTML i sidan
const escH = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const G = 9.81, DT = 1 / 240, REC_K = 23, ONE4 = [1, 1, 1, 1];
// AI-körstilar: k = kurvfart (andel av profilen), agg = hur nära/hårt den går på andra, noise = små misstag i styrningen
export const AI_STYLES = [
  { id: 'aggressiv', name: 'aggressiv', k: 1.015, agg: 0.25, noise: 0.01 },
  { id: 'jamn', name: 'jämn', k: 1.0, agg: 0, noise: 0 },
  { id: 'forsiktig', name: 'försiktig', k: 0.975, agg: -0.25, noise: 0 },
  { id: 'vild', name: 'vild', k: 1.025, agg: 0.15, noise: 0.04 },
];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const fmtTime = t => { if (!isFinite(t)) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2).replace('.', ','); };
const fmtTime3 = t => { if (!isFinite(t)) return '--:--,---'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3).replace('.', ','); };

export function makeCar(def, trk, slot, isPlayer, gridRows = 2, totalCars = 6) {
  const s = def.spec;
  let row, col, back, lat;
  if (gridRows === 1) {
    row = 0; col = slot;
    back = 2.5;
    const span = Math.min((trk.hwAt ? trk.hwAt(0) : trk.hw) * 1.55, 11.5);
    lat = totalCars > 1 ? ((slot / (totalCars - 1)) - 0.5) * span : 0;
  } else {
    row = Math.floor(slot / 3); col = slot % 3;
    back = 2.5 + row * 3.5; // 7 m mellan främre och bakre ledet!
    lat = (col - 1) * 3.3;
  }
  const [x, z, h] = trk.point(trk.n - back, lat);
  const tq = torqueTable(s);
  const cool = [], marg = []; for (let r = 0; r <= s.redline + 500; r += 500) { const e = engineAt(s, Math.max(r, 800)); cool.push(e.qCool); marg.push(e.margin); }
  let upRpm = s.redline - 120; { let bp = 0; for (let r = 2000; r <= s.redline; r += 250) { const p = tq(r) * r; if (p > bp) { bp = p; upRpm = Math.min(s.redline - 120, r + 350); } } }
  return {
    name: def.name, paint: def.paint, bw: def.bw || 'wb', liv: def.liv || null, isPlayer, spec: s, tq, cool, marg, upRpm,
    x, z, h, vx: 0, vy: 0, r: 0, ax: 0, ay: 0, rpm: s.idle, gear: 1, thr: 0, brk: 0, steer: 0, hb: 0,
    i: trk.w(Math.round(trk.n - back)), pf: trk.n - back, lat, prog: -back, onSurf: true,
    jokerDone: false, coneDown: false, jump: false, retired: false, kaato: false,
    sanction: '', sanctionT: Infinity, warnCount: 0,
    finished: false, finishT: 0, flag: '', dmg: 0, temp: 82, exhaustLoose: false, steerDmg: 0, gearDmg: 0, pull: s.pull0 || 0, gearLoss: s.gearLoss0 || 0,
    fuelKg: 18.5, tireWearF: 0, tireWearR: 0, tireTemp: [55, 55, 52, 52], brakeTemp: 60,
    secT: 0, curSec: 0, sectors: [null, null, null],
    pow: isPlayer ? 1 : Math.max(0.7, Math.min(1.04, 0.4 + 0.6 * (def.skill || 1))),
    shiftT: 0, rev: false, slip: 0, radLeak: false, aids: isPlayer ? def.aids : { abs: 1, tc: 1, auto: 1 }, skill: def.skill || 1, slot,
    ai: isPlayer ? null : { jokerLap: 0, off: 0, stuck: 0, prof: null }, lastLapT: 0, bestLap: Infinity, laps: [],
    bodyPitch: 0, bodyRoll: 0, pitchVel: 0, rollVel: 0, bPitch: 0, bRoll: 0,
    airY: 0, airVy: 0, suspY: 0, suspVy: 0, landImpact: 0, landAudio: 0, gVert: 1,
    steerVis: 0, prevSteer: 0, steerVel: 0, wheelSpin: 0, wspin: 0,
    brakeGlow: 0, backfire: 0, backfireEv: 0, prevThr: 0, prevGear: 1, shiftEv: 0,
    fz: [s.mass * G * s.front * 0.5, s.mass * G * s.front * 0.5, s.mass * G * (1 - s.front) * 0.5, s.mass * G * (1 - s.front) * 0.5],
  };
}

// Bakhjulsdrift: hur mycket sidogrepp bakaxeln behåller vid hjulspinn / fullt drivmoment / svetsad diff
// Stabilitetshjälp (dämpning av överskottsgirning, 1/s): base = alltid, slide = under sladd (minskas av gas → går att hålla brett), center = extra när ratten är rak
// free = andel av sladdhjälpen som finns kvar med antispinn AV och under handbromskastet (+0,6 s) – bilen får kasta fritt i stället för att rätas upp med våld
export const ASSIST = { base: 0.3, slide: 2.5, holdK: 1, center: 3, kb: 2.0, free: 0.2 };
export const RW = { sp: 0.3, fl: 0.7, wd: 0.5 };
// Svetsad diff (lukkoperä) på bakhjulsdriven spelarbil: bakvagnen släpper väldigt lätt på gas i kurva och bilen driftar mer.
// wd = hur lätt bakhjulen tappar sidogrepp av drivkraften, fl = lägsta sidogreppet som finns kvar när de spinner,
// yaw = hur mycket den låsta axeln bromsar girningen (förut 0,6), keep/loss = driftfart (se DRIFT), scrub = innerhjulet skrubbar i kurva
export const WELD = { wd: 2.4, fl: 0.4, yaw: 0.15, keep: 0.95, loss: 0.18, scrub: 0.1, dir: 1 };
// Drivlinans karaktär (samma bil, samma effekt). Framhjulsdrift: ca 3 % mer kurvgrepp och man känner hur framhjulen drar bilen genom kurvan på gas,
// men ca 1,5 % långsammare på raka. Bakhjulsdrift: snabbast på raka (vikten flyttas bak när man gasar). Fyrhjulsdrift: mitt emellan på båda – sammanlagt lika bra.
// lat/latA/latI = sidogrepp på grus/asfalt/is, drive = drivkraft, trac/tracA = dragkraftsgräns på grus–is/asfalt, pull = hur mycket drivande framhjul drar in
// nosen mot rattens håll, ai = AI:ns kurvfart. Grundmodellen skiljer sig lite mellan underlagen, så faktorerna jämnar ut det till samma skillnad på alla.
export const DRV = {
  fwd: { lat: 1, latA: 0.965, drive: 0.97, trac: 0.925, tracA: 1, pull: 2.4, ai: 1.02 },
  rwd: { lat: 1, latA: 1, drive: 1, trac: 1, tracA: 1, pull: 0, ai: 1 },
  awd: { lat: 0.935, latA: 0.97, drive: 1, trac: 0.67, tracA: 0.71, pull: 0.5, ai: 1 },
};
export const drvLat = (s, st) => { const d = DRV[s.drv] || DRV.rwd; return st === 'asfalt' ? d.latA : st === 'is' ? d.latI ?? 1 : d.lat; };
// Drift / powerslide (spelarens bakhjuls- och fyrhjulsdrivna bil; AI:n och framhjulsdrift som förut). När bilen redan glider
// (a0–a1 rad glidvinkel, ca 10–17°) och man gasar kör bilen som en riktig bil i en powerslide:
// - drivkraften begränsas bara av däckens hela grepp och bakhjulens sidogrepp sjunker enligt friktionscirkeln ända ner till fl
//   (i stället för RW.fl) → gasen styr vinkeln: mer gas = bredare, släpp gasen = bakhjulen greppar igen och bilen rätar upp sig
// - hold = sekunder som driften 'sitter kvar' när vinkeln tillfälligt minskar, spin = hur mycket bakhjulen får spinna
// - lock = hur mycket av fartberoendet i styrningen som tas bort när man motstyr (riktiga förare har fullt motlås), lockX = extra motlås (ca 40 % mer)
// - awd = fyrhjulsdrift: mittdiffen skickar grundfördelningen × awd fram (mer bak) i stället för att dra bilen rak med framhjulen
// - automatlådan håller kvar växeln nästan till varvstoppet så att driften inte dör av en uppväxling
// Antispinn PÅ = driftläge (som "Drift Mode" i moderna bilar): motorn stryps inte i sladden. Antispinnen tar ner drivkraften gradvis
// (till min) först när vinkeln plus hur fort den växer (tau s framåt) går över målvinkeln b1 + b1g × gas + bcs × instyrning (rad),
// eller när vinkeln växer fortare än r0 rad/s (fullt vid r0 + rw). Instyrningen utjämnas över ts s, så tangenttryck räknas som ett medelvärde.
// Ratten rakt/lite motstyrning på fullgas ≈ 30°, styr in i kurvan för mer vinkel: ca 55° på halva och upp mot 75–80° med ratten
// fullt inåt. Över cap rad (ca 66°) bromsar stabiliteten själva snurren (fullt capW rad senare) så att bilen stannar där i stället för att snurra.
// Antispinn AV = ingen hjälp, man doserar gasen själv (fullgas i sladden med en stark bil snurrar den).
export const POWERSLIDE = { a0: 0.17, a1: 0.3, spin: 1.5, fl: 0.1, hold: 0.7, lock: 0.8, b1: 0.1, b1g: 0.3, bcs: 0.85, b2: 0.25, tau: 0.3, r0: 0.1, rw: 0.5, min: 0.1, awd: 0.5, ts: 0.7, cap: 1.15, capW: 0.25, capK: 4, lockX: 0.4 };
// dir = gasens 'driftfart' verkar dit bilen pekar (bakhjulen trycker bilen runt kurvan, 1) i stället för rakt fram i färdriktningen (0)
// Banans gränser: jump = hur långt (punkter à 2 m) läget får flytta sig när hela banan söks; out = m utanför kanten där terrängen tar stopp;
// drag = terrängens broms per steg (max); scrub = fart som försvinner per steg när bilen glider längs en osynlig gräns
export const TRACKWALL = { jump: 30, out: 22, drag: 0.004, scrub: 0.004 };
// Att kila lisälenkkin över udden mellan dess in- och utfartsben (Tammisaari: gaffeln nedanför spiralen) = fusk: loppet bryts och
// spelaren skickas till menyn med "Sluta fuska!". a = sista punkten (k, 2 m) på infartssidan, b = första på utfartssidan.
export const CUTZONE = { tammisaari: { a: 14, b: 38 } };
// Bilens närmaste lisälenkkipunkt hoppar från infartssidan (≤ a) till utfartssidan (≥ b) bara när den korsar mittlinjen över gräset
// mellan benen (udden och kilen ner mot huvudvägen). Fusk blir det först när bilen sedan är uppe på utfartssidans väg och kör vidare
// framåt – en avåkning som vänder tillbaka räknas inte, och inte heller den som har kört hårnålen och halkar över udden (cutH,
// nollas först när bilen har lämnat lisälenkkins närhet).
export function cutCheck(c, j, prevJk, z) {
  if (c.jk == null) { c.cutH = false; c.cutP = null; return false; } // långt från lisälenkkin
  const onR = Math.abs(c.jkD) < j.w / 2 + 0.5;
  if (onR && c.jk > z.a && c.jk < z.b) c.cutH = true; // uppe i hårnålen
  if (!c.cutH && prevJk != null && prevJk <= z.a && c.jk >= z.b) c.cutP = { k: null };
  else if (c.jk < z.b) c.cutP = null; // tillbaka på infartssidan eller i hårnålen
  if (c.cutP && onR) { c.cutP.k ??= c.jk; if (c.jk >= c.cutP.k + 3) return true; }
  return false;
}
export const DRIFT = { keep: 0.85, loss: 0.3, dir: 1 }; // driftfart: andel av sladdbromsningen som tas bort med fullgas / drivkraft som går förlorad i sladd // mildare: sladden går att fånga med motstyrning
export function phys(c, dt, trk) {
  const s = c.spec, surf = trk.surfOf ? trk.surfOf(c) : trk.surf;
  const L = s.wb, a = L * (1 - s.front), b = L * s.front, m = s.mass + (c.xp ? (c.fuelKg ?? 18.5) - 18.5 : 0), /* extrem fysik: bränslet väger */ fwd = s.drv === 'fwd', awd = s.drv === 'awd'; const dk = DRV[s.drv] || DRV.rwd;
  const st = trk.surfTypeOf ? trk.surfTypeOf(c) : trk.surface, latK = drvLat(s, st);
  const soft = s.roll || 1;
  // 3D-vertikalfysik över backkrön & svackor utifrån banans höjdprofil (trk.Y / trk.SL)
  let slope = 0, aRoadV = 0;
  if (trk.SL && trk.w && trk.ds) {
    const ii = trk.w(c.i || 0);
    const fi = c.pf ?? ii, i0 = Math.floor(fi), tt = fi - i0;
    const iA = trk.w(i0), iB = trk.w(i0 + 1);
    const slNow = trk.SL[iA] * (1 - tt) + trk.SL[iB] * tt;
    const kvA = (trk.SL[trk.w(iA + 2)] - trk.SL[trk.w(iA - 2)]) / (4 * trk.ds);
    const kvB = (trk.SL[trk.w(iB + 2)] - trk.SL[trk.w(iB - 2)]) / (4 * trk.ds);
    const kv = kvA * (1 - tt) + kvB * tt; // < 0 över krön, > 0 i svacka
    const ch0 = Math.cos(c.h), sh0 = Math.sin(c.h);
    const dirDot = trk.TX ? (ch0 * trk.TX[ii] + sh0 * trk.TZ[ii]) : 1;
    const wvx0 = c.vx * ch0 - c.vy * sh0, wvz0 = c.vx * sh0 + c.vy * ch0;
    const vTrack = trk.TX ? (wvx0 * trk.TX[ii] + wvz0 * trk.TZ[ii]) : c.vx;
    slope = slNow * dirDot;
    aRoadV = clamp(vTrack * vTrack * kv * 1.25, -18, 16);
  }
  c.slope = slope;
  const gRoad = G / Math.sqrt(1 + slope * slope) + aRoadV;
  let airY = c.airY || 0, airVy = c.airVy || 0;
  let suspY = c.suspY || 0, suspVy = c.suspVy || 0;
  if (airY > 0 || gRoad < 0.85) {
    // Över skarpa krön lättar bilen mjukt tills krönet passerats och faller sedan paraboliskt under tyngdkraften
    const aRel = (gRoad < 0.85 && airY < 0.45)
      ? Math.max(1.2, (0.85 - gRoad) * 0.95)
      : -G - clamp(aRoadV * 0.25, -2.5, 8);
    airVy = clamp(airVy + aRel * dt, -10, 3.2);
    airY += airVy * dt;
    if (airY <= 0) {
      const impactV = Math.max(0, -airVy);
      airY = 0; airVy = 0;
      if (impactV > 0.35) {
        c.xpLand = impactV; // extrem fysik: hjulen tar emot landningen ett i taget
        suspVy = clamp(suspVy - impactV * 0.72, -3.5, 2.5);
        c.landImpact = Math.max(c.landImpact || 0, clamp(impactV / 4.2, 0, 1));
        c.landAudio = Math.max(c.landAudio || 0, clamp(impactV / 4.0, 0, 1));
        c.pitchVel = (c.pitchVel || 0) - impactV * 0.14;
      }
    } else if (airY > 1.6) {
      airY = 1.6; if (airVy > 0) airVy = 0;
    }
  }
  const suspTgt = airY > 0.02 ? 0.055 : clamp(-(gRoad - G) * 0.0052 * soft, -0.075, 0.06);
  const wS = 13.5, zS = 0.56;
  suspVy += (wS * wS * (suspTgt - suspY) - 2 * zS * wS * suspVy) * dt;
  suspY = clamp(suspY + suspVy * dt, -0.095, 0.085);
  c.airY = airY; c.airVy = airVy; c.suspY = suspY; c.suspVy = suspVy;
  const groundContact = airY <= 0.01 ? 1 : clamp(1 - (airY - 0.01) / 0.09, 0, 1);
  const fzFactor = groundContact * clamp((gRoad / G) - suspY * 2.1, 0.12, 1.85);
  c.gVert = fzFactor;

  // lätta bilar har en liten fördel i kurvorna (lastkänslighet), skador försämrar väghållningen
  const mu = surf.mu * s.mu * (c.gripF || 1) * (c.onSurf ? 1 : 0.72 + 0.12 * s.susp) * (s.surfK ? s.surfK[st] || 1 : 1) * Math.pow(1150 / m, 0.12) * (1 - Math.max(0, (c.dmg || 0) - 30) * 0.0025) * (c.rutG || 1), crr = c.onSurf ? surf.crr : 0.09 - 0.03 * s.susp; /* rutG: djupa hjulspår håller bilen */
  const v = Math.hypot(c.vx, c.vy), csW = !c.ai && (c.psL || 0) > 0 && c.steer * c.vy > 0 ? c.psL * POWERSLIDE.lock : 0, vS = v * (1 - csW); // motstyrning i drift: nästan fullt rattutslag även i fart
  const delta = (c.steer + (c.tsq || 0) + (c.pull || 0)) * 0.52 * (1 + POWERSLIDE.lockX * csW) * (s.steerK || 1) * (1 - Math.max(0, (c.dmg || 0) - 50) * 0.002) / (1 + vS * 0.035) * (s.steerX ? s.steerX / (1 + vS * 0.03) : 1); // greppkoden: lugnare styrning, mer ju fortare
  c.steerVis = delta;
  const steerRate = (c.steer - (c.prevSteer ?? c.steer)) / Math.max(dt, 1e-4);
  c.steerVel = (c.steerVel || 0) + (clamp(steerRate, -12, 12) - (c.steerVel || 0)) * Math.min(1, 18 * dt);
  c.prevSteer = c.steer;
  if (c.rev) {
    c.vx += (-4.5 - c.vx) * Math.min(1, 2.2 * dt); c.vy *= 1 - Math.min(1, 8 * dt); c.r = c.vx * Math.tan(delta) / L; c.rpm = s.idle + 1200; c.slip = 0; c.lock = false; c.drvUse = 0; c.pullF = 0;
    c.ax *= 1 - Math.min(1, 8 * dt); c.ay *= 1 - Math.min(1, 8 * dt);
  } else {
    // 4-hjulig lastförflyttning (längsgående + sidledes) inkl. 3D-krön/kompression och vänsterfotsbroms
    const lfb = (c.brk > 0.06 && c.thr > 0.10) ? Math.min(c.brk, c.thr) : 0;
    let FzTot = m * G * fzFactor, FzFL, FzFR, FzRL, FzRR;
    if (c.xp) { // extrem fysik: lasterna kommer ur fjädringen i varje hörn (viktöverföring, gupp, hjul som lättar, landning, bottning)
      const Fw = xpSusp(c, dt, m, c.ax, c.ay, gRoad, airY); [FzFL, FzFR, FzRL, FzRR] = Fw; FzTot = FzFL + FzFR + FzRL + FzRR;
    } else {
    const cgH = 0.52, TW = 1.50;
    const dFzLong = m * c.ax * cgH / L - lfb * m * G * 0.11 * groundContact;
    let Fzf = FzTot * s.front - dFzLong, Fzr = FzTot * (1 - s.front) + dFzLong;
    if (FzTot > 1) {
      Fzf = clamp(Fzf, FzTot * 0.14, FzTot * 0.86);
      Fzr = clamp(Fzr, FzTot * 0.14, FzTot * 0.86);
    } else {
      Fzf = 0; Fzr = 0;
    }
    const dFzLatTot = m * c.ay * cgH / TW;
    const kRollF = fwd ? 0.58 : awd ? 0.54 : 0.50;
    const dFzLatF = dFzLatTot * kRollF, dFzLatR = dFzLatTot * (1 - kRollF);
    FzFL = Math.max(0, Fzf * 0.5 - dFzLatF); FzFR = Math.max(0, Fzf * 0.5 + dFzLatF);
    FzRL = Math.max(0, Fzr * 0.5 - dFzLatR); FzRR = Math.max(0, Fzr * 0.5 + dFzLatR);
    }
    c.fz = [FzFL, FzFR, FzRL, FzRR];
    const wg = c.xp ? c.X.wG : ONE4; // extrem fysik: greppet per hjul (underlag, temperatur, tryck, slitage, vattenplaning, spår)
    const loadSens = (fzL, fzR, nom, gL = 1, gR = 1) => {
      if (fzL + fzR <= 1) return 0;
      const ref = Math.max(500, nom), norm = Math.pow(0.5, -0.075);
      const eff = fz => fz <= 0 ? 0 : fz * Math.pow(fz / ref, -0.075);
      return (eff(fzL) * gL + eff(fzR) * gR) / norm;
    };
    const FzfEff = loadSens(FzFL, FzFR, m * G * s.front, wg[0], wg[1]);
    const FzrEff = loadSens(FzRL, FzRR, m * G * (1 - s.front), wg[2], wg[3]);

    const vxs = Math.max(Math.abs(c.vx), 2.5);
    const af = Math.atan2(c.vy + a * c.r, vxs) - delta, ar = Math.atan2(c.vy - b * c.r, vxs);
    const shape = al => Math.sin(surf.C * Math.atan(surf.B * al));
    // Äkta grusfysik ("gravel digging / plogeffekt"): vid 10°–24° (0.175–0.42 rad) gräver däcksidan ner sig i löst grus och bygger en grusvall
    const gravelDig = al => { if (st !== 'grus') return 1; const d = (Math.abs(al) - 0.30) / 0.13; return 1 + 0.17 * Math.exp(-d * d); };
    const gr = s.gears[c.gear - 1] * s.final, wheelRpm = Math.max(0, c.vx) / s.rw * 9.5493 * gr;
    let rpm = Math.max(wheelRpm, s.idle);
    if (c.gear === 1 && wheelRpm < 3000) rpm = Math.max(rpm, s.idle + c.thr * (Math.min(s.peakRpm * 0.85, 3800) - s.idle));
    if (groundContact < 0.25) rpm = Math.max(rpm, s.idle + c.thr * (s.redline - 350 - s.idle));
    let Fd = 0;
    const cl = c.clutch || 0;
    if (cl > 0.05) rpm = Math.max(rpm * (1 - cl), s.idle + c.thr * (s.redline - 400 - s.idle) * cl);
    if (c.shiftT > 0) c.shiftT -= dt;
    else if (rpm < s.redline) Fd = (c.xp ? xpTorque(c, rpm, c.thr, dt) : c.tq(rpm)) * c.thr * c.pow * gr * s.eff * dk.drive / s.rw * (1 - cl);
    if (c.xp) { const X = c.X, slipR = Math.max(0, rpm - wheelRpm); // kopplingen värms när den slirar: start, halvkoppling eller överbelastad lamell
      X.clSlip = (c.thr > 0.05 && c.shiftT <= 0 && (slipR > 250 && c.gear === 1 || cl > 0.05 && cl < 0.95) ? c.tq(rpm) * c.thr * slipR * 0.1047 * 0.8 : 0) + (X.clCut || 0) * c.tq(rpm) * c.thr * rpm * 0.1047 * 0.25;
      if (X.clCut > 0.02) rpm = Math.min(s.redline, rpm * (1 + X.clCut * 0.5)); }
    if (c.thr < 0.05 && c.vx > 1) Fd -= (0.97 + 0.15 * rpm / 1000) * 1e5 * s.Vd * 1e-3 / 12.566 * gr / s.rw * (1 - cl);
    const wk = trk.wetK ? (st === 'asfalt' ? trk.wetK[0] : trk.wetK[1]) : 1;
    const psOn = !c.ai && !fwd && c.vx > 4 && c.thr > 0.25 && groundContact > 0.3, psRaw = psOn ? clamp((Math.abs(Math.atan2(c.vy, c.vx)) - POWERSLIDE.a0) / (POWERSLIDE.a1 - POWERSLIDE.a0), 0, 1) : 0;
    const psW = c.psL = psOn ? Math.max(psRaw, (c.psL || 0) - dt / POWERSLIDE.hold) : Math.max(0, (c.psL || 0) - dt * 6); // hur mycket bilen driftar (sitter kvar en stund)
    if (!c.ai) { const bN = Math.abs(Math.atan2(c.vy, Math.max(0.5, Math.abs(c.vx)))); c.psBd = (c.psBd || 0) + ((bN - (c.psB ?? bN)) / dt - (c.psBd || 0)) * Math.min(1, dt * 20); c.psB = bN; c.psS = (c.psS || 0) + (clamp(c.steer * Math.sign(c.vy), -1, 1) - (c.psS || 0)) * Math.min(1, dt / POWERSLIDE.ts); } // hur fort vinkeln växer (rad/s) och utjämnad motstyrning (+) / instyrning (−)
    const capF = mu * wk * FzfEff * (s.muF || 1) * (c.tgF || 1), capR = mu * wk * FzrEff * (s.muR || 1) * (c.tgR || 1), muE = mu * wk; // tgF/tgR = däcktemperatur (avancerad däckmodell, annars 1)
    // Differential. Öppen diff: i kurva avlastas innerhjulet och det spinner först → mindre drivkraft ut ur kurvan.
    // Svetsad diff (lukkoperä): båda hjulen drar alltid fullt, men axeln vill gå rakt och släpper plötsligt.
    const welded = !!s.trac, latUse = Math.min(1, Math.abs(c.vx * c.r) / (muE * G + 0.1));
    // Fyrhjulsdrift: båda axlarnas grepp kan användas för drivning (mittdiff fördelar ~40/60 och flyttar över kraft till axeln som greppar)
    const fl = s.fourlink && !fwd ? 1 : 0; // 4-link: axeln hålls på plats -> bakhjulen trycks ner och tappar inte kontakt vid gaspådrag
    // Mer dragkraft från drivhjulen (+18 %) så att effekten syns – styrning och sidogrepp är oförändrade
    const LX = 1 + 0.18 * (1 - latUse); // bara rakt fram – i kurvor är allt som förut
    const tk = st === 'asfalt' ? dk.tracA : dk.trac, capD = tk * LX * (awd ? (capF + capR) * (welded ? 1 : 1 - 0.2 * latUse) : (fwd ? capF : capR) * (welded ? 1 : 1 - 0.4 * latUse)) * (1 + 0.08 * fl);
    let slip = 0, latD = 1;
    // i en drift begränsas drivkraften bara av däckens hela grepp – hur mycket sidogrepp som blir kvar sköts av friktionscirkeln (latF)
    const cS = psW > 0 ? capD + (tk * LX * (awd ? capF + capR : capR) * (1 + 0.08 * fl) - capD) * psW : capD;
    if (capD <= 1) {
      slip = c.thr > 0.1 ? Math.min(2, c.thr * 1.4) : 0;
      Fd = 0;
    } else if (c.aids.tc) {
      // antispinn: lämnar sidogrepp kvar på bakaxeln så bilen inte blir instabil på raksträckor
      const nf = Math.abs(shape(af)), nr = Math.abs(shape(ar)), need = Math.abs(shape(fwd ? af : ar)), lim = awd ? tk * (0.95 * capF * Math.sqrt(Math.max(0.08, 1 - 0.92 * nf * nf)) + 0.86 * capR * Math.sqrt(Math.max(0.05, 1 - 0.95 * nr * nr))) : capD * (fwd ? 0.97 : 0.94) * Math.sqrt(Math.max(0.08, 1 - 0.92 * need * need));
      if (psW > 0) { // i en drift: antispinnen släpper fram kraften (bakhjulen får spinna lite) – som en riktig bil utan att strypa motorn
        const P = POWERSLIDE, cut = 1 - (1 - P.min) * clamp(Math.max((c.psB + P.tau * c.psBd - P.b1 - P.b1g * c.thr + P.bcs * Math.min(0, c.psS)) / P.b2, P.rw > 0 ? (c.psBd - P.r0) / P.rw : 0), 0, 1); // driftläget: drar ner kraften först när bilen är på väg att snurra
        const lim2 = (lim + (cS * P.spin - lim) * psW) * cut; if (Fd > lim2) Fd = lim2;
        if (Fd > cS) { slip = Math.min(2, Fd / cS - 1); Fd = cS * (st === 'grus' ? 0.97 - 0.03 * Math.min(1, slip) : 0.92 - 0.1 * Math.min(1, slip)); latD = 1 / (1 + (awd ? 2.6 : RW.sp) * slip); }
      } else if (Fd > lim) Fd = lim;
    } else if (Fd > cS) {
      // hjulspinn: på löst grus gräver däcket och tappar lite drivkraft, på asfalt/is mer; sidogreppet försvinner
      slip = Math.min(2, Fd / cS - 1);
      Fd = cS * (st === 'grus' ? 0.97 - 0.03 * Math.min(1, slip) : 0.92 - 0.1 * Math.min(1, slip));
      latD = 1 / (1 + (fwd ? 1.4 : awd ? 2.6 : RW.sp) * slip);
    }
    if (Fd < -capD) Fd = -capD;
    c.slip = slip;
    let Fbf = 0, Fbr = 0, lockF = false, lockR = false; const sg = c.vx >= 0 ? 1 : -1;
    if (c.brk > 0 && FzTot > 1) { const Fb = c.brk * 1.12 * m * G * s.brake * (c.fade || 1); Fbf = Fb * s.bias; Fbr = Fb * (1 - s.bias);
      if (Fbf > capF) { if (c.aids.abs) Fbf = capF * 0.96; else { lockF = true; Fbf = capF * 0.82; } }
      const prop = capR * (fwd ? 0.55 : 0.85); // lastkännande bromskraftsfördelare: framhjulsdrivna bilar är extra bakbromsade-snåla → drar rakt
      if (Fbr > prop && !c.aids.abs) Fbr = prop;
      const ebd = capR * (fwd ? 0.45 : 0.6); if (c.aids.abs && Fbr > ebd) Fbr = ebd; // ABS/EBD håller bakhjulen under låsgränsen så bilen är styrbar
      if (Fbr > capR) { if (c.aids.abs) Fbr = capR * 0.8; else { lockR = true; Fbr = capR * 0.82; } } }
    if (c.hb && FzTot > 1) { lockR = true; Fbr = capR * 0.85; }
    c.hbT = c.hb ? 0.6 : Math.max(0, (c.hbT || 0) - dt); // tid kvar av handbromskastet
    c.lock = lockF || lockR;
    let splitMz = 0;
    if (c.xp) { const X = c.X; X.Pb = (Fbf + Fbr) * Math.abs(c.vx); // bromsenergi → bromsvärme (xpThermal)
      if (Fbf + Fbr > 1 && capF > 1 && capR > 1) { // olika grepp under vänster och höger hjul (ena sidan på gräset, i en vattenpöl …): bilen drar åt den sida som bromsar mest
        const cw = k => (k < 2 ? capF : capR) * (wg[k] * Math.max(1, c.fz[k])) / Math.max(1, wg[k & 2] * c.fz[k & 2] + wg[(k & 2) + 1] * c.fz[(k & 2) + 1]);
        const bL = Math.min(Fbf / 2, cw(0)) + Math.min(Fbr / 2, cw(2)), bR = Math.min(Fbf / 2, cw(1)) + Math.min(Fbr / 2, cw(3));
        splitMz = clamp((bR - bL) * X.tw / 2, -0.12 * m * G * L, 0.12 * m * G * L) * sg; } }
    let dF = fwd ? Fd : 0, dR = fwd ? 0 : Fd;
    // aktiv mittdiff: mer kraft till axeln som har greppmarginal kvar
    if (awd) { const sF = capF * (1 - 0.9 * Math.abs(shape(af))) + 1, sR = capR * (1 - 0.9 * Math.abs(shape(ar))) + 1, kF0 = Fd < 0 ? 0.7 : Math.min(0.75, (s.awdF ?? 0.45) * 2 * sF / (sF + sR)), kF = kF0 + ((s.awdF ?? 0.45) * POWERSLIDE.awd - kF0) * (Fd > 0 && POWERSLIDE.awd ? psW : 0); /* i en drift: grundfördelningen (lite mer bak) i stället för att mittdiffen drar rakt med framhjulen */ dF = Fd * kF; dR = Fd * (1 - kF); const rMax = capR * 0.8; if (Math.abs(dR) > rMax) { dF += dR - Math.sign(dR) * rMax; dR = Math.sign(dR) * rMax; } if (Math.abs(dF) > capF) { dR += dF - Math.sign(dF) * capF; dF = Math.sign(dF) * capF; } }
    const Fxf = dF - sg * Fbf, Fxr = dR - sg * Fbr;
    const latF = (al, cap, Fx, sc, kB = 1, fl0 = 0.12) => {
      if (cap <= 1) return 0;
      const ratio = Fx / cap;
      return -cap * Math.sqrt(Math.max(fl0, 1 - ratio * ratio)) * sc * Math.sin(surf.C * Math.atan(surf.B * kB * al)) * gravelDig(al);
    };
    // Scandinavian flick (pendelrörelse): snabb motrattning mot nuvarande chassikrängning ger tydlig instyrning & bakvagnsrotation
    const flickRoll = (c.steer * (c.bodyRoll || 0)) * 28;
    const flickSnap = (c.steerVel || 0) * c.r < -0.6 ? clamp(-(c.steerVel * c.r) * 0.12, 0, 0.5) : 0;
    const flickEnergy = (st !== 'asfalt' && v > 7 && groundContact > 0.5) ? clamp(flickRoll + flickSnap, 0, 1) : 0;
    const frontFlick = (1 + 0.15 * flickEnergy) * (1 + 0.07 * lfb);
    const rearFlick = (1 - 0.14 * flickEnergy) * (1 - 0.09 * lfb * (Math.abs(c.steer) > 0.15 ? 1 : 0));
    // Framhjulsdrift: odrivna bakhjul med toe-in och styv bakaxel bygger sidokraft snabbt och greppar mer -> bilen understyr
    // och "plogar" när man överdriver, bakvagnen följer med. Bakhjulsdrift: bakaxeln är mjukare och släpper lättare.
    const rearB = (fwd ? 1.2 : awd ? 1.15 : 1) * (s.fourlink && !fwd ? 1.12 : 1), rearG = (fwd ? 1.1 : awd ? 1.08 : 1.05) * (s.fourlink && !fwd ? 1.05 : 1), frontG = 1;
    // Svetsad diff på drivaxeln: gas eller motorbroms mitt i kurvan gör att båda hjulen tappar sidogrepp samtidigt
    const weldR = welded && !fwd && !awd && !c.ai; // svetsad bakaxel på spelarens bil: driftigare (AI:n kör som förut)
    let wl = 1; if (welded && !awd && Math.abs(c.vx) > 4) { const u = Math.abs(fwd ? Fxf : Fxr) / Math.max(1, fwd ? capF : capR);
      wl = weldR ? 1 / (1 + (s.fourlink ? 0.9 : 1) * WELD.wd * u * (0.03 + latUse)) * (1 - WELD.scrub * latUse) // redan lite gas i kurvan räcker för att bakvagnen ska gå
        : 1 / (1 + (s.fourlink ? 0.9 : 1) * RW.wd * u * u * (0.25 + latUse)); }
    c.tsq = 0; // ingen momentstyrning – bilen ska gå rakt på fullgas
    let Fyf = latF(af, capF, Fxf, (fwd || awd ? latD : 1) * (fwd ? wl : 1) * (lockF ? 0.3 : 1) * frontG * frontFlick * latK);
    let Fyr = latF(ar, capR, Fxr, (fwd ? 1 : latD * wl) * (lockR ? 0.35 : 1) * rearG * rearFlick * latK, rearB, fwd || awd ? 0.12 : (weldR ? WELD.fl : RW.fl) + (Math.min(weldR ? WELD.fl : RW.fl, POWERSLIDE.fl) - (weldR ? WELD.fl : RW.fl)) * psW); // i drift: drivkraften tar mer av bakhjulens sidogrepp
    // Framhjulen drar: med gas och rattutslag drar de drivande framhjulen in nosen mot rattens håll och bakvagnen följer efter.
    // Bara så länge de greppar (försvinner när de spinner), och inget alls rakt fram – bilen går fortfarande rakt på fullgas.
    let pullF = 0;
    if (dk.pull && Fxf > 0 && groundContact > 0.3 && c.vx > 3 && !lockF) {
      pullF = clamp(dk.pull * Fxf * clamp(c.steer, -1, 1) / (1 + (v / 12) ** 2) * latD, -0.25 * capF, 0.25 * capF); Fyf += pullF; // störst i snäva kurvor, avtar med farten så bilen är lugn i hög fart
    }
    if (c.xp) { const X = c.X, vxa = Math.abs(c.vx); // däcken deformeras: sidokraften byggs upp över ca 0,3 m rullsträcka (relaxationslängd)
      if (vxa > 3) { X.fyF += (Fyf - X.fyF) * Math.min(1, vxa * dt / 0.3); X.fyR += (Fyr - X.fyR) * Math.min(1, vxa * dt / 0.36); Fyf = X.fyF; Fyr = X.fyR; } else { X.fyF = Fyf; X.fyR = Fyr; }
      const nF = Fyf / Math.max(1, capF), nR = Fyr / Math.max(1, capR); X.fyN[0] = X.fyN[1] = nF; X.fyN[2] = X.fyN[3] = nR; }
    c.pullF = pullF / Math.max(1, capF); c.drvUse = Math.min(1.5, Math.abs(Fxf) / Math.max(1, capF)) * (fwd ? 1 : awd ? 0.5 : 0);
    // Plogmotstånd på grus vid sladd: grusvallen framför däcken bromsar mjukt i sidled
    const betaNow = Math.abs(Math.atan2(c.vy, Math.max(2.5, Math.abs(c.vx))));
    const plowDrag = (st === 'grus' && groundContact > 0.4 && Math.abs(c.vx) > 2.5)
      ? 0.20 * FzTot * Math.sin(Math.min(1.2, betaNow)) ** 2 * sg : 0;
    const drag = 0.6 * s.CdA * c.vx * Math.abs(c.vx) + (Math.abs(c.vx) > 0.2 ? crr * FzTot * sg : 0) + plowDrag;
    const cd = Math.cos(delta), sd = Math.sin(delta);
    let axn = (Fxf * cd - Fyf * sd + Fxr - drag) / m, ayn = (Fyf * cd + Fxf * sd + Fyr) / m;
    // Driftfart: med gasen i botten under en sladd behåller bilen farten och accelererar (bara lite sämre än rakt fram).
    // Däckens sidokraft och grusplogen bromsar annars bilen kraftigt i färdriktningen när den går snett; med gas tas
    // största delen av det bort. Svängkraften (vinkelrätt mot färdriktningen) och girningen är oförändrade.
    { const vv = Math.hypot(c.vx, c.vy);
      if (!c.ai && vv > 5 && groundContact > 0.3 && c.thr > 0.1 && c.brk < 0.1 && !c.hb && c.vx > 0) { // spelare (AI:n kör som förut)
        const bd = Math.abs(Math.atan2(c.vy, c.vx)), dW = clamp((bd - 0.08) / 0.18, 0, 1); // från ca 5° snett (vanlig kurvtagning påverkas inte)
        if (dW > 0) { const ux = c.vx / vv, uy = c.vy / vv, along = axn * ux + ayn * uy, drive = Math.max(0, ((Fxf * cd + Fxr) * ux + Fxf * sd * uy) / m), scrub = Math.min(0, along - drive);
          const D = weldR ? WELD : DRIFT, keep = 1 - D.keep * dW * Math.min(1, c.thr * 1.25), nA = drive * (1 - D.loss * dW) + scrub * keep, d = nA - along;
          const dr = D.dir; if (d > 0 && dr > 0) { const hx = ux + (1 - ux) * dr, hy = uy * (1 - dr), hn = Math.hypot(hx, hy) || 1; axn += hx / hn * d; ayn += hy / hn * d; } else { axn += ux * d; ayn += uy * d; } /* dir: gasens kraft verkar dit bilen pekar (bakhjulen trycker bilen runt kurvan) i stället för rakt fram i färdriktningen */ } } }
    let Mz = a * (Fyf * cd + Fxf * sd) - b * Fyr + splitMz;
    if (c.xp) { const X = c.X, D = X.d, Dm = X.dmg; // skadad fjädring: hjulvinkeln ändras när hörnet fjädrar (bump steer) → bilen blir orolig på gupp
      const bs = (D[0] * Dm[0] - D[1] * Dm[1]) + 0.6 * (D[2] * Dm[2] - D[3] * Dm[3]); if (bs) Mz += clamp(bs, -0.05, 0.05) * m * G * L * 0.9 * Math.min(1, Math.abs(c.vx) / 10); }
    if (welded && !fwd && !awd && groundContact > 0.3) { // låst axel motverkar girning så länge hjulen greppar (understyr in i kurvan) – sedan släpper det
      const tw = 0.74, need = Math.abs(c.r) * tw / Math.max(3, Math.abs(c.vx)), grip = Math.max(0, capR - Math.abs(Fxr)) * 0.5;
      Mz -= Math.sign(c.r) * Math.min(1, need / 0.05) * grip * tw * (weldR ? WELD.yaw : 0.6);
    }
    if (fwd && Fbf > 0 && !c.hb) {
      // Rak inbromsning stabiliseras, men vänsterfotsbroms + styrutslag tillåter kontrollerad rallyrotation
      const lfbFree = (1 - lfb * 0.85) * (1 - clamp(Math.abs(c.steer) * 1.5, 0, 0.72));
      Mz -= c.r * m * 0.9 * Math.min(1, Fbf / (m * G * 0.4)) * lfbFree;
    }
    if (flickEnergy > 0.05) {
      Mz += Math.sign(c.steer) * flickEnergy * (st === 'grus' ? 0.30 : 0.16) * m * L * G * 0.45 * groundContact;
    }
    if (lfb > 0.05 && Math.abs(c.steer) > 0.15 && c.vx > 6 && groundContact > 0.5) {
      const lfbK = st === 'grus' ? 0.24 : st === 'is' ? 0.20 : 0.12;
      Mz += Math.sign(c.steer) * lfb * Math.min(1, Math.abs(c.steer)) * lfbK * m * L * G * 0.38;
    }
    // Stabilitet: dämpar bara ÖVERSKOTTSROTATION (mer girning än ratten ber om) – lägger aldrig till rotation, så vanlig kurvtagning är som förut.
    // Under en sladd: med gasen kvar (eller vänsterfotsbroms på grus) går det att hålla bilen bred; släpper man gasen och rätar upp ratten stabiliseras den snabbt.
    if (groundContact > 0.2) {
      const vxa = Math.abs(c.vx);
      if (vxa > 3 && !c.rev) {
        const bs = Math.atan2(c.vy, vxa), beta = Math.abs(bs), slideW = clamp((beta - 0.06) / 0.25, 0, 1);
        const rt = c.vx * Math.tan(delta) / L + ASSIST.kb * slideW * bs * Math.sign(c.vx), ex = c.r - rt;
        if (slideW > 0 ? ex * bs < 0 : ex * Math.sign(c.r || ex) > 0) {
          const thrO = fwd ? (st === 'grus' && lfb > 0.1 ? Math.min(0.65, lfb * 1.2) : 0) : Math.min(1, c.thr * 1.6 + lfb * 0.8);
          const free = !c.ai && (!c.aids.tc || (c.hbT || 0) > 0); // antispinn AV: ingen sladdhjälp alls; handbromskastet (och 0,6 s efter): bilen får kasta fritt
          const kd = ASSIST.base * (1 - slideW) + (free ? ASSIST.free : 1) * (slideW * (ASSIST.slide * (1 - ASSIST.holdK * thrO) + ASSIST.center * (1 - thrO) * (1 - Math.min(1, Math.abs(c.steer) * 2))));
          Mz -= ex * kd * (c.hitT > 0 ? 0.2 : 1) * m * L * L * 0.36 * groundContact;
        }
        // driftläget (antispinn PÅ): vid mycket stor vinkel (över cap rad, ca 66°) bromsar stabiliteten själva snurren så att bilen stannar på ca 70° i stället för att snurra
        if (c.aids.tc && !c.ai && (c.psL || 0) > 0 && bs * c.r < 0 && !(c.hitT > 0)) { const P = POWERSLIDE, w = clamp((beta - P.cap) / P.capW, 0, 1); if (w > 0) Mz -= c.r * P.capK * w * m * L * L * 0.36 * groundContact; }
      }
    } else {
      Mz -= c.r * m * L * L * 0.08;
    }
    c.vx += (axn + c.vy * c.r) * dt; c.vy += (ayn - c.vx * c.r) * dt; c.r += Mz / (m * L * L * 0.36) * dt;
    c.ax += (axn - c.ax) * Math.min(1, 12 * dt);
    c.ay += (ayn - c.ay) * Math.min(1, 12 * dt);
    if (Math.abs(c.vx) < 2.5 && Math.hypot(c.vx, c.vy) < 3.5) { c.vy *= 1 - Math.min(1, 6 * dt); c.r *= 1 - Math.min(1, 3 * dt); } // bara krypfart – en bred sladd (bilen nästan tvärs) bromsas av däcken, inte här
    if (c.brk > 0.1 && Math.abs(c.vx) < 0.35 && c.thr < 0.05) c.vx = 0;
    c.rpm = Math.min(s.redline + 60, rpm * (1 + Math.min(slip, 0.6) * 0.45));
    // växling (skadad växellåda: de högsta växlarna kan försvinna och växlingarna blir långsammare)
    if (c.gearLoss && c.gear > s.gears.length - c.gearLoss) { c.gear = s.gears.length - c.gearLoss; c.shiftT = s.shift; }
    if (c.aids.auto && c.shiftT <= 0) {
      if (c.gear < s.gears.length - (c.gearLoss || 0) && wheelRpm > ((c.psL || 0) > 0.3 ? Math.max(c.upRpm, s.redline - 250) : c.upRpm) && slip < 0.3 && groundContact > 0.5) { // i en drift hålls växeln nästan till varvstoppet
        c.gear++; c.shiftT = s.shift * (1 + (c.gearDmg || 0) * 0.015); c.shiftEv = 1;
        if (c.rpm > 4400) { c.backfire = Math.max(c.backfire || 0, 0.72); c.backfireEv = Math.max(c.backfireEv || 0, 0.72); }
      } else if (c.gear > 1 && (wheelRpm < s.idle * 1.5 || (c.thr > 0.6 && Math.abs(c.vy) < 0.15 * Math.abs(c.vx) || c.brk > 0.2) && wheelRpm * s.gears[c.gear - 2] / s.gears[c.gear - 1] < c.upRpm * (0.55 + 0.25 * c.thr))) {
        c.gear--; c.shiftT = s.shift * 0.6; c.shiftEv = 1;
        if (c.rpm > 3800) { c.backfire = Math.max(c.backfire || 0, 0.65); c.backfireEv = Math.max(c.backfireEv || 0, 0.65); }
      }
    }
  }
  // 4-hjulig chassirörelse (fjäder-dämpare): bromsdyk, gassquat & krängning i kurvor
  const tgtPitch = clamp(c.ax * 0.0068 * soft - c.brk * 0.020 * soft * groundContact + c.thr * (fwd ? 0.004 : 0.011) * soft * groundContact, -0.085, 0.085);
  const tgtRoll = clamp(-c.ay * 0.0052 * soft, -0.075, 0.075);
  const wP = 11.5, zP = 0.62, wR = 10.5, zR = 0.56;
  c.pitchVel = (c.pitchVel || 0) + (wP * wP * (tgtPitch - (c.bodyPitch || 0)) - 2 * zP * wP * (c.pitchVel || 0)) * dt;
  c.bodyPitch = clamp((c.bodyPitch || 0) + c.pitchVel * dt, -0.09, 0.09);
  c.rollVel = (c.rollVel || 0) + (wR * wR * (tgtRoll - (c.bodyRoll || 0)) - 2 * zR * wR * (c.rollVel || 0)) * dt;
  c.bodyRoll = clamp((c.bodyRoll || 0) + c.rollVel * dt, -0.08, 0.08);
  if (c.xp) { const X = c.X; c.bodyPitch = clamp(X.p * 1.4, -0.12, 0.12); c.bodyRoll = clamp(-X.r * 1.1, -0.1, 0.1); c.suspY = clamp(X.h, -0.09, 0.08); } // extrem fysik: riktig kaross
  c.bPitch = c.bodyPitch; c.bRoll = c.bodyRoll;
  // Hjulrotation (speglar även c.wspin), bromsglöd (0..1) och avgassmäll (backfire)
  const wheelSpd = (c.lock && groundContact > 0.3) ? c.vx * 0.15 : c.vx * (1 + (c.slip || 0) * 0.35);
  c.wheelSpin = (c.wheelSpin || 0) + (wheelSpd / (s.rw || 0.31)) * dt;
  c.wspin = c.wheelSpin;
  // Ratten i kupén: drivande framhjul rycker lite i ratten när de drar hårt (kickback på grus, mer vid hjulspinn) – bara bilden, styrningen påverkas inte
  { const u = c.rev ? 0 : Math.min(1, c.drvUse || 0), rough = st === 'asfalt' ? 0.35 : 1;
    const tgt = u > 0.2 && groundContact > 0.3 ? Math.sign(c.steer || 0) * 0.05 * u + (Math.random() - 0.5) * 0.12 * u * rough * Math.min(1, v / 8) + Math.min(1, c.slip || 0) * 0.05 * Math.sin((c.wheelSpin || 0) * 0.9) : 0;
    c.tugVis = (c.tugVis || 0) + (tgt - (c.tugVis || 0)) * Math.min(1, 16 * dt); }
  const brkPow = c.brk * Math.min(1, v / 25) * (0.2 + 0.8 * groundContact);
  const glowTgt = clamp((brkPow - 0.16) * 1.45, 0, 1);
  const glowRate = glowTgt > (c.brakeGlow || 0) ? 2.8 : 0.72;
  c.brakeGlow = clamp((c.brakeGlow || 0) + (glowTgt - (c.brakeGlow || 0)) * Math.min(1, glowRate * dt), 0, 1);
  c.backfire = Math.max(0, (c.backfire || 0) - dt * 7.5);
  const prevThr = c.prevThr ?? c.thr;
  if (prevThr > 0.42 && c.thr < 0.14 && c.rpm > 3600 && (c.backfire || 0) < 0.25) {
    c.backfire = 0.85 + Math.random() * 0.15;
    c.backfireEv = Math.max(c.backfireEv || 0, c.backfire);
  }
  if (c.spec.sot) c.backfire = c.backfireEv = 0; // en diesel smäller inte, den ryker
  c.prevThr = c.thr;

  const ch = Math.cos(c.h), sh = Math.sin(c.h);
  c.x += (c.vx * ch - c.vy * sh) * dt; c.z += (c.vx * sh + c.vy * ch) * dt; c.h += c.r * dt;
}

export function trackStep(c, trk, t, useJoker = true) {
  const n = trk.n, j = trk.joker, jl = trk.jokerLocate ? trk.jokerLocate(c.x, c.z) : null;
  let loc = trk.locate(c.x, c.z, c.i);
  // Läget på huvudspåret söks kring förra läget. På en lisälenkki som går långt från huvudspåret (Ekenäs spiral) kan sökningen
  // fastna på fel del av banan – då tror spelet vid utfarten att bilen är 80 m utanför vägen och knuffar den bakåt.
  // Därför söker vi också kring den punkt på huvudspåret som motsvarar läget på lisälenkkin, och i hela banan om läget ser orimligt ut.
  if (jl && jl.dist < j.w / 2 + 14 && j.iOf) { const b = trk.locate(c.x, c.z, Math.round(j.iOf(jl.k))); if (Math.abs(b.lat) < Math.abs(loc.lat) - 0.5) loc = b; }
  // Läget får aldrig hoppa till en annan del av banan (två körfält som går nära varandra med ett dike emellan): hela banan söks bara
  // för att hitta tillbaka i närheten av där bilen var (eller av motsvarande punkt på lisälenkkin). Annars kunde R / nedräkningen utanför
  // vägen flytta bilen till fel del av banan och varvet räknas fel.
  const near = (a, b) => { let q = Math.abs(a - b) % n; return Math.min(q, n - q) <= TRACKWALL.jump; }, nearJ = jl && jl.dist < j.w / 2 + 14 && j.iOf;
  let gAll = null;
  if (Math.abs(loc.lat) > (trk.hwAt ? trk.hwAt(loc.i) : trk.hw) + trk.verge + 4 && trk.locateFull) { const g = gAll = trk.locateFull(c.x, c.z); if (Math.abs(g.lat) < Math.abs(loc.lat) - 1 && (near(g.i, c.i) || nearJ && near(g.i, Math.round(j.iOf(jl.k))))) loc = g; }
  // Osynlig vägg i diket mellan två delar av banan som går nära varandra: mitt emellan dem (lika långt till båda) tar det stopp –
  // mjukt, utan smäll eller skada. Gäller inte vid lisälenkkin (den har egna regler, se nedan).
  if (!nearJ && trk.locateFull && Math.abs(loc.lat) > (trk.hwAt ? trk.hwAt(loc.i) : trk.hw)) {
    const g = gAll || trk.locateFull(c.x, c.z);
    if (!near(g.i, loc.i) && Math.abs(g.lat) < Math.abs(loc.lat)) {
      const pO = trk.point(loc.i + loc.f), pG = trk.point(g.i + g.f), dx = pO[0] - pG[0], dz = pO[1] - pG[1], L = Math.hypot(dx, dz) || 1, nx = dx / L, nz = dz / L;
      const sd = (c.x - (pO[0] + pG[0]) / 2) * nx + (c.z - (pO[1] + pG[1]) / 2) * nz; // < 0: bilen har passerat mittlinjen mot den andra delen
      if (sd < 0) { c.x -= nx * sd; c.z -= nz * sd; const ch = Math.cos(c.h), sh = Math.sin(c.h); let wx = c.vx * ch - c.vy * sh, wz = c.vx * sh + c.vy * ch; const vn = wx * nx + wz * nz;
        if (vn < 0) { wx -= vn * nx; wz -= vn * nz; const k = 1 - TRACKWALL.scrub; wx *= k; wz *= k; c.vx = wx * ch + wz * sh; c.vy = -wx * sh + wz * ch; c.r *= 0.85; }
        loc = trk.locate(c.x, c.z, loc.i); }
    }
  }
  const nf = loc.i + loc.f;
  let d = nf - c.pf; if (d < -n / 2) d += n; else if (d > n / 2) d -= n;
  const prevIdx = c.i; c.prog += d; c.pf = nf; c.i = loc.i; c.lat = loc.lat;
  c.onSurf = trk.onSurface(loc.i, loc.lat);
  const prevJk = c.jk;
  // läget på lisälenkkins egen mittlinje (k = punkt längs jokern, d = sidoavstånd från dess mitt)
  if (jl && jl.dist < j.w / 2 + 14) { c.jk = jl.k; c.jkD = jl.d; } else { c.jk = null; c.jkD = null; }
  const onJ = c.jk != null && c.jk > 0.3 && c.jk < j.JM - 1.3 && Math.abs(c.jkD) < j.w / 2 + 1.5;
  c.inJoker = useJoker && onJ;
  c.jSurf = j.surface && onJ && Math.abs(loc.lat) > trk.hwAt(loc.i) + 0.3 ? j.surface : null; // på lisälenkkin med eget underlag
  // AI:n som har kört in i lisälenkkin följer den ända till slutet (även efter mitten)
  if (onJ && c.jk > 3 && c.jk < j.JM - 3 && Math.abs(c.jkD) < j.w / 2 + 0.5 && Math.abs(c.jkD) + 1.5 < Math.abs(loc.lat) && (prevJk == null || c.jk >= prevJk - 0.5)) c.jkFollow = true;
  if (c.jkFollow && (c.jk == null || c.jk > j.JM - 2.5 || Math.abs(c.jkD) > j.w / 2 + 8)) c.jkFollow = false;
  const cz = CUTZONE[trk.id.replace(/-is$/, '')]; if (c.isPlayer && j && j.path && cz && cutCheck(c, j, prevJk, cz)) c.cheat = 'cut';
  const jCross = k => prevJk != null && c.jk != null && prevJk < k && c.jk >= k && c.jk - prevJk < 6;
  if (useJoker && !c.jokerDone && jCross(j.Jmid) && Math.abs(c.jkD) < j.w / 2 + 1.4) {
    c.jokerDone = true; c.jokerT = t;
  }
  if (useJoker && c.isPlayer && !c.coneDown && j.gates) {
    const [gIn, gOut] = j.gates, crossed = g => jCross(g.k), inside = g => c.jkD != null && Math.abs(c.jkD) < j.half - 0.15;
    // kört på en av portens koner?
    for (const g of j.gates) for (const [cx, cz] of g.cones) if (Math.hypot(c.x - cx, c.z - cz) < 0.85 && Math.hypot(c.vx, c.vy) > 1.5) { c.coneDown = true; c.coneEvent = 'down'; }
    // ingångsporten: kommer man in i lisälenkkin utan att ha passerat mellan konerna (genvägen över ön eller utanför) = Li
    if (!c.coneDown && !c.jokerDone && crossed(gIn)) c.gateIn = inside(gIn);
    if (!c.coneDown && c.jokerDone && !c.gateChecked) {
      if (!c.gateIn) { c.coneDown = true; c.coneEvent = 'outside'; }
      // utgångsporten: ut ur lisälenkkin mellan konerna
      else if (crossed(gOut)) { c.gateChecked = true; if (!inside(gOut)) { c.coneDown = true; c.coneEvent = 'outside'; } }
    }
  }
  // Lisälenkkin (egen väg) får bara köras in i vid infarten och ut ur vid utfarten. Kör man in från sidan, baklänges från utfarten
  // eller ut ur den före utfarten (över diket/ön till huvudvägen) blir det Li – som att köra utanför konerna.
  if (useJoker && c.isPlayer && j.path && j.gates) {
    const [gIn, gOut] = j.gates, onJr = c.jk != null && Math.abs(c.jkD) < j.w / 2 + 0.3, inCorr = onJr && c.jk > gIn.k + 1 && c.jk < gOut.k - 1; let ev = '';
    if (inCorr) { if (!c.jIn && c.jSt !== 'pre') ev = 'jIn'; c.jIn = true; c.jSt = 'J'; }
    else if (c.jk != null && Math.abs(c.jkD) < j.w / 2 + 3 && c.jk <= gIn.k + 1) c.jSt = 'pre'; // vid in- och utfarten går lisälenkkin och huvudvägen ihop
    else if (c.jk != null && Math.abs(c.jkD) < j.w / 2 + 3 && c.jk >= gOut.k - 1) c.jSt = 'post';
    else if (trk.locateFull) { const gm = gAll || trk.locateFull(c.x, c.z); if (Math.abs(gm.lat) < trk.hwAt(gm.i) + 0.3) { if (c.jSt === 'J') ev = 'jOut'; c.jSt = null; c.jIn = false; } }
    if (ev && !c.coneDown) { c.coneDown = true; c.coneEvent = ev; c.liWhy = 'cut'; }
  }
  const [l, r] = trk.limits(loc.i), lo = l - trk.verge + 0.9, hi = r + trk.verge - 0.9, OUT = TRACKWALL.out; // OUT m utanför kanten tar terrängen stopp (mjukt, ingen krock)
  let hit = 0;
  // Mjuk kant: bilen tar sig över vallen och ut i terrängen (bromsas av gräs/grus) – efter 3 s utanför återställs den till vägens mitt
  let out = loc.lat > hi ? loc.lat - hi : loc.lat < lo ? lo - loc.lat : 0, sgn0 = loc.lat > hi ? 1 : -1;
  let nX = trk.NX[loc.i], nZ = trk.NZ[loc.i];
  // på (eller nära) lisälenkkin räknas avståndet från den i stället, om det är mindre
  if (out > 0 && c.jk != null && c.jk > 0 && c.jk < j.JM - 1) {
    const oJ = Math.abs(c.jkD) - (j.w / 2 + trk.verge - 0.9);
    if (oJ < out) { out = Math.max(0, oJ); sgn0 = c.jkD > 0 ? 1 : -1; const kk = Math.round(c.jk); nX = j.JNX[kk]; nZ = j.JNZ[kk]; }
  }
  if (out > 0) {
    const ch = Math.cos(c.h), sh = Math.sin(c.h), nx = nX * sgn0, nz = nZ * sgn0, vn = (c.vx * ch - c.vy * sh) * nx + (c.vx * sh + c.vy * ch) * nz;
    if (!c.offRoad && vn > 4) { hit = vn; c.offHit = true; } else c.offHit = false; // fart in i vallen (används för kaato i över 150 km/h)
    c.offRoad = true; const drag = 1 - Math.min(TRACKWALL.drag, out * 0.0004); c.vx *= drag; c.vy *= drag; // terrängen bromsar (mer ju längre ut)
  } else { c.offRoad = false; c.offHit = false; }
  if (out > OUT) {
    const sgn = sgn0, over = out - OUT, nx = nX * sgn, nz = nZ * sgn;
    c.x -= nx * over; c.z -= nz * over;
    const ch = Math.cos(c.h), sh = Math.sin(c.h); let wx = c.vx * ch - c.vy * sh, wz = c.vx * sh + c.vy * ch; const vn = wx * nx + wz * nz;
    if (vn > 0) { wx -= vn * nx; wz -= vn * nz; const k = 1 - TRACKWALL.scrub; wx *= k; wz *= k; c.vx = wx * ch + wz * sh; c.vy = -wx * sh + wz * ch; c.r *= 0.85; c.offHit = false; } // ingen smäll, ingen skada
  }
  return hit;
}

// Bucklor: sparar var på bilen en smäll träffade (bilens egna koordinater: x framåt, z åt sidan) så att 3D-karossen trycks in just där
export function addDent(c, wx, wz, mag) {
  if (!(mag > 1.2)) return; const ch = Math.cos(c.h), sh = Math.sin(c.h), lx = wx * ch + wz * sh, lz = -wx * sh + wz * ch, n = Math.hypot(lx, lz) || 1;
  const ux = lx / n, uz = lz / n, D = c.dents || (c.dents = []), depth = Math.min(0.2, mag * 0.018);
  const near = D.find(d => d.ux * ux + d.uz * uz > 0.93);
  if (near) near.m = Math.min(0.26, near.m + depth * 0.6); else { D.push({ ux, uz, m: depth }); if (D.length > 10) D.shift(); }
  c.dentV = (c.dentV || 0) + 1;
  if (c.sb) c.sb.impact(ux, uz, mag); // mjukkroppsfysik (krockläge)
}
// krockkroppen: cirklar längs bilens mittlinje – två för en bil, fler för långa fordon (bussen) så att hela längden tar emot smällar
const COL_CAR = [1.15, -1.15];
function colO(c) { const s = c.spec, L = s.len || 4.4; if (L < 6) return COL_CAR; if (s._colO) return s._colO;
  const r = colR(c), h = L / 2 - r, n = Math.ceil(2 * h / 1.4) + 1; return (s._colO = Array.from({ length: n }, (_, i) => h - 2 * h * i / (n - 1))); }
const colR = c => (c.spec.len || 4.4) < 6 ? 0.95 : (c.spec.wid || 1.75) / 2 + 0.05;
export function collide(A, B) {
  let hit = 0;
  collide.front = ''; collide.type = '';
  const OA = colO(A), OB = colO(B), R = colR(A) + colR(B);
  for (const oa of OA) for (const ob of OB) {
    const ax = A.x + Math.cos(A.h) * oa, az = A.z + Math.sin(A.h) * oa, bx = B.x + Math.cos(B.h) * ob, bz = B.z + Math.sin(B.h) * ob;
    let dx = bx - ax, dz = bz - az; const d = Math.hypot(dx, dz);
    if (d >= R || d < 1e-4) continue;
    dx /= d; dz /= d; const pen = (R - d) / 2; A.x -= dx * pen; A.z -= dz * pen; B.x += dx * pen; B.z += dz * pen;
    const wv = c => { const ch = Math.cos(c.h), sh = Math.sin(c.h); return [c.vx * ch - c.vy * sh, c.vx * sh + c.vy * ch]; };
    const va = wv(A), vb = wv(B), rel = (va[0] - vb[0]) * dx + (va[1] - vb[1]) * dz;
    if (rel <= 0) continue;
    const ma = A.spec.mass, mb = B.spec.mass, J = 1.3 * rel / (1 / ma + 1 / mb);
    const ap = (c, w, sgn, o, mm) => { w[0] += sgn * J / mm * dx; w[1] += sgn * J / mm * dz; const ch = Math.cos(c.h), sh = Math.sin(c.h);
      c.vx = w[0] * ch + w[1] * sh; c.vy = -w[0] * sh + w[1] * ch;
      const side = -sh * dx + ch * dz; c.r += sgn * o * side * J / (mm * c.spec.wb * c.spec.wb * 0.36) * 0.55; };
    ap(A, va, -1, oa, ma); ap(B, vb, 1, ob, mb);
    if (rel > 1.5) { const ca = Math.cos(A.h), sa = Math.sin(A.h), cb = Math.cos(B.h), sb = Math.sin(B.h); addDent(A, dx + ca * oa * 0.45, dz + sa * oa * 0.45, rel); addDent(B, -dx + cb * ob * 0.45, -dz + sb * ob * 0.45, rel); }
    if (rel > hit) {
      hit = rel; collide.oa = oa; collide.ob = ob; collide.nx = dx; collide.nz = dz;
      if (oa > 0 && ob < 0) { collide.front = 'A'; collide.type = 'rear'; }
      else if (ob > 0 && oa < 0) { collide.front = 'B'; collide.type = 'rear'; }
      else { collide.front = Math.hypot(A.vx, A.vy) >= Math.hypot(B.vx, B.vy) ? 'A' : 'B'; collide.type = 'side'; }
    }
  }
  return hit;
}

// AI-parametrar efter svårighet 1–100 %: 1 % kör ca 4–5 km/h-krypfart med vingliga linjer, 100 % pressar däcken till gränsen.
// e (0→1 mellan 85 % och 100 %): toppnivån bromsar senare/mjukare, tar mer fart genom kurvorna och ger mer gas.
export function aiSetup(c, trk) {
  const d = c.diff, mu = trk.surf.mu * c.spec.mu * Math.min(c.spec.muF || 1, c.spec.muR || 1), k = d != null ? 0.55 + 0.44 * Math.pow(d, 1.2) : c.skill, top = d != null ? 2.2 + 47.8 * Math.pow(d, 1.3) : 50;
  const e = d != null ? clamp((d - 0.85) / 0.15, 0, 1) : 0; c.ai.e = e;
  c.ai.thrMax = d != null ? 0.3 + 0.7 * Math.pow(d, 1.5) : 1; c.ai.noise = d != null ? 0.9 * (1 - d) ** 2 : 0; c.ai.agg = d != null ? d : 0.8; c.ai.wob = 0;
  const dl = (DRV[c.spec.drv] || DRV.rwd).ai || 1; // AI:n vet hur mycket fortare bilens drivlina klarar kurvorna
  c.ai.prof = trk.profile(mu * G * 0.90 * k * k * dl, mu * G * (0.85 + 0.15 * e) * k, d != null && d < 0.99 ? top : 90);
  // Individuell körstil per AI-förare (samma förare kör alltid likadant): aggressiv, jämn, försiktig eller vild
  if (d != null && !c.isPlayer) { let h = 0; for (const ch of String(c.name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const st = c.ai.style = AI_STYLES[h % AI_STYLES.length]; c.ai.agg = clamp(c.ai.agg + st.agg, 0, 1.2); c.ai.noise += st.noise; c.ai.styleK = st.k; }
  // toppnivån kör en riktig racinglinje (ytter–inner–ytter) med fartprofil efter linjens egen krökning
  if (e > 0 && trk.raceLine) { c.ai.rl = trk.raceLine(1.3); const pL = trk.profileOn(c.ai.rl, mu * G * 0.95 * k * k * dl, mu * G * 1.0 * k, 90);
    for (let i = 0; i < pL.length; i++) c.ai.prof[i] += (pL[i] - c.ai.prof[i]) * e; }
  if (c.ai.styleK && c.ai.styleK !== 1) for (let i = 0; i < c.ai.prof.length; i++) c.ai.prof[i] *= c.ai.styleK; c.ai.vJ = Math.sqrt(mu * G * 0.85 * k * k * 21); c.ai.aB = mu * G * (0.6 + 0.2 * e) * k;
  if (trk.jokerProfile) c.ai.jprof = trk.jokerProfile(mu * G * 0.85 * k * k * dl, c.ai.aB, d != null && d < 0.99 ? top : 90, c.ai.prof[trk.joker.i2]);
}

export function aiDrive(c, race, dt) {
  const trk = race.trk, n = trk.n, ai = c.ai, j = trk.joker, v = Math.hypot(c.vx, c.vy);
  const lap = Math.floor(Math.max(0, c.prog) / n), idx = c.i;
  const wantJ = race.useJoker && !c.jokerDone && lap >= ai.jokerLap;
  const la = idx + 4 + Math.round(v * 0.32);
  const hwi = trk.hwAt ? trk.hwAt(idx) : trk.hw;
  const lineAt = q => {
    const qq = trk.w(q);
    if (race.useJoker && !wantJ && qq > j.i1 - 12 && qq < j.i2 + 6) return trk.line[qq] * 0.4 - j.side * 1.2;
    return ai.rl ? trk.line[qq] + (ai.rl.lat[qq] - trk.line[qq]) * ai.e : trk.line[qq];
  };
  // lisälenkki: följ jokerns egen mittlinje (den kan vara U-formad och gå långt från huvudspåret)
  const jM = j.JM - 1, jLook = (4 + v * 0.32) * trk.ds / j.jds;
  const followJ = race.useJoker && (c.jkFollow || (wantJ && idx >= j.i1 - 14 && idx <= j.i2 + 2 && !(c.jk != null && c.jk > jM - 1)));
  let jTarget = null;
  if (followJ) {
    const onIt = c.jk != null && Math.abs(c.jkD) < j.w / 2 + 6 && (c.jk > 0.5 || idx >= j.i1);
    const kt = onIt ? c.jk + jLook : idx > j.i1 + 3 ? -1 : la - j.i1; // missad infart: kör vidare på huvudspåret (tar den nästa varv)
    if (kt >= 0 && kt <= jM) jTarget = trk.jokerPoint(kt);
    else if (kt > jM) jTarget = trk.point(j.i2 + (kt - jM) * j.jds / trk.ds, trk.line[trk.w(j.i2 + 4)] * 0.5);
  }
  let target = 0, cap = 1e9;
  for (const o of race.cars) {
    if (o === c || o.exit) continue;
    let dp = o.prog - c.prog; dp -= Math.round(dp / n) * n;
    if (dp > 0 && dp < 7) {
      const dl = o.lat - c.lat;
      if (Math.abs(dl) < 2.4) { target = dl > 0 ? -2.8 : 2.8; const eP = ai.e || 0; if (dp < 3.2 - 0.8 * eP && Math.abs(dl) < 1.7 - 0.3 * eP) cap = Math.hypot(o.vx, o.vy) + 0.5 + (ai.agg || 0.8) * 1.2 + 2.5 * eP; }
    }
  }
  ai.off += (target - ai.off) * Math.min(1, 2.5 * dt);
  if (ai.noise) { ai.wob += ((Math.random() - 0.5) * 2 * ai.noise - ai.wob * 0.6) * dt * 3; }
  let off = lineAt(la) + ai.off;
  const lims = trk.limits(trk.w(la)); off = clamp(off, lims[0] + 1.6 - 0.4 * (ai.e || 0), lims[1] - 1.6 + 0.4 * (ai.e || 0));
  const [tx, tz] = jTarget || trk.point(la, off);
  const err = wrapA(Math.atan2(tz - c.z, tx - c.x) - c.h);
  if (Math.abs(err) > 1.9 && v < 7) ai.back = 1; else if (Math.abs(err) < 0.9) ai.back = 0;
  if (ai.back) { c.rev = true; c.thr = 0; c.brk = 0; c.steer = err > 0 ? -1 : 1; return; }
  c.rev = false;
  const stRaw = clamp(err * 2.4 + (ai.wob || 0), -1, 1);
  // I luften över ett krön: håll hjulen mjuka/raka inför landning så AI aldrig hamnar i spinn-loop
  const st = (c.airY || 0) > 0.03 ? clamp(err * 0.7, -0.35, 0.35) : stRaw;
  c.steer += clamp(st - c.steer, -7 * dt, 7 * dt);
  let vt = ai.prof[trk.w(idx + 2 + Math.round((ai.e || 0) * v * 0.24))]; // toppnivån: siktar på farten längre fram → bromsar senare och kortare
  if (ai.jprof) {
    if (followJ && c.jk != null && Math.abs(c.jkD) < j.w / 2 + 6 && c.jk > 0.5) vt = Math.min(vt, ai.jprof[Math.min(jM, Math.round(c.jk + 2 * trk.ds / j.jds))]);
    else if (wantJ && idx < j.i1 + 2 && idx > j.i1 - 60) vt = Math.min(vt, Math.sqrt(ai.jprof[0] ** 2 + 2 * ai.aB * Math.max(0, (j.i1 + 1 - idx) * trk.ds)));
  }
  vt = Math.min(vt, cap);
  if (c.yCap != null) vt = Math.min(vt, c.yCap); // gul flagg: max 45 km/h och ingen omkörning
  // starka bilar: AI:n doserar gasen i kurvor och när bilen glider (annars spinner/understyr den av banan)
  ai.pwr ??= c.tq(c.upRpm) * c.upRpm / 9549 / c.spec.mass;
  const e = ai.e || 0, eT = e, thrK = clamp(1 - Math.abs(c.steer) * (0.45 + Math.min(0.4, ai.pwr * 1.1)) * (1 - 0.45 * eT), 0.2 + 0.25 * eT, 1) * clamp(1 - (Math.abs(Math.atan2(c.vy, Math.max(3, c.vx))) - (c.spec.drv === 'awd' ? 0.35 : 0.28) - 0.06 * eT) * 3, 0.35 + 0.15 * eT, 1);
  const thr0 = c.thr, brk0 = c.brk;
  const eF = e * 0.5;
  if (v < vt - 0.4 + 0.9 * eF) { c.thr = thrK * (ai.thrMax || 1); c.brk = 0; } // toppnivån: full gas ända tills det behövs broms
  else if (v > vt + 0.5) { c.brk = clamp((v - vt) / (2 + 2.5 * e), 0.2, 1); c.thr = c.spec.drv === 'rwd' ? 0 : 0.3 * e * thrK; } // vänsterfotsbroms (fram-/fyrhjulsdrift): gasen kvar medan den bromsar
  else { c.thr = clamp(0.035 * (1 + 1.5 * eT) / ai.pwr, 0.08 + 0.12 * eT, 0.35 + 0.3 * eT) * thrK; c.brk = 0; } // håll farten: mindre gas ju starkare bil
  c.thr = thr0 + clamp(c.thr - thr0, -4 * dt, 5 * dt); c.brk = brk0 + clamp(c.brk - brk0, -6 * dt, 4 * dt); // mjuka pedalrörelser (som en förare)
  if (v < 1.2 && race.t > 2) { ai.stuck += dt; if (ai.stuck > 2.5) { race.resetCar(c); ai.stuck = 0; } } else ai.stuck = 0;
}

export const CAM_NAMES = ['IN-CAR KUPÉ', 'HUVKAMERA', 'BAKOM NÄRA', 'BAKOM HÖG', 'FÖRSTAPERSON · FÖRARPLATS'];
export const DEFAULT_CAM = 4;

// Introduktionens steg: t = rubrik, k = tangentbord, m = mobil, ok() = när steget är klart
const INTRO = [
  { t: 'Gasa', k: 'Håll inne <kbd>↑</kbd> eller <kbd>W</kbd> och kör upp i 50 km/h.', m: 'Håll inne <b>GAS</b> och kör upp i 50 km/h.', ok: (p, v) => v > 50 },
  { t: 'Bromsa', k: 'Tryck <kbd>↓</kbd> eller <kbd>S</kbd> och bromsa ner under 20 km/h.', m: 'Tryck <b>BROMS</b> och bromsa ner under 20 km/h.', ok: (p, v, I) => { if (v > 35) I.a = 1; return I.a && v < 20 && p.brk > 0.2; } },
  { t: 'Styr', k: 'Styr med <kbd>←</kbd> <kbd>→</kbd> eller <kbd>A</kbd> <kbd>D</kbd> och följ vägen genom kurvorna.', m: 'Styr med <b>◀ ▶</b> och följ vägen genom kurvorna.', ok: (p, v, I, r, dt) => { if (Math.abs(p.steer) > 0.25 && v > 20 && !p.offRoad) I.a += dt; return I.a > 2.5; } },
  { t: 'Handbroms', k: 'Dra i handbromsen med <kbd>Mellanslag</kbd> i en kurva – bakvagnen svänger ut.', m: 'Tryck <b>HAND</b> i en kurva – bakvagnen svänger ut.', ok: (p, v, I, r, dt) => { if (p.hb && v > 15) I.a += dt; return I.a > 0.3; } },
  { t: 'Kamera', k: 'Byt kamera med <kbd>C</kbd> (eller 🎥-knappen) och välj den du gillar.', m: 'Byt kamera med 🎥-knappen uppe på skärmen.', ok: (p, v, I, r) => r.cam !== I.cam0 },
  { t: 'Jokern (lisälenkki)', k: 'Varje heat ska du köra den längre slingan <b>en gång</b>. Ta den nu – håll dig mellan konerna där vägen delar sig.', m: 'Varje heat ska du köra den längre slingan <b>en gång</b>. Ta den nu – håll dig mellan konerna där vägen delar sig.', ok: p => p.jokerDone },
  { t: 'Utanför vägen', k: 'Hamnar du utanför vägen räknar en klocka ner från 3 och bilen sätts tillbaka. <kbd>R</kbd> återställer direkt. <kbd>E</kbd>/<kbd>Q</kbd> växlar manuellt.', m: 'Hamnar du utanför vägen räknar en klocka ner från 3 och bilen sätts tillbaka på vägen.', ok: (p, v, I) => I.t > 6 },
  { t: 'Kör i mål', k: 'Kör runt och passera mållinjen – då har du klarat introduktionen!', m: 'Kör runt och passera mållinjen – då har du klarat introduktionen!', ok: p => p.finished },
];
const NET_GRACE = 90; // sekunder en förare som tappat nätet får vara borta innan bilen räknas som bruten (K)
const AIDS_AI = { abs: 1, tc: 1, auto: 1 }; // hjälpmedel för datorförare (och bilen man tittar på)
export class Race {
  constructor(host, cfg) {
    this.host = host; this.cfg = cfg; this.trk = getTrack(cfg.trackId); const trk = this.trk;
    // tidskörning har ingen lisälenkki – utom introduktionen, som lär ut den (annars gick steget Jokern aldrig att klara)
    this.useJoker = cfg.mode === 'time' && !cfg.intro ? false : (cfg.useJoker !== undefined ? cfg.useJoker : false);
    this.sideContact = cfg.sideContact !== undefined ? cfg.sideContact : true;
    this.gridRows = cfg.gridRows || 2;
    const totalCars = cfg.opps.length + 1;

    host.innerHTML = `<div class="race"><canvas class="race-cv"></canvas>
      <div class="hud gopro-clean" id="hHudRoot">
        <!-- ÖVRE RADEN: Leaderboard + Bränsle/Skada/Lisälenkki + 5 Startljus + Underlag/Minimap/Tider -->
        <div class="hud-row-top">
          <div class="hud-col-l">
            <div class="hud-card hud-lb" id="hLbCard">
              <div class="hud-lb-head">
                <div class="hud-lb-pos"><b id="hPos">1</b><span>/ ${totalCars}</span></div>
                <span class="hud-lb-lap">Varv <span id="hLap">1</span>/${cfg.laps}</span>
              </div>
              <div class="hud-lb-list" id="hOrder"></div>
              <div class="hud-lb-foot"><span id="hGapLbl">▲ Ledare</span><b id="hGapVal">0,0 s</b></div>
            </div>

            <div class="hud-card hud-statcard">
              <div class="hud-stat-hd"><span>BRÄNSLE & SKICK</span><b id="hFuelKg">18,5 kg</b></div>
              <div class="hud-bar-bg"><div class="hud-bar-fg" id="hHealthBar" style="width:100%"></div></div>
              <div style="display:flex;justify-content:space-between;color:#cbd5e1;font-size:.6rem">
                <span id="hDmgTxt">Skada 0 % · Kylare OK</span>
                <span id="hDbTxt">≤110 dB OK</span>
              </div>
              <div class="hud-stat-grid">
                <div><i class="hud-stat-dot" id="hDotF"></i>Däck fram <b id="hWearF">0 %</b></div>
                <div><i class="hud-stat-dot" id="hDotR"></i>bak <b id="hWearR">0 %</b></div>
              </div>
              <div style="display:flex;justify-content:space-between;color:#9ca3af;margin-top:4px;font-size:.6rem">
                <span>grepp <b id="hGripPct" style="color:#e5e7eb">100 / 100 %</b></span>
                <span id="hJokerMini" style="color:#facc15;font-weight:700">${this.useJoker ? 'Lisälenkki: KVAR' : 'Ingen lisälenkki'}</span>
              </div>
            </div>
          </div>

          <!-- MITTEN TOPP: 5 Startljus + Snabbknappar -->
          <div class="hud-col-c">
            <div class="hud-card hud-top-btns">
              <button class="hud-mini-btn on" id="hCamBtn" title="Byt kamera (C)"><i>🎥</i><span>FÖRSTAPERSON</span><kbd>[C]</kbd></button>
              <button class="hud-mini-btn" id="hTeleBtn" title="Visa/dölj telemetri (T)"><i>📊</i><span>TELEMETRI</span><kbd>[T]</kbd></button>
              <button class="hud-mini-btn" id="hWipeBtn" title="Vindrutetorkare: av / intervall / normal / snabb (V)"><i>🌧</i><span>TORKARE AV</span><kbd>[V]</kbd></button>
              <button class="hud-mini-btn" id="hPause" title="Paus"><i>☰</i><span>PAUS</span><kbd>[P]</kbd></button>
            </div>
            <div class="hud-stack"><div class="hud-ev" id="hEv" hidden></div><div class="hud-lights" id="hLights">${'<i></i>'.repeat(5)}</div><div class="hud-yellow" id="hYellow" hidden></div><div class="hud-off" id="hOff" hidden></div><div class="intro-box" id="hIntro" hidden></div><div class="hud-msg" id="hMsg"></div></div>
          </div>

          <!-- HÖGER TOPP: Underlag + Minimap & Tider -->
          <div class="hud-col-r">
            <div class="hud-card hud-surfcard">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                <b id="hSurf" style="color:#f3f4f6">Grus (sora)</b>
                <span id="hWidth" style="color:#38bdf8;font-weight:700">12 m</span>
              </div>
              <div class="hud-bar-bg"><div class="hud-bar-fg" id="hMuBar" style="width:78%;background:#f59e0b"></div></div>
              <div style="display:flex;justify-content:space-between;font-size:.6rem;color:#9ca3af">
                <span>DÄCK</span>
                <b style="color:#fb7185">${trk.winter ? 'Piikkipyörät' : cfg.player.spec.rallyTire ? 'Rally / Slicks' : 'Gatgodkända'}</b>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:.6rem;color:#9ca3af;margin-top:2px">
                <span>BANTEMP</span>
                <b style="color:#e5e7eb">${trk.winter ? '-4 °C' : '22 °C'}</b>
              </div>
            </div>

            <div class="hud-mapcol">
              <div class="hud-card" style="padding:6px"><canvas id="hMap" width="175" height="108"></canvas></div>
              <div class="hud-card hud-spd">
                <div class="hud-dash-top">
                  <div class="hud-gear" id="hGear">1</div>
                  <div style="flex:1">
                    <div class="hud-leds" id="hLeds">${'<i></i>'.repeat(15)}</div>
                    <div style="display:flex;justify-content:space-between;font-size:.6rem;color:#cbd5e1">
                      <span><b id="hRpmT">900</b> rpm</span>
                      <span id="hTempTxt">82 °C</span>
                    </div>
                  </div>
                  <div class="hud-speed"><b id="hSpd">0</b><span>km/h</span></div>
                </div>
                <div class="hud-badges">
                  <span class="hud-badge ${(cfg.player.aids || AIDS_AI).abs ? 'on' : ''}">ABS</span>
                  <span class="hud-badge ${(cfg.player.aids || AIDS_AI).tc ? 'on' : ''}">TC</span>
                  <span class="hud-badge ${(cfg.player.aids || AIDS_AI).auto ? 'on' : ''}">AUTO</span>
                  <span class="hud-badge ${this.useJoker ? 'warn' : 'on'}" id="hJoker">${this.useJoker ? 'LISÄLENKKI' : 'EI LISÄL.'}</span>
                </div>
              </div>
              <div class="hud-card hud-timecard">
                <div class="hud-time-row"><span>TID</span><b class="big" id="hTime">0:00,000</b></div>
                <div class="hud-time-row"><span>DELTA</span><span id="hDelta">–</span></div>
                <div class="hud-time-row"><span>REKORD</span><span id="hRec" style="color:#38bdf8">${cfg.record ? fmtTime3(cfg.record) : '–'}</span></div>
                <div class="hud-time-row"><span>SENASTE</span><span id="hLastLap">--:--,---</span></div>
                <div class="hud-time-row" style="border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:3px;margin-bottom:3px"><span>BÄST</span><span id="hBest" style="color:#c084fc">--:--,---</span></div>
                <div class="hud-sectors"><span id="hS1">S1 –</span><span id="hS2">S2 –</span><span id="hS3">S3 –</span></div>
                <div style="display:flex;justify-content:space-between;font-size:.55rem;color:#9ca3af;margin-top:4px"><span>BANA</span><span>${trk.name.split(' ')[0]} · 1013 hPa</span></div>
              </div>
            </div>
          </div>
        </div>

        <!-- MITTEN: Meddelandebanner + 360° Närhetsradar -->
        <div class="hud-center-wrap">
          <div class="form-card" id="hForm" hidden></div>
          <div class="photo-ui" id="hPhoto" hidden><div class="ph-row"><button type="button" data-ph="back" title="Bakåt 0,5 s">⏪</button><button type="button" data-ph="fwd" title="Framåt 0,5 s">⏩</button><button type="button" data-ph="zin" title="Närmare">＋</button><button type="button" data-ph="zout" title="Längre bort">－</button>
          <label>Brännvidd<input type="range" id="hPhFov" min="0.25" max="1.4" step="0.01" value="0.8"></label><label>Höjd<input type="range" id="hPhH" min="0.1" max="2.5" step="0.05" value="0.65"></label></div>
          <div class="ph-row"><button type="button" class="ph-snap" data-ph="snap">📸 Spara bild</button><button type="button" data-ph="hide">🙈 Dölj knappar</button><button type="button" data-ph="close">✕ Stäng fotoläget</button></div>
          <small>Dra för att vrida kameran · scrolla eller nyp för att zooma</small><div class="ph-row"><button type="button" data-ph="prev">◀ Förra bilen</button><button type="button" data-ph="next">Nästa bil ▶</button></div></div>
        <button type="button" class="photo-btn" id="hPhotoBtn" hidden>📷 FOTOLÄGE [F]</button><div class="hud-watch" id="hWatch" hidden><button type="button" id="hWPrev">◀</button><span>👁 TITTAR PÅ<b id="hWName"></b></span><button type="button" id="hWNext">▶</button><button type="button" class="hw-fly" id="hWFly" hidden>🚁 Flyg fritt [G]</button><button type="button" class="hw-exit" id="hWExit" hidden>✕ Lämna [Esc]</button></div>
        <div class="fly-pad" id="hFlyPad" hidden><div class="fp-move"><button data-fly="f">▲</button><button data-fly="l">◀</button><button data-fly="b">▼</button><button data-fly="r">▶</button></div><div class="fp-alt"><button data-fly="u">UPP</button><button data-fly="d">NER</button></div></div>
          <canvas id="hRadar" width="120" height="120"></canvas>
        </div>

        <!-- NEDRE RADEN: Motorn Just Nu (MEP) + In-Car Digital Rattdisplay + Växel/RPM/G-kraft -->
        <div>
          <div class="hud-row-bot">
            <!-- VÄNSTER BOTTEN: Motorn Just Nu (MEP-kedjan i realtid!) -->
            <div class="hud-card hud-mepcard">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                <b style="font-size:.62rem;letter-spacing:.06em;color:#e5e7eb">▼ MOTORN JUST NU</b>
                <span id="hFuelBadge" style="font-size:.58rem;background:rgba(255,255,255,.1);padding:1px 6px;border-radius:4px;color:#facc15">${cfg.player.spec.fuel.short} · λ ${fmt(cfg.player.spec.lambda, 2)}</span>
              </div>
              <div class="hud-mep-row"><span>BMEP</span><div><i id="mBarBmep" style="width:50%;background:#34d399"></i></div><b id="mValBmep">0,0 bar</b></div>
              <div class="hud-mep-row"><span>ExMEP</span><div><i id="mBarExmep" style="width:40%;background:#fbbf24"></i></div><b id="mValExmep">0,0 bar</b></div>
              <div class="hud-mep-row"><span>HTMEP</span><div><i id="mBarHtmep" style="width:30%;background:#38bdf8"></i></div><b id="mValHtmep">0,0 bar</b></div>
              <div class="hud-mep-row"><span>FMEP</span><div><i id="mBarFmep" style="width:15%;background:#a78bfa"></i></div><b id="mValFmep">0,0 bar</b></div>
              <div class="hud-mep-row"><span>PMEP</span><div><i id="mBarPmep" style="width:10%;background:#fb7185"></i></div><b id="mValPmep">0,0 bar</b></div>
              <div style="display:flex;justify-content:space-between;margin-top:5px;padding-top:4px;border-top:1px solid rgba(255,255,255,.1);font-size:.6rem">
                <span>ηb <b id="mValEtab" style="color:#fff">0,0 %</b></span>
                <span>knackmarginal <b id="mValKnock" style="color:#34d399">3,5</b></span>
              </div>
              <div style="font-size:.56rem;color:#9ca3af;margin-top:2px" id="mValBsfc">Förbrukning: 0 g/s · bsfc 0 g/kWh</div>
            </div>

            <!-- MITTEN BOTTEN: Digital Dash-display (visas i Huvkamera så GoPro In-Car-kupén är helt fri!) -->
            <div class="hud-wheel-cluster" id="hWheelCluster" style="display:none">
              <div class="wc-btns">
                <i style="color:#38bdf8;background:#0284c7"></i><i style="color:#facc15;background:#eab308"></i>
                <i style="color:#22c55e;background:#16a34a"></i><i style="color:#ef4444;background:#dc2626"></i>
              </div>
              <div class="wc-screen">
                <div class="wc-Screen-l">
                  <span>POS <b id="wcPos">P1</b></span>
                  <span>VARV <b id="wcLap">1/${cfg.laps}</b></span>
                  <span id="wcJoker" style="color:#34d399">${this.useJoker ? 'L: KVAR' : 'L: EJ'}</span>
                </div>
                <div class="wc-Screen-c">
                  <b id="wcGear">1</b>
                  <span id="wcSpd">0</span>
                  <small style="display:block;font-size:.52rem;color:#facc15" id="wcRpm">900 RPM</small>
                </div>
                <div class="wc-Screen-r">
                  <span>TEMP <b id="wcTemp">82°C</b></span>
                  <span>λ <b style="color:#c084fc">${fmt(cfg.player.spec.lambda, 2)}</b></span>
                  <span>SKADA <b id="wcDmg">0%</b></span>
                </div>
              </div>
              <div class="wc-btns">
                <i style="color:#a855f7;background:#9333ea"></i><i style="color:#f97316;background:#ea580c"></i>
                <i style="color:#38bdf8;background:#0284c7"></i><i style="color:#22c55e;background:#16a34a"></i>
              </div>
            </div>

            <!-- HÖGER BOTTEN: G-kraft/Däcktemp (växel, varv och fart sitter under kartan) -->
            <div class="hud-right-bot">
              <div class="hud-card hud-gcard">
                <div style="display:flex;flex-direction:column;align-items:center">
                  <canvas id="hGforce" width="58" height="58"></canvas>
                  <span id="hGtxt" style="font-size:.58rem;color:#cbd5e1;margin-top:2px">0,0 G</span>
                </div>
                <div class="hud-tires">
                  <div class="hud-tire-box"><span>VF</span><b id="hTfl">55°C</b></div>
                  <div class="hud-tire-box"><span>HF</span><b id="hTfr">55°C</b></div>
                  <div class="hud-tire-box"><span>VB</span><b id="hTrl">52°C</b></div>
                  <div class="hud-tire-box"><span>HB</span><b id="hTrr">52°C</b></div>
                  <div style="grid-column:1/-1;display:flex;justify-content:space-between;font-size:.56rem;color:#9ca3af;padding-top:2px">
                    <span>BROMS</span><b id="hTbrk" style="color:#e5e7eb">60 °C</b>
                  </div>
                  <div id="hXp" style="grid-column:1/-1;display:flex;justify-content:space-between;gap:6px;font-size:.56rem;color:#9ca3af" hidden>
                    <span>KOPPLING <b id="hClT" style="color:#e5e7eb">45 °C</b></span><span id="hBstW">TURBO <b id="hBst" style="color:#e5e7eb">0,0 bar</b></span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="hud-keys-bar" id="hKeys">W/↑ gas · S/↓ broms/back · A/D styr · Mellanslag handbroms · E/Q växla · C kamera (Förstaperson / Kupé / Huv / Bakom) · Högerklick + dra: se runt bilen · R återställ · P paus</div>
        </div>

        <div class="touch" id="hTouch"><div class="t-l"><button data-k="left">◀</button><button data-k="right">▶</button></div>
          <div class="t-r"><button data-k="hb" class="t-s">HAND</button><button data-k="brk" class="t-b">BROMS</button><button data-k="gas" class="t-g">GAS</button></div></div>
        <div class="pause" id="hPauseBox" hidden><div><h2>Paus</h2><button class="btn" id="hResume">Fortsätt</button><button class="btn ghost" id="hRestart" ${cfg.onRestart && !cfg.replay ? '' : 'hidden'}>↻ Börja om</button><button class="btn ghost" id="hQuit">Bryt heatet (K – stanna vid STOP)</button></div></div>
      </div></div>`;

    this.$ = id => host.querySelector('#' + id);
    this.cv = host.querySelector('.race-cv');
    ensureTerrain(trk);
    this.exit = !cfg.replay && !cfg.intro && cfg.mode !== 'time' ? trk.exit : null; this.exitN = 0; // utkörning efter mål (exit.js)
    trk.wetK = { regn: [0.78, 0.9], sno: [0.75, 0.82], dimma: [0.97, 0.98] }[cfg.weather] || null;
    const QL = qualityLevel(cfg.settings?.quality), q = QL.level >= 1 ? 1 : 0; this.q = q; this.QL = QL;
    this.view = new View3(this.cv, trk, { level: QL.level, auto: QL.auto, blur: cfg.settings?.blur ?? (QL.level >= 1 ? 1 : 0), film: cfg.settings?.film, res: cfg.settings?.res || 'auto', weather: cfg.weather || 'sol', tod: cfg.tod || 'dag' }); this.R = this.view.ok ? this.view : null;
    if (this.R) this.view.setCockpit([cockpitMesh(), steerWheelMesh(), pendantMesh(), cockpitMesh({ driverView: true })], cfg.player.paint);
    this.env = trk.winter
      ? { zenith: [0.46, 0.62, 0.82], fog: [0.82, 0.88, 0.94], fd: 0.000014, light: [0.42, 0.78, 0.32] }
      : { zenith: [0.18, 0.44, 0.78], fog: [0.64, 0.78, 0.92], fd: 0.000009, light: [0.48, 0.82, 0.36] };

    // Bilar
    const defs = []; const N = cfg.opps.length + 1, pslot = clamp(cfg.grid ?? N - 1, 0, N - 1); let oi = 0;
    for (let sl = 0; sl < N; sl++) defs.push(sl === pslot ? { ...cfg.player, isP: true } : cfg.opps[oi++]);
    // samma bilmodell två gånger i loppet: den andra lackas om i sin egen färg, så att bilarna går att skilja åt
    if (!cfg.replay) { const seen = new Set(defs.filter(d => d.isP || d.nid || d.liv).map(d => d.spec?.id)); for (const d of defs) { if (d.isP || d.nid || d.liv || !d.spec) continue; if (seen.has(d.spec.id)) d.liv = 'paint'; seen.add(d.spec.id); } }
    this.cars = defs.map((d, sl) => makeCar(d, trk, sl, !!d.isP, this.gridRows, N));
    this.player = this.cars.find(c => c.isPlayer);
    // Online: bilar som simuleras hos någon annan (remote) får sitt läge via nätet i stället för AI/fysik
    this.net = cfg.net || null;
    this.cars.forEach((c, sl) => { const d = defs[sl]; c.num = d.num; if (!c.isPlayer && d.diff != null) { c.diff = d.diff; c.pow = d.powScale || 1; } if (d.nid) c.nid = d.nid; if (d.remote) { c.remote = true; c.ai = null; c.snap = null; c.seenT = Date.now(); } });
    if (this.net) this.player.nid = this.net.id;
    // Åskådarläge: alla bilar körs av AI, kameran följer valfri bil (E/Q eller växelknapparna byter bil)
    this.spectate = !!cfg.spectate;
    if (this.spectate) { SPEC_MUSIC.vol = (cfg.settings?.music ?? 40) / 100; SPEC_MUSIC.play(); } // egen musik när man tittar på andra heat
    if (this.spectate) { const p = this.player; p.isPlayer = false; if (!p.remote) p.ai = { jokerLap: 0, off: 0, stuck: 0, prof: null }; p.diff = cfg.player.diff ?? 0.8; p.pow = cfg.player.powScale || 1; p.aids = { abs: 1, tc: 1, auto: 1 }; for (const c of this.cars) c.auto = true; }
    if (LOCAL && location.search.includes('auto')) { const c = this.player; c.auto = true; c.skill = 0.97; c.ai = { jokerLap: 0, off: 0, stuck: 0, prof: null }; c.aids = { abs: 1, tc: 1, auto: 1 }; }
    this.player.dmg = cfg.dmg0 || 0; this.player.tireWearF = cfg.wear0?.[0] || 0; this.player.tireWearR = cfg.wear0?.[1] || 0; this.player.radLeak = !!cfg.radLeak0; if (cfg.parts0) { const P = this.player; P.steerDmg = cfg.parts0.steer || 0; P.gearDmg = cfg.parts0.gear || 0; P.hg = cfg.parts0.head ? 1 : 0; P.pullSign = cfg.parts0.sign || 0; P.pull = (P.pullSign || 0) * 0.075 * P.steerDmg / 100; P.gearLoss = P.gearDmg >= 80 ? 2 : P.gearDmg >= 45 ? 1 : 0; }
    const needMirrors = !this.sideContact;
    for (const c of this.cars) {
      if (this.R) c.obj = this.view.addCar(c.spec.body, c.paint, { model: c.spec.id, liv: c.liv, full: c.isPlayer && !(cfg.settings?.softBody && !cfg.replay), bars: c.spec.dmg < 1, mirrors: needMirrors, bw: c.bw, num: c.isPlayer ? (cfg.player.num || '') : c.num || 1 + ((c.slot * 37 + 11) % 98) });
      if (c.isPlayer && c.obj && cfg.player?.fx?.neon) neonUnder(c.obj, cfg.player.fx.neon);
      c.y = trk.heightAt(c.x, c.z); c.wspin = 0;
      if (cfg.settings?.softBody && !cfg.replay) c.sb = new SoftBody(c.obj?.userData.halfL || 2.2, c.obj?.userData.halfW || 0.86); // Krockläge: nod-balk-kaross
      if (c.ai) {
        // svårighet 1–100 %: 1 % kör ca 4–5 km/h-krypfart med vingliga linjer (≈5 min/varv), 100 % pressar däcken till gränsen
        aiSetup(c, trk);
        c.ai.jokerLap = Math.floor(Math.random() * cfg.laps);
      }
    }
    // Depån: varje bil har en depåplats (teamets tält) på depåplanen – dit kör den efter målgång och därifrån till start
    if (this.exit?.field) { const n = this.exit.slots.length, P = cfg.pits || {}, me = cfg.net?.id && !cfg.spectate ? cfg.net.id : 'me', id = c => String(c.isPlayer && !cfg.spectate ? me : c.nid || c.name), L = v => Array.isArray(v) ? v.slice(0, 200).map(String) : null;
      const heat = this.cars.map(id), hum = L(P.hum) || (cfg.spectate ? [] : [me]), plan = depaPlan(L(P.ids) || [...heat].sort(), hum, n, String(P.key || trk.id)), plats = depaHeat(heat, plan, hum, n); // samma plats i varje heat (js/depa.js)
      this.cars.forEach((c, i) => { c.pit = plats[i]; });
      if (this.R) this.view.buildPits?.(); }
    // Extrem bilfysik: fjädring och grepp per hjul, turbo, koppling, bromsvärme (alla bilar som simuleras här)
    if (cfg.settings?.xphys !== false && !cfg.replay) for (const c of this.cars) if (!c.remote) xpInit(c);
    // Event (js/events.js): dekor vid banan och – i eventlopp – föremål att samla
    if (cfg.event && this.R && byEv(cfg.event.id)) { try { this.evt = new EventScene(this.view, trk, cfg.event.id, { items: !!cfg.event.items && !cfg.replay && !cfg.spectate, laps: cfg.laps }); if (cfg.tod === 'natt') this.evt.night(this.cars); this.evHud(); } catch (e) { console.warn('Event:', e); this.evt = null; } }
    // Bestående hjulspår: samma bana behåller spåren från tidigare lopp (sparas mellan sessioner)
    this.ruts = cfg.settings?.ruts === false ? null : rutsFor(trk); this.rutDep = !cfg.replay; if (this.ruts && this.R) this.view.setRuts(this.ruts);
    // Karosskador som bilen bar med sig från tidigare lopp (sparas tills spelaren riktar plåtarna i garaget)
    if (cfg.dents0?.length && !this.spectate) { const P = this.player; P.dents = cfg.dents0.slice(-10).map(d => ({ ux: d.ux, uz: d.uz, m: d.m })); P.dentV = 1;
      if (P.sb) { for (const d of P.dents) P.sb.impact(d.ux, d.uz, d.m / 0.018); for (let i = 0; i < 120 && P.sb.awake > 0; i++) P.sb.step(1 / 60); P.sbBase = P.sb.state(); } }
    // Fri förstapersonsvy som standard; tidigare kameraval återställs.
    // startljusen: släckta en stund när alla står i rutorna, sedan tänds alla fem samtidigt (gör dig redo) och lyser 1,5–2 s – när alla slocknar samtidigt är det start
    this.t = 0; this.state = 'grid'; this.gridT = 0; this.lightDur = 1.5 + Math.random() * 0.5; this.goAt = 2 + Math.random() + this.lightDur; this.acc = 0;
    if (!cfg.replay && !cfg.spectate && !cfg.liveFeed && !cfg.intro) VAKT.set(this, new Vakt(this)); // anticheat (js/anticheat.js)
    this.cam = DEFAULT_CAM;
    this.camH = this.player.h; this.keys = {}; this.touch = {};
    this.startPos = [this.player.x, this.player.z]; this.formInit(cfg); this.msgT = 0; this.hudT = 0; this.paused = false; this.done = false;
    this.parts = new Float32Array(260 * 54); this.pl = [];
    this.buildMap(); this.bind(); this.resize();
    this.setCam(cfg.settings?.camera ?? DEFAULT_CAM, false);
    const touchMode = cfg.settings?.touch || 'auto'; const canTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0, showTouch = touchMode === 'on' || (touchMode === 'auto' && canTouch && matchMedia('(pointer: coarse)').matches);
    this.$('hTouch').style.display = showTouch && !cfg.spectate && !cfg.replay ? '' : 'none'; if (showTouch || cfg.spectate) this.$('hKeys').style.display = 'none'; // åskådare och repris: ingen körstyrning
    const raceEl = host.querySelector('.race'); raceEl.classList.toggle('tch', showTouch && !cfg.spectate && !cfg.replay);
    if (touchMode === 'auto' && canTouch && !showTouch && !cfg.spectate && !cfg.replay) raceEl.addEventListener('touchstart', () => { this.$('hTouch').style.display = ''; raceEl.classList.add('tch'); }, { once: true, passive: true }); // dator med pekskärm: knapparna kommer först när man rör skärmen
    this.wet = cfg.weather === 'regn'; for (const c of this.cars) c.mud = c.isPlayer ? (cfg.mud0 || 0) : Math.random() * 0.12;
    if (cfg.mode === 'time') { this.$('hLbCard').style.display = 'none'; if (cfg.ghost?.f?.length) { this.ghost = cfg.ghost; this.msg(`👻 Spöket kör ditt bästa varv: ${fmtTime(cfg.ghost.t)}`, 3); } }
    this.audioInit();
    if (this.spectate) { if (this.fly) this.flyMsg(); else this.msg('👁 ÅSKÅDARLÄGE – ◀ ▶ eller E/Q byter bil, C byter kamera', 4); this.watchCam(); }
    if (cfg.intro) { this.intro = { i: 0, t: 0, a: 0, cam0: this.cam }; this.introShow(); }
    if (cfg.replay) { this.replay = cfg.replay; this.state = 'run'; this.camCar = this.player; this.rt = 0; this.msg('🎬 REPRIS – ◀ ▶ eller E/Q byter bil · C byter kamera · P → Avsluta för att gå tillbaka', 5); this.watchBar(); this.$('hLights').style.display = 'none'; }
    if (this.net) { this.heatId = cfg.heatId || 'h1'; this.netLead = cfg.netLead === this.net.id; this.goAt = Infinity; this.net.race = this; if (!this.spectate) this.net.imReady(this.heatId); this.msg(this.spectate ? '👁 Väntar på start…' : 'Väntar på övriga förare…', 60); }
    this.feed = !!cfg.liveFeed; // Race just nu: vi tittar på någon annans lopp, alla bilar körs hos sändaren
    if (cfg.cast && typeof WebSocket !== 'undefined') this.castInit(cfg.cast); // Race just nu: vårt lopp sänds live till den som vill titta
    this.last = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t));
  }

  // Bilen kameran följer när man tittar på andra (åskådarläge eller i mål/utgått online), annars null
  // eventföremålen: räknaren i hörnet, ljud och meddelande när man tar ett
  evHud() { const E = this.evt, el = this.$('hEv'); if (!E?.items || !el) return; el.hidden = false; el.textContent = `${E.ev.item[2]} ${E.got}${E.gold ? ' ⭐' : ''}`; }
  evTick(dt, eye, at) { const E = this.evt, p = this.player, got = E.tick(this.paused ? 0 : dt, p, Math.floor(Math.max(0, p.prog || 0) / this.trk.n), eye, at);
    if (got.n || got.gold) { this.evHud(); this.evPling(got.gold); if (got.gold) this.msg(`⭐ <span>${E.ev.gold}</span>! +50 p`, 1.8, 'go'); const el = this.$('hEv'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    if (p.finished && !this.evFin && !this.replay) { this.evFin = 1; E.show(this.order().findIndex(r => r.isPlayer) === 0 ? 9 : 4); } }
  evPling(gold) { const ac = this.ac, v = (this.cfg.settings?.vol ?? 50) / 100; if (!ac || !v) return; try { (gold ? [784, 988, 1175, 1568] : [988, 1319]).forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.07; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(this.ljud ? 0.12 : 0.22 * v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.connect(g).connect(this.ljud?.bus.krock || ac.destination); o.start(t); o.stop(t + 0.3); }); } catch (e) { } }
  watched() { if (this.replay) return this.camCar || this.player; return this.spectate ? this.player : this.camCar && (this.player.finished || this.player.retired) ? this.camCar : null; }
  // Tittar man på någon annan: kör en yttre kamera (kupévyn ser ut som om man själv kör) och visa vem man följer
  watchCam() { const w = this.watched(); if (w && (this.spectate || w !== this.player) && (this.cam === 0 || this.cam === 1 || this.cam === DEFAULT_CAM)) this.setCam(2, false); this.watchBar(); }
  // ---------- fri flygning för åskådare: drönarkamera ----------
  // Tangentbord: W A S D / pilarna flyttar, E eller mellanslag = upp, Q eller Shift = ner, mushjulet = fart, dra med musen = titta.
  // Pekskärm: dra med fingret = titta, knapparna nere till höger flyttar. G växlar mellan att flyga och att följa en bil.
  bindFly() {
    const btn = this.$('hWFly'), pad = this.$('hFlyPad'), K = this.flyK = {}, map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyE: 'u', Space: 'u', PageUp: 'u', KeyQ: 'd', ShiftLeft: 'd', ShiftRight: 'd', PageDown: 'd' };
    btn.hidden = false; btn.onclick = () => this.toggleFly();
    this.kFly = e => { if (this.dead || this.paused || this.photo) return; const up = e.type === 'keyup';
      if (!up && e.code === 'KeyG' && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return this.toggleFly(); }
      const d = this.fly && map[e.code]; if (!d) return; e.preventDefault(); e.stopImmediatePropagation(); K[d] = up ? 0 : 1; };
    window.addEventListener('keydown', this.kFly, true); window.addEventListener('keyup', this.kFly, true);
    for (const b of pad.querySelectorAll('[data-fly]')) { const d = b.dataset.fly, on = v => e => { e.preventDefault(); e.stopPropagation(); K[d] = v; };
      b.addEventListener('pointerdown', on(1)); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, on(0)); }
    let drag = null; const cv = this.cv;
    cv.addEventListener('pointerdown', e => { if (!this.fly || this.photo || (e.pointerType === 'mouse' && e.button !== 0)) return; e.stopPropagation(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
    cv.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id || !this.fly) return; const F = this.fly, dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      F.yaw += dx * 0.0042; F.pitch = clamp(F.pitch - dy * 0.0042, -1.45, 1.2); });
    for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, e => { if (drag && e.pointerId === drag.id) drag = null; });
    cv.addEventListener('wheel', e => { if (!this.fly || this.photo) return; e.preventDefault(); this.fly.spd = clamp(this.fly.spd * Math.exp(-e.deltaY * 0.0012), 3, 90); this.msg(`🚁 Fart ${Math.round(this.fly.spd * 3.6)} km/h`, 0.8); }, { passive: false });
    if (this.cfg.live) this.toggleFly(true);
  }
  toggleFly(on = !this.fly) {
    const btn = this.$('hWFly'), pad = this.$('hFlyPad');
    if (!on) { this.fly = null; btn.classList.remove('on'); btn.textContent = '🚁 Flyg fritt [G]'; pad.hidden = true; this.host.classList.remove('flying'); this.watchBar(); return; }
    // börjar där kameran är just nu (eller högt över banan) och tittar mot bilen man följde
    const p = this.watched() || this.player, e = this.camEye || [p.x - 18, (p.y || 0) + 14, p.z - 18], a = this.camAt || [p.x, p.y || 0, p.z];
    const dx = a[0] - e[0], dy = a[1] - e[1], dz = a[2] - e[2], h = Math.hypot(dx, dz) || 1;
    this.fly = { x: e[0], y: Math.max(e[1], this.trk.heightAt(e[0], e[2]) + 4), z: e[2], yaw: Math.atan2(dz, dx), pitch: clamp(Math.atan2(dy, h), -1.2, 0.6), spd: 22, v: [0, 0, 0] };
    if (this.cfg.live && !this.camEye) { const T = this.trk; let cx = 0, cz = 0; for (let i = 0; i < T.n; i += 4) { cx += T.X[i]; cz += T.Z[i]; } cx /= Math.ceil(T.n / 4); cz /= Math.ceil(T.n / 4);
      const sx = T.X[0] + (T.X[0] - cx) * 0.35, sz = T.Z[0] + (T.Z[0] - cz) * 0.35; Object.assign(this.fly, { x: sx, y: T.heightAt(sx, sz) + 28, z: sz, yaw: Math.atan2(cz - sz, cx - sx), pitch: -0.42 }); }
    btn.classList.add('on'); btn.textContent = '🎥 Följ bil [G]'; this.host.classList.add('flying');
    pad.hidden = !(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    this.flyMsg(); this.watchBar();
  }
  flyMsg() { const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    this.msg(touch ? '🚁 FRI FLYGNING<br><small>Dra med fingret för att titta · knapparna nere till höger flyttar · G-knappen följer en bil igen</small>' : '🚁 FRI FLYGNING<br><small>W A S D / pilarna flyttar · E/mellanslag upp · Q/Shift ner · dra för att titta · hjulet ändrar fart · G följer en bil igen</small>', 5); }
  flyStep(dt) {
    const F = this.fly, K = this.flyK || {}, T = this.trk, d = Math.min(0.1, dt || 0.016), fx = Math.cos(F.yaw), fz = Math.sin(F.yaw), rx = -fz, rz = fx;
    const mf = (K.f || 0) - (K.b || 0), mr = (K.r || 0) - (K.l || 0), mu = (K.u || 0) - (K.d || 0), boost = F.spd;
    const tv = [(fx * mf + rx * mr) * boost, mu * boost * 0.7, (fz * mf + rz * mr) * boost], k = Math.min(1, d * 4.5);
    for (let i = 0; i < 3; i++) F.v[i] += (tv[i] - F.v[i]) * k;
    F.x += F.v[0] * d; F.y += F.v[1] * d; F.z += F.v[2] * d;
    // inom området runt banan, inte genom marken och inte ut i rymden
    const bb = T.bbox || (T.bbox = (() => { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (let i = 0; i < T.n; i++) { a = Math.min(a, T.X[i]); b = Math.max(b, T.X[i]); c = Math.min(c, T.Z[i]); e = Math.max(e, T.Z[i]); } return [a, b, c, e]; })());
    F.x = clamp(F.x, bb[0] - 350, bb[1] + 350); F.z = clamp(F.z, bb[2] - 350, bb[3] + 350);
    const g = T.heightAt(F.x, F.z) + 1.3; if (F.y < g) { F.y = g; F.v[1] = Math.max(0, F.v[1]); } F.y = Math.min(F.y, g + 320);
    return F;
  }
  // lämna åskådarläget eller reprisen när som helst: heatet räknas inte som tittat (kan simuleras eller ses igen)
  leaveWatch() { if (this.dead) return; this.done = true; this.destroy(); this.cfg.onDone(null); }
  watchBar() { const w = this.watched(), el = this.$('hWatch'); if (!el) return; el.hidden = !w || this.done; if (w) this.$('hWName').textContent = w.name + (w === this.player && !this.spectate ? ' (du)' : '') + (w.ai?.style && !w.isPlayer && !w.remote ? ' · ' + w.ai.style.name : ''); }
  cycleCam() {
    this.setCam((this.cam + 1) % CAM_NAMES.length);
    if (this.msgT <= 0 && getComputedStyle(this.$('hCamBtn').children[1]).display === 'none') this.msg(CAM_NAMES[this.cam], 1); // smal skärm: knappen visar bara ikonen
  }

  setCam(mode, persist = true) {
    this.cam = Number.isInteger(mode) && mode >= 0 && mode < CAM_NAMES.length ? mode : DEFAULT_CAM;
    const btn = this.$('hCamBtn');
    if (btn) btn.children[1].textContent = CAM_NAMES[this.cam];
    const wc = this.$('hWheelCluster');
    if (wc) wc.style.display = this.cam === 1 ? '' : 'none';
    if (persist) this.cfg.onCameraChange?.(this.cam);
  }

  toggleTele() {
    const root = this.$('hHudRoot'), btn = this.$('hTeleBtn');
    if (!root) return;
    const isClean = root.classList.toggle('gopro-clean');
    if (btn) btn.classList.toggle('on', !isClean);
  }

  bind() {
    this.ctl = new Controls(this.cfg.settings || {});
    this.kd = e => { if (e.code === 'Escape' && (this.spectate || this.replay) && !this.photo) { e.preventDefault(); return this.leaveWatch(); } if (e.code === 'Enter' && this.player?.exit && this.state === 'flag') { this.exitSkip = true; e.preventDefault(); return; } /* Enter under utkörningen: direkt till resultatet */ if (e.repeat && this.ctl.keyAction(e.code)) { e.preventDefault(); return; } if (this.ctl.keydown(e.code)) e.preventDefault(); };
    this.ku = e => this.ctl.keyup(e.code);
    window.addEventListener('keydown', this.kd); window.addEventListener('keyup', this.ku);
    this.rs = () => this.resize(); window.addEventListener('resize', this.rs);
    for (const b of this.host.querySelectorAll('.touch button')) {
      const k = b.dataset.k;
      const on = e => { e.preventDefault(); this.touch[k] = 1; b.classList.add('on'); }, off = e => { e.preventDefault(); this.touch[k] = 0; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    }
    this.$('hCamBtn').onclick = () => this.cycleCam();
    if (this.$('hTeleBtn')) this.$('hTeleBtn').onclick = () => this.toggleTele();
    if (this.$('hWipeBtn')) this.$('hWipeBtn').onclick = () => this.cycleWiper();
    this.$('hPause').onclick = () => this.togglePause();
    this.$('hResume').onclick = () => this.togglePause();
    this.$('hRestart').onclick = () => { if (this.done || !this.cfg.onRestart) return; this.done = true; this.destroy(); this.cfg.onRestart(); }; // träningsheat och tidskörning: samma lopp från början, inget resultat
    this.$('hWPrev').onclick = () => this.shift(-1); this.$('hWNext').onclick = () => this.shift(1);
    if (this.spectate) this.bindFly();
    if (this.spectate || this.cfg.replay) { const x = this.$('hWExit'); x.hidden = false; x.onclick = () => this.leaveWatch(); this.$('hQuit').textContent = this.cfg.replay ? 'Avsluta repris' : 'Lämna åskådarläget'; }
    this.bindPhoto(); this.bindOrbit();
    this.$('hQuit').onclick = () => {
      if (this.replay || this.spectate) return this.leaveWatch(); // repris och åskådare: bara tillbaka, inget resultat
      this.player.retired = true; this.player.flag = 'K';
      if (!this.net) return this.finish();
      if (this.netLead && this.cars.every(c => c.remote ? c.finished || c.retired : true)) this.endAt = this.t; // ensam kvar: avsluta för alla
      this.togglePause(); if (this.state === 'run') this.state = 'flag'; this.endLocal();
    };
  }

  // ---------- introduktion för nya förare: ett guidat övningsvarv steg för steg ----------
  introTick(dt) {
    const I = this.intro, p = this.player, S = INTRO[I.i]; if (!S) return;
    const kmh = Math.hypot(p.vx, p.vy) * 3.6; I.t += dt;
    if (S.ok(p, kmh, I, this, dt)) { I.i++; I.t = 0; I.a = 0; this.cfg.onIntro?.(I.i, INTRO.length); this.msg(INTRO[I.i] ? '✓ Bra!' : '✓ Klart!', 1, 'go'); this.introShow(); }
  }
  introShow() {
    const I = this.intro, el = this.$('hIntro'); if (!el) return; const S = INTRO[I.i];
    el.hidden = !S; if (!S) return; const touch = matchMedia('(pointer: coarse)').matches;
    if (this.state === 'grid') { el.innerHTML = `<span>INTRODUKTION</span><b>Vänta på startljusen</b><p>När de röda lamporna slocknar är det din tur. I introduktionen får du ingen tjuvstart.</p><i style="width:0"></i>`; return; }
    el.innerHTML = `<span>INTRODUKTION · STEG ${I.i + 1}/${INTRO.length}</span><b>${S.t}</b><p>${touch ? S.m : S.k}</p><i style="width:${I.i / INTRO.length * 100}%"></i>`;
  }
  // ---------- frikamera: håll inne höger musknapp och dra för att se bilen från alla håll (hjulet zoomar) ----------
  bindOrbit() {
    const cv = this.cv; if (!cv) return; const O = this.orbit = { on: false, k: 0, yaw: Math.PI, pitch: 0.3, dist: 6.5 }; let last = null;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && this.player?.exit && this.state === 'flag') this.exitSkip = true; }); // pekskärm: tryck under utkörningen = resultatet
    cv.addEventListener('pointerdown', e => { if (e.button !== 2 || e.pointerType !== 'mouse' || this.photo) return; e.preventDefault();
      if (O.k < 0.05) { const p = this.watched() || this.player, E = this.camEye; // börja där kameran redan står (bakom bilen från förarplatsen)
        O.yaw = E && Math.hypot(E[0] - p.x, E[2] - p.z) > 2.5 ? wrapA(Math.atan2(E[2] - p.z, E[0] - p.x) - p.h) : Math.PI; O.pitch = 0.3; O.dist = 6.5; }
      O.on = true; last = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
    cv.addEventListener('pointermove', e => { if (!O.on || !last) return; if (!(e.buttons & 2)) { O.on = false; last = null; return; }
      O.yaw += (e.clientX - last[0]) * 0.008; O.pitch = clamp(O.pitch + (e.clientY - last[1]) * 0.006, -0.05, 1.4); last = [e.clientX, e.clientY]; });
    const up = e => { if (e.type === 'pointerup' && e.button !== 2) return; O.on = false; last = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', () => { O.on = false; last = null; });
    cv.addEventListener('wheel', e => { if (!O.on || this.photo) return; e.preventDefault(); O.dist = clamp(O.dist * Math.exp(e.deltaY * 0.0012), 2.6, 25); }, { passive: false });
  }
  // ---------- fotoläge (i repriset): frys bilden, kretsa fritt runt bilen och spara en bild ----------
  bindPhoto() {
    const btn = this.$('hPhotoBtn'), box = this.$('hPhoto'); if (!btn || !box) return;
    btn.hidden = !this.cfg.replay; btn.onclick = () => this.togglePhoto();
    this.kPh = e => { if (this.replay && e.code === 'KeyF' && !e.repeat) { e.preventDefault(); this.togglePhoto(); } else if (this.photo && e.code === 'Escape') this.togglePhoto(); };
    window.addEventListener('keydown', this.kPh);
    box.onclick = e => { const a = e.target.closest('[data-ph]')?.dataset.ph, P = this.photo; if (!a || !P) return;
      if (a === 'back' || a === 'fwd') { this.rt = Math.max(0, (this.rt || 0) + (a === 'back' ? -0.5 : 0.5)); this.playReplay(0); }
      else if (a === 'zin') P.dist = Math.max(1.8, P.dist * 0.8); else if (a === 'zout') P.dist = Math.min(60, P.dist * 1.25);
      else if (a === 'prev' || a === 'next') this.shift(a === 'prev' ? -1 : 1);
      else if (a === 'snap') this.snapReq = true; else if (a === 'hide') { this.host.classList.add('photo-clean'); this.msg('Tryck var som helst för att visa knapparna igen', 2); }
      else if (a === 'close') this.togglePhoto(); };
    this.$('hPhFov').oninput = e => { if (this.photo) this.photo.fov = +e.target.value; };
    this.$('hPhH').oninput = e => { if (this.photo) this.photo.h = +e.target.value; };
    const pts = new Map(); let pinch0 = 0, dist0 = 0;
    this.cv.addEventListener('pointerdown', e => { if (!this.photo) return; if (this.host.classList.contains('photo-clean')) { this.host.classList.remove('photo-clean'); return; } pts.set(e.pointerId, [e.clientX, e.clientY]); this.cv.setPointerCapture?.(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); dist0 = this.photo.dist; } });
    this.cv.addEventListener('pointermove', e => { const P = this.photo; if (!P || !pts.has(e.pointerId)) return; const o = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0 > 0) P.dist = Math.max(1.8, Math.min(60, dist0 * pinch0 / Math.max(1, d))); return; }
      P.yaw += (e.clientX - o[0]) * 0.008; P.pitch = Math.max(-0.05, Math.min(1.45, P.pitch + (e.clientY - o[1]) * 0.006)); });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0; };
    this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', up);
    this.cv.addEventListener('wheel', e => { if (!this.photo) return; e.preventDefault(); this.photo.dist = Math.max(1.8, Math.min(60, this.photo.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
  }
  togglePhoto() {
    if (!this.replay) return;
    if (this.photo) { this.photo = null; this.host.classList.remove('photo-on', 'photo-clean'); this.$('hPhoto').hidden = true; this.$('hPhotoBtn').hidden = false; return; }
    const p = this.watched() || this.player; this.photo = { yaw: p.h + Math.PI * 0.75, pitch: 0.22, dist: 6.5, fov: 0.8, h: 0.65 };
    this.$('hPhFov').value = 0.8; this.$('hPhH').value = 0.65;
    this.host.classList.add('photo-on'); this.$('hPhoto').hidden = false; this.$('hPhotoBtn').hidden = true;
  }
  snap() {
    this.snapReq = false; const name = `rokkikraft-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`;
    try { this.cv.toBlob(async b => { if (!b) return this.msg('Kunde inte spara bilden', 2, 'warn'); const f = new File([b], name, { type: 'image/png' });
      try { if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) { await navigator.share({ files: [f], title: 'Rokkikraft' }); this.cfg.onPhoto?.(); return; } } catch (e) { if (e?.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      this.msg('📸 Bilden sparad!', 1.6); this.cfg.onPhoto?.(); }, 'image/png'); } catch (e) { this.msg('Kunde inte spara bilden', 2, 'warn'); }
  }
  togglePause() { if (this.done) return; this.paused = !this.paused; this.$('hPauseBox').hidden = !this.paused; this.last = performance.now(); this.ljud?.volym(this.paused ? 0 : (this.vol || 0) * 1.5, 0.04); if (this.paused) this.ctl?.stopRumble?.(); }
  shift(d) { if (this.replay) { const i = (this.cars.indexOf(this.camCar || this.player) + d + this.cars.length) % this.cars.length; this.camCar = this.cars[i]; this.camH = this.camCar.h; this.watchCam(); return; }
    if (!this.spectate && (this.player.finished || this.player.retired) && this.cars.length > 1) { // i mål/utgått: E/Q byter vilken bil kameran följer
      const cur = this.camCar || this.player, i = (this.cars.indexOf(cur) + d + this.cars.length) % this.cars.length; this.camCar = this.cars[i]; this.camH = this.camCar.h; this.watchCam(); return; }
    if (this.spectate) { const i = (this.cars.indexOf(this.player) + d + this.cars.length) % this.cars.length; this.player = this.cars[i]; this.camH = this.player.h; this.watchCam(); return; } const c = this.player; if (this.state !== 'run' || c.shiftT > 0) return; const g = c.gear + d; if (g >= 1 && g <= c.spec.gears.length - (c.gearLoss || 0)) { c.gear = g; c.shiftT = ((c.clutch || 0) > 0.5 ? 0.06 : c.spec.shift) * (1 + (c.gearDmg || 0) * 0.015); c.shiftEv = 1; if (c.rpm > 4000) { c.backfire = Math.max(c.backfire || 0, 0.72); c.backfireEv = Math.max(c.backfireEv || 0, 0.72); } } }
  resize() { if (this.R) this.view.resize(); }
  // En bil som välter: stelkroppen i js/valt.js, smällarna mot marken ger skador, ljud, damm och gnistor
  valtTick(c, dt) {
    const V = c.valt, s = c.spec, r = valtStep(c, dt, this.trk), me = c === this.player && !this.spectate, st = this.trk.surfTypeOf ? this.trk.surfTypeOf(c) : this.trk.surface;
    c.rpm += (s.idle + (c.thr || 0) * (s.redline - 500 - s.idle) - c.rpm) * Math.min(1, dt * 4); c.wheelSpin = (c.wheelSpin || 0) + (c.vx * 0.4 + (c.thr || 0) * 25) / (s.rw || 0.31) * dt; c.wspin = c.wheelSpin; c.prevSteer = c.steer; c.shiftT = Math.max(0, (c.shiftT || 0) - dt);
    for (const e of V.ev) { const ch = Math.cos(c.h), sh = Math.sin(c.h), sd = e.side || (Math.random() < 0.5 ? -1 : 1), fr = (Math.random() - 0.5) * 1.6; addDent(c, -sh * sd + ch * fr, ch * sd + sh * fr, 1.3 + e.v * (e.roof ? 1.0 : 0.8));
      const d = Math.min(8, e.v * e.v * 0.3 + e.v * 0.4, Math.max(0.5, 26 - (V.dmg || 0))); V.dmg = (V.dmg || 0) + d; /* högst ca 26 per vältning: buren håller */ if (me) { this.damage(d, true); this.crash(e.v * 1.15); } else { if (c.isPlayer || !c.remote) c.dmg = Math.min(99, (c.dmg || 0) + d * s.dmg); this.farImpact(c, c, e.v); }
      const surf = this.trk.surfOf ? this.trk.surfOf(c) : this.trk.surf, cap = this.view?.pMax || 0; if (st !== 'asfalt') for (let k = 0; k < 7 && this.pl.length < cap; k++) this.pl.push({ x: c.x - sh * sd * 0.7 + (Math.random() - 0.5) * 2, y: (c.y || 0) + 0.2, z: c.z + ch * sd * 0.7 + (Math.random() - 0.5) * 2, vx: (c.vx * ch - c.vy * sh) * 0.4 + (Math.random() - 0.5) * 3, vy: 0.8 + Math.random() * 1.8, vz: (c.vx * sh + c.vy * ch) * 0.4 + (Math.random() - 0.5) * 3, life: 0, max: 1 + Math.random() * 1.2, s: 0.5 + Math.random() * 0.4, d: surf.dust });
      else this.view?.emitSparks?.(c.x, (c.y || 0) + 0.1, c.z, 1 + e.v * 0.3, c.vx * ch - c.vy * sh, c.vx * sh + c.vy * ch); }
    V.ev.length = 0;
    if (V.max > 1.2 && !c.rolled) { c.rolled = true; if (me && this.state === 'run') this.msg('KAATO!<br><small>Bilen välter</small>', 1.6, 'warn'); }
    if (r === 'upp') { if (me && V.max > 1.2 && this.state === 'run') this.msg(`NER PÅ HJULEN IGEN!<br><small>${V.max > 5.5 ? `${Math.round(V.max / 6.283)} varv runt – kör vidare` : 'Kör vidare'}</small>`, 2, 'go'); else if (me && V.max > 0.42) this.msg('PÅ TVÅ HJUL!', 1.1, 'go'); return; }
    if (V.down <= 0 || c.finished || this.state !== 'run') return; // ligger på sidan eller taket
    if (this.cfg.kaatoOut || this.net) { if (V.down > 0.8 && !c.kaato) { c.kaato = true; c.retired = true;
        if (me) { this.state = 'flag'; this.msg('KA – KAATO!<br><small>Bilen blev liggande – heatet är över, kräver kaatokatsastus!</small>', 3.6, 'warn'); setTimeout(() => this.endLocal(), 2600); } } return; }
    if (V.down > 2.2) { this.resetCar(c, false); if (me) this.msg('FUNKTIONÄRERNA VÄNDE BILEN<br><small>Kör vidare!</small>', 2, 'go'); }
  }
  resetCar(c, centre) { endValt(c); if (c.isPlayer) VAKT.get(this)?.reset(); const trk = this.trk, J = trk.joker, hwi = trk.hwAt ? trk.hwAt(c.i) : trk.hw;
    // står bilen på (eller har åkt av) lisälenkkin ställs den tillbaka på lisälenkkin – inte på huvudvägen bredvid
    const onJ = this.useJoker && J && J.path && c.jk != null && c.jk > 0.5 && c.jk < J.JM - 1.5 && (c.jSt === 'J' || Math.abs(c.jkD) < Math.abs(c.lat));
    const [x, z, h] = onJ ? trk.jokerPoint(c.jk, centre ? 0 : clamp(c.jkD, -J.w / 2 + 2, J.w / 2 - 2) * 0.3) : trk.point(c.i, centre ? 0 : clamp(c.lat, -hwi + 2, hwi - 2) * 0.3); c.cutP = null; c.offT = 0; c.offRoad = false; c.x = x; c.z = z; c.h = h; c.vx = c.vy = c.r = 0; c.rev = false; c.gear = 1; c.airY = c.airVy = c.suspY = c.suspVy = c.landImpact = c.landAudio = 0; c.bodyPitch = c.bPitch = c.bodyRoll = c.bRoll = c.pitchVel = c.rollVel = 0; c.brakeGlow = c.backfire = 0; }
  // Krockläge: hur nätet har deformerats styr mekaniken – sneda hjul drar bilen åt det skadade hållet,
  // intryckt front ger kylarläcka och motorskada, intryckt bak kan slita loss avgasröret
  sbEffects(c) {
    const st0 = c.sb.state(), b = c.sbBase; c.sbState = st0; // sbBase: deformation som bilen hade med sig från tidigare lopp räknas inte som ny skada
    const st = b ? { ...st0, toeF: st0.toeF - b.toeF, toeR: st0.toeR - b.toeR, front: st0.front - b.front, rear: st0.rear - b.rear } : st0;
    c.pull = clamp(-st.toeF * 1.0 - st.toeR * 0.4, -0.1, 0.1); c.steerDmg = Math.max(c.steerDmg || 0, Math.min(100, Math.abs(c.pull) / 0.075 * 100)); c.pullSign = Math.sign(c.pull) || c.pullSign;
    if (st.front > 0.12 && !c.radLeak && !c.spec.radSafe) { c.radLeak = true; this.msg('FRONTEN INTRYCKT – KYLAREN LÄCKER<br><small>Håll koll på temperaturen</small>', 2.6, 'warn'); }
    if (st.front > 0.3 && !c.sbEng) { c.sbEng = true; c.dmg = Math.min(100, c.dmg + 25); this.msg('MOTORRUMMET INTRYCKT<br><small>Motorn har tagit skada – mindre effekt</small>', 2.6, 'warn'); }
    if (st.rear > 0.25 && !c.exhaustLoose) { c.exhaustLoose = true; this.msg('BAKVAGNEN INTRYCKT – AVGASRÖRET LOSSNADE<br><small>Måste fästas före nästa heat (110 dB)</small>', 2.6, 'warn'); }
    if (Math.abs(c.pull) > 0.02 && !c.sbPullMsg) { c.sbPullMsg = true; this.msg(`HJULUPPHÄNGNINGEN SNEDDE<br><small>Bilen drar åt ${c.pull > 0 ? 'höger' : 'vänster'}</small>`, 2.4, 'warn'); }
  }
  // Mekaniska skador vid smällar: styrning/hjulinställning (bilen drar åt ena hållet) och växellåda (högsta växlarna försvinner)
  partDamage(p, d) {
    if (!p.sb && Math.random() < 0.55) { const before = p.steerDmg; p.steerDmg = Math.min(100, p.steerDmg + d * (0.5 + Math.random() * 0.8));
      if (!p.pullSign) p.pullSign = Math.random() < 0.5 ? -1 : 1; p.pull = p.pullSign * 0.075 * p.steerDmg / 100;
      if (before < 25 && p.steerDmg >= 25) this.msg(`STYRNINGEN SKADAD<br><small>Ett hjul är snett – bilen drar åt ${p.pullSign > 0 ? 'höger' : 'vänster'}</small>`, 2.6, 'warn'); }
    if (Math.random() < 0.3) { const before = p.gearLoss; p.gearDmg = Math.min(100, p.gearDmg + d * (0.4 + Math.random() * 0.7)); p.gearLoss = p.gearDmg >= 80 ? 2 : p.gearDmg >= 45 ? 1 : 0;
      if (p.gearLoss > before) this.msg(`VÄXELLÅDAN SKADAD<br><small>${p.spec.gears.length - p.gearLoss + 1}:an går inte i längre${p.gearLoss > 1 ? ' (inte heller ' + (p.spec.gears.length) + ':an)' : ''}</small>`, 2.6, 'warn'); }
  }
  // ---- repris: alla bilars läge spelas in 20 ggr/s under heatet och kan spelas upp efteråt ----
  recTick() {
    const R = this.rec ||= { dt: 0.05, n: this.cars.length, K: REC_K, f: [], t0: this.t };
    if (this.t - R.t0 < R.f.length * R.dt || R.f.length > 9000) return; // max ca 7,5 min
    const a = new Float32Array(R.n * REC_K);
    this.cars.forEach((c, j) => { const o = j * REC_K; a[o] = c.x; a[o + 1] = c.z; a[o + 2] = c.h; a[o + 3] = c.vx; a[o + 4] = c.vy; a[o + 5] = c.r || 0; a[o + 6] = c.steer || 0; a[o + 7] = c.rpm || 0;
      a[o + 8] = c.gear || 1; a[o + 9] = c.thr || 0; a[o + 10] = c.brk || 0; a[o + 11] = c.dmg || 0; a[o + 12] = c.airY || 0; a[o + 13] = c.prog || 0; a[o + 14] = c.i || 0; a[o + 15] = c.lat || 0;
      a[o + 16] = c.finished ? 1 : 0; a[o + 17] = c.wheelSpin ?? c.wspin ?? 0; a[o + 18] = c.bodyPitch || 0; a[o + 19] = c.bodyRoll || 0; a[o + 20] = c.vf || 0; a[o + 21] = c.vh || 0; a[o + 22] = (c.radLeak ? 1 : 0) | (c.hg ? 2 : 0) | (c.isPlayer && c.temp > 112 ? 4 : 0); });
    R.f.push(a);
  }
  playReplay(dt) {
    const R = this.replay, F = R.f, K = R.K || 20; if (!F.length) return; this.rt = (this.rt || 0) + dt; let k = this.rt / R.dt;
    if (k >= F.length - 1) { this.rt = 0; k = 0; this.msg('🎬 Repriset börjar om', 1.5); }
    const i0 = Math.floor(k), al = k - i0, A = F[i0], B = F[Math.min(F.length - 1, i0 + 1)], L = (x, y) => x + (y - x) * al;
    this.t = R.t0 + this.rt; this.state = 'run';
    this.cars.forEach((c, j) => { if (j >= R.n) return; const o = j * K; let dh = B[o + 2] - A[o + 2]; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      c.x = L(A[o], B[o]); c.z = L(A[o + 1], B[o + 1]); c.h = A[o + 2] + dh * al; c.vx = L(A[o + 3], B[o + 3]); c.vy = L(A[o + 4], B[o + 4]); c.r = A[o + 5]; c.steer = L(A[o + 6], B[o + 6]);
      c.rpm = L(A[o + 7], B[o + 7]); c.gear = A[o + 8]; c.thr = A[o + 9]; c.brk = A[o + 10]; c.dmg = A[o + 11]; c.airY = L(A[o + 12], B[o + 12]); c.prog = L(A[o + 13], B[o + 13]); c.i = A[o + 14]; c.lat = A[o + 15];
      c.finished = A[o + 16] > 0.5; c.wheelSpin = A[o + 17]; c.bodyPitch = A[o + 18]; c.bodyRoll = A[o + 19]; if (K > 21) { const on = A[o + 21] && B[o + 21]; c.vf = on ? L(A[o + 20], B[o + 20]) : A[o + 20]; c.vh = on ? L(A[o + 21], B[o + 21]) : A[o + 21]; } if (K > 22) { const b = A[o + 22]; c.radLeak = !!(b & 1); c.hg = b & 2 ? 1 : 0; c.temp = b & 4 ? 118 : 90; } c.slip = 0; c.onSurf = true; });
  }
  msg(html, dur = 2.4, cls = '') { const e = this.$('hMsg'); e.innerHTML = html; e.className = 'hud-msg show ' + cls; this.msgT = dur; }

  // vindrutetorkare: av → intervall → normal → snabb → av
  cycleWiper() { this.wiper = ((this.wiper || 0) + 1) % 4; const W = this.view?.wsfx; if (W) W.setMode(this.wiper);
    const names = ['AV', 'INTERVALL', 'NORMAL', 'SNABB'], b = this.$('hWipeBtn'); if (b) { b.children[1].textContent = 'TORKARE ' + names[this.wiper]; b.classList.toggle('on', this.wiper > 0); }
    this.msg('Vindrutetorkare: ' + names[this.wiper].toLowerCase(), 1.2); }
  // vad som hamnar på vindrutan: regn, fukt (lera), damm från grus och hur tätt bilen ligger bakom någon
  wsState(p) { const wx = this.view?.weather || 'sol', w = this.trk.winter, v = Math.hypot(p.vx, p.vy), st = this.trk.surfTypeOf ? this.trk.surfTypeOf(p) : this.trk.surface;
    let ahead = 0; const ch = Math.cos(p.h), sh = Math.sin(p.h);
    for (const o of this.cars) { if (o === p || o.retired) continue; const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), fw = (dx * ch + dz * sh); if (d < 30 && fw > 2 && Math.abs(-dx * sh + dz * ch) < 4 + d * 0.15) ahead = Math.max(ahead, 1 - d / 30); }
    const rain = wx === 'regn' ? 1 : wx === 'sno' ? 0.6 : wx === 'dimma' ? 0.12 : 0, wet = wx === 'regn' ? 1 : wx === 'dimma' ? 0.55 : wx === 'sno' ? 0.6 : wx === 'mulet' ? 0.15 : 0;
    return { v, rain, wet: st === 'asfalt' ? wet * 0.35 : wet, ahead, dust: !w && st !== 'asfalt' && wet < 0.3 ? 1 : 0, snow: wx === 'sno' || w }; }
  buildMap() {
    const t = this.trk; let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    const J = t.joker, pts = []; for (let i = 0; i < t.n; i++) pts.push([t.X[i], t.Z[i]]); for (let k = 0; k < J.JM; k++) pts.push([J.JX[k], J.JZ[k]]);
    {
      for (const [x, z] of pts) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }
    this.mapBounds = { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, s: Math.min(150 / Math.max(40, maxX - minX), 90 / Math.max(40, maxZ - minZ)) };
  }

  drawMap() {
    const cv = this.$('hMap'); if (!cv) return;
    const g = cv.getContext('2d'), t = this.trk, { cx, cz, s } = this.mapBounds;
    const P = (x, z) => [cv.width / 2 + (x - cx) * s, cv.height / 2 + (z - cz) * s];
    g.clearRect(0, 0, cv.width, cv.height); g.lineJoin = 'round'; g.lineCap = 'round';
    if (t.startChute) {
      const sc = t.startChute, p0 = P(sc.x0, sc.z0), p1 = P(sc.x1, sc.z1);
      g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]);
      g.strokeStyle = '#9aa4b0'; g.lineWidth = 3.5; g.stroke();
    }
    for (let i = 0; i < t.n; i += 2) {
      const i2 = (i + 2) % t.n, p0 = P(t.X[i], t.Z[i]), p1 = P(t.X[i2], t.Z[i2]);
      const st = t.surfTypeAt ? t.surfTypeAt(i) : t.surface;
      g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]);
      g.strokeStyle = st === 'asfalt' ? '#6ee7b7' : '#fbbf24';
      g.lineWidth = 4.2; g.stroke();
    }
    g.beginPath();
    for (let k = 0; k < t.joker.JM; k++) {
      const p = P(t.joker.JX[k], t.joker.JZ[k]);
      k === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]);
    }
    g.strokeStyle = this.useJoker ? '#ff3b2f' : 'rgba(255,59,47,.35)'; g.lineWidth = 2.8; g.stroke();
    const fIdx = t.finishIdx || 0, pf = P(t.X[fIdx], t.Z[fIdx]);
    g.fillStyle = '#fff'; g.fillRect(pf[0] - 2, pf[1] - 4, 4, 8);
    for (const c of this.cars) {
      const p = P(c.x, c.z);
      g.beginPath(); g.arc(p[0], p[1], c.isPlayer ? 4.5 : 3.2, 0, 6.3);
      g.fillStyle = c.isPlayer ? '#facc15' : `rgb(${c.paint.map(v => v * 255 | 0)})`;
      g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.2; g.stroke();
    }
  }

  // 360° Närhetsradar mitt i synfältet (precis som i referensbilden!)
  drawRadar() {
    const cv = this.$('hRadar'); if (!cv) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, p = this.player;
    g.clearRect(0, 0, W, H);
    // Koncentriska radarringar
    for (const r of [20, 38, 54]) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1; g.stroke();
    }
    // Spelarens bil i mitten (gul)
    g.fillStyle = '#facc15';
    g.fillRect(cx - 3.5, cy - 6.5, 7, 13);
    // Motståndare inom 28 m i spelarens lokala koordinatsystem
    const ch = Math.cos(p.h), sh = Math.sin(p.h);
    for (const o of this.cars) {
      if (o === p) continue;
      const dx = o.x - p.x, dz = o.z - p.z;
      const fwd = dx * ch + dz * sh;
      const right = -dx * sh + dz * ch;
      if (Math.hypot(fwd, right) > 26) continue;
      const rx = cx + right * 2.2, ry = cy - fwd * 2.2;
      g.save();
      g.translate(rx, ry);
      g.rotate(o.h - p.h);
      g.fillStyle = `rgb(${o.paint.map(v => v * 255 | 0)})`;
      g.fillRect(-3.5, -6.5, 7, 13);
      g.strokeStyle = '#fff'; g.lineWidth = 0.8; g.strokeRect(-3.5, -6.5, 7, 13);
      g.restore();
    }
  }

  // G-kraftmätare nere till höger (som i referensbilden!)
  drawGForce() {
    const cv = this.$('hGforce'); if (!cv) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, p = this.player;
    g.clearRect(0, 0, W, H);
    for (const r of [12, 24]) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1; g.stroke();
    }
    g.beginPath(); g.moveTo(cx - 26, cy); g.lineTo(cx + 26, cy); g.moveTo(cx, cy - 26); g.lineTo(cx, cy + 26);
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.stroke();
    const gx = clamp(-p.ay / G, -1.6, 1.6), gy = clamp(p.ax / G, -1.6, 1.6);
    const px = cx + gx * 14, py = cy + gy * 14;
    g.beginPath(); g.arc(px, py, 4, 0, Math.PI * 2);
    g.fillStyle = '#f97316'; g.fill();
    this.$('hGtxt').textContent = fmt(Math.hypot(gx, gy), 1) + ' G';
  }

  // allt ljud i loppet: motorprofiler, däck, smällar, vind och 3D-motståndare genom en mixer (js/ljud.js)
  audioInit() { try { const vol = (this.cfg.settings?.vol ?? 50) / 100; if (!vol) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { console.warn('Webbläsaren saknar Web Audio: loppet blir utan ljud'); return; }
      const ac = this.ac = new AC(); this.vol = vol; this.ljud = new LoppLjud(ac, this.player.spec, this.cfg.settings); this.fx = this.ljud.fx; this.ljud.volym(vol * 1.5, 0.3);
      const vack = () => { if (ac.state === 'closed') { for (const e of ['pointerup', 'touchend', 'keydown']) window.removeEventListener(e, vack, true); } else if (ac.state !== 'running') ac.resume?.().catch?.(() => { }); };
      vack(); for (const e of ['pointerup', 'touchend', 'keydown']) window.addEventListener(e, vack, { passive: true, capture: true }); // telefoner pausar ljudet (samtal, låst skärm, start utan tryck): nästa tryck väcker det
    } catch (e) { console.warn('Ljudet kunde inte startas:', e); } }
  // ---- spökbil i tidskörning: bästa varvet spelas in och körs bredvid dig som en halvgenomskinlig bil ----
  ghostRec(c) { const R = this.gRec ||= []; const k = Math.floor((this.t - c.lastLapT) / 0.05); while (R.length / 3 <= k) R.push(+c.x.toFixed(2), +c.z.toFixed(2), +c.h.toFixed(3)); }
  ghostLap(lt) {
    const R = this.gRec || []; this.gRec = [];
    if (this.player.laps.length > 1 || (this.cfg.ghost && lt < this.cfg.ghost.t) || !this.cfg.ghost) { // första varvet har stående start – sparas bara om inget annat finns
      if (!this.ghost || lt < this.ghost.t) { const prev = this.ghost; this.ghost = { t: lt, f: R, track: this.cfg.trackId, car: this.player.spec.id }; this.newGhost = this.ghost;
        if (prev) this.msg(`👻 NYTT BÄSTA VARV ${fmtTime(lt)}<br><small>Spöket kör nu ditt nya varv (−${(prev.t - lt).toFixed(2)} s)</small>`, 2.6); } }
  }
  ghostPose() {
    const g = this.ghost, p = this.player; if (!g || !g.f?.length || !this.view || this.state !== 'run' || p.finished) { if (this.gObj) this.gObj.visible = false; return; }
    if (!this.gObj) { this.gObj = this.view.addCar(p.spec.body, [0.85, 0.9, 1.0], { model: p.spec.id, glb: false, num: '👻' });
      this.gObj.traverse(m => { if (!m.isMesh) return; m.castShadow = false; const f = mt => { const x = mt.clone(); x.transparent = true; x.opacity = 0.32; x.depthWrite = false; if (x.emissive) x.emissive.setRGB(0.25, 0.35, 0.5); return x; }; m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); }); }
    const F = g.f, k = (this.t - p.lastLapT) / 0.05, n = F.length / 3; if (k >= n - 1) { this.gObj.visible = false; return; }
    const i = Math.floor(k), a = k - i, o = i * 3, q = o + 3; let dh = F[q + 2] - F[o + 2]; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    const x = F[o] + (F[q] - F[o]) * a, z = F[o + 1] + (F[q + 1] - F[o + 1]) * a, h = F[o + 2] + dh * a;
    this.gObj.visible = true; this.view.poseCar(this.gObj, x, this.trk.heightAt(x, z), z, h, 0, 0, 0, this.t * 20, false, Math.hypot(x - p.x, z - p.z) > 2.2);
  }
  // Smällar mellan andra bilar hörs också (svagare ju längre bort)
  farImpact(A, B, hit) { if (!this.fx?.ok || A.isPlayer || B.isPlayer) return; const me = this.player, d = Math.hypot((A.x + B.x) / 2 - me.x, (A.z + B.z) / 2 - me.z); if (d > 70) return; this.fx.impact(clamp(hit / 12, 0.1, 1) / (1 + d * 0.08)); }
  audio(dt = 1 / 60) {
    const c = this.player;
    const st = this.trk.surfTypeOf ? this.trk.surfTypeOf(c) : this.trk.surface;
    const v = Math.hypot(c.vx, c.vy);
    const slipAngle = v > 1.5 ? Math.abs(Math.atan2(c.vy, Math.max(1.5, Math.abs(c.vx)))) : 0;
    const slide = Math.min(1.5, Math.abs(c.vy) * 0.16 + (c.slip || 0) * 0.75 + (c.lock ? 0.55 : 0));
    const roll = Math.min(1, v / 30);
    // Gamepad-rumble: grus, sladd, hjulspinn, bromslåsning, växlingsstöt & landning efter krön
    if (this.ctl?.rumble && !this.paused && this.state === 'run' && !c.finished && !c.retired && !c.auto) {
      if ((c.landAudio || 0) > 0.12) {
        this.ctl.rumble(clamp(0.45 + c.landAudio * 0.55, 0.45, 1), clamp(0.2 + c.landAudio * 0.35, 0.2, 0.65), 140);
      } else if ((c.airY || 0) <= 0.03 && v > 2.2) {
        const low = clamp((st === 'grus' ? 0.09 * roll : st === 'is' ? 0.05 * roll : 0.02 * roll) + (c.onSurf ? 0 : 0.24 * roll) + (c.lock ? 0.26 : 0) + (c.shiftEv ? 0.28 : 0), 0, 1);
        const high = clamp((st === 'grus' ? 0.18 : 0.12) * Math.min(1, slide) * roll + Math.min(0.28, (c.slip || 0) * 0.22) + (c.rpm > c.spec.redline * 0.92 ? 0.10 : 0) + Math.max(0, (c.drvUse || 0) - 0.45) * 0.3, 0, 1); // + framhjulen som drar i ratten
        if (low > 0.04 || high > 0.04) this.ctl.rumble(low, high, 65);
      }
    }
    if (this.ljud && this.ac.state !== 'closed') {
      const lst = this.watched() || c, ch = Math.cos(lst.h), sh = Math.sin(lst.h), W = o => { const a = Math.cos(o.h), b = Math.sin(o.h); return [o.vx * a - o.vy * b, o.vx * b + o.vy * a]; }, lw = W(lst), K = this.kamW || { eye: [lst.x, 1.2, lst.z], at: [lst.x + ch, 1.2, lst.z + sh], inne: 0 };
      const fx = K.at[0] - K.eye[0], fz = K.at[2] - K.eye[2], fl = Math.hypot(fx, fz) || 1, same = lst === c, u = lst, stu = same ? st : this.trk.surfTypeOf ? this.trk.surfTypeOf(u) : this.trk.surface, vu = Math.hypot(u.vx, u.vy), slu = same ? slide : Math.min(1.5, Math.abs(u.vy) * 0.16 + (u.slip || 0) * 0.75);
      const bst = u.X?.bst != null ? u.X.bst : (u.spec.boost || 0) * clamp(((u.rpm || 900) - 2200) / 2500, 0, 1) * (u.thr || 0); this.scr = Math.max(0, (this.scr || 0) - dt * 4); if (u.valt && vu > 1.5 && Math.cos(u.vf) < 0.4 && !u.valt.air) this.scr = Math.max(this.scr, clamp(vu / 14, 0.15, 1)); if (this.scr > 0.02) this.ljud.skrap(this.scr);
      this.ljud.update({ paus: this.paused || this.hold, kam: { x: K.eye[0], y: K.eye[1], z: K.eye[2], fx: fx / fl, fz: fz / fl, inne: K.inne, vx: lw[0], vz: lw[1] },
        bil: { x: u.x, z: u.z, h: u.h, rpm: u.rpm || 900, thr: u.thr || 0, redline: u.spec.redline, idle: u.spec.idle, bst, gear: u.rev ? 0 : u.gear, loose: !!u.exhaustLoose, dmg: u.dmg || 0, v: vu, st: stu, bottna: this.bottna || 0,
          fx: { speed: vu, vx: u.vx, vy: u.vy, rpm: u.rpm, redline: u.spec.redline, throttle: u.thr, gear: u.rev ? 0 : u.gear, surface: stu, onSurf: u.onSurf, slide: slu, slipAngle: same ? slipAngle : slu * 0.4, wheelSpin: u.slip || 0, lock: !!u.lock, airY: u.vh ? Math.max(u.airY || 0, u.valt?.air > 0.05 ? 0.2 : 0) : u.airY || 0, exhaustLoose: !!u.exhaustLoose, backfire: u.backfire || 0, autoBackfire: true } },
        andra: this.cars.filter(o => o !== lst && !(o.retired && !o.valt)).map(o => { const w = W(o); return { id: this.cars.indexOf(o), spec: o.spec, x: o.x, y: o.y || 0, z: o.z, vx: w[0], vz: w[1], rpm: o.rpm || 900, thr: o.thr || 0, gear: o.rev ? 0 : o.gear, v: Math.hypot(o.vx, o.vy), slide: Math.abs(o.vy) * 0.16 + (o.slip || 0) * 0.5, onSurf: o.onSurf, loose: !!o.exhaustLoose, dmg: o.dmg || 0 }; }) }, dt);
      if ((c.landAudio || 0) > 0.15) this.fx.landing(c.landAudio, st === 'grus');
    }
    this.bottna = 0; c.landAudio = 0; c.shiftEv = 0; c.backfireEv = 0;
  }
  // Kör kontrollhändelser (tangenter / handkontroll / ratt) en gång per bildruta
  controlEvents() {
    for (const a of this.ctl.poll(this.touch)) {
      if (this.state === 'form') { this.formEnd(); continue; }
      if (a === 'up') this.shift(1); else if (a === 'down') this.shift(-1); else if (a === 'cam') this.cycleCam(); else if (a === 'tele') this.toggleTele(); else if (a === 'wiper') this.cycleWiper();
      else if (a === 'reset') { if (this.state === 'run') this.resetCar(this.player); } else if (a === 'pause') this.togglePause();
    }
  }
  input(dt) { const c = this.player, I = this.ctl.state;
    const gas = I.gas, brk = I.brk;
    c.thr += clamp(gas - c.thr, -8 * dt, (I.analogPedals ? 12 : 5) * (c.spec.resp ? 1.6 : 1) * dt); /* resp: motorer med direkt gasrespons */ c.brk += clamp(brk - c.brk, -10 * dt, (I.analogPedals ? 14 : 6) * dt); c.hb = I.hb; c.clutch = I.clutch;
    // Rattens vridhastighet: med tangentbord och handkontroll tar det 1 s från mitten till fullt utslag
    // (fullt vänster → fullt höger = 2 s), även tillbaka mot mitten. En riktig ratt följs direkt (1:1) – där är det
    // förarens händer som bestämmer hur snabbt ratten vrids.
    // (själva vridningen sker i steerRamp() med verklig tid, så den blir exakt även om datorn laggar)
    if (brk && !gas && c.vx < 0.4 && this.state === 'run') c.rev = true; else if (gas || !brk) c.rev = false; }

  // Rattvridning i verkliga sekunder, samma takt som i första versionen av spelet. Riktig ratt följs 1:1.
  steerRamp(realDt) { const c = this.player, I = this.ctl && this.ctl.state; if (!c || !I || c.auto) return;
    if (!(this.state === 'grid' || (this.state === 'run' && !c.finished && !c.retired))) return;
    if (I.wheel) { c.steer = clamp(I.steer, -1, 1); return; }
    // som i första versionen: 3,2/s ut, 5,5/s tillbaka mot mitten, 7/s vid motstyrning åt andra hållet
    const st = clamp(I.steer, -1, 1), rate = st === 0 ? 5.5 : (Math.sign(st) !== Math.sign(c.steer) && c.steer !== 0 ? 7 : 3.2);
    c.steer += clamp(st - c.steer, -rate * realDt, rate * realDt); }

  // ── GUL FLAGG ──────────────────────────────────────────────────────────────────────────────────────────────
  // När en bil står helt stilla på banan (efter ett spinn / en krock) blir det gul flagg. Den gäller bara de sista
  // 30 m bakom den stillastående bilen – inte något framför den. Inom zonen ska man sänka farten med minst 20 km/h
  // (jämfört med farten man kom in i zonen med) inom 5 s, och man får inte köra om. Bryter man mot det blir det B1
  // (saktar inte in), B3 (omkörning) eller B4 (kontakt) – varning, och två varningar i heatet ger svart flagg.
  yellowPosts() { if (this._yp) return this._yp; const trk = this.trk, n = trk.n;
    const list = trk.posts && trk.posts.length ? trk.posts.map((pt, q) => ({ q, name: pt.n, i: trk.locateFull(pt.x, pt.z).i }))
      : [...Array(7)].map((_, q) => ({ q, name: String(q + 1), i: trk.w(Math.round((q + 0.5) * n / 7)) }));
    return (this._yp = list); }
  yellowStep(dt) { const trk = this.trk, n = trk.n, j = trk.joker, posts = this.yellowPosts(), run = this.state === 'run' && this.t > 2;
    const ZL = Math.max(1, Math.round(30 / trk.ds)); // 30 m bakom bilen
    const spun = [];
    for (const c of this.cars) {
      if (!run || c.finished || c.retired) { c.spun = false; c.stillT = 0; continue; }
      const v = Math.hypot(c.vx, c.vy);
      c.stillT = v < 0.5 ? (c.stillT || 0) + dt : 0; // helt stilla (under ~2 km/h)
      if (c.stillT > 1.0) { c.spun = true; c.okT = 0; } else if (c.spun) { c.okT = v > 3 ? (c.okT || 0) + dt : 0; if (c.okT > 1.0) c.spun = false; }
      if (c.spun) { // flaggan viftas på posten närmast före bilen, men zonen är bara 30 m bakom bilen
        const si = trk.w(c.i); let post = posts[0], ad = 1e9;
        for (const pt of posts) { const d = (si - pt.i + n) % n; if (d < ad) { ad = d; post = pt; } }
        spun.push({ c, si, post, len: ZL });
      } }
    this.yZones = spun;
    const zoneOf = c => { let z = null, zd = 1e9; for (const Z of spun) { if (Z.c === c) continue; const b = (Z.si - trk.w(c.i) + n) % n; if (b > 0 && b <= Z.len && b < zd) { zd = b; z = Z; } } return z; };
    // 2) AI-bilarna: minst 20 km/h långsammare i zonen och ingen omkörning
    for (const c of this.cars) { if (c.isPlayer || c.remote) continue; const Z = c.spun ? null : zoneOf(c); if (!Z) { c.yCap = null; c.yz = null; continue; }
      if (c.yz !== Z.c) { c.yz = Z.c; c.yV0 = Math.hypot(c.vx, c.vy); }
      let cap = Math.max(2.5, c.yV0 - 22 / 3.6); for (const o of this.cars) { if (o === c || o.spun || o.retired) continue; const ahead = o.prog - c.prog; if (ahead > 0 && ahead * trk.ds < 16) cap = Math.min(cap, Math.max(1.5, Math.hypot(o.vx, o.vy) - 0.3)); }
      c.yCap = cap; }
    // 3) spelaren
    const p = this.player; if (!p || p.remote || p.spun) { if (p) p.yz = null; return; }
    const Z = zoneOf(p);
    if (!Z) { p.yz = null; return; }
    if (p.yz !== Z.c) { p.yz = Z.c; p.yT0 = this.t; p.yB1 = false; p.yV0 = Math.hypot(p.vx, p.vy) * 3.6; p.yAhead = new Set(this.cars.filter(o => o !== p && o !== Z.c && !o.spun && !o.retired && o.prog > p.prog && zoneOf(o) === Z)); }
    const kmh = Math.hypot(p.vx, p.vy) * 3.6;
    const toCar = ((Z.si - trk.w(p.i) + n) % n) * trk.ds; // m kvar till den stillastående bilen
    if ((this.t - p.yT0 > 5 || toCar < 10) && kmh > p.yV0 - 18 && !p.yB1) { p.yB1 = true; this.giveSanction(p, 'B1', 'Saktar inte in vid gul flagg', 'Hiljentämättä keltaisella lipulla – sänk farten med minst 20 km/h innan du når bilen'); }
    for (const o of p.yAhead) { if (o.spun || o.retired) { p.yAhead.delete(o); continue; }
      if (p.prog > o.prog + 0.5) { p.yAhead.delete(o); this.giveSanction(p, 'B3', 'Omkörning under gul flagg', `Ohitus keltaisella lipulla – du körde om ${escH(o.name)}`); } } }
  yellowHud() { const el = this.$('hYellow'); if (!el) return; const p = this.player, trk = this.trk, n = trk.n, Zs = this.yZones || [];
    if (this.view && this.view.setYellow) this.view.setYellow(new Set(Zs.map(Z => Z.post.q)), this.t);
    let html = '';
    if (p && p.yz) { const Z = Zs.find(z => z.c === p.yz), toCar = Z ? ((Z.si - trk.w(p.i) + n) % n) * trk.ds : 0, left = (this.t - p.yT0 > 5 || toCar < 10) ? 0 : 1, kmh = Math.hypot(p.vx, p.vy) * 3.6, tgt = Math.max(0, p.yV0 - 20), over = kmh > tgt + 2;
      html = `🟨 GUL FLAGG – ${Z ? Z.c.name : ''} står stilla framför<br><small>${left > 0 ? `Sänk till ${Math.round(tgt)} km/h (−20) · <b>${Math.round(toCar)} m</b> kvar` : over ? `<b style="color:#b91c1c">FÖR FORT! max ${Math.round(tgt)} km/h</b>` : `Under ${Math.round(tgt)} km/h ✓`} · ingen omkörning · ${Math.round(kmh)} km/h</small>`;
    } else if (p && !p.spun) { // förvarning när man närmar sig zonen
      for (const Z of Zs) { if (Z.c === p) continue; const d = (Z.si - trk.w(p.i) + n) % n; if (d > 0 && d * trk.ds < 30 + 60) { html = `🟨 GUL FLAGG – bil står stilla ${Math.round(d * trk.ds)} m framför<br><small>Sänk farten med 20 km/h de sista 30 m – ingen omkörning</small>`; break; } } }
    el.hidden = !html; if (html && el.innerHTML !== html) el.innerHTML = html; }

  // Varningskod efter hur kollisionen såg ut (Sääntökirja s. 15): bakifrån rakt = A6, i bakhörnet/snurrar = A1, i sidan = A2,
  // sida mot sida = A3, kilar in framför = A4, ut ur lisälenkkin rakt framför någon = A8
  crashCode(R, O, rIsA) {
    const ea = rIsA ? collide.oa : collide.ob, eo = rIsA ? collide.ob : collide.oa, nx = (rIsA ? 1 : -1) * collide.nx, nz = (rIsA ? 1 : -1) * collide.nz, j = this.trk.joker;
    if (this.useJoker && R.jokerDone && this.t - (R.jokerT || -9) < 4 && Math.abs(((R.i - j.i2 + this.trk.n * 1.5) % this.trk.n) - this.trk.n / 2) < 30)
      return ['A8', 'Ut ur lisälenkkin framför en annan', 'Lisälenkiltä eteen – den som kommer ut ur lisälenkkin har väjningsplikt'];
    const dh = Math.abs(wrapA(R.h - O.h)), lat = Math.abs(-Math.sin(O.h) * nx + Math.cos(O.h) * nz);
    if (ea > 0 && eo < 0) return lat > 0.42 || Math.abs(O.r) > 1.1 ? ['A1', 'Knuff i bakhörnet', 'Takakulmatyöntö – du knuffade en bil i bakhörnet så att den snurrade'] : ['A6', 'Påkörning bakifrån', 'Töniminen / peräänajo – hård påkörning bakifrån'];
    if (dh > 0.6 && ea > 0) return ['A2', 'Påkörning', 'Päälleajo – du körde in i sidan på en annan bil'];
    if (R.prog > O.prog + 0.3) return ['A4', 'Kilade in framför med kontakt', 'Eteenkiilaus – du bytte fil in framför en annan bil och fick kontakt'];
    return ['A3', 'Sidokontakt', 'Kylkikosketus – hård kontakt sida mot sida'];
  }
  // den av två bilar som rör sig i sidled mot den andra (filbyte/press)
  lateralPusher(A, B) {
    const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1, wv = c => [c.vx * Math.cos(c.h) - c.vy * Math.sin(c.h), c.vx * Math.sin(c.h) + c.vy * Math.cos(c.h)];
    const va = wv(A), vb = wv(B), tA = (va[0] * dx + va[1] * dz) / d, tB = -(vb[0] * dx + vb[1] * dz) / d, fa = Math.abs(Math.cos(A.h) * dx + Math.sin(A.h) * dz) / d;
    if (fa > 0.75) return null; // en bakom den andra – inget filbyte
    return tA > tB + 0.8 ? A : tB > tA + 0.8 ? B : null;
  }
  pressStep(A, B, hit) {
    if (collide.type !== 'side' || Math.abs(wrapA(A.h - B.h)) > 0.45 || Math.hypot(A.vx, A.vy) < 8) return;
    const P = this.press ||= new Map(), k = A.name + '|' + B.name, e = P.get(k) || { t: 0, last: -9 };
    e.t = this.t - e.last < 0.3 ? e.t + (this.t - e.last) : 0; e.last = this.t; P.set(k, e);
    if (e.t > 1.3) { e.t = -5; const g = this.lateralPusher(A, B); if (g && !g.remote) this.giveSanction(g, 'A5', 'Pressar en medtävlare', 'Painaminen – du pressade en annan bil sida mot sida'); }
  }

  giveSanction(c, code, title, desc) {
    if (this.t - (c.lastWarn || -9) < 3.0) return;
    c.lastWarn = this.t;
    c.warnCount++;
    if (!c.sanction) { c.sanction = code; c.sanctionT = this.t; }
    else if (!c.sanction.includes(code)) c.sanction += ' ' + code;
    if (c.isPlayer) {
      if (c.warnCount >= 2) {
        this.msg(`SVART FLAGG (${code})<br><small>${title} – 2 varningar i heatet, du placeras sist!</small>`, 3.4, 'warn');
        setTimeout(() => this.endLocal(), 2200);
        this.state = 'flag';
      } else {
        this.msg(`VAROITUS ${code}: ${title}<br><small>${desc} (varning = sist i heatet!)</small>`, 3.4, 'warn');
      }
    }
  }

  // ---------- Formation före start: bilarna rullar fram till sina startrutor medan skylten visar banan och topp 3 banrekord ----------
  formInit(cfg) {
    const trk = this.trk;
    this.form = !!(!cfg.replay && !cfg.intro && !this.net && cfg.settings?.formation !== false && this.R); this.formCard(cfg);
    if (!this.form) { if (this.R && !cfg.replay && !cfg.intro) { this.cardT = 4.5; this.$('hForm').hidden = false; } return; } // online: bara skylten under startljusen
    this.state = 'form'; this.formT = 0; this.formDur = 7.5; this.cardT = 0;
    for (const c of this.cars) { const D = (20 + c.slot * 5 + Math.random() * 3) / trk.ds; c.fg = { x: c.x, z: c.z, h: c.h, i: c.i, pf: c.pf, prog: c.prog, f: c.pf, D, dur: 5.2 + c.slot * 0.25 }; }
    // med depåplan: bilarna står vid sina team och kör i kö (främre startled först) via depåvägen upp på startsträckan
    this.formDepot = !!(this.exit?.field && this.cars.every(c => c.pit != null));
    if (this.formDepot) { this.formDur = 150;
      [...this.cars].sort((a, b) => a.slot - b.slot).forEach((c, k) => { const loc = trk.locateFull(c.x, c.z), S = this.exit.slots[c.pit];
        c.x = S.x; c.z = S.z; c.h = S.h; c.vx = c.vy = 0;
        if (!startForm(c, trk, this.exit, k + 1, c.pit, { f: loc.i + loc.f, lat: loc.lat })) { this.formDepot = false; }
      });
      if (this.formDepot) { const tot = formKo([...this.cars].sort((a, b) => a.slot - b.slot), this.exit); // vem som får köra ut när
        // visningen börjar när kön redan är i gång, så att den tar ungefär 50 s – men aldrig efter att spelarens bil har börjat backa ut
        let f = Math.min(tot - 50, this.player.exit.wait - 1.5); for (; f > 0; f -= 1 / 30) stepExit(this.cars, this.exit, 1 / 30); }
      if (!this.formDepot) for (const c of this.cars) delete c.exit; }
    this.$('hForm').hidden = false; this.formStep(0);
    this.kForm = e => { if (e.button === 2) return; if (this.state === 'form' && !this.paused && !this.dead && !(e.code === 'Escape' && this.spectate)) { if (e.preventDefault && e.type === 'keydown') e.preventDefault(); this.formEnd(); } };
    window.addEventListener('keydown', this.kForm); this.host.addEventListener('pointerdown', this.kForm);
  }
  formStep(dt) {
    const trk = this.trk; this.formT += dt;
    if (this.formDepot) { const kvar = this.player.exit?.phase === 'parked' && this.formT > 40 ? 2 : 1; /* spelaren står på plats: de sista bilarna skyndar sig */ for (let q = 0; q < kvar; q++) stepExit(this.cars, this.exit, dt); this.pathKin(dt); if (this.cars.every(c => c.exit?.phase === 'parked') || this.formT > this.formDur) this.formEnd(); return; }
    for (const c of this.cars) { const F = c.fg; if (!F) continue; const u = clamp(this.formT / F.dur, 0, 1), e = 1 - (1 - u) * (1 - u), f = F.f - F.D * (1 - e);
      const [x, z, h] = trk.point(f, c.lat), v = 2 * F.D * trk.ds * (1 - u) / F.dur; // farten bromsas jämnt ner till 0 i startrutan
      c.x = x; c.z = z; c.h = h; c.vx = v; c.vy = 0; c.r = 0; c.i = trk.w(Math.round(f)); c.wspin = (c.wspin || 0) + v / 0.31 * dt;
      c.rpm = c.spec.idle + v * 85; c.gear = 1; c.thr = u < 0.75 ? 0.14 : 0; c.brk = u > 0.72 && u < 1 ? 0.45 : 0; }
    if (this.formT >= this.formDur) this.formEnd();
  }
  formEnd() {
    if (this.state !== 'form') return;
    for (const c of this.cars) { const F = c.fg; delete c.exit; if (!F) continue; c.x = F.x; c.z = F.z; c.h = F.h; c.i = F.i; c.pf = F.pf; c.prog = F.prog; c.vx = c.vy = c.r = 0; c.thr = 0; c.brk = 0; c.steer = 0; c.rpm = c.spec.idle; delete c.fg; }
    this.state = 'grid'; this.gridT = 0; this.cardT = 2.2; this.camH = this.player.h;
    window.removeEventListener('keydown', this.kForm); this.host.removeEventListener('pointerdown', this.kForm);
  }
  // skylten: banans namn, adress och fakta + topp 3 banrekord (global topplista + ditt eget bästa varv)
  formCard(cfg) {
    const t = this.trk, sf = { grus: 'Grus', asfalt: 'Asfalt', is: 'Is' }, wx = { sol: '☀️ Sol', mulet: '☁️ Mulet', regn: '🌧 Regn', sno: '🌨 Snöfall', dimma: '🌫 Dimma' };
    const recs = (typeof cfg.recs === 'function' ? cfg.recs() : cfg.recs) || [], md = ['🥇', '🥈', '🥉'];
    const key = JSON.stringify(recs) + !!this.formDepot; if (key === this.cardKey) return; this.cardKey = key;
    this.$('hForm').innerHTML = `<span class="fc-kick">${this.form ? (this.formDepot ? 'FORMATION · BILARNA KÖR FRÅN DEPÅN TILL START' : 'FORMATION · BILARNA KÖR FRAM TILL START') : 'STARTEN'}</span><h2>${t.name}</h2>${t.addr ? `<p class="fc-addr">${t.addr}</p>` : ''}
      <div class="fc-facts"><span>${sf[t.surface] || t.surface}</span><span>${Math.round(t.len)} m</span><span>${cfg.laps} varv</span>${this.useJoker ? '<span>Lisälenkki</span>' : ''}<span>${wx[cfg.weather] || wx.sol}</span></div>
      <div class="fc-rec"><b>BANREKORD</b>${recs.length ? recs.map((r, k) => `<div class="${r.me ? 'me' : ''}"><i>${md[k]}</i><span>${fmtTime3(r.t)}</span><em>${String(r.name).replace(/[<>&]/g, '')}</em></div>`).join('') : '<p>Inga banrekord ännu – sätt det första!</p>'}</div>
      ${this.form ? '<small class="fc-skip">Tryck på valfri tangent eller skärmen för att hoppa över</small>' : ''}`;
  }

  // Per hjul: hjulspåren (fördjupa, sjunka ner, dras in mot spårets botten) och – med extrem fysik – hjulets eget underlag,
  // gupp, vattenplaning och greppfaktor (temperatur, tryck, slitage). Hjul 0 vänster fram, 1 höger fram, 2 vänster bak, 3 höger bak.
  wheelStep(c, dt) {
    const R = this.ruts, X = c.X; if (!R && !X) return;
    const trk = this.trk, loc = trk.locate(c.x, c.z, c.i, 3), i = loc.i, s0 = (i + loc.f) * trk.ds, lat0 = loc.lat;
    const TX = trk.TX[i], TZ = trk.TZ[i], NX = trk.NX[i], NZ = trk.NZ[i], ch = Math.cos(c.h), sh = Math.sin(c.h), L = (c.spec.wb || 2.6) / 2, W = 0.75;
    const la = -sh * TX + ch * TZ, ll = -sh * NX + ch * NZ, e = 0.12, v = Math.hypot(c.vx, c.vy), ground = (c.airY || 0) <= 0.02;
    const st = trk.surfTypeAt ? trk.surfTypeAt(i) : trk.surface, soft = st !== 'asfalt', sk = soft ? (st === 'is' ? 0.3 : 1) : 0.12; // asfalt: bara svarta gummistreck, inga fåror
    const dep = R && this.rutDep && ground && v > 0.4 && (this.state === 'run' || this.state === 'flag')
      ? RUT_PASS * sk * (this.wet ? 1.5 : 1) * (c.onSurf ? 1 : 1.3) * Math.sqrt((c.spec.mass || 1150) / 1150) * (1 + Math.min(1, (Math.abs(c.vy) + (c.slip || 0) * 6) / 5) * 0.8) * v * dt / R.AL : 0;
    const W4 = c.rutW || (c.rutW = [0, 0, 0, 0]); let sum = 0, gs = 0;
    let base = 0, offF = 0; if (X) { const sp = c.spec; offF = 0.72 + 0.12 * (sp.susp || 0); base = trk.surfAt(i).mu * (c.onSurf ? 1 : offF) * (sp.surfK ? sp.surfK[st] || 1 : 1); c.wRoad ||= [0, 0, 0, 0]; c.wSt ||= ['grus', 'grus', 'grus', 'grus']; X.aqF = 0; }
    for (let k = 0; k < 4; k++) { const a = k < 2 ? L : -L, b = k & 1 ? W : -W, ox = ch * a - sh * b, oz = sh * a + ch * b, s = s0 + ox * TX + oz * TZ, lat = lat0 + ox * NX + oz * NZ;
      const d = R ? R.sample(s, lat) : 0;
      if (R) { W4[k] = soft ? d : 0; sum += d; gs += (R.sample(s + e * la, lat + e * ll) - R.sample(s - e * la, lat - e * ll)) / (2 * e); if (dep && (soft || d < 0.22)) R.stamp(s, lat, dep); }
      if (X) { const ik = trk.w(Math.round(s / trk.ds)), stk = trk.surfTypeAt(ik), on = trk.onSurface(ik, lat), sf = trk.surfAt(ik), sp = c.spec;
        c.wSt[k] = stk; c.wRoad[k] = bumpAt(s, lat, on ? ROUGH[stk] || ROUGH.grus : ROUGH.off) - (stk !== 'asfalt' ? d * RUT_MAX * 0.85 : 0);
        const rel = base > 0 ? sf.mu * (on ? 1 : offF * (this.wet ? 0.8 : 1)) * (sp.surfK ? sp.surfK[stk] || 1 : 1) / base : 1; // utanför vägen i regn: lera
        // vattenplaning: vatten i pölar på asfalten och i djupa hjulspår på grus; däck med lite mönster och lågt tryck flyter upp tidigare
        const water = this.wet ? (stk === 'asfalt' ? puddleAt(s, lat) : stk === 'grus' ? Math.max(0, d - 0.25) * 1.2 : 0) : 0;
        const vAq = 21 * (0.65 + 0.7 * (1 - (k < 2 ? c.tireWearF : c.tireWearR) / 100)) * Math.sqrt((sp.press ?? 2) / 2), aq = water > 0 ? Math.min(1, water) * clamp((v - vAq) / 7, 0, 1) : 0;
        if (k < 2) X.aqF = Math.max(X.aqF, aq);
        X.wG[k] = xpGrip(c, k, clamp(rel, 0.3, 2.5), aq, stk !== 'asfalt' ? 1 + 0.1 * clamp((d - 0.1) / 0.5, 0, 1) : 1); }
    }
    if (!R) return;
    if (!soft) { c.rutD = 0; c.rutG = 1; return; }
    const dm = sum / 4; c.rutD = dm; c.rutG = X ? 1 : 1 + 0.1 * Math.min(1, Math.max(0, (dm - 0.1) / 0.5)); // extrem fysik: spårgreppet räknas per hjul
    if (ground && dm > 0.02) c.vy += clamp(G * 0.55 * RUT_MAX * gs / 4, -2.8, 2.8) * dt; // in mot spårets botten (lutningen på spårets väggar)
  }
  // hård smäll i vallen: ett hörn av fjädringen kan ta skada, frontsmällar kan skada turbon
  xpHit(c, hit) {
    const X = c.X, k = Math.random() < 0.6 ? (Math.random() < 0.5 ? 0 : 1) : (Math.random() < 0.5 ? 2 : 3);
    X.dmg[k] = Math.min(1, X.dmg[k] + (hit - 5) * 0.07); if (X.tqNA && hit > 7 && k < 2) X.turboDmg = Math.min(1, X.turboDmg + (hit - 7) * 0.05);
  }
  // Extrem fysik: händelser som föraren ska märka (bottning, vattenplaning, varm koppling, turbo- och fjädringsskador)
  xpEvents(c) {
    const X = c.X; if (!X) return;
    if (c.bottomEv) { const e = c.bottomEv; c.bottomEv = 0; this.bottna = Math.max(this.bottna || 0, e); this.shake = Math.max(this.shake || 0, Math.min(1, e / 3.5)); if (e > 1.6 && this.t - (this.botT || -9) > 2) { this.botT = this.t; this.msg('BOTTNADE!<br><small>Fjädringen slog i botten</small>', 1.1, 'warn'); } }
    const dmax = Math.max(...X.dmg); if (dmax > 0.3 && !X.dmgMsg) { X.dmgMsg = 1; this.msg('FJÄDRINGEN SKADAD<br><small>Ett hjul fjädrar fel – bilen blir orolig på gupp</small>', 2.6, 'warn'); }
    if (X.aqF > 0.4 && this.t - (this.aqT || -9) > 4) { this.aqT = this.t; this.msg('VATTENPLANING!<br><small>Framhjulen flyter – släpp gasen</small>', 1.4, 'warn'); }
    if (X.clT > 255 && !X.clMsg) { X.clMsg = 1; this.msg('KOPPLINGEN SLIRAR<br><small>För varm – den tar inte hela kraften</small>', 2.4, 'warn'); } else if (X.clT < 200) X.clMsg = 0;
    if (X.tqNA && X.turboDmg > Math.max(0.25, (X.tD0 || 0) + 0.05) && !X.tbMsg) { X.tbMsg = 1; this.msg('TURBON TAR SKADA<br><small>Motorn är för varm – laddtrycket sjunker</small>', 2.6, 'warn'); }
  }

  step(dt) {
    const trk = this.trk, n = trk.n, p = this.player;
    if (this.state === 'form') { this.formStep(dt); return; }
    if (this.intro && this.state !== 'grid') this.introTick(dt);
    for (const c of this.cars) if (c.sb && c.sb.step(dt) && c.isPlayer) this.sbEffects(c); // mjukkroppen svänger ut efter smällar
    if (this.state === 'grid') {
      this.gridT += dt; this.input(dt);
      if (this.net) { // gemensam start: värden skickar en klocktid, lamporna räknar ner mot den
        const g = this.net.goAtFor(this.heatId);
        if (g && !this.goWall) { this.goWall = g; this.gridT = 0; this.goAt = Math.max(0.9, (g - this.net.now()) / 1000); this.msg('Alla klara – se på startljusen!', 1.4);
          let hh = 0; for (const ch of String(this.heatId)) hh = (hh * 31 + ch.charCodeAt(0)) >>> 0; this.lightDur = 1.5 + (hh % 1000) / 2000; } // samma tändningstid hos alla (1,5–2 s)
        if (this.goWall) this.gridT = this.goAt - (this.goWall - this.net.now()) / 1000;
      }
      if (this.gridT >= this.goAt) { this.state = 'run'; if (this.feed && this.gridT - this.goAt > 2) this.msg('📡 LIVE', 1.2, 'go'); else this.msg('KÖR! 🏁', 1.2, 'go'); if (this.intro) this.introShow(); }
      else {
        for (const c of this.cars) if (!c.isPlayer) { c.thr = 0; c.brk = 1; }
        if (this.feed) { for (const c of this.cars) if (c.remote) this.netCar(c, dt); return; } // Race just nu: bilarna står (eller kör formation) där sändaren har dem
        if (p.auto) { p.thr = 0; return; }
        if (!p.jump && !this.intro && Math.hypot(p.x - this.startPos[0], p.z - this.startPos[1]) > 0.35) {
          p.jump = true;
          this.msg('LI – TJUVSTART!<br><small>Bilen rörde sig före startljuset → straff, placeras efter förare utan straff</small>', 3.4, 'warn');
        }
        phys(p, dt, trk); trackStep(p, trk, 0, this.useJoker); return;
      }
    }
    if (this.state !== 'run' && this.state !== 'flag') return;
    if (this.feed) this.t = Math.max(0, (this.net.now() - this.goWall) / 1000); // Race just nu: sändarens klocka (följer med om sändaren pausar eller hackar)
    else if (this.net) this.t = Math.max(this.t, (this.net.now() - this.goWall) / 1000); else this.t += dt;
    const vk = VAKT.get(this); if (vk && !vk.on) { vk.on = 1; vk.start(); vk.step(p, 0, 0); }
    if (vk) vk.step(p, this.t, dt); // anticheat: körlinjen är beviset
    for (const c of this.cars) {
      if (c.remote) { this.netCar(c, dt); continue; }
      if (c.exit) continue; // har gått i mål och kör ut på utkörningsvägen (exitStep)
      if (c.isPlayer) {
        if (this.state === 'run' && !c.finished && !c.retired) {
          if (c.auto) aiDrive(c, this, dt); else this.input(dt);
        } else { c.thr = 0; c.brk = 0.55; c.steer *= 0.95; c.hb = 0; }
      } else if (!c.finished && !c.retired) aiDrive(c, this, dt);
      else { c.thr = 0; c.brk = 0.45; }

      if (c.valt) this.valtTick(c, dt); else phys(c, dt, trk);
      if (c.hitT > 0) c.hitT -= dt;
      c.vx -= G * (c.slope || 0) * dt;
      c.gripF = c.X ? 1 : 1 - (c.tireWearF + c.tireWearR) * 0.0011; // extrem fysik: slitaget räknas per axel i greppet per hjul
      const lapBefore = Math.floor(c.prog / n);
      const vIn = Math.hypot(c.vx, c.vy); // farten precis innan en eventuell träff i vallen
      let hit = trackStep(c, trk, this.t, this.useJoker);
      if (c.cheat) { c.cheat = null; if (c.isPlayer && !this.intro && !c.auto && !c.finished && !c.retired) { this.cheatOut(); return; } } // kilade lisälenkkin
      if (!c.valt && !this.intro && this.state !== 'grid' && !c.finished && valtCheck(c, dt, trk.surfTypeOf ? trk.surfTypeOf(c) : trk.surface, trk)) c.offT = 0;
      this.wheelStep(c, dt);
      if (c.X) { xpThermal(c, dt, this.wet); if (c.isPlayer) this.xpEvents(c); }

      if (c.coneEvent === 'down') {
        c.coneEvent = '';
        this.msg('Li – KÖRDE PÅ KONEN I LISÄLENKKI!<br><small>Kör mellan konerna → flyttas sist av målgångna</small>', 3.2, 'warn');
      } else if (c.coneEvent === 'outside') {
        c.coneEvent = '';
        this.msg('Li – KÖRDE UTANFÖR KONEN!<br><small>Lisälenkkin ska köras mellan konerna i början och slutet → flyttas sist av målgångna</small>', 3.2, 'warn');
      } else if (c.coneEvent === 'jIn' || c.coneEvent === 'jOut') {
        const inn = c.coneEvent === 'jIn'; c.coneEvent = '';
        this.msg(inn ? 'Li – KÖRDE IN I LISÄLENKKIN FEL VÄG!<br><small>In i lisälenkkin bara vid infarten (mellan konerna) → flyttas sist av målgångna</small>'
          : 'Li – KÖRDE UT UR LISÄLENKKIN FÖRE UTFARTEN!<br><small>Ut ur lisälenkkin bara vid utfarten (mellan konerna) → flyttas sist av målgångna</small>', 3.4, 'warn');
      }

      { const v = Math.hypot(c.vx, c.vy), st = trk.surfTypeOf ? trk.surfTypeOf(c) : trk.surface; // lera/smuts byggs upp: grus, regn och terräng ger mest
        c.mud = Math.min(1, (c.mud || 0) + Math.min(1, v / 28) * (st === 'asfalt' ? 0.15 : st === 'is' ? 0.25 : 1) * (this.wet ? 3.2 : 1) * (c.offRoad ? 2.5 : 1) * (1 + Math.abs(c.vy) * 0.08) * dt * 0.0045); }
      // utanför vägen: räkna ner 3 → 0 och flytta sedan bilen till mitten av vägen
      if (this.state === 'run' && !c.finished && !c.retired && !c.remote && !c.kaato && !c.valt) {
        if (c.offRoad) { if (c.offProg == null) { c.offProg = c.prog; c.offDist = 0; } c.offDist += Math.hypot(c.vx, c.vy) * dt;
          c.offT = (c.offT || 0) + dt; if (c.offT >= 3) { c.offT = 0; c.offProg = null; this.resetCar(c, true); if (c.isPlayer) this.msg('Tillbaka på vägens mitt', 1.4); } }
        else { if (c.offProg != null && (c.prog - c.offProg) * trk.ds > c.offDist + 6) { // genväg genom terrängen: kom längre fram än man körde → stoppas
            c.vx = c.vy = c.r = 0; if (c.isPlayer) this.msg('GENVÄG!<br><small>Du kortade banan utanför vägen – bilen stoppas</small>', 2.4, 'warn'); }
          c.offT = 0; c.offProg = null; }
      }
      if (c.offHit && !(vIn > 150 / 3.6 && hit > 4)) hit = 0; // mjuk kant: ingen smäll – bara in i vallen i över 150 km/h ger kaato
      if (hit > 2.5 && c.isPlayer) {
        this.damage(hit * hit * 0.11, true); if (c.X && hit > 5) this.xpHit(c, hit);
        if (hit > vIn * 0.5) this.noseHit(c, hit); // rakt in i vallen
        this.crash(hit * 0.85);
        // in i vallen i över 150 km/h: bilen kastas upp och rullar (js/valt.js)
        if (vIn > 150 / 3.6 && hit > 4 && this.state === 'run') { const sg = Math.sign(c.vy) || (Math.random() < 0.5 ? -1 : 1); startValt(c, { om: sg * (2.6 + Math.random() * 2.2), vup: Math.min(5, 1.6 + hit * 0.22), mu: 2 }); }
      }

      // Sektorer & varvtid
      if (c.isPlayer && c.prog > 0) {
        const lapFrac = ((c.prog % n) + n) % n / n;
        const sec = lapFrac < 0.333 ? 0 : lapFrac < 0.666 ? 1 : 2;
        if (sec > c.curSec) { c.sectors[c.curSec] = this.t - c.secT; c.secT = this.t; c.curSec = sec; }
      }
      if (c.isPlayer && this.cfg.mode === 'time' && this.state === 'run') this.ghostRec(c);
      const lapNow = Math.floor(c.prog / n);
      if (lapNow > lapBefore && lapNow >= 1) {
        const lt = this.t - c.lastLapT; c.lastLapT = this.t; c.laps.push(lt); if (lt < c.bestLap) c.bestLap = lt; if (c.isPlayer) VAKT.get(this)?.lap(lt, this.t);
        if (c.isPlayer && this.cfg.mode === 'time') this.ghostLap(lt);
        if (c.isPlayer) { c.sectors[2] = this.t - c.secT; c.secT = this.t; c.curSec = 0; }
        if (c.isPlayer && lapNow < this.cfg.laps) this.msg(`Varv ${lapNow}: ${fmtTime(lt)}`, 1.8);
        // introduktionen: bilen går i mål först när sista steget (Kör i mål) är aktivt – oavsett hur många varv det tog att komma dit
        const introAt = this.intro && c.isPlayer ? (this.intro.i >= INTRO.length - 1 ? 1 : -1) : 0;
        if ((introAt > 0 || (introAt === 0 && lapNow >= this.cfg.laps)) && !c.finished) { c.finished = true; c.finishT = this.t; if (c.isPlayer) this.flagDown(); if (this.exit) startExit(c, trk, this.exit, ++this.exitN, c.pit); }
      }
      if (c.jokerDone && c.jokerLap == null) c.jokerLap = Math.floor(Math.max(0, c.prog) / n) + 1;
      if (lapNow > lapBefore && c.finished) { for (const o of this.cars) if (o !== c) (c.behind = c.behind || {})[this.cars.indexOf(o)] = Math.max(0, (this.cfg.laps * n - o.prog) * trk.ds); }
      if (c.isPlayer && this.useJoker && c.jokerDone && !c.jokerShown) {
        c.jokerShown = true;
        this.msg(c.coneDown ? (c.liWhy === 'cut' ? 'LISÄLENKKI KÖRD (men fel in/ut → Li)' : 'LISÄLENKKI KÖRD (men keila kaatui → Li)') : 'LISÄLENKKI KÖRD ✓', 1.8, c.coneDown ? 'warn' : 'go');
      }
      // Motorvärme, däcktemperatur och slitage (spelaren)
      if (c.isPlayer) {
        const ri = clamp(c.rpm / 500, 0, c.cool.length - 1.001), i0 = ri | 0, q = (c.cool[i0] + (c.cool[i0 + 1] - c.cool[i0]) * (ri - i0)) * c.thr * (c.spec.heatK || 1); // heatK: motorer som är kända för att bli varma
        const v = Math.abs(c.vx), cap = c.spec.cool * (c.temp - 20) / 80 * (0.5 + 0.5 * Math.min(1, v / 18)) * (c.radLeak ? 0.4 - 0.15 * Math.min(1, (c.leakT = (c.leakT || 0) + dt) / 150) : 1) * (c.hg ? 0.7 : 1) + Math.max(0, c.temp - 115) * 1.2; // läcka: vattnet tar slut efter hand; över 115 °C kokar det och tar med sig värme
        c.temp += (q - cap) / 24 * dt; c.temp = Math.max(c.temp, 70); this.strain(c, dt);
        const mg = c.marg[i0]; if (mg < 0 && c.thr > 0.8) this.damage(-mg * 0.9 * dt, false, true);
        if (c.temp > 126) this.damage(1.2 * dt, false, true);
        c.pow = (1 - clamp((c.dmg - 40) / 60, 0, 1) * 0.25) * (c.temp > 115 ? Math.max(0.6, 1 - (c.temp - 115) * 0.025) : 1) * (c.hg ? 0.72 : 1);
        // Växellådor ur drivlineregistret har en gräns för vridmomentet: över den slits lådan sönder under loppet (växlar försvinner)
        if (c.spec.boxCap && c.thr > 0.3 && c.shiftT <= 0) { const Te = c.tq(c.rpm) * c.thr * (c.pow || 1);
          if (Te > c.spec.boxCap * 1.05) { const before = c.gearLoss || 0; c.gearDmg = Math.min(100, (c.gearDmg || 0) + (Te / (c.spec.boxCap * 1.05) - 1) * 3.75 * dt); c.gearLoss = c.gearDmg >= 80 ? 2 : c.gearDmg >= 45 ? 1 : 0;
            if (!c.boxWarn && c.gearDmg > 12) { c.boxWarn = 1; this.msg(`VÄXELLÅDAN KNASTRAR<br><small>${c.spec.boxName} klarar ${c.spec.boxCap} Nm – motorn ger ${Math.round(Te)} Nm</small>`, 2.8, 'warn'); }
            if (c.gearLoss > before) this.msg(`VÄXELLÅDAN GAV VIKA<br><small>För mycket vridmoment – ${c.spec.gears.length - c.gearLoss + 1}:an går inte i längre</small>`, 2.8, 'warn'); } }
        // Volkov Ysikymppi: vissa lådor har problem med trean – den hoppar ibland ur under hård belastning
        if (c.spec.pop3 && c.gear === 3 && c.thr > 0.85 && c.shiftT <= 0 && Math.random() < dt * 0.02) { c.shiftT = 0.55; this.msg('TREAN HOPPADE UR!<br><small>Känd svaghet hos Volkov Ysikymppi</small>', 1.8, 'warn'); }
        // Däcktemp & bränsle
        const slideHeat = Math.abs(c.vy) * 0.8 + c.slip * 12;
        const tgtF = 55 + slideHeat + Math.abs(c.steer) * 8, tgtR = 52 + slideHeat + (c.spec.drv === 'rwd' ? c.thr * 10 : 3);
        if (!c.X) { c.tireTemp[0] += (tgtF - c.tireTemp[0]) * dt * 0.8; c.tireTemp[1] += (tgtF - c.tireTemp[1]) * dt * 0.8;
        c.tireTemp[2] += (tgtR - c.tireTemp[2]) * dt * 0.8; c.tireTemp[3] += (tgtR - c.tireTemp[3]) * dt * 0.8;
        if (this.cfg.settings?.tyreModel) { // avancerad däckmodell: greppet beror på däckens temperatur (fönster ca 58–98 °C, lågt tryck = varmare) och bromsarna kan blekna
          const pr = c.spec.press ?? 2.0, heatK = 1 + 0.5 * Math.max(0, 2 - pr) - 0.25 * Math.max(0, pr - 2);
          for (let w = 0; w < 4; w++) c.tireTemp[w] += (c.tireTemp[w] - (w < 2 ? 55 : 52)) * (heatK - 1) * dt * 0.8;
          const g = T => clamp(1 - 0.004 * Math.max(0, 58 - T) - 0.006 * Math.max(0, T - 98), 0.82, 1);
          c.tgF = g((c.tireTemp[0] + c.tireTemp[1]) / 2); c.tgR = g((c.tireTemp[2] + c.tireTemp[3]) / 2); c.fade = 1 - clamp((c.brakeTemp - 280) * 0.002, 0, 0.25);
        }
        c.brakeTemp += ((60 + c.brk * 260) - c.brakeTemp) * dt * 1.5; } // extrem fysik: xpThermal sköter däck och bromsar för alla bilar
        // Däckslitage: sladd, hjulspinn och låsning sliter mest, asfalt mer än grus, is nästan inget. Slitna däck ger sämre grepp.
        { const st = trk.surfTypeOf ? trk.surfTypeOf(c) : trk.surface, k = st === 'asfalt' ? 1.5 : st === 'is' ? 0.25 : 1, sp = Math.min(1, Math.abs(c.vx) / 25), drvF = c.spec.drv === 'fwd';
          c.tireWearF = Math.min(100, c.tireWearF + k * (c.spec.tyreWear || 1) * (0.05 * sp + Math.abs(c.vy) * 0.05 + Math.abs(c.steer) * sp * 0.10 + (drvF ? c.slip * 0.9 : 0) + (c.lock ? 0.7 : 0)) * dt);
          c.tireWearR = Math.min(100, c.tireWearR + k * (c.spec.tyreWear || 1) * (0.04 * sp + Math.abs(c.vy) * 0.07 + (drvF ? 0 : c.slip * 0.9) + (c.hb ? 0.8 : 0)) * dt); }
        c.fuelKg = Math.max(1.0, c.fuelKg - 0.008 * c.thr * dt);
      }
    }

    if (this.state === 'run' && this.t > 15 && this.cfg.settings?.mechDmg !== false && !this.intro) for (const c of this.cars) { if (c.isPlayer || c.remote || c.hg || c.finished || c.retired) continue; // motståndarna: läckande kylare kokar till slut, och någon gång ger en motor upp ändå
      if (c.radLeak) { c.leakT = (c.leakT || 0) + dt; c.hgMax ??= 70 + Math.random() * 130; if (c.leakT > c.hgMax) this.blowHead(c); } else if (Math.random() < dt / 7000) this.blowHead(c); }
    if (this.exit) this.exitStep(dt);
    // Bil mot bil + varningskoder
    for (let a = 0; a < this.cars.length; a++) for (let b = a + 1; b < this.cars.length; b++) {
      const A = this.cars[a], B = this.cars[b]; if (A.exit || B.exit) continue; // bilar på utkörningsvägen krockar inte
      const near = 4.5 + ((A.spec.len || 4.4) + (B.spec.len || 4.4)) / 4; if (Math.abs(A.x - B.x) > near || Math.abs(A.z - B.z) > near) continue; // bussen är längre
      let rm = null, sv;
      if (this.net) {
        if (A.remote && B.remote) continue; if (A.lost || B.lost) continue;
        const parked = c => (c.finished || c.retired) && Math.abs(c.vx) < 2; if (parked(A) || parked(B)) continue; // målgångna/brutna bilar spökar inte banan
        rm = A.remote ? A : B.remote ? B : null; if (rm) sv = [rm.x, rm.z, rm.h, rm.vx, rm.vy, rm.r];
      }
      const vyA = A.vy, vyB = B.vy, hit = collide(A, B);
      if (hit > 4 && this.state === 'run' && !this.intro) { A.hitT = B.hitT = 0.9; /* hård smäll: bilen får snurra fritt en stund */ if (!A.remote) valtHit(A, A.vy - vyA); if (!B.remote) valtHit(B, B.vy - vyB); }
      if (rm) [rm.x, rm.z, rm.h, rm.vx, rm.vy, rm.r] = sv; // den andres bil flyttas bara av sin egen dator
      if (hit > 0.12 && (A === this.player || B === this.player)) this.scr = Math.max(this.scr || 0, clamp(0.12 + hit * 0.10 + Math.hypot(A.vx - B.vx, A.vy - B.vy) * 0.03, 0, 0.8));
      if (hit > 1.0 && this.view?.emitSparks) {
        const mx = (A.x + B.x) * 0.5, mz = (A.z + B.z) * 0.5, my = Math.max(A.y || 0, B.y || 0) + 0.55;
        const chA = Math.cos(A.h), shA = Math.sin(A.h), mvx = (A.vx * chA - A.vy * shA) * 0.5, mvz = (A.vx * shA + A.vy * chA) * 0.5;
        this.view.emitSparks(mx, my, mz, Math.min(1.5, hit / 5.5), mvx, mvz);
      }
      if (hit > 2 && !A.isPlayer && !B.isPlayer) this.farImpact(A, B, hit);
      if (hit > 1.2 && (A.isPlayer || B.isPlayer)) {
        this.damage(hit * hit * 0.09, true); this.crash(hit);
      }
      if (hit > 2 && this.state === 'run') { const fr = collide.front === 'A' ? A : collide.front === 'B' ? B : null; // B4: kontakt under gul flagg
        if (fr && fr.isPlayer && !fr.remote && fr.yz) this.giveSanction(fr, 'B4', 'Kontakt under gul flagg', 'Kontakti keltaisella lipulla – du körde på en bil inom gulflaggzonen'); }
      if (hit > 5 && this.state === 'run') { const dx = B.x - A.x, dz = B.z - A.z, dd = Math.hypot(dx, dz) || 1; if ((dx * Math.cos(A.h) + dz * Math.sin(A.h)) / dd > 0.75) this.noseHit(A, hit); if (-(dx * Math.cos(B.h) + dz * Math.sin(B.h)) / dd > 0.75) this.noseHit(B, hit); }
      if (hit > 0.8 && this.state === 'run') this.pressStep(A, B, hit); // A5: långvarig press sida mot sida
      if (hit > 3 && this.state === 'run' && this.t < 4) { const g = this.lateralPusher(A, B); if (g && !g.remote) this.giveSanction(g, 'A7', 'Störande filbyte i starten', 'Häiritsevä kaistanvaihto – du bytte fil in i en annan bil i starten'); }
      if (hit > 6.5 && this.state === 'run') { // hård kollision i hög hastighet (liten knuff i låg fart ger inget straff) – koden beror på hur det small
        const rammer = collide.front === 'A' ? A : collide.front === 'B' ? B : null, other = rammer === A ? B : A;
        if (rammer && !rammer.remote && this.t >= 4 && Math.hypot(rammer.vx, rammer.vy) > 12 && (collide.type === 'rear' || Math.hypot(rammer.vx, rammer.vy) > Math.hypot(other.vx, other.vy) + 4)) this.giveSanction(rammer, ...this.crashCode(rammer, other, rammer === A));
        if (hit > 3) { for (const X of [A, B]) if (!X.isPlayer && !X.remote) X.dmg = Math.min(100, (X.dmg || 0) + hit * hit * 0.09 * X.spec.dmg); }
      }
    }

    if (p.dmg >= 100 && !p.retired && this.state === 'run') {
      p.retired = true; this.state = 'flag';
      this.msg('K – KESKEYTTÄNYT<br><small>Bilen höll inte – stanna vid STOP-märket!</small>', 3.2, 'warn');
      setTimeout(() => this.endLocal(), 2200);
    }
    if (this.net) return;
    if (this.spectate && this.state === 'run' && this.endAt === undefined) {
      let first = Infinity; for (const c of this.cars) if (c.finished && c.finishT < first) first = c.finishT;
      if (this.cars.every(c => c.finished || c.retired)) this.endAt = this.t + 2; else if (this.t > first + (this.net ? 32 : 60)) this.endAt = this.t;
    }
    if (this.spectate && this.endAt !== undefined && this.t >= this.endAt) return this.finish();
    this.yellowStep(dt);
    const exWait = p.exit && !(p.exit.phase === 'parked' && this.t - (this.exitPark ?? this.t) > 1.5) && !this.exitSkip && this.t - (this.flagT ?? this.t) < 100; // spelarens bil kör ut, stannar hos funktionären och kör till teamets depåplats
    if (this.state === 'flag' && this.flagT !== undefined && !exWait && this.t - this.flagT > (this.cfg.mode === 'time' || p.retired || this.cars.every(c => c.finished || c.retired) ? 3 : 45)) this.finish();
    if (this.t > 600) this.finish();
  }

  // ---------- utkörningen efter mål: bilarna kör en och en till funktionären, som visar straffet (inget straff = han säger ingenting) ----------
  exitStep(dt) {
    const ev = stepExit(this.cars, this.exit, dt); this.pathKin(dt);
    return this.exitEvents(ev);
  }
  pathKin(dt) {
    for (const c of this.cars) { const E = c.exit; if (!E) continue; const s = c.spec; c.gear = E.v > 6.5 ? 2 : 1; c.thr = E.v > 0.3 && E.phase !== 'stop' ? 0.16 : 0; c.brk = E.phase === 'stop' || E.v0 - E.v > 0.008 ? 0.45 : 0; /* bromsljusen när den saktar in */ c.hb = 0; c.slip = 0; c.lock = false; c.rev = !!E.rev; c.clutch = 0;
      c.rpm = Math.max(s.idle || 900, E.v / (s.rw || 0.29) * 9.5493 * s.gears[c.gear - 1] * s.final * 0.95); c.wheelSpin = (c.wheelSpin || 0) + (E.rev ? -E.v : E.v) / (s.rw || 0.31) * dt; c.wspin = c.wheelSpin;
      c.airY = 0; c.airVy = 0; c.ax *= 0.9; c.ay *= 0.9; c.bodyRoll = (c.bodyRoll || 0) * 0.92; c.bodyPitch = (c.bodyPitch || 0) * 0.92; c.offRoad = false; c.offT = 0; c.onSurf = true; }
  }
  exitEvents(ev) {
    for (const e of ev) { const c = e.c;
      if (e.type === 'stop') { const tags = this.penTags(c); c.exit.dwell = tags.length ? EXIT.dwell : EXIT.dwellClean; this.view?.exitBoard?.(tags.length ? tags : null);
        if (c === this.player && tags.length) this.msg(`FUNKTIONÄREN VISAR ${tags.map(t => escH(t[0])).join(' + ')}<br><small>${tags.map(t => escH(t[1])).join(' · ')}</small>`, 3, 'warn'); }
      else if (e.type === 'go') { this.view?.exitBoard?.(null); if (c === this.player) this.exitGo = this.t; }
      else if (e.type === 'parked' && c === this.player) this.exitPark = this.t;
    }
  }
  // det funktionären visar: varningskoderna, tjuvstart och lisälenkki (samma som i resultatet)
  penTags(c) { const nm = k => (CODES.find(x => x[0] === k) || MARKS.find(x => x[0] === k))?.[1] || '', T = [];
    for (const k of String(c.sanction || '').split(' ').filter(Boolean)) T.push([k, nm(k)]);
    if (c.jump) T.push(['LI', 'Vilppilähtö']);
    if (this.useJoker && (!c.jokerDone || c.coneDown)) T.push(['Li', c.liWhy === 'cut' ? 'Lisälenkki oikaistu' : c.jokerDone ? 'Keila kaatunut' : 'Lisälenkki ajamatta']);
    return T; }

  // Kollisionsljud + gamepad-rumble + kameraskak: starkare ju hårdare smällen är
  crash(hit) {
    this.shake = Math.min(1, (this.shake || 0) + hit * 0.09);
    if (this.ctl?.rumble && !this.paused) {
      this.ctl.rumble(clamp(0.35 + hit * 0.09, 0.35, 1), clamp(0.25 + hit * 0.07, 0.25, 0.9), Math.round(clamp(90 + hit * 22, 90, 320)));
    }
    this.ljud?.small(hit); // styrkan följer den verkliga krockfarten, tonhöjden slumpas per träff
  }
  // Hur hårt motorn pressas: värme, knack och varvstoppet sliter på topplockspackningen (0 → 1). Vid cirka 1 går den: vit rök ur avgasröret, mindre kraft och sämre kylning
  strain(c, dt) {
    if (c.hg || this.intro || this.cfg.settings?.mechDmg === false || this.state !== 'run') return;
    const mg = c.marg[clamp(c.rpm / 500, 0, c.cool.length - 1.001) | 0], red = c.spec.redline;
    let k = Math.max(0, c.temp - 114) * 0.0055; if (c.thr > 0.8 && mg < 0) k += Math.min(2, -mg) * 0.015;
    if (c.thr > 0.7 && c.rpm > red * 0.985) k += 0.035; if (c.rpm > red * 1.04) k += 0.15; // på varvstoppet, eller nedväxlad i för hög fart
    c.hgT = Math.max(0, (c.hgT || 0) + (k > 0 ? k * (c.spec.engTough || 1) : -0.006) * dt); c.hgMax ??= 0.9 + Math.random() * 0.35;
    if (c.hgT > 0.55 && !c.hgWarn) { c.hgWarn = 1; this.msg('MOTORN PRESSAS FÖR HÅRT<br><small>Lätta på gasen – annars går topplockspackningen</small>', 2.8, 'warn'); } else if (c.hgT < 0.3) c.hgWarn = 0;
    if (c.hgT > c.hgMax) this.blowHead(c);
  }
  blowHead(c) { if (c.hg) return; c.hg = 1; c.hgPuff = 1.6;
    if (c.isPlayer) { this.damage(8, false, true); this.msg('TOPPLOCKSPACKNINGEN GICK<br><small>Bilen ryker vitt – mindre kraft och motorn blir varm</small>', 3, 'warn'); } else c.pow *= 0.75; }
  // Nosen rakt in i något: kylaren kan spricka och ångan väller upp ur motorrummet (i krockläget avgör karossens deformation)
  noseHit(c, hit) {
    if (hit < 5 || c.radLeak || c.remote || c.spec.radSafe || this.intro || this.cfg.settings?.mechDmg === false || (c.sb && c.isPlayer) || Math.random() > (hit - 4) / (c.isPlayer ? 8 : 20)) return;
    c.radLeak = true; if (c.isPlayer) this.msg('KYLAREN LÄCKER<br><small>Håll koll på temperaturen</small>', 2.6, 'warn');
  }
  damage(d, impact, engine) {
    const p = this.player; d *= engine ? (p.spec.engTough || 1) : p.spec.dmg; /* engTough: robusta motorer tål överhettning och knack bättre */ p.dmg = Math.min(100, p.dmg + d);
    if (impact && d > 4 && this.cfg.settings?.mechDmg !== false) this.partDamage(p, d);
    if (impact && d > 9 && !p.spec.radSafe && !p.radLeak && p.dmg > 45 && Math.random() < 0.5) {
      p.radLeak = true;
      this.msg('KYLAREN LÄCKER<br><small>Håll koll på temperaturen</small>', 2.6, 'warn');
    } else if (impact && d > 7 && !p.exhaustLoose && p.dmg > 35 && Math.random() < 0.35) {
      p.exhaustLoose = true;
      this.msg('AVGASRÖRET LOSSNADE (>110 dB)<br><small>Måste fästas i depån före nästa heat enligt 110 dB-regeln!</small>', 2.8, 'warn');
    }
  }

  flagDown() {
    this.state = 'flag'; this.flagT = this.t; const p = this.player;
    const missLi = this.useJoker && (!p.jokerDone || p.coneDown);
    if (missLi) this.msg('RUUTULIPPU – Li!<br><small>Lisälenkki ajamatta / keila kaatunut → sist av målgångna. Stanna vid STOP-merkki!</small>', 3.2, 'warn');
    else if (p.jump) this.msg('RUUTULIPPU – LI!<br><small>Vilppilähtö → sist av målgångna. Stanna vid STOP-merkki!</small>', 3.2, 'warn');
    else this.msg(this.exit ? `RUUTULIPPU! 🏁<br><small>Bilen kör av banan till funktionären vid STOP-merkki · ${matchMedia('(pointer: coarse)').matches ? 'tryck på skärmen' : 'Enter'} = resultatet direkt</small>` : 'RUUTULIPPU! 🏁<br><small>Kör lugnt till STOP-merkki (ingen revittely i myyntiluokat!)</small>', 2.8, 'go');
  }

  order() {
    const n = this.trk.n, L = this.cfg.laps, now = this.t;
    const rows = this.cars.map(c => {
      let t;
      if (c.finished) t = c.finishT;
      else {
        const rem = (L * n - c.prog) * this.trk.ds;
        const avg = Math.max(6, (c.prog + 8) * this.trk.ds / Math.max(now, 1));
        t = now + rem / avg;
      }
      const tags = [];
      const hasLi = this.useJoker && (!c.jokerDone || c.coneDown) && !c.retired;
      if (c.kaato) tags.push('KA');
      else if (c.retired) tags.push('K');
      if (hasLi) tags.push(c.coneDown && c.liWhy === 'cut' ? 'LISÄLENKKI OIKAISTU' : c.coneDown && c.jokerDone ? 'KEILA KAATUI' : 'EJ AJA LISÄLENKKI');
      if (c.jump) tags.push('LI');
      if (c.sanction) tags.push(c.sanction);
      const flag = tags.join(' ');
      let rank = 0;
      if (c.sanction) rank = 4;
      else if (c.kaato || c.retired) rank = 3;
      else if (c.jump) rank = 2;
      else if (hasLi) rank = 1;
      return { c, name: c.name, isPlayer: c.isPlayer, t, flag, rank, prog: c.prog, sanctionT: c.sanctionT };
    });
    rows.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.rank === 4) return b.sanctionT - a.sanctionT;
      if (a.rank === 3) return b.prog - a.prog;
      return a.t - b.t;
    });
    return rows;
  }

  livePos() { const cs = [...this.cars].sort((a, b) => b.prog - a.prog); return cs; }

  // ---------- online ----------
  endLocal() { if (!this.net) return this.finish(); if (!this.done) { this.msg('Väntar på att övriga går i mål…<br><small>◀ ▶ eller E/Q byter bil att titta på · Resultatet visas när alla är klara</small>', 5);
    if (!this.camCar) { const fr = this.cars.find(c => c !== this.player && c.remote && c.diff == null && !c.finished && !c.retired) || this.cars.find(c => c !== this.player && !c.finished && !c.retired); if (fr) { this.camCar = fr; this.camH = fr.h; } } this.watchCam(); } } // följ en kompis som fortfarande kör
  netPack(c) {
    const r2 = v => Math.round(v * 100) / 100;
    const bits = (c.finished ? 1 : 0) | (c.retired ? 2 : 0) | (c.jokerDone ? 4 : 0) | (c.coneDown ? 8 : 0) | (c.jump ? 16 : 0) | (c.kaato ? 32 : 0) | (c.brk > 0.2 ? 64 : 0) | (c.radLeak ? 128 : 0) | (c.hg ? 256 : 0);
    return [c.nid, r2(c.x), r2(c.z), Math.round(c.h * 1000) / 1000, r2(c.vx), r2(c.vy), r2(c.r), r2(c.steer), Math.round(c.prog * 10) / 10, r2(c.lat), c.i, bits,
      c.finished ? Math.round(c.finishT * 1000) / 1000 : 0, c.sanction || '', isFinite(c.bestLap) ? Math.round(c.bestLap * 1000) / 1000 : 0, isFinite(c.sanctionT) ? r2(c.sanctionT) : 0, ...(c.vh ? [r2(c.vf), r2(c.vh)] : [])];
  }
  netTick() {
    const net = this.net, now = performance.now(); if (now - (this.netLast || 0) < 80 || this.done) return; this.netLast = now;
    const mine = this.cars.filter(c => !c.remote); if (mine.length) net.send({ k: 's', h: this.heatId, t: Math.round(net.now()), c: mine.map(c => this.netPack(c)) });
    if (!this.leadShown) { let first = Infinity; for (const c of this.cars) if (c.finished && !c.retired && c.finishT < first) first = c.finishT; if (isFinite(first)) { this.leadShown = true; this.leadT = first; if (!this.player.finished && !this.player.retired) this.msg('🏁 Ledaren är i mål – heatet avslutas om 30 s', 3, 'warn'); } }
    if (this.leadT !== undefined && !this.player.finished && !this.player.retired) { const left = Math.ceil(30 - (this.t - this.leadT)); if (left <= 10 && left > 0 && left !== this.leftShown) { this.leftShown = left; this.msg(`⏱ ${left} s kvar av heatet`, 1.1, 'warn'); } }
    if (!this.netLead || this.state === 'grid') return;
    const wall = Date.now();
    for (const c of this.cars) if (c.remote && !c.finished && !c.retired && wall - c.seenT > NET_GRACE * 1000) c.retired = true; // borta längre än NET_GRACE s = K (kortare avbrott: bilen står kvar och väntar)
    if (this.endAt === undefined) {
      let first = Infinity; for (const c of this.cars) if (c.finished && c.finishT < first) first = c.finishT;
      if (this.cars.every(c => c.finished || c.retired)) this.endAt = this.t + 2.5;
      else if (this.t > first + 30 || this.t > 900) this.endAt = this.t; // 30 s efter att ledaren gått i mål avslutas heatet
    }
    if (this.endAt !== undefined && this.t >= this.endAt) {
      const order = this.order().map(r => ({ id: r.c.nid, name: r.name, flag: r.flag, time: r.c.finished && !r.c.retired ? r.t : null, best: isFinite(r.c.bestLap) ? r.c.bestLap : null, jokerLap: r.c.jokerLap ?? null }));
      net.end(this.heatId, order); this.finish(order);
    }
  }
  netState(m) {
    if ((m.h || 'h1') !== this.heatId || !Array.isArray(m.c)) return;
    const N = v => Number.isFinite(+v) ? +v : 0; // lägesrapporter från nätet: bara siffror släpps in, så att en trasig rapport inte kan krascha racet
    for (const a of m.c) {
      if (!Array.isArray(a)) continue;
      const c = this.cars.find(x => x.remote && x.nid === a[0]); if (!c) continue;
      if (c.snap && N(m.t) < c.snap.t) continue; const fin0 = !!(N(a[11]) & 1);
      if (!c.acBad && !this.feed) { const why = checkRemote(c.ac ||= {}, { t: N(m.t), x: N(a[1]), z: N(a[2]), vx: N(a[4]), vy: N(a[5]), prog: N(a[8]), wall: Date.now() }, { laps: this.cfg.laps, n: this.trk.n, ds: this.trk.ds }, fin0 ? { finishT: N(a[12]), bestLap: N(a[14]) } : null);
        if (why) { c.acBad = why; this.msg(`🛡 ANTICHEAT: ${escH(c.name)} räknas inte<br><small>${why}</small>`, 3.2, 'warn'); } }
      c.snap = { t: N(m.t), x: N(a[1]), z: N(a[2]), h: N(a[3]), vx: N(a[4]), vy: N(a[5]), r: N(a[6]), steer: N(a[7]), prog: N(a[8]), lat: N(a[9]), i: N(a[10]), vf: clamp(N(a[16]), -200, 200), vh: clamp(N(a[17]), 0, 6) }; c.seenT = Date.now();
      const b = N(a[11]); c.finished = !!(b & 1); c.retired = !!(b & 2); c.jokerDone = !!(b & 4); c.coneDown = !!(b & 8); c.jump = !!(b & 16); c.kaato = !!(b & 32); c.brk = b & 64 ? 1 : 0; c.radLeak = !!(b & 128); c.hg = b & 256 ? 1 : 0;
      if (c.acBad) c.retired = true; // fuskaren hamnar sist (K)
      if (c.finished) c.finishT = N(a[12]); c.sanction = escH(String(a[13] || '').slice(0, 16)); c.bestLap = N(a[14]) || Infinity; c.sanctionT = N(a[15]) || Infinity;
    }
  }
  // Fjärrbil: följ senaste lägesrapporten, framräknad med dess hastighet så att bilen inte hackar eller släpar efter
  netCar(c, dt) {
    const s = c.snap; if (!s) return;
    // tappad anslutning: bilen stannar där den är (och spökar igenom de andra) tills föraren är tillbaka
    const lost = !c.finished && !c.retired && Date.now() - (c.seenT || 0) > 1500;
    if (lost !== !!c.lost) { c.lost = lost; if (this.feed) { } else if (lost) this.msg(`📶 ${c.name.split(' ')[0]} tappade anslutningen – bilen väntar på banan`, 2.2, 'warn'); else this.msg(`📶 ${c.name.split(' ')[0]} är tillbaka!`, 1.6, 'go'); }
    if (lost) { c.vx = c.vy = c.r = 0; c.thr = 0; c.wheelSpin = c.wspin; return; }
    const age = clamp((this.net.now() - s.t) / 1000, 0, 0.4), ch = Math.cos(s.h), sh = Math.sin(s.h), wx = s.vx * ch - s.vy * sh, wz = s.vx * sh + s.vy * ch;
    const tx = s.x + wx * age, tz = s.z + wz * age, th = s.h + s.r * age, k = Math.min(1, dt * 10);
    if (Math.abs(tx - c.x) + Math.abs(tz - c.z) > 18) { c.x = tx; c.z = tz; c.h = th; }
    else { c.x += wx * dt + (tx - c.x) * k; c.z += wz * dt + (tz - c.z) * k; c.h += s.r * dt + wrapA(th - c.h) * k; }
    c.vx = s.vx; c.vy = s.vy; c.r = s.r; c.steer = s.steer; c.lat = s.lat; c.i = s.i; c.prog = s.prog + s.vx * age / this.trk.ds; c.slip = 0; c.lock = 0; c.thr = 0.5;
    c.wspin += c.vx / 0.31 * dt; c.wheelSpin = c.wspin; c.steerVis = c.steer * 0.45; c.brakeGlow = c.brk > 0.1 ? 0.5 : 0; c.airY = 0; c.bodyPitch = c.bPitch = 0; c.bodyRoll = c.bRoll = 0;
    if (s.vh) { const on = c.vh > 0, kv = Math.min(1, dt * 14); c.vf = on ? c.vf + (s.vf - c.vf) * kv : s.vf; c.vh = on ? c.vh + (s.vh - c.vh) * kv : s.vh; } else if (c.vh) c.vf = c.vh = 0; // vältande bil
  }
  netEnd(order) { this.finish(order); }
  // vår egen anslutning: tappad → kör vidare lokalt, rapporterna skickas igen när nätet är tillbaka
  netDown() { if (!this.done) { this.netLost = true; this.msg('📶 Anslutningen tappades<br><small>Kör vidare – vi återansluter automatiskt</small>', 3.5, 'warn'); } }
  netBack() { if (!this.done && this.netLost) { this.netLost = false; this.msg('📶 Ansluten igen!', 1.6, 'go'); } }
  netGone(id) { const c = this.cars.find(x => x.remote && x.nid === id); if (c && !c.finished) c.retired = true; }
  netHostLost() { if (this.done) return; this.finish(); }

  // ---------- Race just nu: sändning ----------
  castInit(info) {
    const cfg = this.cfg; this.cars.forEach((c, i) => { c.castId = String(c.nid || 'c' + i).slice(0, 24); });
    const cars = this.cars.map(c => ({ nid: c.castId, name: c.name, paint: c.paint, bw: c.bw, num: c === this.player ? (cfg.player.num || '') : c.num || 1 + ((c.slot * 37 + 11) % 98), spec: c.spec }));
    const pi = this.cars.indexOf(this.player); if (pi > 0) cars.unshift(cars.splice(pi, 1)[0]); // föraren först: tittaren följer den bilen
    try { this.cast = new LiveCast(info.id, { name: info.name, team: info.team || '', title: cfg.title || '', track: cfg.trackId, cls: info.cls || '', laps: cfg.laps, mode: cfg.mode || 'heat', useJoker: !!this.useJoker, gridRows: this.gridRows, sideContact: !!this.sideContact, weather: cfg.weather || 'sol', tod: cfg.tod || '', cars }); } catch (e) { this.cast = null; }
  }
  castTick() {
    const now = performance.now(); if (now - (this.castLast || 0) < 120) return; this.castLast = now;
    const running = this.state === 'run' || this.state === 'flag', go = running ? Date.now() - this.t * 1000 : 0; // start i vår klocka (följer med om loppet pausas)
    let lead = 0; for (const c of this.cars) lead = Math.max(lead, c.prog || 0);
    const lap = running ? clamp(Math.floor(Math.max(0, lead) / this.trk.n) + 1, 1, this.cfg.laps) : 0;
    this.cast.state(this.cars.map(c => { const a = this.netPack(c); a[0] = c.castId; if (this.paused) a[4] = a[5] = a[6] = 0; return a; }), lap, go);
  }
  finish(netOrder) {
    if (this.done) return; this.done = true; const vk = VAKT.get(this), anti = vk && !this.intro ? vk.result(this.trk, { clock: !LOCAL, spec: this.player.spec, finishT: this.player.finished && !this.player.retired ? this.player.finishT : null, laps: this.cfg.laps }) : null; if (anti?.ok) INTYG(vk.sim, true); else if (this.intro) INTYG(this.t, false); let rows = this.order(); const p = this.player;
    const pRow = rows.find(r => r.isPlayer);
    if (netOrder && this.net) rows = netOrder.map(o => ({ name: o.name, isPlayer: o.id === this.net.id, flag: o.flag, t: o.time, c: { finished: o.time != null, retired: false, nid: o.id, bestLap: o.best ?? Infinity, jokerLap: o.jokerLap } }));
    const res = { anti, ev: this.evt?.items ? { items: this.evt.got, gold: this.evt.gold } : null, ghost: this.newGhost || null, mud: this.player.mud || 0,
      order: rows.map((r, i) => { const c = r.c, prev = i > 0 ? rows[i - 1].c : null;
        const dist = !netOrder && prev && prev.behind && this.cars.indexOf(c) >= 0 ? prev.behind[this.cars.indexOf(c)] : null;
        return { id: c.nid, name: r.name, isPlayer: r.isPlayer, flag: r.flag, time: c.finished && !c.retired ? r.t : null, est: !c.retired && isFinite(r.t) ? r.t : null, best: isFinite(c.bestLap) ? c.bestLap : null, jokerLap: c.jokerLap ?? null, dist: dist ?? null }; }),
      pos: rows.findIndex(r => r.isPlayer) + 1,
      xpFaults: p.X ? { koppling: p.X.clWear > 0.45, turbo: !!p.X.tqNA && p.X.turboDmg > 0.3, fjadring: Math.max(...p.X.dmg) > 0.35 ? p.X.dmg.indexOf(Math.max(...p.X.dmg)) + 1 : 0 } : null,
      bestLap: p.bestLap, dmg: p.dmg, dents: (p.dents || []).map(d => ({ ux: d.ux, uz: d.uz, m: d.m })), flag: pRow?.flag || "", sanction: p.sanction, kaato: !!(p.kaato || p.rolled),
      exhaustLoose: p.exhaustLoose, parts: { steer: p.steerDmg, gear: p.gearDmg, sign: p.pullSign || 0, head: p.hg ? 1 : 0 }, finished: p.finished && !p.retired,
      time: p.finished && !p.retired ? p.finishT : null, radLeak: p.radLeak, dur: this.t, wear: [p.tireWearF, p.tireWearR],
      replay: this.rec && this.rec.f.length > 20 ? this.rec : null,
    };
    if (this.cast) try { this.cast.end(rows.map(r => ({ id: r.c.castId ?? r.c.nid, name: r.name, flag: r.flag, time: r.c.finished && !r.c.retired && isFinite(r.t) ? r.t : null, best: isFinite(r.c.bestLap) ? r.c.bestLap : null, jokerLap: r.c.jokerLap ?? null }))); } catch (e) { }
    this.destroy(); this.cfg.onDone(res);
  }

  // Kilade lisälenkkin över udden (CUTZONE): heatet bryts som K och spelaren skickas till menyn med "Sluta fuska!" (cfg.onCheat).
  // Online lämnar man rummet direkt i stället för att vänta på de andra.
  cheatOut() {
    if (this.done) return; const p = this.player; p.retired = true; p.flag = 'K'; this.cheated = true;
    if (this.net) { this.done = true; this.destroy(); } else this.finish();
    this.cfg.onCheat?.();
  }

  destroy() {
    if (this.spectate) SPEC_MUSIC.stop();
    if (this.cast) { try { this.cast.close(); } catch (e) { } this.cast = null; }
    if (this.kFly) { window.removeEventListener('keydown', this.kFly, true); window.removeEventListener('keyup', this.kFly, true); }
    if (this.ruts && this.rutDep) this.ruts.save(); // hjulspåren finns kvar till nästa lopp på banan
    if (this.kForm) { window.removeEventListener('keydown', this.kForm); this.host?.removeEventListener('pointerdown', this.kForm); }
    cancelAnimationFrame(this.raf); window.removeEventListener('keydown', this.kd); if (this.kPh) window.removeEventListener('keydown', this.kPh); window.removeEventListener('keyup', this.ku); window.removeEventListener('resize', this.rs);
    try { const V = this.view; if (this.QL?.auto && V?.fN > 300) { if (V.dyn < 0.72 && this.QL.level > 0) { rememberAuto(this.QL.level - 1); setAutoCap(this.QL.level - 1); } else if (V.dyn >= 1 && V.fAvg < 17.4 && this.QL.level < autoCap()) rememberAuto(this.QL.level + 1); else rememberAuto(this.QL.level); } } catch (e) { } // Auto lär sig enhetens nivå
    try { this.ljud?.stop(); } catch (e) { } try { this.ctl?.stopRumble?.(); } catch (e) { }
    try { if (this.ac) this.ac.close(); } catch (e) { } this.dead = true; if (this.net && this.net.race === this) this.net.race = null; if (this.view) this.view.dispose();
  }

  frame(now) {
    if (this.dead) return; this.raf = requestAnimationFrame(t => this.frame(t));
    const sp = this.speedUp ??= LOCAL ? +(new URLSearchParams(location.search).get('speed') || 1) : 1; // testhjälp: ?speed=4 kör simuleringen snabbare
    const realDt = Math.min(0.5, Math.max(0, (now - this.last) / 1000));
    let dt = Math.min(0.05, realDt) * sp; this.last = now;
    if (this.ctl) this.controlEvents();
    if (this.net) this.netTick();
    if (this.cast) this.castTick();
    { const tn = performance.now(), sdt = this.steerT ? Math.min(0.5, (tn - this.steerT) / 1000) : 0; this.steerT = tn; if (!this.paused || this.net) this.steerRamp(sdt); } // ratten följer riktiga klockan
    if (this.replay) { if (!this.paused && !this.hold && !this.photo) { this.playReplay(dt); this.particlesStep(dt); this.audio(dt); } this.render(dt); if (this.snapReq) this.snap(); this.hud(dt); return; }
    // hold = laddningsskärmen visas: loppet väntar (online går alltid vidare)
    if ((!this.paused && !this.hold) || this.net) { this.acc += dt; let k = 0; while (this.acc >= DT && k++ < 14 * sp) { this.step(DT); this.acc -= DT; if (this.done) return; } if (this.acc > DT * 4) this.acc = 0; this.particlesStep(dt); this.audio(dt); }
    if (this.state === 'run' && !this.done) this.recTick();
    this.render(dt); this.hud(dt);
  }

  particlesStep(dt) {
    const pl = this.pl;
    for (const c of this.cars) {
      const v = Math.hypot(c.vx, c.vy), slide = Math.abs(c.vy) + c.slip * 6 + (c.lock ? 5 : 0);
      const st = this.trk.surfTypeOf ? this.trk.surfTypeOf(c) : this.trk.surface;
      const surf = this.trk.surfOf ? this.trk.surfOf(c) : this.trk.surf;
      const airborne = (c.airY || 0) > 0.03;
      const cap = this.view?.pMax || 255, ch = Math.cos(c.h), sh = Math.sin(c.h);
      const wvx = c.vx * ch - c.vy * sh, wvz = c.vx * sh + c.vy * ch, near = Math.hypot(c.x - this.player.x, c.z - this.player.z) < 220;
      if (!airborne) {
        // underlaget avgör: damm på torrt grus, snörök på is, vattenstänk när det är vått och gummirök när däcken sladdar på torr asfalt
        const spray = this.wet && st !== 'is', smoke = st === 'asfalt' && !spray, col = spray ? (st === 'asfalt' ? [0.74, 0.77, 0.81] : [0.56, 0.50, 0.44]) : smoke ? [0.80, 0.80, 0.81] : surf.dust, kf = Math.min(1, v / 30);
        const rate = smoke ? (slide > 3 ? slide * 2.4 : 0) : (v > 2.2 ? v * (0.5 + 0.6 * kf) : 0) + slide * (spray ? 2.2 : 3.8);
        c.pe = (c.pe || 0) + rate * dt * (this.q ? 1 : 0.5) * (this.view?.level >= 2 ? 1.5 : 1);
        while (c.pe > 1 && pl.length < cap) {
          c.pe -= 1; const side = (c.pS = -(c.pS || 1)), fr = c.spec.drv === 'fwd' && slide > 3 && Math.random() < 0.4, off = fr ? 1.2 : -1.5; // turvis vänster och höger däck
          const bx = c.x + ch * off - sh * 0.75 * side + (Math.random() - 0.5) * 0.35, bz = c.z + sh * off + ch * 0.75 * side + (Math.random() - 0.5) * 0.35, up = spray ? 1.6 + 2.2 * kf : 0.5 + 0.9 * kf, fxr = c.isPlayer && !spray && this.cfg.player?.fx?.rok; // färgad däckrök från eventen
          pl.push({ x: bx, y: (c.y || 0) + 0.16, z: bz, vx: wvx * 0.32 + (Math.random() - 0.5) * 1.6, vy: up + Math.random() * up, vz: wvz * 0.32 + (Math.random() - 0.5) * 1.6, life: 0, max: spray ? 0.45 + Math.random() * 0.4 : 0.9 + Math.random() * (0.9 + 0.9 * kf), s: 0.26 + Math.random() * 0.26 + 0.14 * kf, d: fxr ? fxr.map((v, i) => v * 0.8 + col[i] * 0.2) : col });
        }
        // Dammoln vid landning efter krön/hopp
        if ((c.landImpact || 0) > 0.16 && st !== 'asfalt' && near) {
          const nPuff = Math.min(8, Math.round(3 + c.landImpact * 5));
          for (let k = 0; k < nPuff && pl.length < cap; k++) {
            const ang = Math.random() * 6.283, rad = 0.6 + Math.random() * 1.0;
            pl.push({ x: c.x + Math.cos(ang) * rad, y: (c.y || 0) + 0.18, z: c.z + Math.sin(ang) * rad, vx: wvx * 0.35 + Math.cos(ang) * (1.8 + c.landImpact * 2.4), vy: 0.5 + Math.random() * 1.1, vz: wvz * 0.35 + Math.sin(ang) * (1.8 + c.landImpact * 2.4), life: 0, max: 1.0 + Math.random() * 0.9, s: 0.55 + Math.random() * 0.45, d: surf.dust });
          }
        }
        // grusstänk: små stenar som kastas bakåt av både bak- och framhjul och faller med tyngdkraften
        if (st !== 'asfalt' && near) {
          const drvFront = c.spec.drv === 'fwd' || c.spec.drv === 'awd';
          c.ge = (c.ge || 0) + (c.slip * 28 + Math.abs(c.vy) * 3.4 + (c.thr || 0) * Math.min(v, 22) * 0.55) * dt * (this.view?.level >= 2 ? 1.5 : 0.75);
          while (c.ge > 1 && pl.length < cap + (this.view?.sMax || 0)) {
            c.ge -= 1; const side = Math.random() < 0.5 ? 1 : -1, kick = 3 + c.slip * 7.5 + Math.random() * 3.2;
            const fromFront = Math.random() < (c.spec.drv === 'fwd' ? 0.8 : drvFront ? 0.5 : 0.15); // gruset kastas mest av de hjul som driver
            const wxOff = fromFront ? 1.15 : -1.55;
            pl.push({ stone: 1, x: c.x + ch * wxOff - sh * 0.75 * side, y: (c.y || 0) + 0.15, z: c.z + sh * wxOff + ch * 0.75 * side, vx: wvx * 0.6 - ch * kick + (Math.random() - 0.5) * 2.6, vy: 1.5 + Math.random() * 3.1, vz: wvz * 0.6 - sh * kick + (Math.random() - 0.5) * 2.6, life: 0, max: 0.5 + Math.random() * 0.6, s: 0 });
          }
        }
        // däckspår bakom bakhjulen
        if (near && this.view?.mark && v > 1) { const mk = c.mk || (c.mk = []), skid = slide > 3, rgb = st === 'asfalt' ? (skid || c.lock ? [0.1, 0.1, 0.1] : null) : st === 'is' ? [0.50, 0.58, 0.68] : skid ? [0.13, 0.10, 0.07] : [0.20, 0.16, 0.11];
          for (let k = 0; k < 2; k++) { const sd = k ? 1 : -1, wx = c.x - ch * 1.35 - sh * 0.74 * sd, wz = c.z - sh * 1.35 + ch * 0.74 * sd, prev = mk[k];
            if (!prev) { mk[k] = [wx, wz]; continue; } const d = Math.hypot(wx - prev[0], wz - prev[1]); if (d < 0.6) continue;
            if (rgb && d < 3) this.view.mark(prev[0], prev[1], wx, wz, skid ? 0.34 : 0.28, rgb); mk[k] = [wx, wz]; } }
      } else if (c.mk) {
        c.mk[0] = null; c.mk[1] = null; // bryt däckspår medan bilen är i luften
      }
      if (c.pe > 1) c.pe = 0;
      // dieselrök: ett tjockt svart moln när man trampar på gasen (turbon har inte hunnit med) och efter varje växling, tunnare när motorn drar jämnt
      if (c.spec.sot && near && !c.retired) {
        const thr = c.thr || 0, sg = c.sotG !== c.gear; c.sotG = c.gear; if (sg) c.sotL = Math.min(c.sotL || 0, 0.25);
        c.sotL = (c.sotL || 0) + (thr - (c.sotL || 0)) * Math.min(1, dt * (thr > (c.sotL || 0) ? 1.5 : 5));
        const puff = Math.max(0, thr - c.sotL), me = c === (this.watched() || this.player);
        c.sotE = Math.min(6, (c.sotE || 0) + (puff * 75 + thr * 11) * clamp(1 + (0.95 - c.spec.lambda) * 4, 0.25, 1.6) * (0.7 + Math.min(0.8, v / 25)) * dt * (this.q ? 1 : 0.6) * (me ? 1 : 0.6));
        while (c.sotE > 1) {
          c.sotE -= 1; const g = 0.012 + Math.random() * 0.03, k = 0.45 + 0.55 * Math.min(1, puff * 1.8), lz = -0.48;
          const q = { sot: k, x: c.x - ch * 2.38 - sh * lz, y: (c.y || 0) + (c.airY || 0) + 0.3, z: c.z - sh * 2.38 + ch * lz, vx: wvx * 0.8 - ch * (1.6 + 2.2 * k) + (Math.random() - 0.5) * 0.8, vy: 0.5 + Math.random() * 0.8, vz: wvz * 0.8 - sh * (1.6 + 2.2 * k) + (Math.random() - 0.5) * 0.8, life: 0, max: 0.9 + Math.random() * 0.8 + 0.7 * k, s: 0.13 + Math.random() * 0.08, d: [g, g, g * 1.05] };
          if (pl.length < cap) pl.push(q); else { const i = Math.floor(Math.random() * Math.min(pl.length, cap)); if (!pl[i].sot) pl[i] = q; } // fullt: byt ut ett dammoln
        }
      }
      // vit rök: ur avgasröret när topplockspackningen har gått, och ånga ur motorrummet när kylaren läcker eller motorn kokar
      if (near && !c.kaato && (c.hg || c.radLeak || (c.isPlayer && c.temp > 112))) {
        const me = c === (this.watched() || this.player), kq = (this.q ? 1 : 0.6) * (me ? 1 : 0.6), hot = c.isPlayer ? clamp(((c.temp || 80) - 95) / 25, 0, 1) : 0.5, in1 = me && (this.kamW?.inne || 0) > 0.2, run = !c.retired;
        const add = q => { if (pl.length < cap) pl.push(q); else { const i = Math.floor(Math.random() * Math.min(pl.length, cap)); if (!pl[i].sot) pl[i] = q; } };
        c.hgPuff = Math.max(0, (c.hgPuff || 0) - dt);
        c.vE = Math.min(6, (c.vE || 0) + (c.hg && run ? 18 + (c.thr || 0) * 36 + (c.hgPuff > 0 ? 30 : 0) : 0) * dt * kq);
        while (c.vE > 1) { c.vE -= 1; const g = 0.86 + Math.random() * 0.12, lz = -0.48, u = 1.4 + (c.thr || 0) * 2;
          add({ sot: 0.85, x: c.x - ch * 2.38 - sh * lz, y: (c.y || 0) + (c.airY || 0) + 0.32, z: c.z - sh * 2.38 + ch * lz, vx: wvx * 0.8 - ch * u + (Math.random() - 0.5), vy: 0.6 + Math.random() * 0.8, vz: wvz * 0.8 - sh * u + (Math.random() - 0.5), life: 0, max: 1.8 + Math.random() * 1.4, s: 0.2 + Math.random() * 0.12, d: [g, g, g] }); }
        c.aE = Math.min(6, (c.aE || 0) + ((c.radLeak ? 12 + 22 * hot : 0) + (c.isPlayer && c.temp > 112 ? 18 : 0)) * (in1 ? 0.6 : 1) * dt * kq);
        while (c.aE > 1) { c.aE -= 1; const g = 0.84 + Math.random() * 0.12, sd = (Math.random() - 0.5) * 1.3, fx = 1.55 + Math.random() * 0.55;
          add({ sot: in1 ? 0.12 : 0.75, x: c.x + ch * fx - sh * sd, y: (c.y || 0) + (c.airY || 0) + 0.85, z: c.z + sh * fx + ch * sd, vx: wvx * 0.92 + (Math.random() - 0.5) * 0.9, vy: 1.3 + Math.random() * 1.2, vz: wvz * 0.92 + (Math.random() - 0.5) * 0.9, life: 0, max: 1.1 + Math.random() * 1.2, s: 0.24 + Math.random() * 0.16, d: [g, g, g] }); }
      }
      const dm = Math.max(0, (c.dmg || 0) - 45);
      if (dm > 0) { c.se = (c.se || 0) + dm * 0.09 * dt * (this.q ? 1 : 0.5); while (c.se > 1 && pl.length < 255) { c.se -= 1; const g = 0.18 + Math.random() * 0.12;
        pl.push({ x: c.x + Math.cos(c.h) * 1.6, y: (c.y || 0) + (c.airY || 0) + 1.0, z: c.z + Math.sin(c.h) * 1.6, vx: (Math.random() - 0.5) * 0.6 - c.vx * Math.cos(c.h) * 0.2, vy: 1.2 + Math.random(), vz: (Math.random() - 0.5) * 0.6 - c.vx * Math.sin(c.h) * 0.2, life: 0, max: 1.4 + Math.random(), s: 0.5 + Math.random() * 0.4, d: [g, g, g] }); } }
    }
    for (let i = pl.length - 1; i >= 0; i--) { const p = pl[i]; p.life += dt; if (p.life > p.max) { pl[i] = pl[pl.length - 1]; pl.pop(); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.stone) { p.vy -= 9.8 * dt; if (p.vy < 0 && p.y < this.trk.heightAt(p.x, p.z) + 0.02) p.life = p.max + 1; } else { const dr = p.sot ? 1 - Math.min(0.5, dt * 2.6) : 1 - dt * 0.9; p.s += dt * (p.sot ? 0.45 + 2 * Math.exp(-p.life * 3) : 1.65); /* röken sväller fort närmast bilen och blir kvar i luften */ p.vx *= dr; p.vz *= dr; p.vy *= 1 - dt * 0.6; } }
  }

  render(dt) {
    const R = this.R; if (!R) return; const p = this.watched() || this.player, cv = this.cv;
    {
      const v = Math.hypot(p.vx, p.vy); let tgt = p.h;
      if (v > 4 && p.vx > 0) tgt = p.h + 0.55 * wrapA(Math.atan2(p.vx * Math.sin(p.h) + p.vy * Math.cos(p.h), p.vx * Math.cos(p.h) - p.vy * Math.sin(p.h)) - p.h);
      this.camH += wrapA(tgt - this.camH) * Math.min(1, 5 * dt);
    }
    const ch = Math.cos(this.camH), sh = Math.sin(this.camH);
    // Kaross följer marken under de fyra hjulen: höjd = medel, lutning fram/bak och sida/sida ur hjulens höjdskillnad
    for (const c of this.cars) {
      const T = this.trk, ch = Math.cos(c.h), sh = Math.sin(c.h), L = (c.spec.wb || 2.6) / 2, W = 0.75;
      const rw = this.ruts && c.rutW && !c.X ? c.rutW : null, rk = RUT_MAX * 0.85; /* hjulen sjunker ner i hjulspåren: 0 fram vänster, 1 fram höger, 2 bak vänster, 3 bak höger */
      const hF = (T.heightAt(c.x + ch * L - sh * W, c.z + sh * L + ch * W) + T.heightAt(c.x + ch * L + sh * W, c.z + sh * L - ch * W)) / 2 - (rw ? (rw[0] + rw[1]) * 0.5 * rk : 0);
      const hR = (T.heightAt(c.x - ch * L - sh * W, c.z - sh * L + ch * W) + T.heightAt(c.x - ch * L + sh * W, c.z - sh * L - ch * W)) / 2 - (rw ? (rw[2] + rw[3]) * 0.5 * rk : 0);
      const hL = (T.heightAt(c.x - sh * W, c.z + ch * W) + T.heightAt(c.x - sh * W + ch * L * 0.5, c.z + ch * W + sh * L * 0.5)) / 2 - (rw ? (rw[1] + rw[3]) * 0.5 * rk : 0), hRt = (T.heightAt(c.x + sh * W, c.z - ch * W) + T.heightAt(c.x + sh * W + ch * L * 0.5, c.z - ch * W + sh * L * 0.5)) / 2 - (rw ? (rw[0] + rw[2]) * 0.5 * rk : 0);
      c.y = (hF + hR) / 2; c.tPitch = Math.atan2(hF - hR, 2 * L); c.tRoll = Math.atan2(hL - hRt, 2 * W);
      if (c.vh) { const k = Math.max(0, 1 - Math.abs(Math.sin(c.vf / 2)) * 4); c.tRoll *= k; c.tPitch *= k; } // välter: marklutningen räknas i vältningen
      // Behåll 4-hjulig fysik-nickning & krängning från phys() (bodyPitch / bodyRoll)
      c.bPitch = c.bodyPitch || 0; c.bRoll = c.bodyRoll || 0;
      // Vägojämnhets-vibrationer: växer med farten, starkast på grus och utanför vägen, tystnar i luften över krön
      const s = c.spec, gc = (c.airY || 0) <= 0.01 ? 1 : clamp(1 - (c.airY - 0.01) / 0.09, 0, 1);
      const v = Math.hypot(c.vx, c.vy), st = T.surfTypeOf ? T.surfTypeOf(c) : T.surface, rough = (st === 'grus' ? 1.15 : st === 'is' ? 0.6 : 0.28) * (c.onSurf ? 1 : 2.2) * (1.6 - (s.setup?.damper || 5) * 0.09);
      c.odo = (c.odo || 0) + v * dt; const a = Math.pow(Math.min(1, v / 32), 1.5) * rough * gc, o = c.odo, sd = c.slot * 1.7;
      const nz = Math.sin(o * 1.9 + sd) * 0.65 + Math.sin(o * 4.7 + sd * 2) * 0.35, er = Math.sin(this.t * (c.rpm / 60) * 6.283) * Math.max(0, c.rpm - 4200) / 28000;
      c.bY = a * nz * 0.0055 + er * 0.0009; c.vR = a * Math.sin(o * 5.3 + sd * 1.3) * 0.0014; c.vP = a * Math.sin(o * 4.1 + sd * 0.7) * 0.0012;
      if (c !== p) c.landImpact = 0;
    }
    // Levande GoPro & förarkamera: G-kraftsrörelser, vägojämnhets-vibrationer på grus, landningsimpuls & krockskak
    const gK = Math.min(1, 9 * dt);
    this.camGx = (this.camGx || 0) + ((p.ax || 0) - (this.camGx || 0)) * gK;
    this.camGy = (this.camGy || 0) + ((p.ay || 0) - (this.camGy || 0)) * gK;
    if ((p.landImpact || 0) > 0.01) {
      this.camLandVy = clamp((this.camLandVy || 0) - p.landImpact * 1.45, -2.2, 1.5);
      p.landImpact = 0;
    }
    const wCam = 18.0, zCam = 0.56;
    this.camLandVy = (this.camLandVy || 0) + (-wCam * wCam * (this.camLandY || 0) - 2 * zCam * wCam * (this.camLandVy || 0)) * dt;
    this.camLandY = clamp((this.camLandY || 0) + this.camLandVy * dt, -0.065, 0.038);
    this.shake = Math.max(0, (this.shake || 0) - dt * 3.4);
    const shk = (this.shake || 0) * (this.shake || 0);
    const shkX = shk * Math.sin(this.t * 67) * 0.022, shkY = shk * Math.cos(this.t * 53) * 0.018;
    const pV = Math.hypot(p.vx, p.vy);
    const pSt = this.trk.surfTypeOf ? this.trk.surfTypeOf(p) : this.trk.surface;
    const pGc = (p.airY || 0) <= 0.01 ? 1 : clamp(1 - (p.airY - 0.01) / 0.09, 0, 1);
    const grvVib = (pSt === 'grus' ? 1 : pSt === 'is' ? 0.55 : 0.22) * (p.onSurf ? 1 : 1.9) * Math.min(1, pV / 28) * pGc;
    const driftLook = pV > 6 && p.vx > 2 ? clamp(Math.atan2(p.vy, Math.max(6, p.vx)) * 0.24, -0.14, 0.14) : 0;

    const pY = p.y + (p.airY || 0), pSl = Math.atan(p.slope || 0);
    // kupén och förarkameran följer karossen (markens lutning + 3D-hopp + fjädringskompression + krängning, nickning och vibration)
    const pMat = M4.car(p.x, pY + (p.bY || 0) + (p.suspY || 0) * 0.75, p.z, p.h, (p.tRoll || 0) - (p.bRoll || 0) - (p.vR || 0), (p.tPitch || 0) + (p.bPitch || 0) + (p.vP || 0));

    // välter bilen följer kupén och ögonen med runt tyngdpunkten
    const vRot = p.vh ? M4.mul(M4.localRotX(0, p.vh, 0, 0, p.vf), M4.localRotX(0, -0.52, 0, 0, 0)) : null; if (vRot) pMat.set(M4.mul(pMat, vRot));
    let eye, at, up = [0, 1, 0], fov = 1.05;
    // långa fordon (bussen): förarplatsen sitter längre fram och högre upp (spec.camF/camY) och jaktkamerorna hamnar längre bak
    const camT = p.spec.camF || p.spec.camY ? M4.localRotX(p.spec.camF || 0, p.spec.camY || 0, 0, 0, 0) : null, pMatC = camT ? M4.mul(pMat, camT) : pMat, ext = Math.max(0, (p.spec.len || 4.4) / 2 - 2.2);
    if (this.cam === DEFAULT_CAM) {
      // Förarens ögon bakom ratten: subtila G-kraftsrörelser, grusvibrationer, blick in i sladden och landningsimpuls efter krön
      const hs = clamp(-this.camGy * 0.0044, -0.042, 0.042);
      const hf = clamp(-this.camGx * 0.0054, -0.046, 0.046);
      const hy = clamp(this.camLandY + Math.sin(this.t * 39) * 0.0022 * grvVib + shkY, -0.065, 0.04);
      const m0 = M4.car(p.x, pY + (p.bY || 0) * 0.65 + (p.suspY || 0) * 0.45, p.z, p.h, (p.tRoll || 0) - (p.bRoll || 0) * 0.28 - hs * 0.35 + shkX * 0.4, (p.tPitch || 0) + (p.bPitch || 0) * 0.22 + this.camLandY * 0.45), m1 = vRot ? M4.mul(m0, vRot) : m0, m = camT ? M4.mul(m1, camT) : m1;
      const point = (x, y, z) => [m[0]*x + m[4]*y + m[8]*z + m[12], m[1]*x + m[5]*y + m[9]*z + m[13], m[2]*x + m[6]*y + m[10]*z + m[14]];
      eye = point(-0.30 + hf, 1.08 + hy, -0.31 + hs + shkX);
      at = point(25, 0.95 + hy * 0.5, -0.31 + hs + driftLook * 25);
      up = [m[4], m[5], m[6]];
      fov = clamp(1.15 + this.camGx * 0.0024, 1.12, 1.19);
    } else if (this.cam === 0) {
      // GOPRO ROLL-BAR IN-CAR KUPÉVY: levande B-stolpe-fäste med grusvibration, G-kraftsflex, landningsimpuls och sladdblick
      const vibY = (Math.sin(this.t * 45) * 0.0018 * (p.rpm / 6000) + (Math.sin(this.t * 58) * 0.6 + Math.cos(this.t * 31) * 0.4) * 0.0038 * grvVib) + this.camLandY * 0.55 + shkY;
      const vibZ = Math.sin(this.t * 43) * 0.0026 * grvVib + clamp(-this.camGy * 0.0016, -0.018, 0.018) + shkX;
      const vibX = clamp(-this.camGx * 0.002, -0.02, 0.02);
      const Mc = pMatC, transformPt = (lx, ly, lz) => [
        Mc[0] * lx + Mc[4] * ly + Mc[8] * lz + Mc[12],
        Mc[1] * lx + Mc[5] * ly + Mc[9] * lz + Mc[13],
        Mc[2] * lx + Mc[6] * ly + Mc[10] * lz + Mc[14],
      ];
      eye = transformPt(-0.64 + vibX, 1.12 + vibY, 0.12 + vibZ);   // bredvid förarstolens huvudstöd, inte bakom det
      at = transformPt(8.0, 0.25 + vibY * 1.4, -0.08 + p.steer * 0.85 + driftLook * 5.0);
      up = [pMat[4], pMat[5], pMat[6]];
      fov = clamp(1.28 + this.camGx * 0.002, 1.25, 1.32);
    } else if (this.cam === 1) {
      // HUVKAMERA (framme på motorhuven) med subtil grusvibration & landningsimpuls
      const c = Math.cos(p.h), s = Math.sin(p.h), hy = this.camLandY * 0.65 + (p.suspY || 0) * 0.5 + Math.sin(this.t * 48) * 0.0025 * grvVib + shkY;
      const hf = 0.55 + (p.spec.camF || 0) * 1.05, hy0 = 1.18 + (p.spec.camY || 0) * 1.2; eye = [p.x + c * hf, pY + hy0 + hy, p.z + s * hf];
      at = [p.x + c * 14, pY + 0.85 + 14 * (p.slope || 0) + hy * 0.4, p.z + s * 14];
      fov = clamp(1.15 + this.camGx * 0.002, 1.12, 1.19);
    } else if (this.cam === 2) {
      // BAKOM NÄRA
      const d2 = 6.8 + ext * 1.7; eye = [p.x - ch * d2, 0, p.z - sh * d2]; eye[1] = Math.max(pY + 2.7 + ext * 0.5, this.trk.heightAt(eye[0], eye[2]) + 1.6);
      at = [p.x + ch * (5 + ext), pY + 0.9 + ext * 0.3, p.z + sh * (5 + ext)];
    } else {
      // BAKOM HÖG
      const d3 = 12.5 + ext * 1.6; eye = [p.x - ch * d3, 0, p.z - sh * d3]; eye[1] = Math.max(pY + 6.8 + ext * 0.6, this.trk.heightAt(eye[0], eye[2]) + 3);
      at = [p.x + ch * 6, pY + 0.6, p.z + sh * 6];
    }

    // fartkänsla: synfältet vidgas lite i hög fart (mest bakom bilen, minst i förarvyn) och jaktkameran darrar svagt på ojämnt underlag
    { const kF = clamp((pV - 10) / 38, 0, 1), chase = this.cam === 2 || this.cam === 3; this.vFov = (this.vFov || 0) + ((chase ? 0.15 : this.cam === 1 ? 0.09 : 0.055) * kF * kF * (3 - 2 * kF) - (this.vFov || 0)) * Math.min(1, dt * 2.2); fov += this.vFov;
      if (chase && !this.paused) { const q = grvVib * 0.011 * kF + shk * 0.05; eye[1] += (Math.sin(this.t * 41) * 0.6 + Math.sin(this.t * 67 + 1.3) * 0.4) * q; const sx = Math.sin(this.t * 53) * q * 0.7; eye[0] -= sh * sx; eye[2] += ch * sx; } }

    const O = this.orbit, orbK = O && !this.photo ? ((O.k = O.on ? Math.min(1, O.k + dt / 0.18) : Math.max(0, O.k - dt / 0.3)), O.k * O.k * (3 - 2 * O.k)) : 0;
    if (this.ruts) this.view.updateRuts();
    for (const c of this.cars) if (c.obj) { if (c.sb) { if (c.sb.ver) this.view.softDeform(c.obj, c.sb, c.dmg || 0); } else if ((c.dmg || 0) > 4 || c.dentV) this.view.damageCar(c.obj, c.dmg || 0, c.dents, c.dentV || 0); }
    if (this.cfg.mode === 'time') this.ghostPose();
    if (this.view.setMud && (this.mudT = (this.mudT || 0) + 1) % 6 === 0) for (const c of this.cars) if (c.obj) this.view.setMud(c.obj, Math.min(1, (c.mud || 0) * 1.1));
    // i kupén syns den egna bilen inte; i förarvyerna får kupén en motorhuv med bilmodellens mått (View3.cockpitFront)
    const inside = !this.photo && !this.fly && orbK < 0.5 && this.state !== 'form' && (this.cam === 0 || this.cam === 1 || this.cam === DEFAULT_CAM), front = inside && this.cam !== 1 && !!p.obj?.userData?.glb;
    this.view.cockpitFront?.(p.obj, front);
    for (const c of this.cars) this.view.poseCar(c.obj, c.x, c.y, c.z, c.h, c.tRoll || 0, c.tPitch || 0, c.steer, c.wheelSpin ?? c.wspin, c.brk > 0.1, c.exit?.phase !== 'gone' && !(c === p && inside), (c.bodyRoll || 0) + (c.vR || 0), (c.bodyPitch || 0) + (c.vP || 0), (c.bY || 0) + (c.suspY || 0), c);
    let cockpit = null;
    if (this.cam === 0) { const sway = clamp((p.ay || 0) * 0.045 + Math.sin(this.t * 6.0) * 0.03, -0.45, 0.45);
      cockpit = [pMatC, M4.mul(pMatC, M4.localRotX(0.16, 0.78, -0.31, this.view.wheelTilt ?? 0.22, p.steer * 0.85 + (p.tugVis || 0))), M4.mul(pMatC, M4.localRotX(0.30, 1.06, -0.02, 0.0, sway)), null]; }
    if (this.cam === DEFAULT_CAM) {
      const m = pMatC;
      cockpit = [null, M4.mul(m, M4.localRotX(0.16, 0.78, -0.31, this.view.wheelTilt ?? 0.22, p.steer * 0.85 + (p.tugVis || 0))), null, m];
    }
    if (this.state === 'form' && this.formDepot) { // FORMATION FRÅN DEPÅN: kameran följer din bil bakifrån och lite ovanifrån
      const a = (this.fcH = this.fcH == null ? p.h : this.fcH + Math.atan2(Math.sin(p.h - this.fcH), Math.cos(p.h - this.fcH)) * Math.min(1, 2.2 * dt));
      eye = [p.x - Math.cos(a) * 9.5, 0, p.z - Math.sin(a) * 9.5]; eye[1] = Math.max(pY + 3.8, this.trk.heightAt(eye[0], eye[2]) + 1.5); at = [p.x + Math.cos(a) * 4, pY + 0.9, p.z + Math.sin(a) * 4]; fov = 0.95; up = [0, 1, 0]; cockpit = null;
    } else if (this.state === 'form') { // FORMATION: först från sidan framför startrutorna när bilarna rullar fram, sedan runt din bil
      const T = this.trk, u = this.formT / this.formDur, lead = this.cars.reduce((a, c) => Math.max(a, c.fg ? c.fg.f : -1e9), -1e9);
      if (u < 0.55) { // kameran glider framför klungan vid sidan av banan och stannar strax framför startrutorna
        let mx = 0, mz = 0, mi = 0; for (const c of this.cars) { mx += c.x; mz += c.z; mi += c.fg ? c.fg.f - c.fg.D * (1 - (1 - clamp(this.formT / c.fg.dur, 0, 1)) ** 2) : 0; } const N = this.cars.length; mx /= N; mz /= N; mi /= N;
        const fi = Math.min(lead + 9 / T.ds, mi + 16 / T.ds), ii = T.w(Math.round(fi)), side = T.outSign || 1, [ex, ez] = T.point(fi, side * (T.hwAt(ii) + 2.2));
        eye = [ex, T.heightAt(ex, ez) + 3.0, ez]; at = [mx, T.heightAt(mx, mz) + 0.6, mz]; fov = 0.85; }
      else { const k = (u - 0.55) / 0.45, e2 = k * k * (3 - 2 * k), a = p.h + 1.0 + (Math.PI - 1.0) * e2, d = 7.5 - 1.0 * e2;
        eye = [p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d]; eye[1] = Math.max(pY + 2.0 + e2 * 0.6, this.trk.heightAt(eye[0], eye[2]) + 1.2); at = [p.x + Math.cos(p.h) * 1.5, pY + 0.75, p.z + Math.sin(p.h) * 1.5]; fov = 0.95; }
      up = [0, 1, 0]; cockpit = null;
    }
    this.camEye = eye;
    if (orbK > 0) { // FRIKAMERA (höger musknapp): kretsar runt bilen relativt dess riktning och glider mjukt tillbaka när knappen släpps
      const a = p.h + O.yaw, cp = Math.cos(O.pitch), ty = pY + 0.7, oe = [p.x + Math.cos(a) * cp * O.dist, pY + 0.7 + Math.sin(O.pitch) * O.dist, p.z + Math.sin(a) * cp * O.dist];
      oe[1] = Math.max(oe[1], this.trk.heightAt(oe[0], oe[2]) + 0.3); const mix = (u, v) => u.map((x, i) => x + (v[i] - x) * orbK);
      eye = mix(eye, oe); at = mix(at, [p.x, ty, p.z]); up = mix(up, [0, 1, 0]); fov += (0.92 - fov) * orbK; if (orbK >= 0.5) cockpit = null;
    }
    this.camAt = at;
    if (this.fly) { // FRI FLYGNING (åskådare live): kameran är en drönare som man styr själv runt banan
      const F = this.flyStep(dt), cp = Math.cos(F.pitch); eye = [F.x, F.y, F.z]; at = [F.x + Math.cos(F.yaw) * cp, F.y + Math.sin(F.pitch), F.z + Math.sin(F.yaw) * cp]; up = [0, 1, 0]; fov = 1.0; cockpit = null; this.camEye = eye;
    } else if (this.photo) { // FOTOLÄGE: fri kamera som kretsar runt bilen
      const P = this.photo, tx = p.x, ty = pY + P.h, tz = p.z, cp = Math.cos(P.pitch);
      eye = [tx + Math.cos(P.yaw) * cp * P.dist, ty + Math.sin(P.pitch) * P.dist, tz + Math.sin(P.yaw) * cp * P.dist];
      eye[1] = Math.max(eye[1], this.trk.heightAt(eye[0], eye[2]) + 0.25); at = [tx, ty, tz]; up = [0, 1, 0]; fov = P.fov; cockpit = null;
    }
    if (this.evt) this.evTick(dt, eye, at);
    this.kamW = { eye: [...eye], at: [...at], inne: !inside || this.photo || this.fly || orbK >= 0.5 ? 0 : this.cam === 1 ? 0.35 : 1 }; // lyssnaren sitter i kameran
    this.view.frame({ eye, at, up, fov, dt, t: this.t, focus: [p.x, pY, p.z], particles: this.pl, dust: this.trk.surf.dust, cockpit, ws: this.state === 'run' || this.state === 'flag' || this.state === 'form' ? this.wsState(p) : null, gauges: { rpm: p.rpm || 0, max: (p.spec?.redline || 7000) + 500, kmh: Math.hypot(p.vx, p.vy) * 3.6, temp: p.temp || 80 } });
  }

  hud(dt) {
    const p = this.watched() || this.player, $ = this.$;
    { const el = $('hOff'), on = p.offRoad && p.offT > 0.05 && this.state === 'run' && !p.finished; el.hidden = !on; if (on) { const n = Math.max(1, Math.ceil(3 - p.offT)); if (el.dataset.n !== String(n)) { el.dataset.n = n; el.innerHTML = `${n}<small>utanför vägen</small>`; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } } else el.dataset.n = ''; }
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) $('hMsg').className = 'hud-msg'; }
    { const fc = $('hForm'); if (fc && !fc.hidden) { if (this.state === 'form') { if ((this.cardR = (this.cardR || 0) + dt) > 0.6) { this.cardR = 0; this.formCard(this.cfg); } }
      else { this.cardT -= dt; if (this.state === 'run' || this.gridT > this.goAt - 1.3) this.cardT = Math.min(this.cardT, 0.59 - dt); /* styrknapparna ska fram före startljuset */ fc.classList.toggle('out', this.cardT < 0.6); if (this.cardT <= 0) fc.hidden = true; } }
      if (fc) fc.closest('.race').classList.toggle('fcard', !fc.hidden && !fc.classList.contains('out')); }
    this.hudT -= dt; if (this.hudT > 0) return; this.hudT = 0.07; this.yellowHud();

    // 1. 5 Startljus
    const L = $('hLights');
    if (this.state === 'grid' || this.state === 'form') { // tydliga under starten: alla fem tänds samtidigt och slocknar samtidigt
      const on = this.state === 'grid' && this.gridT >= this.goAt - this.lightDur && this.gridT < this.goAt;
      if (on && !this.lightsWereOn && !this.intro) this.msg('GÖR DIG REDO…', Math.min(1.6, this.lightDur - 0.4), 'warn');
      this.lightsWereOn = on; L.classList.remove('dimmed'); L.classList.toggle('ready', on); L.querySelectorAll('i').forEach(e => e.className = on ? 'on' : '');
    } else if (!L.classList.contains('dimmed')) { // start: alla slocknar direkt, panelen tonas ner en stund senare
      if (this.lightsWereOn !== false) { L.querySelectorAll('i').forEach(e => e.className = ''); L.classList.remove('ready'); this.lightsWereOn = false; }
      if (this.t > 1.6 || this.replay) L.classList.add('dimmed');
    }

    // 2. Växel, 15-LED Shift Bar, RPM, Fart & Temperatur
    const spdKmh = Math.round(Math.hypot(p.vx, p.vy) * 3.6);
    const rpmRound = Math.round(p.rpm / 50) * 50;
    const gearStr = p.rev ? 'R' : String(p.spec.gearLabels?.[p.gear - 1] ?? p.gear);
    $('hGear').textContent = gearStr;
    $('hRpmT').textContent = rpmRound;
    $('hSpd').textContent = spdKmh;
    $('hTempTxt').textContent = Math.round(p.temp) + ' °C';

    const rpmFrac = clamp((p.rpm - 1200) / (p.spec.redline - 1200), 0, 1);
    const activeLeds = Math.round(rpmFrac * 15);
    $('hLeds').querySelectorAll('i').forEach((el, idx) => {
      if (idx >= activeLeds) el.className = '';
      else el.className = idx < 6 ? 'g' : idx < 11 ? 'y' : 'r';
    });

    // 3. In-Car Digital Rattdisplay i mitten längst ner
    const live = this.livePos(), myPos = live.indexOf(p) + 1;
    const lap = clamp(Math.floor(Math.max(0, p.prog) / this.trk.n) + 1, 1, this.cfg.laps);
    $('wcPos').textContent = 'P' + myPos;
    $('wcLap').textContent = `${lap}/${this.cfg.laps}`;
    $('wcGear').textContent = gearStr;
    $('wcSpd').textContent = spdKmh;
    $('wcRpm').textContent = rpmRound + ' RPM';
    $('wcTemp').textContent = Math.round(p.temp) + '°C';
    $('wcDmg').textContent = Math.round(p.dmg) + '%';
    if (this.useJoker) {
      $('wcJoker').textContent = p.coneDown ? 'L: KEILA!' : p.jokerDone ? 'L: KLAR ✓' : 'L: KVAR';
      $('wcJoker').style.color = p.coneDown ? '#ef4444' : p.jokerDone ? '#34d399' : '#facc15';
    }

    // 4. Vänster Topp: Leaderboard & tidsavstånd
    $('hPos').textContent = myPos;
    $('hLap').textContent = lap;
    const leaderProg = live[0].prog;
    const vRef = Math.max(12, Math.hypot(p.vx, p.vy));
    if (this.cfg.mode !== 'time') {
      $('hOrder').innerHTML = live.map((c, i) => {
        const col = c.isPlayer ? '#facc15' : `rgb(${c.paint.map(v => v * 255 | 0)})`;
        const gapS = i === 0 ? 'ledare' : '+' + fmt(Math.max(0, (leaderProg - c.prog) * this.trk.ds / vRef), 1);
        const jTag = this.useJoker && c.jokerDone && !c.coneDown ? ' <b style="color:#34d399">L</b>' : '';
        const sTag = c.sanction ? ` <b style="color:#fb7185">${c.sanction}</b>` : '';
        return `<div class="${c.isPlayer ? 'me ' : ''}${i === 0 || Math.abs(i + 1 - myPos) < 2 ? 'nr' : ''}"><span class="lb-l"><em class="num">${i + 1}</em><i class="dot" style="background:${col}"></i>${escH(String(c.name).split(' ')[0])}${jTag}${sTag}${c.lost ? ' <b style="color:#fbbf24" title="Tappad anslutning">📶</b>' : ''}</span><span>${c.lost ? 'väntar' : gapS}</span></div>`;
      }).join('');
      if (myPos > 1) {
        const ahead = live[myPos - 2];
        const gapAhead = Math.max(0, (ahead.prog - p.prog) * this.trk.ds / vRef);
        $('hGapLbl').textContent = '▲ ' + ahead.name.split(' ')[0];
        $('hGapVal').textContent = '−' + fmt(gapAhead, 1) + ' s';
      } else if (live.length > 1) {
        const behind = live[1];
        const gapBeh = Math.max(0, (p.prog - behind.prog) * this.trk.ds / vRef);
        $('hGapLbl').textContent = '▼ ' + behind.name.split(' ')[0];
        $('hGapVal').textContent = '+' + fmt(gapBeh, 1) + ' s';
      }
    }

    // 5. Bränsle, Skick, Däck & Lisälenkki
    $('hFuelKg').textContent = fmt(p.fuelKg, 1) + ' kg';
    $('hHealthBar').style.width = Math.max(0, 100 - p.dmg) + '%';
    $('hDmgTxt').textContent = `Skada ${Math.round(p.dmg)} % · ${p.hg ? 'Topplockspackning trasig!' : p.radLeak ? 'Kylare läcker!' : 'Kylare OK'}${p.steerDmg >= 25 ? ' · Styrning sned' : ''}${p.gearLoss ? ' · Växellåda −' + p.gearLoss : ''}`;
    $('hDbTxt').textContent = p.exhaustLoose ? '>110 dB LÖST!' : '≤110 dB OK';
    $('hDbTxt').style.color = p.exhaustLoose ? '#fb7185' : '#34d399';
    $('hWearF').textContent = Math.round(p.tireWearF) + ' %';
    $('hWearR').textContent = Math.round(p.tireWearR) + ' %';
    const gripPct = Math.round((p.gripF || 1) * 100);
    $('hGripPct').textContent = `${gripPct} / ${gripPct} %`;
    const jBadge = $('hJoker'), jMini = $('hJokerMini');
    if (this.useJoker) {
      if (p.coneDown) { jBadge.textContent = 'KEILA (Li)'; jBadge.className = 'hud-badge warn'; jMini.textContent = 'Lisälenkki: KEILA (Li)'; jMini.style.color = '#ef4444'; }
      else if (p.jokerDone) { jBadge.textContent = 'LISÄL. ✓'; jBadge.className = 'hud-badge on'; jMini.textContent = 'Lisälenkki: KÖRD ✓'; jMini.style.color = '#34d399'; }
      else { jBadge.textContent = 'LISÄLENKKI'; jBadge.className = 'hud-badge warn'; jMini.textContent = 'Lisälenkki: EJ KÖRD'; jMini.style.color = '#facc15'; }
    }

    // 6. Underlag, Bredd & Tider
    const curSurf = this.trk.surfOf ? this.trk.surfOf(p) : this.trk.surf;
    const curWidth = Math.round((this.trk.hwAt ? this.trk.hwAt(p.i) : this.trk.hw) * 2);
    $('hSurf').textContent = curSurf.name;
    $('hWidth').textContent = curWidth + ' m';
    $('hMuBar').style.width = Math.min(100, Math.round(curSurf.mu * 95)) + '%';
    const curLapT = Math.max(0, this.t - p.lastLapT);
    $('hTime').textContent = fmtTime3(curLapT);
    if (p.laps.length) $('hLastLap').textContent = fmtTime3(p.laps[p.laps.length - 1]);
    if (isFinite(p.bestLap)) {
      $('hBest').textContent = fmtTime3(p.bestLap);
      const frac = clamp(((p.prog % this.trk.n) + this.trk.n) % this.trk.n / this.trk.n, 0.01, 1);
      const dlt = curLapT - p.bestLap * frac;
      $('hDelta').textContent = (dlt >= 0 ? '+' : '−') + fmt(Math.abs(dlt), 2) + ' s';
      $('hDelta').style.color = dlt <= 0 ? '#34d399' : '#fb7185';
    }
    ['hS1', 'hS2', 'hS3'].forEach((id, idx) => {
      $(id).textContent = `S${idx + 1} ${p.sectors[idx] ? fmt(p.sectors[idx], 1) : '–'}`;
    });

    // 7. Vänster Botten: MOTORN JUST NU (Realtids MEP-telemetri vid aktuellt varvtal & gaspådrag!)
    const eng = engineAt(p.spec, Math.max(900, p.rpm));
    const thrScale = 0.08 + 0.92 * p.thr;
    const bmepNow = eng.bmep * thrScale - (1 - p.thr) * (eng.fmep + eng.pmep) * 0.65;
    const exmepNow = eng.exmep * thrScale;
    const htmepNow = eng.htmep * thrScale;
    const fmepNow = eng.fmep;
    const pmepNow = eng.pmep;
    $('mValBmep').textContent = fmt(bmepNow, 1) + ' bar';
    $('mValExmep').textContent = fmt(exmepNow, 1) + ' bar';
    $('mValHtmep').textContent = fmt(htmepNow, 1) + ' bar';
    $('mValFmep').textContent = fmt(fmepNow, 1) + ' bar';
    $('mValPmep').textContent = fmt(pmepNow, 1) + ' bar';
    $('mBarBmep').style.width = clamp(Math.abs(bmepNow) / 18 * 100, 4, 100) + '%';
    $('mBarExmep').style.width = clamp(exmepNow / 18 * 100, 4, 100) + '%';
    $('mBarHtmep').style.width = clamp(htmepNow / 14 * 100, 4, 100) + '%';
    $('mBarFmep').style.width = clamp(fmepNow / 5 * 100, 4, 100) + '%';
    $('mBarPmep').style.width = clamp(Math.abs(pmepNow) / 3 * 100, 4, 100) + '%';
    $('mValEtab').textContent = fmt(Math.max(0, eng.etab * 100 * p.thr), 1) + ' %';
    $('mValKnock').textContent = fmt(eng.margin, 1);
    $('mValKnock').style.color = eng.margin < 0 ? '#ef4444' : '#34d399';
    $('mValBsfc').textContent = `Förbrukning: ${fmt(eng.mf * 1000 * p.thr, 1)} g/s · bsfc ${Math.round(eng.bsfc * (p.thr > 0.1 ? 1 : 0))} g/kWh`;

    // 8. Däcktemperaturer, G-kraft, Radar & Minimap
    if (p.X) { // extrem fysik: däcktemperatur + varmtryck per hjul, koppling och laddtryck
      const pr = p.spec.press ?? 2, P = k => fmt(pr * (1 + (p.tireTemp[k] - 20) * 0.0022), 1);
      ['hTfl', 'hTfr', 'hTrl', 'hTrr'].forEach((id, k) => { $(id).textContent = Math.round(p.tireTemp[k]) + '° ' + P(k); });
      const xe = $('hXp'); xe.hidden = false; $('hClT').textContent = Math.round(p.X.clT) + ' °C'; $('hClT').style.color = p.X.clT > 240 ? '#f87171' : '#e5e7eb';
      $('hBstW').hidden = !p.X.tqNA; if (p.X.tqNA) $('hBst').textContent = fmt(p.X.bst, 1) + ' bar';
    } else {
    $('hTfl').textContent = Math.round(p.tireTemp[0]) + '°C';
    $('hTfr').textContent = Math.round(p.tireTemp[1]) + '°C';
    $('hTrl').textContent = Math.round(p.tireTemp[2]) + '°C';
    $('hTrr').textContent = Math.round(p.tireTemp[3]) + '°C'; }
    $('hTbrk').textContent = Math.round(p.brakeTemp) + ' °C';
    this.drawMap();
    this.drawRadar();
    this.drawGForce();
  }
}

// Beräknad 0–100 km/h-tid: kör bilens egen fysik rakt fram på torr asfalt med fullgas och automatväxling
export function accel0100(spec) {
  const trk = { surf: { mu: 1.0, B: 9, C: 1.35, crr: 0.015 }, surface: 'asfalt' };
  const tq = torqueTable(spec); let upRpm = spec.redline - 120, bp = 0;
  for (let r = 2000; r <= spec.redline; r += 250) { const p = tq(r) * r; if (p > bp) { bp = p; upRpm = Math.min(spec.redline - 120, r + 350); } }
  const c = { spec, tq, upRpm, x: 0, z: 0, h: 0, vx: 0, vy: 0, r: 0, ax: 0, ay: 0, rpm: spec.idle, gear: 1, thr: 1, brk: 0, steer: 0, hb: 0, shiftT: 0, pow: 1, onSurf: true, aids: { abs: 1, tc: 1, auto: 1 }, i: 0 };
  let t = 0; const dt = 1 / 120;
  while (c.vx < 100 / 3.6 && t < 60) { phys(c, dt, trk); t += dt; }
  return t;
}
