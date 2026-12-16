// Marketplace (spelare säljer bilar till varandra): kontroll av bilar som kommer från nätet, och vad annonsen visar.
// Nätet ligger i js/net.js (MarketBoard) och menyn i js/ui/marketplace.js. Den här filen har inga beroenden på webbläsaren,
// så den testas i tests/selftest.mjs.
import { CARS, TYRES, PAINTS, FUELS, FAULTS, UPG, BUILD, ENGINES } from './data.js';
import { GEARBOXES } from './drivlina.js';
import { defaultTune } from './engine.js';

// Gränser för bilinställningarna (samma som reglagen i garaget, lite marginal) – en bil från nätet kan aldrig få orimliga värden
const TUNE_LIM = { lambda: [0.75, 1.3], ign: [-15, 20], finalScale: [0.85, 1.2], bias: [0.5, 0.75], awdSplit: [25, 65], spring: [1, 10], damper: [1, 10], camber: [-5, 1],
  toeF: [-1, 1], toeR: [-1, 1], rideF: [5, 30], rideR: [5, 30], rake: [-5, 10], gearSpread: [0.8, 1.2], brakeF: [0.6, 1.3], rim: [20, 60], width: [5, 60], press: [1, 3] };
const PERKS = ['stage3', 'cool300', 'grip10', 'hp3000', 'cool250', 'grip2'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fin = v => Number.isFinite(+v) && v !== null && v !== '' && typeof v !== 'boolean';
export const isModel = id => typeof id === 'string' && CARS.some(c => c.id === id);
const okStr = (v, n = 30) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>"'`]/g, '').slice(0, n) : '';

// Bilen som den läggs i annonsen: allt som hör till bilen (delar, inställningar, däck, lack, skador, fel) – men inte spelarens egna markeringar
export function adCar(cs) { const c = JSON.parse(JSON.stringify(cs || {})); delete c.mkAd; return c; }

// En bil från en annons → en bil som säkert kan läggas i garaget. Okända delar och värden släpps, siffror hålls inom gränserna.
export function sanitizeCar(model, raw) {
  if (!isModel(model) || !raw || typeof raw !== 'object') return null;
  const r = raw, o = {};
  o.build = {}; for (const b of BUILD) if (r.build?.[b.id]) o.build[b.id] = 1;
  o.upg = {}; for (const u of UPG) { const l = Math.round(+r.upg?.[u.id] || 0); if (l >= 1) o.upg[u.id] = Math.min(l, u.levels.length); }
  const t = defaultTune(), rt = r.tune && typeof r.tune === 'object' ? r.tune : {};
  for (const k of Object.keys(t)) {
    if (typeof t[k] === 'number' && fin(rt[k])) t[k] = TUNE_LIM[k] ? clamp(+rt[k], ...TUNE_LIM[k]) : +rt[k];
  }
  if (FUELS.some(f => f.id === rt.fuel)) t.fuel = rt.fuel;
  if (TYRES[rt.tyre]) t.tyre = rt.tyre;
  o.tune = t;
  o.tyres = [...new Set((Array.isArray(r.tyres) ? r.tyres : []).filter(x => TYRES[x]))]; if (!o.tyres.includes(t.tyre)) o.tyres.unshift(t.tyre);
  o.paint = PAINTS.some(p => p.id === r.paint) ? r.paint : 'vit';
  o.num = clamp(Math.round(+r.num || 1), 1, 999);
  o.bw = r.bw === 'bw' ? 'bw' : 'wb';
  o.katsastusNo = clamp(Math.round(+r.katsastusNo || 100), 1, 99999);
  const nick = okStr(r.nick, 24).trim(); if (nick) o.nick = nick;
  if (r.drv === 'fwd' || r.drv === 'rwd') o.drv = r.drv;
  if (r.awdKit) o.awdKit = 1;
  if (typeof r.eng === 'string' && ENGINES[r.eng]) o.eng = r.eng;
  const engs = (Array.isArray(r.ownedEngs) ? r.ownedEngs : []).filter(e => typeof e === 'string' && ENGINES[e]); if (engs.length) o.ownedEngs = [...new Set(engs)].slice(0, 20);
  if (typeof r.box === 'string' && (r.box === '' || GEARBOXES[r.box])) o.box = r.box;
  const boxes = (Array.isArray(r.ownedBoxes) ? r.ownedBoxes : []).filter(b => typeof b === 'string' && GEARBOXES[b]); if (boxes.length) o.ownedBoxes = [...new Set(boxes)].slice(0, 20);
  if (r.perks && typeof r.perks === 'object') { const p = {}; for (const k of PERKS) if (r.perks[k]) p[k] = 1; if (Object.keys(p).length) o.perks = p; }
  if (r.faults && typeof r.faults === 'object') { const f = {}; for (const k of Object.keys(FAULTS)) { const x = r.faults[k]; if (x && typeof x === 'object') f[k] = { found: !!x.found, fixed: !!x.fixed, sign: +x.sign < 0 ? -1 : 1 }; } if (Object.keys(f).length) o.faults = f; }
  if (r.used && typeof r.used === 'object') { const y = Math.round(+r.used.year), km = Math.round(+r.used.km); if (y >= 1950 && y <= 2030) o.used = { year: y, km: clamp(km || 0, 0, 2e6) }; }
  if (r.body && typeof r.body === 'object' && fin(r.body.dmg)) {
    const dmg = clamp(+r.body.dmg, 0, 100), D = (Array.isArray(r.body.dents) ? r.body.dents : []).filter(d => d && fin(d.ux) && fin(d.uz) && fin(d.m)).slice(-10)
      .map(d => ({ ux: clamp(+d.ux, -2, 2), uz: clamp(+d.uz, -2, 2), m: clamp(+d.m, 0, 1) }));
    if (dmg > 0.5 || D.length) o.body = { dmg: Math.round(dmg * 10) / 10, dents: D };
  }
  return o;
}

// Kort lista över vad som är gjort på bilen (visas i annonsen; hela tabellen finns under "Vad som är gjort på bilen")
export function doneList(model, cs) {
  const c = CARS.find(x => x.id === model), L = [];
  if (!c || !cs) return L;
  const nb = BUILD.filter(b => cs.build?.[b.id]).length;
  L.push(nb === BUILD.length ? '✓ Alkukatsastus klar' : nb ? `Alkukatsastus ${nb}/${BUILD.length}` : 'Gatskick (inte byggd)');
  if (cs.eng && cs.eng !== c.defaultEng && ENGINES[cs.eng]) L.push('Motorbyte: ' + ENGINES[cs.eng].name);
  if (cs.box && GEARBOXES[cs.box]) L.push('Växellåda: ' + GEARBOXES[cs.box].name);
  if (cs.upg?.awd) L.push('Fyrhjulsdrift'); else if (cs.drv && cs.drv !== (c.drv || (c.cls === 'vetari' ? 'fwd' : 'rwd'))) L.push(cs.drv === 'fwd' ? 'Ombyggd till framhjulsdrift' : 'Ombyggd till bakhjulsdrift');
  const ups = UPG.filter(u => cs.upg?.[u.id] && u.id !== 'awd'); if (ups.length) L.push(`${ups.length} ${ups.length === 1 ? 'trimdel' : 'trimdelar'}`);
  const d = defaultTune(), changed = Object.keys(d).filter(k => typeof d[k] === 'number' && cs.tune && fin(cs.tune[k]) && Math.abs(+cs.tune[k] - d[k]) > 1e-6).length;
  if (changed) L.push('Egna inställningar');
  const tyre = cs.tune?.tyre && TYRES[cs.tune.tyre]; if (tyre && cs.tune.tyre !== 'std') L.push(tyre.name);
  const sp = (cs.tyres || []).filter(x => TYRES[x] && x !== (cs.tune?.tyre || 'std')).length; if (sp) L.push(`${sp} extra ${sp === 1 ? 'däcksats' : 'däcksatser'}`);
  if (Object.keys(cs.perks || {}).length) L.push('Specialdelar');
  const open = Object.values(cs.faults || {}).filter(f => f.found && !f.fixed).length; if (open) L.push(`⚠ ${open} ${open === 1 ? 'känt fel' : 'kända fel'}`);
  if (cs.body?.dmg >= 1) L.push(`Kaross ${Math.round(cs.body.dmg)} % skadad`);
  return L;
}
