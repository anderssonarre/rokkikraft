// Genererar js/drivlina.js ur Excel-filen: motorer med anpassade momentkurvor + växellådor.
// Användning: python3 tools/xlsx_to_json.py registret.xlsx /tmp/drivlina.json && node tools/drivlina_gen.mjs /tmp/drivlina.json
import fs from 'fs';
globalThis.window = { location: { search: '' } };
const ROOT = new URL('../', import.meta.url);
const E = await import(new URL('js/engine.js', ROOT)), D = await import(new URL('js/data.js', ROOT));
const X = JSON.parse(fs.readFileSync(process.argv[2] || '/tmp/drivlina.json', 'utf8'));
const fuel = D.FUELS.find(f => f.id === 'b95') || D.FUELS[0];
const hdr = X.Motorregister[0], rows = X.Motorregister.slice(1).map(r => Object.fromEntries(hdr.map((h, i) => [h, r[i]])));
const v8 = Object.fromEntries(X['V8-betyg'].slice(1).map(r => [r[0], { H: r[1], B: r[2], I: r[3], T: r[4] }]));
const picks = X['Val och källnoter'].slice(1).filter(r => r[0] && !['Datakvalitet', 'Underlag', 'Regler', 'Motorvikt', 'Effekt', 'Trimning', 'Mått', 'Växellådor', 'Dubblett', 'Turbokonvertering', 'Användning'].includes(r[0]));
const slug = s => 'x_' + s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
// egenskaper ur för- och nackdelarna (handgjord tolkning av texterna)
const T = {
  'Volvo B230': { robust: 1, cost: 0.8 }, 'Volvo B234F': { risk: 0.03 }, 'Volvo B20': { cost: 0.8, risk: 0.02 },
  'Volvo B5254S': { long: 1, fee: 200 }, 'Saab B234i': { robust: 1 }, 'Saab B204i': { robust: 1, trim: 0.35 },
  'Opel C20XE': { rev: 1, cost: 1.3 }, 'VW ABF': { fee: 150 }, 'Ford Duratec HE': { fee: 150, cost: 0.9 },
  'BMW M50B25': { robust: 1, long: 1 }, 'BMW M50B25 Turbo': { conv: 1, robust: 1, heat: 1.2, long: 1 }, 'BMW M52B28 Turbo': { conv: 1, heat: 1.3, risk: 0.03, long: 1 },
  'BMW M54B30': { risk: 0.04 }, 'BMW S50B32': { rev: 1, cost: 1.5 }, 'Volvo B230FT': { robust: 1, cost: 0.8 },
  'Volvo B5234T': { long: 1, fee: 250 }, 'Saab B234R': { heat: 1.15, cost: 0.8 }, 'Opel C20LET': { cost: 1.3 },
  'BMW M62B44': { resp: 1, risk: 0.04 }, 'Audi ABZ': { fee: 250 },
  'Ford Sigma Zetec-SE': { cost: 0.75 }, 'Suzuki G13B GTI': { rev: 1 }, 'Toyota 1NZ-FE': { cost: 0.8 }, 'Toyota 1ZZ-FE': { risk: 0.03 },
  'Mazda MZR LF': {}, 'Honda D16Z6': { vtec: 5600 }, 'Toyota 2ZZ-GE': { vtec: 6200, rev: 1 }, 'Honda B16A2': { vtec: 5700, rev: 1, cost: 1.25, trim: 0.35 }, 'Honda K20A2': { vtec: 5800, rev: 1, cost: 1.3, trim: 0.35 },
  'Audi BVJ FSI': { resp: 1 }, 'Mercedes M113 E55': {}, 'Toyota 1UZ-FE': {}, 'Chevrolet LS1': { cost: 1.35 }, 'Ford Modular 3V': {},
};
// turbo: laddtryck och när turbon vaknar (eftermonterad = större turbo, mer fördröjning)
const TURBO = { 'Volvo B230FT': [0.6, 2600, 3800], 'Volvo B5234T': [0.75, 2300, 3400], 'Saab B234R': [0.85, 2400, 3400], 'Opel C20LET': [0.75, 2600, 3600], 'BMW M50B25 Turbo': [0.8, 3200, 4500], 'BMW M52B28 Turbo': [0.8, 3100, 4400] };
const mid = (a, b) => (a != null && b != null) ? (a + b) / 2 : (a ?? b);
function fit(e) { // väljer varvtalen så att kurvan ger både effekten och vridmomentet ur tabellen
  let best = null;
  for (let pk = 2800; pk <= 8000; pk += 25) {
    const red = Math.round(Math.min(9000, Math.max(5800, pk * (e.rev ? 1.27 : e.v8 ? 1.2 : 1.24) + (e.rev ? 300 : 0))) / 50) * 50;
    const s = { Vd: e.Vd, cyl: e.cyl, redline: red, rc: e.rc, etaPeak: e.eta, peakRpm: pk, low: e.low, boost: e.boost || 0, bs: e.bs || 2500, bf: e.bf || 3800, ic: e.ic || 0, pmepF: 1, ign: 0, lambda: 0.95, fuel, tqS: 1, vtec: e.vtec || 0, mass: 1000 };
    const k = E.curve(s), sc = e.hp / k.hp, Tq = k.peakT.T * sc, err = Math.abs(Tq - e.nm) / e.nm;
    if (!best || err < best.err) best = { err, pk, red, Tq, hpRpm: k.peakP.rpm, tqRpm: k.peakT.rpm };
  }
  return best;
}
const out = {}, rep = [];
for (const r of rows) {
  const name = r['Motor'], t = T[name] || {}, vb = v8[name], turbo = TURBO[name];
  const isV8 = r['Typ'] === 'V8', hp0 = mid(r['Effekt min (hk)'], r['Effekt max (hk)']), nm0 = mid(r['Vrid min (Nm)'], r['Vrid max (Nm)']);
  const trimMin = r['Trim min (hk)'], trimMax = r['Trim max (hk)'];
  // turbokonverterade BMW: tabellens effekt är före konverteringen – i spelet är turbon monterad (trim min), trimbar till trim max
  const hp = t.conv ? trimMin : hp0, nm = t.conv ? Math.round(nm0 * trimMin / hp0 * 1.05) : nm0;
  const e = { Vd: r['Volym (L)'], cyl: +String(r['Typ']).replace(/\D/g, ''), hp, nm, rev: !!t.rev, v8: isV8, vtec: t.vtec, rc: turbo ? 8.8 : t.rev ? 11 : isV8 ? 10.3 : 10.2, eta: 0.9, low: isV8 ? -0.03 : t.rev ? 0.03 : 0, boost: turbo?.[0], bs: turbo?.[1], bf: turbo?.[2] };
  if (turbo) { e.ic = 0.7; for (e.rc = 9.0; e.rc > 6.5; e.rc = +(e.rc - 0.1).toFixed(1)) { const k = E.curve({ Vd: e.Vd, cyl: e.cyl, redline: 6000, rc: e.rc, etaPeak: e.eta, peakRpm: 4800, low: 0, boost: e.boost, bs: e.bs, bf: e.bf, ic: e.ic, pmepF: 1, ign: 0, lambda: 0.95, fuel, tqS: 1 }); if (k.minMargin >= 0.4) break; } }
  const f = fit(e);
  // egenskaper
  const risk = vb ? Math.max(0, (8 - vb.H) * 0.025) : (t.risk || 0), robust = vb ? vb.H >= 9 : !!t.robust;
  const fee = vb ? Math.max(0, (10 - vb.I) * 60) : (t.fee || 0);
  const trim = trimMax || Math.round(hp * (1 + (vb ? 0.04 * vb.T : (t.trim ?? 0.2))));
  let cost = (turbo ? hp * 2.6 + 250 : isV8 ? hp * 3.0 : hp * 3.2) * (vb ? 1.5 - 0.06 * vb.B : 1) * (t.cost || 1);
  const price = Math.round(cost / 10) * 10, w = r['Vikt mitt (kg)'];
  const tags = picks.filter(p => p[1] === name).map(p => p[0]);
  const id = slug(name);
  out[id] = { id, gen: 2, reg: 1, name, cat: r['Kategori'], Vd: e.Vd, cyl: e.cyl, valves: r['Ventiler'], hp, nmRef: Math.round(nm), w, redline: f.red, rc: e.rc, etaPeak: e.eta, peakRpm: f.pk, low: e.low || 0,
    ...(turbo ? { boost: turbo[0], bs: turbo[1], bf: turbo[2], ic: e.ic } : {}), ...(t.vtec ? { vtec: t.vtec } : {}),
    trimMax: trim, ...(risk ? { risk: +risk.toFixed(3) } : {}), ...(robust ? { robust: 1 } : {}), ...(t.heat ? { heat: t.heat } : {}), ...(t.long ? { long: 1 } : {}), ...(t.resp ? { resp: 1 } : {}),
    ...(fee ? { fee } : {}), price, donor: r['Donatorbil'], pros: r['Fördelar'], cons: r['Nackdelar'], charge: r['Laddning'], hpRange: [r['Effekt min (hk)'], r['Effekt max (hk)']], nmRange: [r['Vrid min (Nm)'], r['Vrid max (Nm)']],
    ...(vb ? { v8r: [vb.H, vb.B, vb.I, vb.T] } : {}), ...(tags.length ? { tags } : {}) };
  rep.push(`${name.padEnd(22)} ${String(hp).padStart(4)} hk ${String(Math.round(nm)).padStart(4)} Nm → kurva ${Math.round(f.Tq)} Nm (${(f.err * 100).toFixed(1)} %) · effekt vid ${f.hpRpm} · moment vid ${f.tqRpm} · gräns ${f.red} · ${price} € ${fee ? '+' + fee : ''} trim ${trim}${risk ? ' risk ' + risk.toFixed(3) : ''}${robust ? ' robust' : ''}`);
}
// växellådor (utväxlingar ungefärliga, efter originalbilarna)
const GB = {
  'ZF S5D-320Z': { gears: [4.20, 2.49, 1.66, 1.24, 1.00], cap: 320, price: 300, shift: 0.22, effD: 0 },
  'ZF GS5-39DZ': { gears: [5.09, 2.80, 1.76, 1.25, 1.00], cap: 390, price: 400, shift: 0.22, effD: -0.005 },
  'ZF GS6-53DZ': { gears: [5.06, 2.80, 1.76, 1.25, 1.00, 0.84], cap: 530, price: 650, shift: 0.20, effD: -0.01 },
  'ZF GS6-37DZ': { gears: [4.35, 2.50, 1.66, 1.23, 1.00, 0.79], cap: 370, price: 420, shift: 0.24, effD: 0 },
  'Getrag 420G': { gears: [4.23, 2.51, 1.67, 1.23, 1.00, 0.83], cap: 420, price: 900, shift: 0.20, effD: -0.01 },
  'Ford Type 9': { gears: [3.65, 1.97, 1.37, 1.00, 0.82], cap: 250, price: 150, shift: 0.29, effD: 0.005 },
  'Ford MT75': { gears: [3.89, 2.08, 1.34, 1.00, 0.82], cap: 300, price: 200, shift: 0.26, effD: 0 },
  'Volvo M90': { gears: [4.03, 2.16, 1.37, 1.00, 0.83], cap: 400, price: 250, shift: 0.25, effD: 0, pop3: 1 },
  'Nissan CD009': { gears: [3.79, 2.32, 1.62, 1.27, 1.00, 0.79], cap: 500, price: 700, fee: 250, shift: 0.19, effD: -0.005 },
  'Tremec TKX': { gears: [3.27, 1.98, 1.34, 1.00, 0.72], cap: 813, price: 1500, shift: 0.18, effD: 0 },
  'Mazda MX-5 NC': { gears: [3.82, 2.26, 1.64, 1.18, 1.00, 0.83], cap: 260, price: 350, fee: 100, shift: 0.21, effD: 0.005 },
};
const gh = X['Växellådor'][0], grows = X['Växellådor'].slice(1).map(r => Object.fromEntries(gh.map((h, i) => [h, r[i]])));
const boxes = {};
for (const r of grows) { const name = r['Växellåda'], g = GB[name], id = 'b_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  boxes[id] = { id, name, nGears: g.gears.length, gears: g.gears, w: r['Vikt mitt (kg)'] ?? 40, cap: g.cap, capGiven: !!r['Angiven Nm-kapacitet'], price: g.price, ...(g.fee ? { fee: g.fee } : {}), shift: g.shift, effD: g.effD, ...(g.pop3 ? { pop3: 1 } : {}),
    donor: r['Donator'], use: r['Användning'], pros: r['Fördelar'], cons: r['Nackdelar'], rating: r['Tidigare betyg'], tags: picks.filter(p => p[1] === name).map(p => p[0]) }; }
