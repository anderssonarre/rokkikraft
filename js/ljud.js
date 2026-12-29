// Loppets ljud. Allt går genom en liten mixer:
//   motor (din bil) · rival (motståndare) · dack (däck och underlag) · krock (smällar och effekter) · miljo (vind)
//   → kupéfilter → kompressor → limiter → högtalare
// Alla värden glider mjukt (setTargetAtTime), så att varvtal, volym och filter aldrig ger klick mellan bildrutorna.
// Motorn byggs i lager efter bilens motorprofil (motorProfil), eller spelas från inspelade varvtalsslingor om de finns (assets/ljud).
import { engineWave, RallyAudioFX, soundKey } from './enginesound.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
export const MIX = [['motor', 'Motor (din bil)', 100], ['rival', 'Motorer (motståndare)', 75], ['dack', 'Däck och underlag', 100], ['krock', 'Krockar och effekter', 100], ['miljo', 'Vind och miljö', 70]];
export const mixOf = st => Object.fromEntries(MIX.map(([k, , d]) => [k, clamp(+(st?.mix?.[k] ?? d) || 0, 0, 150)]));

// ---------- motorprofiler ----------
// wob = ojämn tomgång, wobHz = hur fort den vandrar, idle = tomgångsvarv som hörs, h2/h3 = övertoner (avgasrasp), dist = distorsion på gas,
// lp0/lpR/lpL = lågpassfilter (grund, + varv, + gas), form = avgassystemets resonanser [Hz, Q, dB], hol = ihåligt motorbromsljud [Hz, dB],
// ins = insugsbrus, sub = grundton, shift = dipp vid växling (s), lim = varvstoppets hack (Hz), pops = avgassmällar vid gassläpp
const BAS = { wob: 0.02, wobHz: 1.6, idle: 900, sub: 0.34, h2: 0.22, h3: 0.10, dist: 0.6, lp0: 420, lpR: 2300, lpL: 2100, form: [[130, 1.0, 5], [620, 1.4, 4]], hol: [210, 7], ins: 0.20, shift: 0.09, lim: 17, pops: 0.5, gain: 1, turbo: 0, bov: 0 };
export const PROFILER = {
  gammal4: { ...BAS, namn: 'Gammal radfyra', wob: 0.055, wobHz: 1.15, idle: 820, sub: 0.52, h2: 0.13, h3: 0.05, dist: 0.50, lp0: 300, lpR: 1500, lpL: 1350, form: [[96, 1.1, 8], [430, 1.3, 5]], hol: [165, 9], ins: 0.30, shift: 0.11, lim: 12, pops: 0.55, gain: 1.0 }, // dov, förgasarsug och haltande tomgång
  modern4: { ...BAS, namn: 'Modern radfyra', wob: 0.018, wobHz: 2.1, idle: 930, sub: 0.28, h2: 0.30, h3: 0.17, dist: 0.62, lp0: 520, lpR: 2900, lpL: 2500, form: [[150, 1.0, 4], [980, 1.6, 5]], hol: [260, 6], ins: 0.22, shift: 0.08, lim: 19, pops: 0.35, gain: 1.3 }, // ljus, raspig och jämn
  turbo4: { ...BAS, namn: 'Turbofyra (rally)', wob: 0.07, wobHz: 1.7, idle: 1250, sub: 0.44, h2: 0.24, h3: 0.12, dist: 0.85, lp0: 420, lpR: 2100, lpL: 2000, form: [[118, 1.0, 7], [720, 1.5, 6]], hol: [190, 8], ins: 0.26, shift: 0.06, lim: 22, pops: 1.0, gain: 0.95, turbo: 1, bov: 1 },
  boxer4: { ...BAS, namn: 'Boxerfyra', wob: 0.06, wobHz: 1.4, idle: 1000, sub: 0.62, h2: 0.12, h3: 0.09, dist: 0.7, lp0: 330, lpR: 1700, lpL: 1700, form: [[82, 1.1, 9], [360, 1.4, 5]], hol: [140, 9], ins: 0.20, shift: 0.07, lim: 18, pops: 0.8, gain: 0.9, turbo: 0.9, bov: 1 },
  r3: { ...BAS, namn: 'Rak trea', wob: 0.06, wobHz: 1.3, sub: 0.46, h2: 0.24, h3: 0.08, lp0: 380, lpR: 2000, form: [[105, 1.0, 7], [540, 1.4, 4]], pops: 0.4 },
  r5: { ...BAS, namn: 'Rak femma', wob: 0.035, wobHz: 1.5, idle: 850, sub: 0.40, h2: 0.20, h3: 0.16, dist: 0.72, lp0: 400, lpR: 2300, lpL: 2100, form: [[112, 1.0, 7], [560, 1.8, 7]], hol: [180, 8], ins: 0.22, pops: 0.65, gain: 1.02 },
  r6: { ...BAS, namn: 'Rak sexa', wob: 0.012, idle: 780, sub: 0.24, h2: 0.34, h3: 0.14, dist: 0.5, lp0: 480, lpR: 3000, lpL: 2300, form: [[138, 1.0, 4], [860, 1.5, 6]], hol: [240, 6], pops: 0.4 },
  v6: { ...BAS, namn: 'V6', wob: 0.03, wobHz: 1.2, idle: 760, sub: 0.42, h2: 0.18, h3: 0.20, dist: 0.74, lp0: 340, lpR: 1900, lpL: 1950, form: [[92, 1.1, 8], [480, 1.5, 6]], hol: [155, 9], ins: 0.18, shift: 0.10, lim: 15, pops: 0.6, gain: 1.08 }, // mörkt, ojämnt morr med rasp i tre-takt
  v8: { ...BAS, namn: 'V8', wob: 0.045, wobHz: 0.9, idle: 700, sub: 0.55, h2: 0.10, h3: 0.08, dist: 0.72, lp0: 300, lpR: 1700, lpL: 1700, form: [[76, 1.1, 10], [340, 1.4, 6]], hol: [120, 10], ins: 0.18, shift: 0.11, lim: 13, pops: 0.9, gain: 0.85 },
  v8flat: { ...BAS, namn: 'V8 (högvarvig)', wob: 0.02, idle: 950, sub: 0.26, h2: 0.34, h3: 0.18, dist: 0.7, lp0: 520, lpR: 3100, lpL: 2500, form: [[120, 1, 5], [1100, 1.6, 6]], hol: [230, 7], lim: 20, pops: 0.7 },
  dieselv6: { ...BAS, namn: 'Diesel-V6', wob: 0.035, wobHz: 1.1, idle: 760, sub: 0.52, h2: 0.28, h3: 0.12, dist: 0.85, lp0: 480, lpR: 1350, lpL: 1250, form: [[84, 1.1, 8], [1350, 2.0, 6]], hol: [145, 6], ins: 0.16, shift: 0.13, lim: 11, pops: 0, gain: 0.85, turbo: 0.95, bov: 0.3 }, // knackande, mörk och med tydligt turbovin
  diesel: { ...BAS, namn: 'Diesel', wob: 0.03, wobHz: 0.8, idle: 650, sub: 0.60, h2: 0.30, h3: 0.05, dist: 0.9, lp0: 520, lpR: 900, lpL: 900, form: [[70, 1.1, 9], [1250, 2.2, 6]], hol: [130, 5], ins: 0.12, shift: 0.16, lim: 9, pops: 0, gain: 0.66, turbo: 0.7, bov: 0.35 },
};
const NIV = { dack: 1.9, krock: 1.5 }; // grundbalans mellan bussarna när alla reglage står lika
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
export function motorTyp(s) {
  const n = `${s?.engName || ''} ${s?.engId || ''}`, k = soundKey(s);
  if (/TDI|diesel|HDi|paccar|\bD5\b|dCi|CDI/i.test(n)) return s?.sot ? 'dieselv6' : 'diesel'; if (/boxer|pokseri|subaru|porsche/i.test(n)) return 'boxer4';
  if (k !== 'r4') return k; if ((s?.boost || 0) > 0.3) return 'turbo4';
  return /volvo_b2|pinto|sierra_dohc|_cih_|rocam|_alt\b|nissan_a1|_cvh_|\b8V\b/i.test(n) || (s?.redline || 7000) <= 6100 ? 'gammal4' : 'modern4';
}
// varje bil får sin egen variant av motortypen: avgassystem, tomgång och rasp skiljer lite efter bil och motor
export function motorProfil(s) {
  const typ = motorTyp(s), P = PROFILER[typ] || PROFILER.modern4, h = hash((s?.id || '') + '|' + (s?.engId || '')), r = k => ((h >>> (k * 5)) & 31) / 31 * 2 - 1, vd = clamp((s?.Vd || 2) / (typ === 'diesel' ? 10 : typ.startsWith('v8') ? 4.3 : typ === 'v6' ? 2.8 : 2), 0.6, 1.5), f = Math.pow(vd, -0.28) * (1 + r(0) * 0.09);
  const box = `${s?.boxName || ''}`, rak = /sekv|sequ|dog|\brak|Sadev|Hewland|Quaife|Xtrac|Drenth|3MO|Samsonas/i.test(box) || /^rc_/.test(s?.engId || '') || (s?.shift || 1) <= 0.145; // rakskuren tävlingslåda
  return { ...P, typ, key: soundKey(s), cyl: s?.cyl || 4, wob: P.wob * (1 + r(1) * 0.3), wobHz: P.wobHz * (1 + r(2) * 0.2), idle: P.idle * (1 + r(3) * 0.05), h2: P.h2 * (1 + r(4) * 0.25), h3: P.h3 * (1 + r(1) * 0.3), lp0: P.lp0 * f, lpR: P.lpR * f, form: P.form.map(([a, q, g], i) => [a * f * (1 + r(i + 2) * 0.06), q, g + r(i + 3)]), hol: [P.hol[0] * f, P.hol[1]], rak,
    turbo: (s?.boost || 0) > 0 ? P.turbo || 0.8 : 0, bov: (s?.boost || 0) > 0 ? Math.max(P.bov, 0.5) : 0 };
}

