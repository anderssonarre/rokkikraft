// Rokkikraft självtest – körs med:  node tests/selftest.mjs
// Kontrollerar att alla bilar, motorer, spec-bilar och banor går att bygga och att AI:n kan köra ett varv på varje bana
// utan NaN, utan att fastna och utan att lämna banan för länge. Avslutar med kod 1 om något fel hittas.
globalThis.window = { location: { search: '' }, addEventListener() { } }; globalThis.document = {}; globalThis.localStorage = { getItem() { return null; }, setItem() { } };
const INTYG0 = (await import('../js/state.js')).intygare(); // före race.js, som annars hämtar det enda exemplaret
const D = await import('../js/data.js'), E = await import('../js/engine.js'), T = await import('../js/track.js'), R = await import('../js/race.js');
let fail = 0, ok = 0; const bad = (m) => { fail++; console.log('  ✗ ' + m); }, good = () => ok++;
const num = (v, m) => Number.isFinite(v) ? good() : bad(m + ' = ' + v);
const full = { strip: 1, cage: 1, seat: 1, net: 1, switch: 1 };

// Kodrad som av misstag hamnat efter en //-kommentar (då körs den aldrig – så slutade bromsen att fungera en gång)
console.log('Kod efter kommentarer');
{ const fs = await import('fs'), path = await import('path'), root = new URL('../js/', import.meta.url).pathname, pat = /\/\/[^`'"\n]*?(;\s*[\w.\[\]]+\s*[+\-*\/]?=\s|\s[a-zA-Z_]\w*\.\w[\w.]*\s*[+\-*\/]?=\s[^=]|\s(?:this|[A-Za-z_]\w*)(?:\.\w+){2,}\([^)]*\)\s*;)/; /* även metodanrop som this.cam.position.set(…); */
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (['lang', 'vendor'].includes(e.name) ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
  let n = 0; for (const f of walk(root)) fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { const k = l.indexOf('//'); if (k > 0 && l.slice(0, k).trim() && !/https?:$/.test(l.slice(0, k)) && pat.test(l.slice(k))) { n++; bad(`${path.basename(f)}:${i + 1} kod efter //: ${l.trim().slice(0, 90)}`); } });
  if (!n) { good(); console.log('  ✓ ingen kod gömd bakom //-kommentarer'); } }

// Bromsen: full broms från 100 km/h ska stanna bilen (fysik) och spelarens bromspedal ska nå bilen (Race.input)
console.log('Karosskador som sitter kvar');
// (körs först: nycklarna och loppens intyg går bara att hämta en gång)
// Sigillet, låset och Rokkivaktens kassabok (js/lock.js, js/state.js, js/vakt.js)
{ const L = await import('../js/lock.js'), st = await import('../js/state.js'), D = await import('../js/data.js'), W = await import('../js/vakt.js'), S = st.S, chk = (ok, t) => ok ? good() : bad('Rokkivakten: ' + t);
  chk(L.sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' && L.sha256('å'.repeat(200)).length === 64, 'sha256 räknar fel');
  const M = {}, had = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: k => M[k] ?? null, setItem: (k, v) => { M[k] = String(v); }, removeItem: k => { delete M[k]; } } }); globalThis.window ??= globalThis;
  st.save(); const s = JSON.parse(M[L.KEY]), sig = M[L.SIG]; chk(L.sealed(s, sig), 'äkta sparning underkänns'); s.settings = { vol: 1 }; chk(L.sealed(s, sig), 'inställningar ska inte bryta sigillet'); s.money += 1; chk(!L.sealed(s, sig), 'ändrade pengar upptäcks inte'); chk(!L.seal && L.sigillnyckel() === null, 'förseglaren går att hämta utifrån');
  const m0 = S.money; S.money = 1e9; chk(S.money === m0, 'S.money går att höja utifrån'); S.money -= 10; chk(S.money === m0 - 10, 'köp drar inte pengar'); chk(S.bok.varn.length === 1, 'försöket antecknas inte'); S.xp = 99999; chk(S.xp === 0, 'XP går att höja utifrån'); S.bok = { v: 1 }; S.bok.n = 99; chk(S.bok.n !== 99, 'boken går att ändra');
  chk(st.nyckel('hack', 1e9)(1e9) === 0, 'okänd nyckel betalar'); const lopp = st.nyckel('lopp', 1e6), kod = st.nyckel('kod'), ach = st.nyckel('prestation'), sas = st.nyckel('säsong'), mkt = st.nyckel('marknad'), BIL = st.bilnyckel('garage'), intyg = INTYG0; chk(st.nyckel('lopp')(50) === 0, 'samma nyckel delas ut två gånger');
  chk(lopp(300) === 0, 'pris utan kört lopp'); intyg(60, true); chk(lopp(9e6) === 450, 'taket på prispengar'); chk(lopp(300) === 0, 'två priser för ett lopp'); chk(st.intygare()(60, true) === 0, 'intyg går att hämta två gånger'); intyg(3, true); chk(lopp(60) === 0, 'tre sekunders lopp godkänns');
  const h = Object.keys(W.KODER)[0]; chk(kod(9e9, 'fel') === 0 && kod(9e9, h) === W.KODER[h] && kod(1, h) === 0, 'koden betalas fel'); chk(ach(9e9, 'win1') === 600 && ach(600, 'win1') === 0, 'prestation betalas två gånger'); chk(sas(9e9, 'x') === 0 && sas(9e9, '2099-01-04') === 0, 'påhittad säsong betalas');
  const now = Date.now; intyg(60, true); Date.now = () => now() + 1e9; chk(lopp(60) === 0, 'betalar trots utbytta funktioner'); Date.now = now; chk(lopp(60) === 60, 'betalar inte efter återställning');
  const free = D.CARS.filter(c => !S.cars[c.id] && c.cls !== 'super'), id = free[0].id, act = S.active, car = S.cars[act], u = D.UPG.find(x => x.id !== 'awd' && x.levels[0].price > 0), en = Object.values(D.ENGINES).find(e => e.price > 100 && e.id !== D.CARS.find(c => c.id === act).defaultEng); const nyb = () => ({ build: {}, upg: {}, tune: { tyre: 'std' }, tyres: ['std'] });
  S.cars[id] = nyb(); car.upg[u.id] = 1; car.perks = { hp3000: 1 }; car.ownedEngs = [en.id]; car.eng = en.id; car.tyres.push('ccplus'); car.tune.tyre = 'ccplus'; st.save();
  chk(!S.cars[id], 'en bil går att lägga till utan köp'); chk(!car.upg[u.id] && !car.perks, 'delar går att lägga till utan köp'); chk(car.eng !== en.id && !car.ownedEngs?.length, 'motor utan köp'); chk(!car.tyres.includes('ccplus') && car.tune.tyre === 'std', 'däck utan köp');
  S.money -= u.levels[0].price; car.upg[u.id] = 1; st.save(); st.save(); chk(car.upg[u.id] === 1, 'en köpt del försvinner'); S.money -= en.price + (en.fee || 0); car.ownedEngs = [en.id]; car.eng = en.id; st.save(); st.save(); chk(car.eng === en.id, 'en köpt motor försvinner');
  S.money -= 1; S.cars[id] = nyb(); BIL(id); st.save(); chk(!S.cars[id], 'bil för 1 𝗋'); S.money -= free[0].price; S.cars[id] = nyb(); BIL(id); st.save(); chk(!!S.cars[id], 'en köpt bil försvinner'); const v = W.bilvarde(id, S.cars[id]), m1 = S.money; chk(mkt(1e6, 'a1', id) === v && mkt(1e6, 'a2', id) === 0 && S.money === m1 + v, 'bilen säljs för mer än den är värd'); st.save(); chk(!S.cars[id], 'såld bil finns kvar');
  const B = S.bok; chk(Math.abs(Object.values(B.in).reduce((a, b) => a + b, B.start) - B.ut - S.money) < 0.01, 'boken går inte ihop'); for (const x of D.UPG) for (const l of x.levels) if (!Number.isFinite(l.price)) bad('pris saknas på ' + x.id); for (const x of D.CARS) if (!(W.bilvarde(x.id, {}) > 0)) bad('värde saknas på ' + x.id);
  S.money = 1e9; await new Promise(r => setTimeout(r, 1600)); S.money = 1e9; await new Promise(r => setTimeout(r, 1600)); S.xp = 1e9; chk(st.sparrad() > Date.now(), 'tre försök spärrar inte'); st.lockKeys(); chk(st.nyckel('dag')(100) === 0, 'nycklar delas ut efter start'); if (had) globalThis.localStorage = had; else delete globalThis.localStorage; console.log('  ✓ Rokkivakten: sigill, kassabok, lopp, koder, bilar och Marketplace'); }
{ const st = await import('../js/state.js'), cs = {};
  st.setBody(cs, 40, [{ ux: 1, uz: 0, m: 0.2 }, { ux: 0, uz: 1, m: 0.1 }]); st.bodyOf(cs)?.dmg === 40 && cs.body.dents.length === 2 ? good() : bad('setBody sparar inte skadan');
  st.scaleBody(cs, 20); Math.abs(cs.body.dents[0].m - 0.1) < 1e-6 && cs.body.dmg === 20 ? good() : bad('scaleBody gör inte bucklorna grundare i samma proportion');
  st.setBody(cs, 0, []); st.bodyOf(cs) === null && !('body' in cs) ? good() : bad('riktning tar inte bort skadan');
  st.setBody(cs, 5, Array.from({ length: 14 }, (_, i) => ({ ux: 1, uz: 0, m: 0.01 * (i + 1) }))); cs.body.dents.length === 10 ? good() : bad('fler än 10 bucklor sparas');
  console.log('  ✓ setBody/scaleBody/bodyOf'); }