const byName = n => Object.values(out).find(e => e.name === n)?.id, boxByName = n => Object.values(boxes).find(b => b.name === n)?.id;
const combos = X['Kombinationer'].slice(1).map(r => ({ eng: byName(r[0]), box: boxByName(r[1]), use: r[2], fit: r[3] })).filter(c => c.eng && c.box);
const builds = X['Byggförslag'].slice(1).map(r => ({ name: r[0], body: r[1], eng: byName(r[2]), box: boxByName(r[3]), hp: [r[4], r[5]], kg: r[6], note: r[9] }));
const src = `// Drivlineregistret: motorer och växellådor ur Rokkiralli_motorer_vaxellador.xlsx (genererad fil – ändra i Excel-tabellen och kör om generatorn).
// Effekt, vridmoment och vikt är tabellens mittvärden. Momentkurvorna är anpassade så att motorn ger både effekten och vridmomentet.
// Egenskaperna (robust, risk, heat, long, resp, vtec, fee, trimMax) är tolkningar av tabellens för- och nackdelar.
// Växellådornas utväxlingar är ungefärliga och Nm-gränserna (utom Tremec TKX) uppskattade ur modellbeteckningarna.
export const REG_ENGINES = ${JSON.stringify(out, null, 0).replace(/\},"/g, '},\n  "')};
export const GEARBOXES = ${JSON.stringify(boxes, null, 0).replace(/\},"/g, '},\n  "')};
export const COMBOS = ${JSON.stringify(combos)};
export const BUILDS = ${JSON.stringify(builds)};
`;
fs.writeFileSync(new URL('js/drivlina.js', ROOT), src);
console.log(rep.join('\n')); console.log(Object.keys(boxes).length, 'lådor', combos.length, 'kombinationer', builds.length, 'byggen');