// ---------- hjälp: brus och distorsion (delas av alla röster) ----------
const shared = ac => ac.__rk ||= (() => { const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = n.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; p = p * 0.7 + w * 0.3; d[i] = w * 0.7 + p * 0.5; }
  const curve = (k, a) => { const c = new Float32Array(1024), t = Math.tanh(k * (1 + a)); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = (Math.tanh(k * (x + a)) - Math.tanh(k * a)) / t; } return c; }; return { noise: n, ren: curve(1.5, 0), skev: curve(4.8, 0.16), topp: curve(1.15, 0) }; })();

// ---------- en motor: synt i lager ----------
export class MotorRost {
  constructor(ac, out, prof, lite = false) {
    this.ac = ac; this.lite = lite; this.src = []; const N = shared(ac), G = v => { const g = ac.createGain(); g.gain.value = v; return g; }, F = (t, f, q = 0.7, db = 0) => { const b = ac.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.gain.value = db; return b; }, O = t => { const o = ac.createOscillator(); if (t) o.type = t; o.frequency.value = 30; o.start(); this.src.push(o); return o; };
    this.out = G(0); this.amp = G(0); this.pre = G(1); this.oC = O(); this.oF = O('sine'); this.o2 = O('sawtooth'); this.gC = G(0.7); this.gF = G(0.3); this.g2 = G(0);
    this.oC.connect(this.gC).connect(this.pre); this.oF.connect(this.gF).connect(this.pre); this.o2.connect(this.g2).connect(this.pre);
    if (!lite) { this.o3 = O('sawtooth'); this.g3 = G(0); this.o3.connect(this.g3).connect(this.pre); }
    const a = ac.createWaveShaper(), b = ac.createWaveShaper(); a.curve = N.ren; b.curve = N.skev; this.gA = G(1); this.gB = G(0); this.pre.connect(a); a.connect(this.gA); this.pre.connect(b); b.connect(this.gB);
    this.f1 = F('peaking', 120, 1, 6); this.f2 = F('peaking', 600, 1.4, 4); this.hol = F('peaking', 200, 2.2, 0); this.lp = F('lowpass', 600, 0.9); this.gA.connect(this.f1); this.gB.connect(this.f1); this.f1.connect(this.f2); this.f2.connect(this.hol); this.hol.connect(this.lp); this.lp.connect(this.amp); this.amp.connect(this.out); this.out.connect(out);
    // ojämn tomgång: styrkan pendlar i halva arbetscykeln (en cylinder som drar sämre)
    this.lfo = O('sine'); this.lfoG = G(0); this.lfo.connect(this.lfoG); this.lfoG.connect(this.amp.gain);
    // insugsbrus som pulserar i takt med tändningarna
    const ns = this.ns = ac.createBufferSource(); ns.buffer = N.noise; ns.loop = true; ns.start(0, Math.random() * 1.5); this.src.push(ns); this.nB = F('bandpass', 500, 0.8); this.nG = G(0); this.nM = G(0); ns.connect(this.nB); this.nB.connect(this.nG); this.oF.connect(this.nM); this.nM.connect(this.nG.gain); this.nG.connect(this.out);
    if (!lite) { this.tB = F('bandpass', 5200, 14); this.tG = G(0); ns.connect(this.tB); this.tB.connect(this.tG); this.oT = O('sine'); this.tS = G(0); this.oT.connect(this.tS); this.tG.connect(this.out); this.tS.connect(this.out); } // turbovin
    this.r = 900; this.L = 0; this.co = 0; this.sh = 0; this.w = 0; this.T = Math.random() * 9; this.lim = 0; this.gear = null; this.pT = 0; this.pB = 0; this.setProfil(prof);
  }
  setProfil(p) { if (this.P === p) return; this.P = p; this.oC.setPeriodicWave(engineWave(this.ac, p.key)); const t = this.ac.currentTime, S = (a, v) => a.setTargetAtTime(v, t, 0.03); S(this.f1.frequency, p.form[0][0]); S(this.f1.Q, p.form[0][1]); S(this.f1.gain, p.form[0][2]); S(this.f2.frequency, p.form[1][0]); S(this.f2.Q, p.form[1][1]); S(this.f2.gain, p.form[1][2]); S(this.hol.frequency, p.hol[0]); }
  // s = { rpm, thr, redline, idle, bst (laddtryck 0–1), gear, dop, loose, dmg, vol }; svar: { shift, bov } när något ska höras i effektbussen
  update(s, dt) {
    const P = this.P, t = this.ac.currentTime, idle = s.idle || 900, red = Math.max(1500, s.redline || 6800), S = (a, v, tau = 0.03) => a.setTargetAtTime(v, t, tau), ev = {}; dt = clamp(dt, 0.001, 0.1); this.T += dt;
    // växling: kort dipp i volym och kraft, sedan landar varvet mjukt på det nya
    if (s.gear != null) { if (this.gear != null && s.gear !== this.gear && s.gear > 0 && this.gear > 0) { this.sh = s.gear > this.gear ? P.shift : P.shift * 0.6; this.shT = 0.22; ev.shift = s.gear > this.gear ? 1 : -1; } this.gear = s.gear; }
    const cut = this.sh > 0; this.sh -= dt; this.shT = Math.max(0, (this.shT || 0) - dt); const thr = cut ? s.thr * 0.12 : s.thr;
    this.r += (Math.max(idle * 0.8, s.rpm || idle) - this.r) * (1 - Math.exp(-dt / (this.shT > 0 ? 0.055 : 0.028))); this.L += (thr - this.L) * (1 - Math.exp(-dt / (thr > this.L ? 0.035 : 0.055)));
    const rn = clamp((this.r - idle) / (red - idle), 0, 1.1), id = clamp(1 - (this.r - idle) / 700, 0, 1), L = this.L, coT = L < 0.12 && rn > 0.14 ? 1 : 0; this.co += (coT - this.co) * (1 - Math.exp(-dt / 0.06));
    // levande tomgång: varvet vandrar och hackar lite
    this.w += (Math.random() * 2 - 1) * Math.sqrt(dt) * 2.2 - this.w * dt * 3.5; const wob = id * P.wob * (0.6 * Math.sin(this.T * TAU * P.wobHz) + 0.4 * Math.sin(this.T * TAU * P.wobHz * 2.7 + 1) + 0.8 * clamp(this.w, -1, 1));
    // varvstopp: bränslet hackas rytmiskt bort
    const onLim = (s.rpm || 0) > red * 0.985 && s.thr > 0.5; this.lim = onLim ? this.lim + dt : 0; const hack = onLim && (this.lim * P.lim) % 1 < 0.45;
    const rpm = this.r * (1 + id * (P.idle / 900 - 1)) * (1 + wob) * (s.dop || 1) * (hack ? 0.975 : 1), fire = rpm / 60 * P.cyl / 2, cyc = rpm / 120, dmg = clamp(((s.dmg || 0) - 35) / 65, 0, 1);
    this.fire = fire; S(this.oC.frequency, cyc, 0.014); S(this.oF.frequency, fire, 0.014); S(this.o2.frequency, fire * 2, 0.014); if (this.o3) S(this.o3.frequency, fire * 3, 0.014); S(this.lfo.frequency, Math.max(1.5, cyc / 2), 0.03);
    S(this.gF.gain, P.sub * (1 - 0.45 * rn)); S(this.g2.gain, P.h2 * (0.25 + 0.75 * L) * Math.pow(rn, 0.6)); if (this.g3) S(this.g3.gain, P.h3 * L * rn);
    const dirty = clamp(P.dist * (0.10 + 0.9 * L) * (0.45 + 0.55 * rn) + dmg * 0.25 + (s.loose ? 0.2 : 0), 0, 1); S(this.gB.gain, dirty * 0.8, 0.04); S(this.gA.gain, 1 - 0.6 * dirty, 0.04); S(this.pre.gain, 0.75 + 0.55 * L, 0.04);
    S(this.lp.frequency, clamp((P.lp0 + rn * P.lpR * (0.45 + 0.55 * L) + L * P.lpL) * (1 - 0.48 * this.co) * (s.loose ? 1.35 : 1), 160, 9000), 0.04); S(this.hol.gain, this.co * P.hol[1], 0.05);
    const a = (0.46 + 0.54 * L) * (0.62 + 0.38 * rn) * (1 - 0.24 * this.co) * (1 + 0.6 * id * (1 - L)) * (cut ? 0.22 : 1) * (hack ? 0.18 : 1) * (s.loose ? 1.2 : 1); S(this.amp.gain, a, cut || hack ? 0.008 : 0.025); S(this.lfoG.gain, a * id * clamp(P.wob * 7 + dmg * 0.3, 0, 0.45), 0.05);
    S(this.nB.frequency, clamp(260 + fire * 3.2, 200, 3200)); const n = P.ins * Math.pow(L, 1.3) * (0.15 + 0.85 * rn) * (cut || hack ? 0.2 : 1); S(this.nG.gain, n * 0.6); S(this.nM.gain, n * 0.5);
    if (this.tG) { const b = clamp(s.bst || 0, 0, 1.6) * P.turbo, tf = 2600 + 4600 * clamp(rn * 0.7 + b * 0.35, 0, 1.1); S(this.tB.frequency, tf, 0.08); S(this.oT.frequency, tf, 0.08); S(this.tG.gain, b * 0.10 * (0.4 + 0.6 * rn), 0.06); S(this.tS.gain, b * 0.006 * rn, 0.06);
      if (P.bov && this.pB > 0.35 && (cut || (this.pT > 0.5 && s.thr < 0.2)) && t - (this.bovT || -9) > 0.35) { this.bovT = t; ev.bov = clamp(this.pB, 0.3, 1.2) * P.bov; } this.pB = Math.max(s.bst || 0, this.pB - dt * 3); }
    this.pT = Math.max(s.thr, this.pT - dt * 5); S(this.out.gain, P.gain * (s.vol ?? 1), 0.04); return ev;
  }
  tyst() { this.out.gain.setTargetAtTime(0, this.ac.currentTime, 0.05); }
  stop() { for (const o of this.src) try { o.stop(); } catch (e) { } try { this.out.disconnect(); } catch (e) { } }
}