console.log('Hjulspår');
{ const Rt = await import('../js/ruts.js'), trk = T.getTrack('tammisaari'), ru = new Rt.Ruts(trk);
  // fördjupning: en bil som kör 1 s i 20 m/s på grus gör spåret ungefär RUT_PASS djupare per hjul och passage
  let gi = 20, gk = 1e9; for (let i = 20; i < trk.n - 40; i++) { let ok = true, mk = 0; for (let q = -5; q <= 20; q++) { if (trk.surfTypeAt(i + q) !== 'grus') ok = false; mk = Math.max(mk, Math.abs(trk.K[trk.w(i + q)])); } if (ok && mk < gk) { gk = mk; gi = i; } } // rakaste grussträckan
  const mk = (f, lat) => { const [x, z, h] = trk.point(f, lat); return { x, z, h, i: trk.w(Math.round(f)), vx: 20, vy: 0, slip: 0, onSurf: true, airY: 0, spec: { wb: 2.6, mass: 1150 } }; };
  const ctx = { ruts: ru, trk, rutDep: true, state: 'run', wet: false }, c = mk(gi, 0);
  for (let k = 0; k < 240; k++) { R.Race.prototype.wheelStep.call(ctx, c, 1 / 240); const [x, z] = trk.point(gi + (20 * (k + 1) / 240) / trk.ds, 0); c.x = x; c.z = z; c.i = trk.w(Math.round(gi + (20 * (k + 1) / 240) / trk.ds)); }
  const s5 = (gi + 5 / trk.ds) * trk.ds, d1 = Math.max(ru.sample(s5, 0.75), ru.sample(s5, -0.75));
  d1 > Rt.RUT_PASS * 0.8 && d1 < Rt.RUT_PASS * 4 ? good() : bad(`ett varv ger fel spårdjup ${d1.toFixed(4)} (väntat ≈ ${(2 * Rt.RUT_PASS).toFixed(4)})`);
  // djupt spår: bilen som ligger 10 cm vid sidan av spårbotten får mer grepp och dras in mot botten
  ru.D.fill(0); for (let r = 0; r < ru.nA; r++) for (const lat of [-0.75, 0.75]) for (let q = 0; q < 6; q++) ru.stamp(r * ru.AL + 0.3, lat, 0.3);
  const c2 = mk(gi + 10, 0.1); c2.vx = 0; ctx.rutDep = false; R.Race.prototype.wheelStep.call(ctx, c2, 0.1);
  const [nxw, nzw] = [trk.NX[c2.i], trk.NZ[c2.i]], latV = c2.vy * (-Math.sin(c2.h) * nxw + Math.cos(c2.h) * nzw);
  c2.rutG > 1.05 ? good() : bad('djupt spår ger inget extra grepp (rutG ' + c2.rutG + ')'); latV < 0 ? good() : bad('djupt spår drar inte bilen mot spårets botten');
  // sparas och läses tillbaka
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => delete store[k] };
  ru.save(); const ru2 = new Rt.Ruts(trk); ru2.load(); Math.abs(ru2.sample(500, 0.75) - ru.sample(500, 0.75)) < 0.01 ? good() : bad('hjulspåren sparas inte');
  globalThis.localStorage = { getItem() { return null; }, setItem() { } };
  console.log(`  ✓ fördjupning ${d1.toFixed(4)} per passage, grepp ×${c2.rutG.toFixed(3)} i djupt spår, sparning`); }
console.log('Extrem bilfysik');
{ const X = await import('../js/xphys.js');
  const mkc = (trk, id = 'mazda626_gd', tune = {}) => { const sp = E.buildSpec(id, { build: full, upg: {} }, { ...E.defaultTune(), tyre: 'ccplus', ...tune }); return R.makeCar({ name: 't', spec: sp, skill: 1 }, trk, 0, false, 1, 1); };
  const k0 = T.getTrack('tammisaari');
  // stillastående: lasterna = statisk vikt, karossen i vila
  { const c = mkc(k0); X.xpInit(c); for (let i = 0; i < 480; i++) R.phys(c, 1 / 240, k0); const tot = c.fz.reduce((a, b) => a + b, 0), m = c.spec.mass * 9.81;
    Math.abs(tot - m) / m < 0.06 && Math.abs(c.X.p) < 0.01 && Math.abs(c.X.r) < 0.01 ? good() : bad(`fjädringen i vila: ΣFz ${Math.round(tot)} N mot ${Math.round(m)} N, nick ${c.X.p.toFixed(3)}`); }
  // inbromsning: nosen dyker och framhjulen får mer last
  { const c = mkc(k0); X.xpInit(c); c.vx = 25; c.brk = 1; c.aids = { abs: 1, tc: 1, auto: 1 }; for (let i = 0; i < 120; i++) R.phys(c, 1 / 240, k0);
    c.fz[0] + c.fz[1] > (c.fz[2] + c.fz[3]) * 1.25 && c.X.p < -0.004 ? good() : bad(`bromsdyk saknas: fram ${Math.round(c.fz[0] + c.fz[1])} bak ${Math.round(c.fz[2] + c.fz[3])} nick ${c.X.p.toFixed(4)}`); }
  // landning efter hopp med nosen nedåt: framhjulen tar i först, sedan bakhjulen, och bilen kommer till vila
  { const c = mkc(k0); X.xpInit(c); c.aids = { abs: 1, tc: 1, auto: 1 }; for (let i = 0; i < 240; i++) R.phys(c, 1 / 240, k0);
    c.airY = 0.6; c.airVy = -1; c.X.p = -0.06; c.X.pv = -0.1; let tf = 0, tr = 0; for (let i = 0; i < 480; i++) { R.phys(c, 1 / 240, k0); if (!tf && c.X.F[0] > 10) tf = i; if (!tr && c.X.F[2] > 10) tr = i; }
    tf > 0 && tr > tf && Math.abs(c.X.p) < 0.01 ? good() : bad(`landning: fram ${tf} bak ${tr} (steg), nick efteråt ${c.X.p.toFixed(3)}`); }
  // turbolagg: laddtrycket byggs upp under en sekund, inte direkt
  { const c = mkc(k0, 'mazda626_gd', {}); c.spec.boost = 0.8; c.spec.bs = 2800; c.spec.bf = 4000; X.xpInit(c); const b0 = c.spec.boost; let t1 = 0;
    X.xpTorque(c, 5000, 1, 1 / 240); const first = c.X.bst; for (let i = 0; i < 480; i++) { X.xpTorque(c, 5000, 1, 1 / 240); if (!t1 && c.X.bst > 0.9 * b0) t1 = i / 240; }
    first < 0.1 && t1 > 0.25 && t1 < 2 ? good() : bad(`turbolagg: första steget ${first.toFixed(2)} bar, 90 % efter ${t1.toFixed(2)} s`); }
  // kopplingen värms vid start
  { const c = mkc(k0); X.xpInit(c); c.thr = 1; c.aids = { abs: 1, tc: 1, auto: 1 }; for (let i = 0; i < 240; i++) { R.phys(c, 1 / 240, k0); X.xpThermal(c, 1 / 240, false); }
    c.X.clT > 48 ? good() : bad('kopplingen värms inte vid start (' + c.X.clT.toFixed(1) + ' °C)'); }
  // AI kör runt med extrem fysik ungefär lika fort som med vanlig fysik
  for (const id of ['tammisaari', 'rantasalmi', 'virtasalmi', 'pieksamaki-is']) { const k = T.getTrack(id), lap = xp => { const c = mkc(k); c.diff = 1; R.aiSetup(c, k); c.ai.jokerLap = 99; if (xp) X.xpInit(c);
      const race = { trk: k, cars: [c], useJoker: false, t: 0, ruts: null, rutDep: false, state: 'run', wet: false, resetCar(c) { const [x, z, h] = k.point(c.i, 0); c.x = x; c.z = z; c.h = h; c.vx = c.vy = c.r = 0; } };
      while (race.t < 200 && c.prog < 2 * k.n) { R.aiDrive(c, race, 1 / 240); R.phys(c, 1 / 240, k); R.trackStep(c, k, race.t, false); if (xp) { R.Race.prototype.wheelStep.call(race, c, 1 / 240); X.xpThermal(c, 1 / 240, false); } race.t += 1 / 240; if (!Number.isFinite(c.x + c.z + c.vx + (c.X ? c.X.h + c.X.p : 0))) return NaN; }
      return c.prog >= 2 * k.n ? race.t : Infinity; };
    const t0 = lap(false), t1 = lap(true);
    Number.isFinite(t1) && t1 / t0 < 1.12 && t1 / t0 > 0.9 ? good() : bad(`${id}: AI med extrem fysik ${t1.toFixed(1)} s mot ${t0.toFixed(1)} s`);
    console.log(`  ✓ ${id.padEnd(14)} 2 varv ${t0.toFixed(1)} s → extrem fysik ${t1.toFixed(1)} s`); } }