// ---------- inspelade motorljud: varvtalsslingor för tomgång, lågvarv, mellanvarv och högvarv, helst med och utan gas ----------
// set = { on: [{ url|buffer, rpm }], off: [...] }. Slingorna korsfadas (lika effekt) efter varvtal; uppspelningsfarten ändras bara måttligt runt
// varje slingas eget varvtal (0,72–1,38), så att ljudet aldrig låter som en heliumröst. Saknas en fil eller går den inte att läsa används synten.
export class SampelRost {
  constructor(ac, out, set) { this.ac = ac; this.out = ac.createGain(); this.out.gain.value = 0; this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.lp.connect(this.out); this.out.connect(out); this.lager = [];
    for (const [k, L] of [['on', set.on], ['off', set.off]]) for (const q of [...(L || [])].sort((a, b) => a.rpm - b.rpm)) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = q.buffer; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.lp); s.start(0, Math.random() * q.buffer.duration); this.lager.push({ k, rpm: q.rpm, s, g }); }
    this.harOff = this.lager.some(l => l.k === 'off'); this.L = 0; this.r = 900; }
  update(s, dt, prof) { const t = this.ac.currentTime; this.r += (s.rpm - this.r) * (1 - Math.exp(-dt / 0.04)); this.L += (s.thr - this.L) * (1 - Math.exp(-dt / 0.05)); const r = this.r * (s.dop || 1), x = Math.log(Math.max(300, r));
    for (const k of this.harOff ? ['on', 'off'] : ['on']) { const A = this.lager.filter(l => l.k === k), mix = this.harOff ? (k === 'on' ? Math.sin(this.L * Math.PI / 2) : Math.cos(this.L * Math.PI / 2)) : 0.45 + 0.55 * this.L; let i = 0; while (i < A.length - 2 && x > Math.log(A[i + 1].rpm)) i++;
      A.forEach((l, j) => { let w = 0; if (A.length === 1) w = 1; else if (j === i || j === i + 1) { const u = clamp((x - Math.log(A[i].rpm)) / (Math.log(A[i + 1].rpm) - Math.log(A[i].rpm)), 0, 1); w = j === i ? Math.cos(u * Math.PI / 2) : Math.sin(u * Math.PI / 2); } l.w = w * mix; l.g.gain.setTargetAtTime(l.w, t, 0.03); l.s.playbackRate.setTargetAtTime(clamp(r / l.rpm, 0.72, 1.38), t, 0.02); }); }
    this.lp.frequency.setTargetAtTime(2200 + 7000 * this.L, t, 0.05); this.out.gain.setTargetAtTime((s.vol ?? 1) * (prof?.gain || 1), t, 0.04); }
  stop() { for (const l of this.lager) try { l.s.stop(); } catch (e) { } try { this.out.disconnect(); } catch (e) { } }
}
// assets/ljud/motorer.json: { "profiler": { "<bil-id | motor-id | motortyp>": { "lage": "ersatt" | "blanda", "on": { "tomgang": ["fil.ogg", 900], "lag": [...], "mellan": [...], "hog": [...] }, "off": {...} } } }
let MANI = null;
export const ljudManifest = () => MANI ||= fetch('assets/ljud/motorer.json').then(r => r.ok ? r.json() : null).catch(() => null);
export async function laddaSampel(ac, spec, typ, mani) {
  const M = (mani || await ljudManifest())?.profiler; if (!M) return null; const def = M[spec.id] || M[spec.engId] || M[typ]; if (!def) return null;
  const get = async L => (await Promise.all(Object.values(L || {}).map(async q => { const [url, rpm] = q; if (!(rpm > 0) || typeof url !== 'string' || !/^[\w./-]+$/.test(url) || url.includes('..')) return null; try { const r = await fetch('assets/ljud/' + url); if (!r.ok) return null; const b = await ac.decodeAudioData(await r.arrayBuffer()); return b?.duration > 0.05 ? { buffer: b, rpm } : null; } catch (e) { return null; } }))).filter(Boolean);
  const [on, off] = await Promise.all([get(def.on), get(def.off)]); return on.length >= 2 ? { on, off, lage: def.lage === 'blanda' ? 'blanda' : 'ersatt' } : null; // färre än två slingor: synten
}

// ---------- hela ljudbilden ----------
export class LoppLjud {
  constructor(ac, spec, settings, dest = ac.destination) {
    this.ac = ac; const N = shared(ac), G = v => { const g = ac.createGain(); g.gain.value = v; return g; }, F = (t, f, q = 0.7, db = 0) => { const b = ac.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.gain.value = db; return b; };
    const C = (th, kn, ra, at, re) => { const c = ac.createDynamicsCompressor(); c.threshold.value = th; c.knee.value = kn; c.ratio.value = ra; c.attack.value = at; c.release.value = re; return c; };
    this.master = G(0); const lim = this.comp = C(-16, 14, 4, 0.005, 0.16), tak = C(-4, 2, 20, 0.001, 0.08), topp = ac.createWaveShaper(); topp.curve = N.topp; this.master.connect(lim); lim.connect(tak); tak.connect(topp); topp.connect(dest);
    // bussarna: volym → kupéfilter → master
    this.mix = mixOf(settings); this.bus = {}; this.kup = {}; const INNE = { motor: [1500, 0.92], rival: [950, 0.62], dack: [1150, 0.62], krock: [2400, 0.95], miljo: [900, 0.38] };
    for (const [k] of MIX) { const g = this.bus[k] = G(this.mix[k] / 100 * (NIV[k] || 1)), lp = F('lowpass', 18000, 0.5), ut = G(1); g.connect(lp); lp.connect(ut); ut.connect(k === 'motor' ? (this.bas = F('peaking', 78, 1.1, 0)) : this.master); this.kup[k] = { lp, ut, inne: INNE[k] }; } this.bas.connect(this.master); // basen: karossens resonans inne i bilen
    this.riktF = F('highshelf', 1800, 0.7, 0); this.riktG = G(1); this.riktF.connect(this.riktG); this.riktG.connect(this.bus.motor); // avgasriktning (utvändig kamera)
    this.prof = motorProfil(spec); this.motor = new MotorRost(ac, this.riktF, this.prof); this.sampel = null; laddaSampel(ac, spec, this.prof.typ).then(s => { if (s && !this.dead) { this.sampel = new SampelRost(ac, this.riktF, s); this.sampelLage = s.lage; } }).catch(() => { });
    this.fx = new RallyAudioFX(ac, this.bus.dack, { gain: 1, profileKey: this.prof.key, sfx: this.bus.krock, eng: this.riktF, straight: this.prof.rak, popRate: this.prof.pops * 0.05 });
    // motståndarna: tre röster i 3D
    this.rost = [0, 1, 2].map(() => { const p = ac.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 7; p.rolloffFactor = 1.15; p.maxDistance = 400; p.connect(this.bus.rival); const g = G(0), f = F('bandpass', 1900, 0.7), ns = ac.createBufferSource(); ns.buffer = N.noise; ns.loop = true; ns.playbackRate.value = 0.8 + Math.random() * 0.4; ns.start(); ns.connect(f); f.connect(g); g.connect(p); return { p, g, f, ns, v: null, car: null }; });
    // vind och karossvibration
    const w = ac.createBufferSource(); w.buffer = N.noise; w.loop = true; w.playbackRate.value = 0.7; w.start(); this.vF = F('bandpass', 500, 0.6); this.vG = G(0); w.connect(this.vF); this.vF.connect(this.vG); this.vG.connect(this.bus.miljo); this.vib = F('lowpass', 95, 1.2); this.vibG = G(0); w.connect(this.vib); this.vib.connect(this.vibG); this.vibG.connect(this.master); this.w = w;
    this.inne = 0; this.profC = new Map();
  }
  get ok() { return !this.dead && !!this.fx?.ok; }
  volym(v, tau = 0.05) { this.master.gain.setTargetAtTime(v, this.ac.currentTime, tau); }
  // s = { bil (spelarens värden), andra: [{ id, spec, x, y, z, vx, vz, rpm, thr, gear, v, slide, onSurf, loose }], kam: { x, y, z, fx, fz, inne 0–1, vx, vz } }
  update(s, dt) {
    if (this.dead || this.ac.state === 'closed') return; const t = this.ac.currentTime, S = (a, v, tau = 0.05) => a.setTargetAtTime(v, t, tau), K = s.kam, B = s.bil;
    // inne i kupén: dovare, mindre vind och grus, mer bas
    this.inne += ((K.inne || 0) - this.inne) * Math.min(1, dt * 9); const q = this.inne; for (const k in this.kup) { const U = this.kup[k]; S(U.lp.frequency, Math.exp(Math.log(18000) + (Math.log(U.inne[0]) - Math.log(18000)) * q)); S(U.ut.gain, 1 + (U.inne[1] - 1) * q); }
    S(this.bas.gain, 5.5 * q); S(this.vibG.gain, q * clamp(0.03 + 0.10 * (B.rpm / (B.redline || 7000)) * (0.4 + 0.6 * B.thr) + 0.08 * Math.min(1, B.v / 30) * (B.st === 'grus' ? 1 : 0.4), 0, 0.2));
    // avgasriktning: starkast och ljusast bakom bilen, dovare framför
    const dx = B.x - K.x, dz = B.z - K.z, d = Math.hypot(dx, dz), bak = d > 1.2 ? (dx * Math.cos(B.h) + dz * Math.sin(B.h)) / d : 1, ute = 1 - q; S(this.riktF.gain, ute * (bak * 3 - 2)); S(this.riktG.gain, 1 + ute * (0.14 * bak - 0.10) - ute * clamp((d - 9) / 60, 0, 0.75));
    const tyst = s.paus ? 0 : 1, syn = this.sampel && this.sampelLage === 'ersatt' ? 0 : this.sampel ? 0.5 : 1;
    const ev = this.motor.update({ ...B, vol: 0.17 * syn * tyst }, dt); this.sampel?.update({ ...B, vol: 0.26 * (this.sampelLage === 'ersatt' ? 1 : 0.6) * tyst }, dt, this.prof); if (ev.bov && tyst) this.fx.dump?.(ev.bov);
    this.fx.update({ ...B.fx, paused: !!s.paus }, dt); if (B.bottna > 0.8) this.fx.landing(clamp(B.bottna / 3.2, 0.2, 1.1), false);
    // vind: växer med farten, tydligast i utvändiga kameror
    const vk = clamp(B.v / 45, 0, 1.2); S(this.vF.frequency, 320 + 900 * vk); S(this.vG.gain, tyst * vk * vk * 0.26, 0.12);
    // lyssnaren sitter i kameran
    const Li = this.ac.listener; if (Li.positionX) { S(Li.positionX, K.x, 0.02); S(Li.positionY, K.y, 0.02); S(Li.positionZ, K.z, 0.02); S(Li.forwardX, K.fx, 0.03); S(Li.forwardY, 0, 0.03); S(Li.forwardZ, K.fz, 0.03); S(Li.upX, 0); S(Li.upY, 1); S(Li.upZ, 0); } else if (Li.setPosition) { Li.setPosition(K.x, K.y, K.z); Li.setOrientation(K.fx, 0, K.fz, 0, 1, 0); }
    // de närmaste motståndarna: samma bil behåller sin röst, så att inget hoppar mellan rösterna
    const nr = s.andra.map(o => ({ o, d: Math.hypot(o.x - K.x, o.z - K.z) })).filter(x => x.d < 170).sort((a, b) => a.d - b.d).slice(0, 3), kvar = new Set(nr.map(x => x.o.id)); for (const V of this.rost) if (V.car != null && !kvar.has(V.car)) V.car = null;
    for (const { o } of nr) if (!this.rost.some(V => V.car === o.id)) { const V = this.rost.find(V => V.car == null); V.car = o.id; let p = this.profC.get(o.id); if (!p) this.profC.set(o.id, p = motorProfil(o.spec)); V.v ||= new MotorRost(this.ac, V.p, p, true); V.v.setProfil(p); V.ny = 1; }
    for (const V of this.rost) { const x = nr.find(x => x.o.id === V.car); if (!x) { V.v?.tyst(); S(V.g.gain, 0, 0.08); continue; } const o = x.o, dd = x.d || 1, ux = (o.x - K.x) / dd, uz = (o.z - K.z) / dd, mot = -((o.vx - K.vx) * ux + (o.vz - K.vz) * uz), dop = clamp(1 + clamp(mot, -60, 60) / 343 * 0.75, 0.88, 1.14), tau = V.ny ? 0.001 : 0.03; V.ny = 0; // diskret doppler
      const P = V.p; if (P.positionX) { S(P.positionX, o.x, tau); S(P.positionY, o.y + 0.6, tau); S(P.positionZ, o.z, tau); } else P.setPosition(o.x, o.y + 0.6, o.z);
      V.v.update({ rpm: o.rpm, thr: o.thr, gear: o.gear, redline: o.spec.redline, idle: o.spec.idle, loose: o.loose, dmg: o.dmg, dop, vol: 0.20 * tyst }, dt); S(V.g.gain, tyst * (o.onSurf === false ? 0.16 : 0.09) * Math.min(1, o.v / 25) * (0.45 + Math.min(1.5, o.slide))); S(V.f.frequency, 1300 + o.v * 28); }
  }
  small(v, o = {}) { if (this.dead) return; this.fx.impact(clamp(v / 12, 0.06, 1.4) * (o.k ?? 1), v); }
  skrap(k) { this.fx.scrape?.(k); }
  stop() { this.dead = true; try { this.fx.stop(); } catch (e) { } this.motor.stop(); this.sampel?.stop(); for (const V of this.rost) { V.v?.stop(); try { V.ns.stop(); } catch (e) { } } try { this.w.stop(); } catch (e) { } }
}