console.log('Broms');
{ const s = E.buildSpec('mazda626_gd', { build: full, upg: {} }, E.defaultTune()), trk = { surf: { mu: 0.78, B: 5.5, C: 1.2, crr: 0.028 }, surface: 'grus' };
  const dummy = { point: () => [0, 0, 0], hwAt: () => 6, hw: 6, n: 10, w: i => i, ds: 2, X: [0], Z: [0], TX: [1], TZ: [0] };
  const c = R.makeCar({ name: 'x', spec: s, skill: 1, aids: { abs: 1, tc: 1, auto: 1 } }, dummy, 0, true, 1, 1); c.x = c.z = c.h = 0; c.vx = 100 / 3.6; c.gear = 3; let t = 0;
  while (c.vx > 0.5 && t < 20) { c.thr = 0; c.brk = 1; R.phys(c, 1 / 240, trk); t += 1 / 240; }
  t < 6 ? (good(), console.log(`  ✓ 100→0 km/h på grus på ${t.toFixed(1)} s`)) : bad(`bromsen stannar inte bilen (${t.toFixed(1)} s)`);
  const fake = { player: { thr: 0, brk: 0, vx: 10, spec: s }, ctl: { state: { gas: 0, brk: 1, hb: 1, clutch: 0 } }, state: 'run' };
  R.Race.prototype.input.call(fake, 0.1); fake.player.brk > 0.3 && fake.player.hb === 1 ? (good(), console.log('  ✓ bromspedalen och handbromsen når bilen')) : bad(`bromspedalen når inte bilen (brk ${fake.player.brk}, hb ${fake.player.hb})`);
}

console.log('Bilar');
for (const car of D.CARS) {
  try { const s = E.buildSpec(car.id, { build: full, upg: {} }, E.defaultTune()), k = E.curve(s);
    num(k.hp, car.id + ' hk'); num(s.mass, car.id + ' massa'); num(s.mu, car.id + ' grepp'); if (!(k.hp > 20 && k.hp < 2000)) bad(`${car.id} orimlig effekt ${k.hp}`); else good();
  } catch (e) { bad(car.id + ': ' + e.message); }
}
console.log('Spec-bilar');
for (let l = 1; l <= 5; l++) { const k = E.curve(E.specCar(l)); Math.abs(k.hp - E.SPEC_CARS[l].hp) < 2 ? good() : bad(`Spec ${l}: ${k.hp} hk, väntat ${E.SPEC_CARS[l].hp}`); }

console.log('Mjukkropp (krockläge)');
{ const { SoftBody } = await import('../js/softbody.js');
  const crush = v => { const sb = new SoftBody(); sb.impact(1, 0, v); for (let i = 0; i < 480 && sb.awake > 0; i++) sb.step(1 / 240); return sb.state(); };
  const a = crush(5).front, b = crush(12).front; (a > 0.02 && b > a * 2 && b < 0.8) ? good() : bad(`frontkrock ger orimlig intryckning: 5 m/s ${a.toFixed(2)}, 12 m/s ${b.toFixed(2)}`);
  const c = (() => { const sb = new SoftBody(); sb.impact(0.7, 0.7, 10); for (let i = 0; i < 480 && sb.awake > 0; i++) sb.step(1 / 240); return sb.state(); })();
  Math.abs(c.toeF) > 0.01 ? good() : bad('hörnsmäll påverkar inte hjulinställningen');
  const p = new SoftBody(); p.impact(1, 0, 15); for (let i = 0; i < 2000; i++) p.step(1 / 240); [...p.p].every(Number.isFinite) && p.awake <= 0 ? good() : bad('mjukkroppen blir instabil eller somnar aldrig'); }
console.log('3D-modeller (manifest + skyddade GLB-paket i assets/pak)');
{ const fs = await import('fs'), cr = await import('crypto'); globalThis.crypto ??= cr.webcrypto;
  const P = await import('../graphics/assets/pack.js'), key = Buffer.from(P.packKey());
  const man = JSON.parse(fs.readFileSync(new URL('../assets/models/manifest.json', import.meta.url))), ids = new Set(D.CARS.map(c => c.id));
  // läser och dekrypterar en modell ur paketen (samma nyckel och namn som spelet)
  const glb = async rel => { const b = fs.readFileSync(new URL('../assets/pak/' + await P.packName(rel) + '.rkp', import.meta.url)), d = cr.createDecipheriv('aes-256-ctr', key, b.subarray(0, 16)); return Buffer.concat([d.update(b.subarray(16)), d.final()]); };
  const chk = async (rel, max, what) => { try { const b = await glb(rel); b.readUInt32LE(0) === 0x46546C67 && b.readUInt32LE(8) === b.length && b.length < max ? good() : bad(`${what}: inte en hel GLB eller för stor`); } catch (e) { bad(`${what} saknas i assets/pak`); } };
  for (const [id, def] of Object.entries(man.cars || {})) { ids.has(id) ? good() : bad(`manifest: okänt bil-id ${id}`); await chk('models/' + def.file, 4e6, def.file); if (def.full) await chk('models/' + def.full, 60e6, def.full + ' (full detalj)'); }
  await chk('models/' + (man.driver?.file || 'driver.glb'), 2e6, 'föraren (driver.glb)');
  for (const [k, max] of [['cabin', 20e6], ['crowd', 2e6], ['trees', 2e6], ['rim', 1e6]]) man[k]?.file ? await chk('models/' + man[k].file, max, k) : bad(k + ' saknas i manifestet');
  for (const f of [man.trees?.far, man.trees?.farWinter]) { try { const b = fs.readFileSync(new URL('../assets/models/' + f, import.meta.url)); b.readUInt32BE(0) === 0x89504E47 && man.trees.farSize.length === 6 ? good() : bad(f + ' är inte en PNG'); } catch (e) { bad('trädbilden ' + f + ' saknas'); } }
  for (const [k, def] of Object.entries(man.pitProps || {})) { if (k.startsWith('_')) continue; await chk('models/' + def.file, 3e6, 'depåmodellen ' + def.file); }
  // inga lösa modellfiler får ligga kvar på sajten
  const loose = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(d + e.name + '/') : /\.(glb|gltf)$/i.test(e.name) && loose.push(d + e.name); };
  walk(new URL('../assets/', import.meta.url).pathname); loose.length ? bad('okrypterade modeller i assets/: ' + loose.join(', ')) : good(); }