// Provlyssning i inställningarna: tomgång, gaspådrag, uppväxling, varvstopp och gassläpp med den valda bilens motorprofil
let PROV = null;
export function provLjud(spec, settings) {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; if (PROV) { PROV(); return; }
  const ac = new AC(), J = new LoppLjud(ac, spec, settings), red = spec.redline || 6800, idle = spec.idle || 900; J.volym(clamp((settings?.vol ?? 50) / 100, 0, 1) * 1.5, 0.05); ac.resume?.();
  let t = 0, last = performance.now(), rpm = idle, gear = 1, id = 0; const slut = PROV = () => { clearInterval(id); J.volym(0, 0.05); PROV = null; setTimeout(() => { J.stop(); ac.close().catch(() => { }); }, 250); };
  id = setInterval(() => { const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; t += dt; let thr = 0; if (t < 2) rpm += (idle - rpm) * dt * 6; else if (t < 3.6) { thr = 1; rpm += (red * 0.96 - idle) / 1.6 * dt; } else if (t < 5.2) { if (gear < 2) { gear = 2; rpm = red * 0.62; } thr = 1; rpm += red * 0.23 * dt; } else if (t < 6.2) { thr = 1; rpm = red; } else if (t < 8.4) rpm += (idle - rpm) * dt * 1.5; else { slut(); return; }
    J.update({ kam: { x: 0, y: 1.5, z: 0, fx: 1, fz: 0, inne: 0, vx: 0, vz: 0 }, bil: { x: 5, z: 0, h: 0, rpm, thr, redline: red, idle, bst: (spec.boost || 0) * thr * clamp((rpm - 2000) / 2500, 0, 1), gear, v: t > 2 ? rpm / red * 14 * gear : 0, st: 'asfalt', dmg: 0, fx: { speed: 0, rpm, redline: red, throttle: thr, gear, surface: 'asfalt', autoBackfire: true } }, andra: [] }, dt); }, 16);
}