console.log('Banor + AI-varv');
const G = 9.81;
for (const tr of D.TRACKS) {
  try {
    const k = T.getTrack(tr.id); num(k.n, tr.id + ' n');
    if (k.joker?.gates?.length !== 2) bad(tr.id + ': lisälenkki saknar portar'); else good();
    const sp = E.buildSpec('mazda626_gd', { build: full, upg: {} }, { ...E.defaultTune(), tyre: 'ccplus' }), c = R.makeCar({ name: 'test', spec: sp, skill: 1 }, k, 0, false, 1, 1);
    c.diff = 1; R.aiSetup(c, k); c.ai.jokerLap = 99;
    const race = { trk: k, cars: [c], useJoker: false, t: 0, resetCar(c) { const [x, z, h] = k.point(c.i, 0); c.x = x; c.z = z; c.h = h; c.vx = c.vy = c.r = 0; } };
    let off = 0; const dt = 1 / 240;
    while (race.t < 240 && c.prog < 2 * k.n) { R.aiDrive(c, race, dt); R.phys(c, dt, k); R.trackStep(c, k, race.t, false); if (!c.onSurf) off += dt; race.t += dt; if (!Number.isFinite(c.x + c.z + c.vx)) break; }
    if (!Number.isFinite(c.x + c.z + c.vx)) bad(tr.id + ': NaN i fysiken');
    else if (c.prog < 2 * k.n) bad(`${tr.id}: AI kom inte runt 2 varv på 240 s (prog ${Math.round(c.prog)}/${2 * k.n})`);
    else if (off > 25) bad(`${tr.id}: AI utanför banan ${off.toFixed(1)} s`);
    else { good(); console.log(`  ✓ ${tr.id.padEnd(13)} 2 varv ${race.t.toFixed(1)} s, utanför ${off.toFixed(1)} s`); }
    // AI kör lisälenkkin (varv 1) och tar sig hela vägen runt
    { const c2 = R.makeCar({ name: 'test', spec: sp, skill: 1 }, k, 0, false, 1, 1); c2.diff = 1; R.aiSetup(c2, k); c2.ai.jokerLap = 0;
      const r2 = { trk: k, cars: [c2], useJoker: true, t: 0, resetCar(c) { const [x, z, h] = k.point(c.i, 0); c.x = x; c.z = z; c.h = h; c.vx = c.vy = c.r = 0; } };
      let jOff = 0, resets = 0; const rc = r2.resetCar; r2.resetCar = c => { resets++; rc(c); };
      while (r2.t < 240 && c2.prog < 2 * k.n) { R.aiDrive(c2, r2, dt); R.phys(c2, dt, k); R.trackStep(c2, k, r2.t, true); if (!c2.onSurf) jOff += dt; r2.t += dt; if (!Number.isFinite(c2.x + c2.z + c2.vx)) break; }
      if (!c2.jokerDone || c2.prog < 2 * k.n || jOff > 25 || resets) bad(`${tr.id}: AI med lisälenkki: klar ${c2.jokerDone}, prog ${Math.round(c2.prog)}/${2 * k.n}, utanför ${jOff.toFixed(1)} s, återställd ${resets}`);
      else { good(); console.log(`  ✓ ${tr.id.padEnd(13)} med lisälenkki ${r2.t.toFixed(1)} s (${(r2.t - race.t).toFixed(1)} s), utanför ${jOff.toFixed(1)} s`); } }
  } catch (e) { bad(tr.id + ': ' + e.stack.split('\n').slice(0, 2).join(' ')); }
}
// Säsong: veckan i finsk tid, samma kalender för alla, 5 sommar- och 2 isbanor, prispengar
{
  console.log('\nSäsong');
  const Z = await import('../js/season.js'), N = await import('../js/net.js'), ice = new Set(D.TRACKS.filter(t => t.surface === 'is').map(t => t.id));
  const a = Z.seasonNow(new Date('2026-12-06T21:59:00Z')), b = Z.seasonNow(new Date('2026-12-06T22:00:00Z')), c = Z.seasonNow(new Date('2026-12-13T21:30:00Z'));
  if (a.id !== '2026-11-30' || a.day !== 6 || a.left !== 1 || b.id !== '2026-12-07' || b.day !== 0 || b.year !== 2026 || c.id !== '2026-12-07' || c.day !== 6 || !c.winter || Z.seasonYear('2026-12-14') !== 2027)
    bad('säsong: veckan/året fel ' + JSON.stringify([a, b, c])); else good();
  let calOk = true;
  const SIX = ['vetari', 'kardaani', 'junior', 'lady', 'senior', 'supersenior'];
  for (const id of ['2026-12-07', '2027-01-04', '2027-06-21', '2028-02-28']) { const k = Z.seasonCal(id), k2 = Z.seasonCal(id), dayTr = d => k.filter(r => r.day === d).map(r => r.track);
    const sum = [0, 1, 2, 3, 4].map(d => dayTr(d)[0]), win = [5, 6].map(d => dayTr(d)[0]);
    const splitOk = [0, 1, 2, 3, 4, 5, 6].every(d => { const [L, S2] = k.filter(r => r.day === d); const l = L.classes.filter(c => c !== 'super'), s2 = S2.classes.filter(c => c !== 'super');
      return L.classes.includes('vetari') !== L.classes.includes('kardaani') && S2.classes.includes('vetari') !== S2.classes.includes('kardaani') && L.kind === 'L' && S2.kind === 'S' && L.track === S2.track && L.classes[0] === 'super' && S2.classes[0] === 'super' && l.length === 3 && s2.length === 3 && [...l, ...s2].sort().join() === SIX.slice().sort().join(); });
    if (JSON.stringify(k) !== JSON.stringify(k2) || k.length !== 14 || !splitOk || new Set(sum).size !== 5 || sum.some(t => ice.has(t)) || win.some(t => !ice.has(t)) || new Set(win).size !== 2 || k.some(r => !D.TRACKS.some(t => t.id === r.track))
      || Z.clsRounds(id, 'super') !== 14 || SIX.some(c => Z.clsRounds(id, c) !== 7)) { calOk = false; bad('säsong: kalender ' + id + ' ' + JSON.stringify(k)); } }
  if (calOk) good();
  const cal = Z.seasonCal('2026-12-07'), O = (rd, day, h) => Z.roundOpen(rd, { day, h });
  if (!O(cal[0], 0, 12) || !O(cal[0], 0, 17) || O(cal[0], 0, 11) || O(cal[0], 0, 18) || O(cal[1], 0, 17) || !O(cal[1], 0, 18) || !O(cal[1], 0, 23) || O(cal[0], 1, 13) || !O(cal[2], 1, 13)
    || !Z.roundClosed(cal[0], { id: '2026-12-07', day: 0, h: 18 }, '2026-12-07') || Z.roundClosed(cal[1], { id: '2026-12-07', day: 0, h: 23 }, '2026-12-07') || !Z.roundClosed(cal[1], { id: '2026-12-07', day: 1, h: 0 }, '2026-12-07') || !Z.roundClosed(cal[13], { id: '2026-12-14', day: 0, h: 0 }, '2026-12-07')) bad('säsong: öppettider'); else good();
  const NB = await import('../js/net.js');
  if (NB.trophyPlaces([{ pos: 1 }, { pos: 1 }, { pos: 2 }, { pos: 6 }]).join() !== '1,2,3,6' || NB.trophyPlaces([{ pos: 6 }]).join() !== '6') bad('säsong: pokalplatser'); else good();
  { const sb = Object.create(NB.SessionBoard.prototype); Object.assign(sb, { key: '2026-12-07-r1l', list: new Map(), onUpdate() { }, links: [] });
    const E = (id, cls, pos, time, extra = {}) => ({ id, key: '2026-12-07-r1l', cls, name: id, pos, time, final: 'A', pts: 10, t: 1, sheet: { rounds: [{ r: 'alku', heats: [{ no: 1, ids: ['5', '<b>'], res: [['5', 'K', null, null], ['7', '', 61.2, 20.1]] }] }], who: { 5: 'A' }, me: '5' }, ...extra });
    sb.recv(E('p1aaaaaaaa', 'super', 1, 250.5)); sb.recv(E('p2aaaaaaaa', 'super', 1, 248.0)); sb.recv(E('p3aaaaaaaa', 'super', 2, 240)); sb.recv(E('p4aaaaaaaa', 'lady', 1, 200)); sb.recv(E('p5aaaaaaaa', 'super', 1, 1, { key: 'annan' })); sb.recv(E('bad id!', 'super', 1, 1));
    const R = sb.ranked('super'); clearTimeout(sb.ut);
    if (R.map(e => e.id).join() !== 'p2aaaaaaaa,p1aaaaaaaa,p3aaaaaaaa' || /[<>]/.test(JSON.stringify(R[0].sheet)) || R[0].sheet.rounds[0].heats[0].res[0][2] !== null) bad('säsong: Data-tavlan ' + JSON.stringify(R.map(e => e.id))); else good(); }
  if (Z.prizeFor('super', 1) !== 10000 || Z.prizeFor('super', 2) !== 5000 || Z.prizeFor('super', 3) !== 1000 || Z.prizeFor('super', 4) !== 0 || Z.prizeFor('lady', 1) !== 1000 || Z.prizeFor('vetari', 2) !== 500 || Z.prizeFor('kardaani', 3) !== 100 || Z.prizeFor('junior', 4) !== 0) bad('säsong: prispengar'); else good();
  const sb = Object.create(N.SeasonBoard.prototype); Object.assign(sb, { season: '2026-12-07', list: new Map(), onUpdate() { }, links: [] });
  sb.recv({ id: 'p1aaaaaaaa', name: 'A', season: '2026-12-07', pts: { super: 40, vetari: 999 }, n: { super: 2, vetari: 1 }, t: 1 }); sb.recv({ id: 'p2aaaaaaaa', name: 'B', season: '2026-12-07', pts: { super: 50 }, n: { super: 3 }, t: 2 });
  sb.recv({ id: 'p3aaaaaaaa', name: 'C', season: '2026-11-30', pts: { super: 70 }, n: { super: 3 }, t: 3 }); sb.recv({ id: 'p4aaaaaaaa', name: 'D', season: '2026-12-07', pts: { super: 50 }, n: { super: 2 }, t: 5 });
  const st = sb.standings('super').map(e => e.name).join(''); clearTimeout(sb.ut);
  if (st !== 'DBA' || sb.standings('vetari').length) bad('säsong: topplistan ' + st); else good();
  console.log('  ✓ vecka, kalender (lördag/söndag, klasser), öppettider, pokalplatser, prispengar och poängställning');
}
// Skydd mot elak data från nätet: allt som kommer via mäklarna tvättas (js/net.js scrub/clean)
{
  console.log('\nNätskydd');
  const N = await import('../js/net.js');
  const m = N.scrub(JSON.parse('{"k":"hi","name":"<svg/onload=alert(1)>","car":{"t":"a\\"b\'c`d"},"__proto__":{"x":1},"n":[1,"<b>"],"deep":' + '['.repeat(30) + ']'.repeat(30) + '}'));
  const txt = JSON.stringify(m);
  if (/[<>`]/.test(txt.replace(/\\"/g, '')) || /'/.test(txt)) bad('nätskydd: farliga tecken släpps igenom: ' + txt); else good();
  if (Object.prototype.hasOwnProperty.call(m, '__proto__') || ({}).x) bad('nätskydd: __proto__ släpps igenom'); else good();
  if (N.clean('a\u0000b<c', 3) !== 'ab‹') bad('nätskydd: clean() ' + N.clean('a\u0000b<c', 3)); else good();
  const index = (await import('node:fs')).readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  if (!/http-equiv="Content-Security-Policy"[^>]*script-src 'self'/.test(index)) bad('index.html saknar säkerhetsregeln (Content-Security-Policy)'); else good();
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(index)) bad('index.html har ett inbäddat skript – stoppas av säkerhetsregeln'); else good();
  { const fs = await import('node:fs'), path = await import('node:path'), root = new URL('../js/', import.meta.url).pathname, hits = [];
    const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, f.name); if (f.isDirectory()) { if (f.name !== 'vendor' && f.name !== 'lang') walk(q); } else if (f.name.endsWith('.js') && /\son[a-z]+="/.test(fs.readFileSync(q, 'utf8'))) hits.push(f.name); } };
    walk(root); if (hits.length) bad('onclick= o.d. i HTML-strängar stoppas av säkerhetsregeln: ' + hits.join(', ')); else good(); }
  console.log('  ✓ tvätt av nätdata och säkerhetsregel');
}
// Utkörningen efter mål, ombyggd drivlina, jämnt fördelade straff och bred sladd
console.log('Utkörning, drivlina, straff och sladd');
{ const Te = await import('../js/terrain.js'), X = await import('../js/exit.js'), C = await import('../js/champ.js');
  for (const t of D.TRACKS) { const k = T.getTrack(t.id); Te.ensureTerrain(k); const ex = k.exit;
    if (!ex) { bad(t.id + ': ingen utkörningsväg'); continue; }
    if (ex.gOff <= ex.gTurn || ex.gEnd <= ex.gOff || ex.L < 40) bad(t.id + ': utkörningsvägen har fel ordning/längd'); else good();
    const o = {}, q = ex.pts[Math.floor(ex.pts.length * 0.7)]; const h = k.heightAt(q.x, q.z, o); if (Math.abs(h - q.y) > 0.05) bad(t.id + ': marken är inte plan på utkörningsvägen'); else good();
    // en bil som går i mål kör ut, stannar hos funktionären och kör vidare
    const sp = E.buildSpec('primera_p11', { build: full, upg: {} }), c = R.makeCar({ name: 't', spec: sp, skill: 1 }, k, 0, false, 1, 1); c.pf = 0.4; c.lat = 1; c.vx = 25; c.h = Math.atan2(k.TZ[0], k.TX[0]);
    if (!ex.field || ex.slots.length < 8) bad(t.id + ': ingen depåplan med depåplatser'); else good();
    if (!X.startExit(c, k, ex, 1, 3)) { bad(t.id + ': startExit misslyckades'); continue; } const seen = new Set(); for (let i = 0; i < 240 * 90 && c.exit.phase !== 'parked'; i++) for (const e of X.stepExit([c], ex, 1 / 240)) seen.add(e.type);
    if (!seen.has('stop') || !seen.has('go') || !seen.has('parked') || !Number.isFinite(c.x + c.z + c.h)) bad(t.id + ': utkörningen gick inte igenom (' + [...seen] + ')'); else good();
    if (ex.slots[3] && Math.hypot(c.x - ex.slots[3].x, c.z - ex.slots[3].z) > 0.5) bad(t.id + ': bilen kom inte fram till teamets depåplats'); else good();
    // formationen: från depåplatsen till startrutan
    // tältet över platsen: bilen kör in och backar ut utan att nudda tältbenen (6 × 3 m tält, ben i hörnen och mitt på långsidorna)
    { const legs = []; for (const sl of ex.slots) { const ch = Math.cos(sl.port.h), sh = Math.sin(sl.port.h); for (const [la, lb] of [[1.55, 3], [-1.55, 3], [1.55, -3], [-1.55, -3], [1.55, 0], [-1.55, 0]]) legs.push([sl.port.x + ch * lb - sh * la, sl.port.z + sh * lb + ch * la]); }
      let md = 9; const chk = (P, rv) => { for (let i = 1; i < P.length - 1; i++) { const h = Math.atan2(P[i + 1].z - P[i - 1].z, P[i + 1].x - P[i - 1].x) + (rv ? Math.PI : 0), co = Math.cos(h), si = Math.sin(h);
        for (const [lx0, lz0] of legs) { const dx = lx0 - P[i].x, dz = lz0 - P[i].z, lx = dx * co + dz * si, lz = -dx * si + dz * co; md = Math.min(md, Math.hypot(Math.max(0, Math.abs(lx) - 2.2), Math.max(0, Math.abs(lz) - 0.88))); } } };
      for (const sl of ex.slots) { chk(sl.tail, false); chk(sl.rev, true); }
      if (md < 0.15) bad(t.id + ': bilen nuddar ett tältben (' + md.toFixed(2) + ' m)'); else good(); }
    const g = k.locateFull(k.X[k.w(-3)], k.Z[k.w(-3)]); X.startForm(c, k, ex, 1, 3, { f: g.i + g.f, lat: 2 }); let backed = false, maxYaw = 0, hPrev = c.h;
    // formationen kör bara på vägar, banan och depåplanen – aldrig över gräs, diken eller genom hus
    { let off = 0, inHouse = 0; const o2 = {}; for (const p of c.exit.P) { k.heightAt(p.x, p.z, o2); const r = X.exitNear(ex, p.x, p.z); if (o2.d > 0.8 && !(r && r.d < X.EXIT.hw + 0.8)) off++; if ((k.buildings || []).some(b => Math.abs(p.x - b.x) < b.sx / 2 && Math.abs(p.z - b.z) < b.sz / 2)) inHouse++; }
      if (off > 2 || inHouse) bad(t.id + `: formationen kör utanför vägen (${off * 0.5} m) eller genom hus (${inHouse})`); else good();
      if (!ex.start) bad(t.id + ': ingen startväg från depån till startsträckan'); else good(); }
    for (let i = 0; i < 240 * 90 && c.exit.phase !== 'parked'; i++) { X.stepExit([c], ex, 1 / 240); if (c.exit.rev) backed = true; if (c.exit.u < 20) maxYaw = Math.max(maxYaw, Math.abs(Math.atan2(Math.sin(c.h - hPrev), Math.cos(c.h - hPrev))) * 240); hPrev = c.h; }
    if (!backed || maxYaw > 1.5) bad(t.id + ': formationen backar inte mjukt ut ur tältet (gir ' + maxYaw.toFixed(2) + ' rad/s)'); else good();
    const [gx, gz] = k.point(g.i + g.f, 2); if (c.exit.phase !== 'parked' || Math.hypot(c.x - gx, c.z - gz) > 0.6) bad(t.id + ': formationen från depån når inte startrutan'); else good(); }
  const sv = E.buildSpec('primera_p11', { build: full, upg: {}, drv: 'rwd' }), bv = E.buildSpec('bmw116', { build: full, upg: {}, drv: 'fwd' });
  if (sv.drv !== 'rwd' || sv.cls !== 'kardaani' || bv.drv !== 'fwd' || bv.cls !== 'vetari' || !E.checkInspection('primera_p11', { build: full, upg: {}, drv: 'rwd' }).ok) bad('ombyggd drivlina ger fel klass'); else good();
  const st = { cfg: { laps: 2, joker: 1, trackLen: 800 }, E: {} }, ids = []; for (let i = 0; i < 30000; i++) { st.E['x' + i] = { name: 'x', diff: 0.8, kgHp: 7 }; ids.push('x' + i); }
  const cnt = {}; for (const r of C.simHeat(st, { ids })) if (r.flag && r.flag !== 'K') cnt[r.flag] = (cnt[r.flag] || 0) + 1; const v = Object.values(cnt), kinds = C.penaltyKinds(1).length;
  if (v.length !== kinds || Math.min(...v) < Math.max(...v) * 0.5) bad('straffen är inte jämnt fördelade: ' + JSON.stringify(cnt)); else good();
  // bred sladd: bilen nästan tvärs i 16 m/s ska inte tvärstanna (bara däckens friktion bromsar)
  const k0 = T.getTrack('tammisaari'), c2 = R.makeCar({ name: 'd', spec: E.buildSpec('bmw116', { build: full, upg: {} }), skill: 1 }, k0, 0, false, 1, 1); c2.vx = 16 * Math.cos(1.4); c2.vy = 16 * Math.sin(1.4); c2.thr = 1; c2.gear = 2;
  for (let i = 0; i < 60; i++) R.phys(c2, 1 / 240, k0); if (Math.hypot(c2.vx, c2.vy) < 12) bad('bred sladd tvärstannar: ' + Math.hypot(c2.vx, c2.vy).toFixed(1) + ' m/s efter 0,25 s'); else good();
  console.log('  ✓ utkörningsväg på alla banor, drivlina, straff, sladd'); }
// Marketplace: en bil från nätet kontrolleras (okända delar bort, värden inom gränserna), och samtidiga köp avgörs lika hos alla
{ const MKT = await import('../js/market.js'), N = await import('../js/net.js');
  const raw = { build: { strip: 1, cage: 1, x: 1 }, upg: { chip: 1, turbo: 99, fake: 2 }, tune: { lambda: 9, spring: 'x', tyre: 'nope', fuel: 'b98' }, tyres: ['std', 'zz'], paint: 'neon', num: 5000, nick: 'A<b>B', eng: 'nope', perks: { hp3000: 1, god: 1 }, body: { dmg: 500, dents: [{ ux: 9, uz: 0, m: 0.1 }] } };
  const c = MKT.sanitizeCar('mazda626_gd', raw);
  (c && !c.build.x && c.upg.turbo === 3 && !c.upg.fake && c.tune.lambda === 1.3 && c.tune.spring === 5 && c.tune.tyre === 'std' && c.tune.fuel === 'b98' && c.tyres.join() === 'std' && c.num === 999 && c.nick === 'AbB' && !c.eng && c.perks.hp3000 && !c.perks.god && c.body.dmg === 100 && c.body.dents[0].ux === 2) ? good() : bad('Marketplace: sanitizeCar släpper igenom fel värden ' + JSON.stringify(c));
  MKT.sanitizeCar('finnsinte', raw) === null && MKT.sanitizeCar('mazda626_gd', null) === null ? good() : bad('Marketplace: okänd bilmodell godtas');
  const B = Object.create(N.MarketBoard.prototype); Object.assign(B, { ads: new Map(), claims: new Map(), goneT: new Map(), onUpdate() { }, links: [] }); B.bump = () => { };
  B.recv({ k: 'ad', st: 'open', id: 'a1234567890', seller: 'p111', sname: 'S', price: 1500, model: 'mazda626_gd', car: {}, t: 1000, text: 'x' });
  B.recv({ k: 'ad', st: 'sold', id: 'a1234567890', seller: 'p111', price: 1500, model: 'mazda626_gd', t: 1000, buyer: 'p333', bname: 'C', bt: 2000 });
  B.recv({ k: 'ad', st: 'sold', id: 'a1234567890', seller: 'p111', price: 1500, model: 'mazda626_gd', t: 1000, buyer: 'p222', bname: 'B', bt: 1990 });
  B.recv({ k: 'ad', st: 'open', id: 'a1234567890', seller: 'p111', sname: 'S', price: 1500, model: 'mazda626_gd', car: {}, t: 1000 }); // gammal annons efter köpet
  B.recv({ k: 'ad', st: 'sold', id: 'a1234567890', seller: 'p111', price: 1, model: 'mazda626_gd', t: 1000, buyer: 'p111', bname: 'S', bt: 1 }); // säljaren kan inte köpa sin egen
  const ad = B.ads.get('a1234567890');
  ad?.st === 'sold' && B.winner('a1234567890').buyer === 'p222' && ad.price === 1500 ? good() : bad('Marketplace: fel köpare vinner ' + JSON.stringify(ad));
  B.recv({ k: 'ad', st: 'open', id: 'b1234567890', seller: 'p111', sname: 'S', price: 0, model: 'mazda626_gd', car: {}, t: 1 }); B.recv({ k: 'ad', st: 'open', id: 'c1234567890', seller: 'p111', sname: 'S', price: 10, model: 'mazda626_gd', car: {}, t: Date.now() + 9e8 });
  !B.ads.has('b1234567890') && !B.ads.has('c1234567890') ? good() : bad('Marketplace: annons med pris 0 eller framtida tid godtas');
  B.recv({ k: 'gone', id: 'a1234567890', t: 5 }); !B.ads.has('a1234567890') && B.winner('a1234567890')?.buyer === 'p222' && B.goneT.get('a1234567890') === 5 ? good() : bad('Marketplace: borttagning tappar köpen');
  console.log('  ✓ Marketplace (kontroll av bilar och samtidiga köp)'); }
// Kilning av lisälenkkin över udden (CUTZONE, Tammisaari): genvägen flaggas, men inte lisälenkkin, hela varv eller avåkningar som vänder
{ const trk = T.getTrack('tammisaari'), J = trk.joker, full = { strip: 1, cage: 1, seat: 1, net: 1, insp: 1 };
  const M = (i, lat = 0) => trk.point(((i % trk.n) + trk.n) % trk.n, lat), Jp = (k, d = 0) => trk.jokerPoint(k, d), rg = (a, b, f) => { const r = []; for (let i = a; i <= b; i++) r.push(f(i)); return r; };
  const drive = pts => { const c = R.makeCar({ name: 'p', spec: E.buildSpec('bmw116', { build: full, upg: {} }), skill: 1 }, trk, 0, true, 1, 1), g = trk.locateFull(pts[0][0], pts[0][1]); c.i = g.i; c.pf = g.i + g.f; let hit = false;
    for (let q = 0; q < pts.length - 1; q++) { const [x0, z0] = pts[q], [x1, z1] = pts[q + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3));
      for (let s = 0; s < n; s++) { c.x = x0 + (x1 - x0) * s / n; c.z = z0 + (z1 - z0) * s / n; c.h = Math.atan2(z1 - z0, x1 - x0); c.vx = 8; c.vy = c.r = 0; R.trackStep(c, trk, 1, true); if (c.cheat) hit = true; } }
    return hit; };
  const pre = rg(J.i1 - 25, J.i1 - 1, i => M(i)), post = rg(J.i2 + 1, J.i2 + 25, i => M(i));
  const cuts = [[...pre, ...rg(0, 6, k => Jp(k)), ...rg(44, 60, k => Jp(k))], [...pre, ...rg(0, 13, k => Jp(k)), ...rg(39, 60, k => Jp(k))], [...rg(J.i1 - 30, J.i1 - 6, i => M(i)), ...rg(52, 66, k => Jp(k))]];
  const legal = [[...pre, ...rg(0, J.JM - 1, k => Jp(k)), ...post], [...pre, ...rg(0, J.JM - 1, k => Jp(k, 3)), ...post], [...pre, ...rg(0, J.JM - 1, k => Jp(k, -3)), ...post],
    ...[-4, 0, 4].map(lat => rg(0, trk.n * 2, i => M(i, lat * Math.min(1, trk.hwAt(i % trk.n) / 4.5)))),
    [...pre, ...rg(0, 40, k => Jp(k)), Jp(41, 8), Jp(42, 10), Jp(43, 8), ...rg(44, J.JM - 1, k => Jp(k)), ...post], // halkar över udden efter hårnålen
    [...pre, ...rg(0, 41, k => Jp(k)), Jp(9, 0), ...rg(42, J.JM - 1, k => Jp(k)), ...post],
    [...rg(J.i1 - 30, J.i1 - 12, i => M(i)), M(J.i1 - 11, 9), M(J.i1 - 10, 10), M(J.i1 - 9, 9), ...rg(J.i1 - 8, J.i1 + 40, i => M(i))]]; // avåkning söder om gaffeln som vänder
  cuts.forEach((p, i) => drive(p) ? good() : bad('kilning ' + i + ' över udden flaggas inte'));
  legal.forEach((p, i) => drive(p) ? bad('lagligt körsätt ' + i + ' flaggas som kilning') : good());
  console.log('  ✓ kilning av lisälenkkin över udden (Tammisaari)'); }
// Event (js/events.js): datum, banor, lacker, affischer och poängräkning
{ const E = await import('../js/events.js'), fs = await import('fs'), { TRACKS: TR, PAINTS: PA } = await import('../js/data.js'), chk = (c, t) => c ? good() : bad('event: ' + t), ids = new Set(TR.map(t => t.id)), U = (y, m, d) => Date.UTC(y, m - 1, d);
  for (const [y, m, d] of [[2026, 4, 5], [2027, 3, 28], [2028, 4, 16], [2030, 4, 21], [2038, 4, 25]]) chk(E.easter(y) === U(y, m, d), 'påskdagen ' + y);
  chk(E.isoWeek(U(2027, 2, 22)) === 8 && E.isoWeek(U(2027, 3, 14)) === 10 && E.isoWeek(U(2027, 1, 1)) === 53, 'veckonummer');
  for (const e of E.EVENTS) { chk(e.tracks.every(t => ids.has(t)) && Object.values(e.weeks || {}).every(t => ids.has(t)), e.id + ': banorna finns'); chk(PA.some(p => p.id === e.paint && p.ev === e.id && p.lvl === 99), e.id + ': lacken finns');
    for (const k of ['w', 'p', 't']) chk(fs.existsSync(new URL(`../assets/loading/ev/${e.id}-${k}.jpg`, import.meta.url)), e.id + ': affisch ' + k); }
  for (let y = 2026; y < 2046; y++) { const seen = new Set(); for (let t = U(y, 1, 1); t <= U(y, 12, 31); t += 864e5) { const o = E.occAt(t); if (o) { seen.add(o.ev.id); const p = E.dayPlan(o, t); if (!ids.has(p.track)) bad('event: dagsplan ' + o.key); } } chk(seen.size === E.EVENTS.length, 'alla event får plats ' + y); }
  const o = E.occAt(U(2027, 12, 20)), P = E.freshProg(); let r = E.addRace(o, P, { items: 10, gold: 1, pos: 1, finished: true, dmg: 0 }, U(2027, 12, 20)); chk(r.pts === 320 && P.tiers === 1 && P.wins === 1, 'dagens första lopp ger dubbelt'); r = E.addRace(o, P, { items: 10, pos: 2, finished: true }, U(2027, 12, 20)); chk(r.pts === 95, 'andra loppet ger enkelt');
  console.log('  ✓ event (' + E.EVENTS.length + ' st, datum 2026–2045)'); }
// Depåplatser (js/depa.js): samma plats i alla heat, aldrig två bilar på samma plats och ingen på en spelares plats i onödan
{ const { depaPlan, depaHeat } = await import('../js/depa.js'); let fel = 0; const chk = (ok, t) => { if (!ok) { fel++; bad('depå: ' + t); } }, bl = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, sedda = new Set();
  for (const n of [8, 10, 14, 20]) for (const [H, A] of [[1, 23], [1, 63], [1, 5], [4, 20], [8, 16], [10, 0]]) for (let q = 0; q < 12; q++) { const hum = Array.from({ length: H }, (_, i) => 'p' + i), ids = [...hum, ...Array.from({ length: A }, (_, i) => 'ai' + i)], key = 'bana|' + q, plan = depaPlan(ids, hum, n, key), hem = new Map(); sedda.add(plan.get('p0'));
    if (H <= n) chk(new Set(hum.map(h => plan.get(h))).size === H, 'två spelare delar plats');
    for (let r = 0; r < 25; r++) { const heat = bl(ids).slice(0, 8), P = depaHeat(heat, depaPlan(ids, hum, n, key), hum, n); chk(new Set(P).size === P.length && P.every(p => p >= 0 && p < n), 'två bilar på samma plats'); if (H <= n) heat.forEach((id, i) => { if (hum.includes(id)) { if (hem.has(id)) chk(hem.get(id) === P[i], 'spelaren byter plats mellan heaten'); hem.set(id, P[i]); } }); }
    const fler = depaPlan([...ids, 'ny'], [...hum, 'ny'], n, key); if (H < n) chk(hum.every(h => fler.get(h) === plan.get(h)), 'en ny spelare flyttar en gammal'); }
  { const ids = ['b', 'a', 'c', ...Array.from({ length: 21 }, (_, i) => 'ai' + i)], hum = ['b', 'a', 'c'], pl = () => depaPlan(ids, hum, 8, 'rum'), h = bl(ids).slice(0, 8), h2 = bl(h), A = depaHeat(h, pl(), hum, 8), B = depaHeat(h2, pl(), hum, 8); chk(h.every((id, i) => A[i] === B[h2.indexOf(id)]), 'spelarna online ser olika platser'); }
  chk(sedda.size > 4, 'alla får samma plats'); if (!fel) good(); }
// Ljudet: ett namnbyte (Audi → Hauki) gjorde en gång AudioContext till "HaukioContext" och alla lopp tysta. Bilmärken får aldrig hamna inuti kodord
{ const fs = await import('node:fs'), rot = new URL('../js/', import.meta.url); let fel = 0; for (const d of ['', 'ui/']) for (const f of fs.readdirSync(new URL(d, rot)).filter(f => f.endsWith('.js'))) { const s = fs.readFileSync(new URL(d + f, rot), 'utf8');
    for (const m of s.matchAll(/\bnew \(?window\.(\w+)|window\.(\w*Context)\b/g)) if (!['AudioContext', 'webkitAudioContext'].includes(m[1] || m[2]) && /Context/.test(m[0])) { fel++; bad(`${f}: okänt ${m[0]}`); } if (/[a-z](Hauki|Voortti|Volkov|Oobeli|Bemu|Nissi|Matsula|Tojo)|(Hauki|Voortti|Oobeli|Matsula)(o|[A-Z])/.test(s.replace(/Flakvolkov/g, ''))) { fel++; bad(`${f}: ett bilmärke har hamnat inuti ett kodord`); } }
  const r = fs.readFileSync(new URL('race.js', rot), 'utf8'); if (!/audioInit\(\)[^\n]*window\.AudioContext/.test(r) || !/new LoppLjud\(/.test(r)) { fel++; bad('race.js startar inte loppljudet'); } if (!fel) good(); }
// Anticheat (js/anticheat.js): äkta körning godkänns, dubbelt grepp stoppas och förfalskade tider avvisas
{ const A = await import('../js/anticheat.js'), R = await import('../js/race.js'), E = await import('../js/engine.js'), X = await import('../js/xphys.js'), D = await import('../js/data.js'), TE = await import('../js/terrain.js'), TK = await import('../js/track.js');
  const full = { strip: 1, cage: 1, seat: 1, net: 1, switch: 1 }, mx = Object.fromEntries(D.UPG.map(u => [u.id, u.levels.length])), k = TE.ensureTerrain(TK.getTrack('heinola'));
  const run = (hack, T = 75) => { const c = R.makeCar({ name: 't', spec: E.buildSpec('starlet_super', { build: full, upg: mx }, { ...E.defaultTune(), tyre: 'ccplus' }), skill: 1 }, k, 0, false, 1, 1); c.diff = 1; if (hack) hack(c); R.aiSetup(c, k); c.ai.jokerLap = 99; X.xpInit(c);
    const v = new A.Vakt({ player: c }), race = { trk: k, cars: [c], useJoker: false, t: 0, resetCar() { } }; let lb = 0; v.step(c, 0, 0);
    while (race.t < T && (v.laps.length < 2 || race.t < lb + 0.7)) { const lp = Math.floor(c.prog / k.n); R.aiDrive(c, race, 1 / 240); R.phys(c, 1 / 240, k); R.trackStep(c, k, race.t, false); race.t += 1 / 240; v.step(c, race.t, 1 / 240); const ln = Math.floor(c.prog / k.n); if (ln > lp && ln >= 1) { v.lap(race.t - lb, race.t); lb = race.t; } } return [v, A.checkPhysics(k, v.P)]; };
  const [v, why] = run(null); !why ? good() : bad('anticheat: äkta körning underkänns: ' + why); run(c => { c.spec.mu *= 2; })[1] ? good() : bad('anticheat: dubbelt grepp upptäcks inte');
  const L = v.laps[1], P = v.part(L.a, L.b), tr = A.pack(P); Math.max(...A.unpack(tr).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1]))) < 0.08 ? good() : bad('anticheat: körlinjen packas fel');
  !A.checkEntry(k, { t: L.t, tr }) ? good() : bad('anticheat: äkta varv avvisas: ' + A.checkEntry(k, { t: L.t, tr }));
  for (const [n, e] of [['sänkt tid', { t: L.t - 3, tr }], ['ingen körlinje', { t: L.t }], ['halvt varv', { t: L.t / 2, tr: A.pack(P.slice(0, P.length >> 1)) }], ['skräp', { t: L.t, tr: 'AAAA' }]]) A.checkEntry(k, e) ? good() : bad('anticheat: förfalskat varv godkänns: ' + n);
  console.log('  ✓ anticheat'); }
// Vältning (js/valt.js): låg sidfart lyfter bara, hög sidfart rullar bilen; den hamnar alltid på hjulen eller blir liggande, och plan körning välter aldrig
{ const V = await import('../js/valt.js'), trk = { heightAt: () => 0, surfTypeOf: () => 'grus', surface: 'grus' }, run = (vy, mu) => { const c = { x: 0, z: 0, h: 0, vx: 12, vy, r: 0.6, onSurf: false, spec: { wid: 1.7 } }; V.startValt(c, { mu, om: vy * 0.06 }); let t = 0, m = 0, down = 0, bad2 = false; while (c.valt && t < 15 && c.valt.down < 0.5) { const W = c.valt; V.valtStep(c, 1 / 240, trk); m = W.max; down = W.down; W.ev.length = 0; t += 1 / 240; if (!Number.isFinite(c.x + c.vf + c.vh) || c.vh > 5) bad2 = true; } return { m, down, up: !c.valt, bad2, t }; };
  run(6, 1.9).m < 0.8 ? good() : bad('vältning: låg sidfart välter bilen'); run(16, 2.1).m > 3 ? good() : bad('vältning: hög sidfart välter inte bilen');
  for (const vy of [-20, -14, -9, 9, 12, 17, 24]) { const r = run(vy, 2); !r.bad2 && (r.up || r.down > 0) && r.t < 14 ? good() : bad('vältning: bilen hamnar aldrig rätt vid sidfart ' + vy); }
  const c = { vx: 25, vy: 1.5, h: 0, x: 0, z: 0, onSurf: true, spec: {} }; let v = false; for (let i = 0; i < 2400; i++) v ||= V.valtCheck(c, 1 / 240, 'grus', trk); !v ? good() : bad('vältning: vanlig körning välter'); console.log('  ✓ vältning'); }
// Menyknapparna: varje åtgärd får bara finnas i en modul (ui.js slår ihop alla – en dubblett skriver tyst över den andra), och varje knapp ska ha en åtgärd
{ const fs = await import('fs'), dir = new URL('../js/ui/', import.meta.url), own = {}, used = new Set();
  for (const f of [...fs.readdirSync(dir).map(x => 'ui/' + x), 'ui.js', 'net.js', 'race.js', 'loading.js']) { const s = fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8'); for (const m of s.matchAll(/data-act="([\w-]+)"/g)) used.add(m[1]);
    const i = s.search(/export const ACT(_\w+)? = \{/); if (i < 0) continue; const e = s.indexOf('\n};', i), b = s.slice(i, e < 0 ? undefined : e); for (const m of b.matchAll(/(?:^\s{1,3}|[,}] )(?:async )?(?:'([\w-]+)'|([a-z]\w*))\([\w, ]*\) \{/gm)) { const k = m[1] || m[2]; if (!/^(if|for|while|switch|catch)$/.test(k)) (own[k] ||= new Set()).add(f); } }
  for (const [k, v] of Object.entries(own)) v.size > 1 ? bad(`knappåtgärden ${k} finns i flera moduler: ${[...v]}`) : good();
  for (const k of used) own[k] ? good() : bad('knappen ' + k + ' saknar åtgärd');
  console.log('  ✓ menyknappar (' + used.size + ' knappar, ' + Object.keys(own).length + ' åtgärder)'); }
// Navigeringen: varje "go"-knapp leder till en vy som finns, och Tillbaka från varje vy slutar på startsidan
{ const fs = await import('fs'), rd = f => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8'), ui = rd('ui.js'), m = ui.match(/let V = \{([^}]*)\}\[U\.view\]/)[1], views = new Set([...m.split(',').map(x => x.split(':')[0].trim()), 'marknad', 'mplace', 'name']);
  for (const f of fs.readdirSync(new URL('../js/ui/', import.meta.url))) for (const g of rd('ui/' + f).matchAll(/data-act="go" data-arg="([a-z]+)"|\['go', '([a-z]+)'|tile\('([a-z]+)'/g)) { const v = g[1] || g[2] || g[3]; views.has(v) ? good() : bad(`${f}: knappen leder till vyn ${v} som inte finns`); }
  const up = Object.fromEntries([...rd('ui/hub.js').match(/const UPP = \{([^}]*)\}/)[1].matchAll(/(\w+): '(\w+)'/g)].map(x => [x[1], x[2]]));
  for (const v0 of Object.keys(up)) { let v = v0, n = 0; if (!views.has(v0)) bad('Tillbaka: okänd vy ' + v0); while (up[v] && n < 9) { v = up[v]; n++; if (!views.has(v)) bad('Tillbaka: okänd vy ' + v); } n < 9 ? good() : bad('Tillbaka går runt i cirkel från ' + v0); }
  console.log('  ✓ navigering'); }
console.log(`\n${ok} kontroller OK, ${fail} fel`);
process.exit(fail ? 1 : 0);
