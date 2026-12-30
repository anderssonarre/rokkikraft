// Sparning i webbläsaren (localStorage). Allt är inkapslat i try/catch så spelet fungerar även utan lagring.
import { defaultTune } from './engine.js';
import { CARS, PAINTS, UPG, BUILD, SPONSORS } from './data.js';
import { KEY, SIG, BAK, core, sigillnyckel, sealed } from './lock.js';
import { KODER, REGLER, bilvarde, pris, tak, intakt } from './vakt.js';
const seal = sigillnyckel() || (() => '');
// 21.12.2026: alla bilar med 3D-modeller från Sketchfab togs bort; kvar finns bara Arvids egna (Tripo). Ägare får listpriset tillbaka.
const REMOVED_21_12 = [
  ['mazda626', 850, 'Matsula Kuusikko 1989'],
  ['passat_rx', 1900, 'Volkkari Passeli 3.0 V6'],
  ['mondeo_st', 2400, 'Voortti Monteeri 220'],
  ['sunny', 850, 'Volkov Nelkku 1.8–2.0'],
  ['mazda3', 1500, 'Matsula Kolmonen/Kutonen 2.0–2.3'],
  ['passat_vetari', 850, 'Volkkari Passeli 1.8 20V / 2.8 V6'],
  ['civic', 850, 'Volkov Kasiviis / Veeseiska 2.4–2.5 5-cyl'],
  ['mondeo', 850, 'Voortti Monteeri 2.0 / 2.5 V6 / 220 3.0 V6'],
  ['ka', 850, 'Voortti Kaa 1.3 Rokkam 2006'],
  ['corsa_b', 850, 'Oobeli Korssi 1.4 16V 1998'],
  ['racing_puma', 12000, 'Voortti Racing Puuma 1999'],
  ['xsara_picasso', 850, 'Sitikka Pikassu 1.8 16V 2000'],
  ['passat_variant', 850, 'Volkkari Passeli Farmari B5.5 2.0 2001'],
  ['mazda121', 300, 'Matsula Muna 1.8 16V 1993'],
  ['mini_cooper', 35000, 'Minttu S 1275 1965'],
  ['lancia_fulvia', 45000, 'Lansia Fulla Coupé HF 1.6 1969'],
  ['v343', 2500, 'Oobeli Kadotti / Askoona (Kardaani)'],
  ['sierra', 850, 'Voortti Sirkka 2.0 Pintti / DOHC'],
  ['passat_kardaani', 850, 'Volkkari Passeli / Hauki Nelonen 2.8 V6 (RWD-ombyggd)'],
  ['bmw325', 1600, 'Bemu Kolmonen'],
  ['lada2107', 850, 'Latta 2107 1.6 1995'],
  ['corolla_dx', 3500, 'Tojo Korilla DX KE70 1981'],
  ['bmw_e30', 12000, 'Bemu Kolmonen 1985'],
  ['bmw_e90', 4500, 'Bemu Kolmonen 2006'],
  ['bmw_m3_e30', 180000, 'Bemu Kolmonen Kilpa Gr. A 1988'],
  ['fiat_131', 160000, 'Viatti 131 Apartti Rally 1978'],
  ['escort_rs1800', 120000, 'Voortti Eskari R18 Mk2 1979'],
  ['porsche_911', 300000, 'Porsas 911 SC RS 1984'],
  ['alpine_a110', 120000, 'Alppi-Renu A110 1800 1973'],
  ['lancia_stratos', 450000, 'Lansia Ratos HF 1975'],
  ['saab9000', 7800, 'Voortti Eskari Mk2 Super (Motorbyte)'],
  ['sierra_super', 12500, 'Bemu Kolmonen / Sirkka Super Turbo'],
  ['renault5_turbo', 350000, 'Renu 5 Maxi Turbo 1985'],
  ['audi_nelikko', 600000, 'Hauki Nelikko S1 E2 1985'],
  ['lancia_s4', 600000, 'Lansia Delta S4 1986'],
  ['ford_rs200', 450000, 'Voortti RS200 Evolution 1986'],
  ['lancia_delta', 80000, 'Lansia Telta Integraali 1992'],
  ['toyota_celica', 35000, 'Tojo Seliika GT-Four ST185 1993']];
// Startbilen: en slumpad vanlig bil ur 850 𝗋-klassen (myyntiluokka), i gatskick – inte rensad, ingen bur, inget besiktningskort, inga trimdelar
export const STARTERS = CARS.filter(c => c.price === 850 && c.cls !== 'super').map(c => c.id);
function starterCar() {
  const id = STARTERS[Math.floor(Math.random() * STARTERS.length)] || 'mazda626_gd', P = PAINTS.filter(p => !p.lvl);
  return [id, { build: {}, upg: {}, paint: (P[Math.floor(Math.random() * P.length)] || { id: 'vit' }).id, num: 1 + Math.floor(Math.random() * 99), bw: 'wb', katsastusNo: 100 + Math.floor(Math.random() * 890), tyres: ['std'], tune: defaultTune() }];
}
const fresh = () => { const [id, car] = starterCar(); return {
  v: 2, econ: 2, money: 10000, name: 'Du', active: id,
  driverCls: 'auto', // 'auto' (bilens klass: Vetari/Kardaani/Super) eller 'junior', 'lady', 'senior', 'supersenior'
  warnings: 0,       // Förarpersonliga varningar (nollas vid ren tävling; 3 st = hylky + lippumiespesti)
  lippumies: 0,      // 1 = måste stå flaggvakt en tävlingshelg innan nästa start
  vouchers: 0,       // Hyvityskuitit (tillgodokvitton på anmälningsavgift om bilen gått sönder före 1:a heatet)
  cars: { [id]: car }, // bw: 'wb' = svart på vit botten, 'bw' = vit på svart botten
  fuels: ['b95'], career: { res: {} }, records: {}, dyno: [0, 0, 0],
  settings: { camera: 4, vol: 50, quality: 'auto', touch: 'auto' }, aids: { abs: 1, tc: 1, auto: 1 },
}; };
function load() {
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem('rokkikraft-v1');
    if (raw) {
      let s = JSON.parse(raw); const f = fresh(), sig = localStorage.getItem(SIG);
      if (sig || s.sealed) { // sparningen har sigill: stämmer det inte har någon ändrat den utanför spelet
        if (sealed(s, sig)) localStorage.setItem(BAK, JSON.stringify({ raw: core(s), sig }));
        else { let b = null; try { const B = JSON.parse(localStorage.getItem(BAK)); if (B && sealed(JSON.parse(B.raw), B.sig)) b = JSON.parse(B.raw); } catch (e) { }
          const keep = { settings: s.settings, aids: s.aids, ghosts: s.ghosts }; s = b ? { ...b, ...keep } : { ...f, name: s.name || f.name, pid: s.pid, ...keep };
          (s.notices ||= []).push(b ? 'Sparningen hade ändrats utanför spelet. Senaste giltiga sparning är återställd.' : 'Sparningen hade ändrats utanför spelet, så pengar och bilar har börjat om från början.'); } }
      s.sealed = 1;
      if (s.cars) {
        for (const k of Object.keys(s.cars)) {
          if (s.cars[k].build && s.cars[k].build.switch && !s.cars[k].build.net) s.cars[k].build.net = 1;
          if (!s.cars[k].bw) s.cars[k].bw = 'wb';
          if (!s.cars[k].katsastusNo) s.cars[k].katsastusNo = 100 + Math.floor(Math.random() * 800);
        }
      }
      // Ny ekonomi (startkassan och en originalbil): gamla sparningar börjar om ekonomiskt men behåller namn, inställningar, statistik och rekord
      if (!s.econ) return starters({ ...f, name: s.name || f.name, settings: { ...f.settings, ...s.settings }, aids: { ...f.aids, ...s.aids }, stats: s.stats, records: s.records || {}, pid: s.pid, econReset: 1 });
      return starters({ ...f, ...s, settings: { ...f.settings, ...s.settings }, aids: { ...f.aids, ...s.aids } });
    }
  } catch (e) { }
  return starters(fresh());
}
// Sparningar som laddas: engångsflyttar (Akaa och Karstula vända) och bilinställningar som saknas fylls i.
function starters(st) {
  // Akaa körs sedan 7.12.2026 åt rätt håll (motsatt mot förut): gamla varvrekord och spöken därifrån gäller inte längre
  if (!st.akaaRev) { if (st.records) delete st.records.akaa; for (const k of Object.keys(st.ghosts || {})) if (k.includes('akaa')) delete st.ghosts[k]; st.akaaRev = 1; }
  // Bilar som tagits bort ur spelet (Tatsuni 100A, Viesti X2i, Korilla RunX – 3D-modellernas licenser tillät inte försäljning):
  // bilen tas ur garaget och ägaren får listpriset tillbaka; annonser på Marketplace för dem stängs
  const rm = [];
  for (const [id, back, name] of [['datsun100a', 4500, 'Tatsuni 100A'], ['fiesta_xr2i', 3800, 'Voortti Viesti X2i'], ['corolla_runx', 1200, 'Tojo Korilla RunX'], ...REMOVED_21_12]) {
    if (st.cars?.[id]) { delete st.cars[id]; st.money = (st.money || 0) + back; rm.push([name, back]); }
    for (const [aid, a] of Object.entries(st.mk?.ads || {})) if (a.model === id) delete st.mk.ads[aid];
    if (st.active === id) st.active = Object.keys(st.cars || {}).find(k => !st.cars[k].mkAd) || null;
  }
  if (rm.length) (st.notices ||= []).push(rm.length === 1 ? `${rm[0][0]} har tagits bort ur spelet. Du har fått tillbaka ${rm[0][1].toLocaleString('sv-SE')} 𝗋.`
    : `${rm.map(r => r[0]).join(', ')} har tagits bort ur spelet. Du har fått tillbaka ${rm.reduce((a, r) => a + r[1], 0).toLocaleString('sv-SE')} 𝗋.`);
  // utan bil i garaget (alla ens bilar var borttagna): en ny startbil
  if (!st.active || !st.cars?.[st.active]) { if (!Object.keys(st.cars || {}).length) { const [id, car] = starterCar(); st.cars = { [id]: car }; } st.active = Object.keys(st.cars).find(k => !st.cars[k].mkAd) || Object.keys(st.cars)[0]; }
  // sponsornas namn hämtas alltid ur listan (en sponsor bytte namn 30.12.2026)
  for (const sp of [st.sponsor, ...(Array.isArray(st.spOffers?.list) ? st.spOffers.list : [])]) { const d = sp && SPONSORS.find(x => x.id === sp.id); if (d) sp.name = d.name; }
  // Karstula körs sedan 16.12.2026 åt motsatt håll (norrut från mål): gamla varvrekord och spöken därifrån gäller inte längre
  if (!st.karstulaRev) { if (st.records) delete st.records.karstula; for (const k of Object.keys(st.ghosts || {})) if (k.includes('karstula')) delete st.ghosts[k]; st.karstulaRev = 1; }
  // 28.12.2026: koderna för dubbelt och 10× grepp är borttagna – även från bilar som redan hade dem
  for (const c of Object.values(st.cars)) if (c.perks && (c.perks.grip2 || c.perks.grip10)) { delete c.perks.grip2; delete c.perks.grip10; if (!Object.keys(c.perks).length) delete c.perks; }
  for (const c of Object.values(st.cars)) { c.tune = { ...defaultTune(), ...(c.tune || {}) }; c.tyres = c.tyres || [c.tune.tyre || 'std']; if (!c.tyres.includes(c.tune.tyre || 'std')) c.tyres.push(c.tune.tyre || 'std'); }
  return st;
}
export const S = load(); S.sealed = 1;

// ---------- Rokkivakten: kassaboken. Pengar, XP, bilar och delar kan bara öka genom spelets egna händelser ----------
// Varje inkomst skrivs i en bok som bara går att läsa utifrån (S.bok). Saldot måste alltid vara start + inkomster − utgifter, priser kräver ett
// nytt lopp som anticheatkontrollen (js/anticheat.js) har godkänt, och engångsbelöningar betalas en gång per id även om listorna i S töms.
// Reglerna står i js/vakt.js. S.money och S.xp går att läsa och minska som vanligt, men att skriva ett högre värde räknas som fuskförsök.
const pnow = performance.now.bind(performance), dnow = Date.now, HEMMA = !globalThis.location || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const r2 = n => Math.round(n * 100) / 100, num = v => Number.isFinite(+v) ? +v : 0, dag = () => Math.floor(dnow() / 864e5);
const kassa = { money: num(S.money), xp: num(S.xp) }, taken = new Set(); let locked = false, spent = 0, bok = oppnaBok(S.bok);
function nyBok(st) { // en sparning från före kassaboken (30.12.2026): det som redan är hämtat antecknas, och ett saldo som inte kan förklaras rättas
  const ref = {}, n = Math.max(0, Math.floor(num(st.stats?.races))), G = Object.keys(st.career?.gift || {}), A = Object.keys(st.ach || {});
  for (const h of st.redeemed || []) ref['kod:' + h] = 1; for (const a of A) ref['prestation:' + a] = 1; for (const x of G) ref['karriärmål:' + x] = 1; if (st.seasonLast?.id) ref['säsong:' + st.seasonLast.id] = 1;
  const b = { v: 1, start: 0, in: {}, ut: 0, n, nx: n, sek: Math.round(num(st.stats?.sec)), ref, sist: {}, kost: {}, varn: [] };
  const mest = 10000 + (st.redeemed || []).reduce((q, h) => q + (KODER[h] || 0), 0) + n * 600 + A.length * 600 + G.length * 12000 + (st.trophies || []).reduce((q, t) => q + Math.min(10000, num(t?.prize)), 0) + (st.mk?.sold || []).reduce((q, x) => q + Math.min(1e6, num(x?.price)), 0);
  if (kassa.money > mest * 1.5 + 50000) { kassa.money = mest; varna(b, 'saldo'); } if (kassa.xp > n * 130 + 2000) { kassa.xp = n * 60; varna(b, 'saldo'); }
  b.start = kassa.money; return b; }
function varna(b, vad) { b.varn = [...(b.varn || []), { t: dnow(), vad }].slice(-20); }
function oppnaBok(b) {
  if (!b || b.v !== 1 || typeof b.in !== 'object' || typeof b.ref !== 'object') return nyBok(S);
  b = JSON.parse(JSON.stringify(b)); b.sist ||= {}; b.kost ||= {}; b.varn ||= []; const T = tak(b); let fel = 0, sum = num(b.start) - num(b.ut);
  for (const k of Object.keys(b.in)) { const v = num(b.in[k]), m = T[k] || 0; if (v > m + 1 || v < 0) { b.in[k] = Math.max(0, Math.min(v, m)); fel = 1; } sum += b.in[k]; }
  if (Math.abs(sum - kassa.money) > 1) { fel = 1; if (kassa.money > sum) kassa.money = r2(sum); else b.ut = r2(num(b.ut) + sum - kassa.money); }
  if (kassa.xp > num(b.nx) * 130 + 2000) { kassa.xp = num(b.nx) * 60; fel = 1; }
  if (fel) { varna(b, 'saldo'); (S.notices ||= []).push('Rokkivakten: saldot stämde inte med kassaboken och har rättats.'); }
  return b; }
delete S.bok; Object.defineProperty(S, 'bok', { enumerable: true, configurable: false, get: () => JSON.parse(JSON.stringify(bok)), set: () => { } });
let larmT = -1e9; function larm(vad) { const t = pnow(); if (t - larmT > 1500) { larmT = t; varna(bok, vad); try { save(); document.dispatchEvent(new CustomEvent('rk-vakt', { detail: vad })); } catch (e) { } } }
// tre stoppade försök inom ett dygn: online, topplistor och Marketplace är stängda på den här enheten tills dygnet har gått
export const sparrad = () => { const V = bok.varn.filter(x => dnow() - x.t < 864e5); return V.length >= 3 ? V[V.length - 3].t + 864e5 : 0; };
for (const k of ['money', 'xp']) { delete S[k]; Object.defineProperty(S, k, { enumerable: true, configurable: false, get: () => kassa[k], set: v => { v = +v; if (v > kassa[k] + 0.01) return larm(k); if (!(v <= kassa[k]) || v < -1e7) return;
  if (k === 'money') { const d = kassa.money - v; spent += d; bok.ut = r2(bok.ut + d); } kassa[k] = v; } }); }

// Loppen: race.js hämtar den här en gång och lämnar in varje lopp som anticheatkontrollen har godkänt. Loppet kan inte ha tagit längre tid än den tid som verkligen har gått.
let intygad = false, loppT = pnow();
export function intygare() { if (intygad || locked) return () => 0; intygad = true; return (sek, helt) => { const t = pnow(), gatt = (t - loppT) / 1000; if (!(sek > 0) || !intakt()) return 0; if (!HEMMA) { if (sek > gatt * 1.05 + 3) return 0; } loppT = t; if (sek < 5) return 0;
  bok.nx++; if (helt && sek >= 12) { bok.n++; bok.sek += Math.round(sek); } return 1; }; }

export function nyckel(name, max = Infinity, gap = 0, k = 'money') { const id = k + ':' + name, R = REGLER[id]; if (!R || locked || taken.has(id)) return () => 0; taken.add(id); let last = -1e9;
  return (n, ref, bil) => { n = name === 'kod' ? KODER[ref] || 0 : r2(+n); const now = pnow(), rk = name + ':' + ref; if (!(n > 0) || now - last < gap) return 0;
    if (!intakt()) { larm('funktion'); return 0; }
    const lopp = R.lopp === 2 ? bok.nx : bok.n; if (R.lopp && !(lopp > (bok.sist[id] || 0))) return 0; // inget nytt godkänt lopp
    if (R.en && (ref == null || bok.ref[rk] || (R.ok && !R.ok(String(ref))) || (R.antal && Object.keys(bok.ref).filter(x => x.startsWith(name + ':')).length >= R.antal) || (R.minst && bok.n < R.minst(String(ref))))) return 0;
    if (name === 'marknad') { const o = bilar.get(bil), D = bok.salt?.[0] === dag() ? bok.salt[1] : 0; if (!o || D >= R.perDag) return 0; n = Math.min(n, hogstaPris(bil)); bilar.delete(bil); delete bok.kost[bil]; bok.salt = [dag(), D + 1]; }
    n = Math.min(n, max, R.max); last = now; if (R.lopp) bok.sist[id] = lopp; if (R.en) bok.ref[rk] = 1; if (k === 'money') bok.in[name] = r2((bok.in[name] || 0) + n); kassa[k] = r2(kassa[k] + n); return n; }; }
export const lockKeys = () => { locked = true; };

// bilarna: godkända delar per bil. En ny bil eller en del som inte köpts (pengarna har inte minskat med priset) tas bort när spelet sparar
const OWN = [['ownedEngs', pris.eng], ['ownedBoxes', pris.box], ['tyres', pris.dack]], bilar = new Map();
const snap = c => ({ upg: { ...(c.upg || {}) }, build: { ...(c.build || {}) }, perks: JSON.stringify(c.perks || {}), awd: !!(c.upg?.awd || c.awdKit), eng: c.eng, box: c.box, own: OWN.map(([k]) => new Set(c[k] || [])) });
const regCar = id => { if (S.cars[id]) bilar.set(id, snap(S.cars[id])); };
for (const id of Object.keys(S.cars)) regCar(id);
// En bil säljs för högst sitt nypris med alla delar – och en bil som köpts mycket billigare än så för högst tre gånger det man har lagt på den
export const hogstaPris = id => { const v = bilvarde(id, S.cars[id]), k = bok.kost[id]; return k == null ? v : Math.min(v, Math.round(k * 3 + 1000)); };
export function bilnyckel(name) { const id = 'bil:' + name; if (locked || !['bil:marknad', 'bil:karriärmål', 'bil:garage'].includes(id) || taken.has(id)) return () => { }; taken.add(id);
  return (car, kod) => { const ny = !bilar.has(car); if (kod != null) { if (!intakt() || bok.ref['kod:' + kod]) return 0; bok.ref['kod:' + kod] = 1; } else if (ny && name === 'garage' && spent < bilvarde(car, S.cars[car]) * 0.4 - 1) return 0;
    if (ny) bok.kost[car] = r2(spent); regCar(car); return 1; }; }
function checkCars() {
  let left = spent + 0.5; const lagt = spent; spent = 0;
  for (const [id, c] of Object.entries(S.cars || {})) { const o = bilar.get(id); if (!o) { delete S.cars[id]; if (S.active === id) S.active = Object.keys(S.cars)[0] || null; continue; }
    for (const u of UPG) { if (u.id === 'awd') continue; const a = o.upg[u.id] || 0, b = c.upg?.[u.id] || 0; if (b <= a) continue; let cost = 0; for (let l = a; l < b; l++) cost += u.levels[l]?.price ?? 1e12; if (cost <= left) left -= cost; else if (a) c.upg[u.id] = a; else delete c.upg[u.id]; }
    for (const b of BUILD) if (c.build?.[b.id] && !o.build[b.id]) { if ((b.price || 0) <= left) left -= b.price || 0; else delete c.build[b.id]; }
    OWN.forEach(([k, p], i) => { if (!Array.isArray(c[k])) return; c[k] = c[k].filter(x => { if (o.own[i].has(x)) return true; const cost = k === 'ownedEngs' && x === CARS.find(m => m.id === id)?.defaultEng ? 0 : p(x); if (cost <= left) { left -= cost; return true; } return false; }); });
    if (c.tune && Array.isArray(c.tyres) && !c.tyres.includes(c.tune.tyre || 'std')) c.tune.tyre = c.tyres[0] || 'std';
    if (c.eng && c.eng !== o.eng && pris.eng(c.eng) > 0 && c.eng !== CARS.find(m => m.id === id)?.defaultEng && !c.ownedEngs?.includes(c.eng)) { if (o.eng) c.eng = o.eng; else delete c.eng; }
    if (c.box && c.box !== o.box && pris.box(c.box) > 0 && !c.ownedBoxes?.includes(c.box)) c.box = o.box || '';
    if ((c.upg?.awd || c.awdKit) && !o.awd) { const cost = UPG.find(u => u.id === 'awd')?.levels[0]?.price || 0; if (cost <= left) left -= cost; else { delete c.upg.awd; delete c.awdKit; } }
    if (JSON.stringify(c.perks || {}) !== o.perks) { const p = JSON.parse(o.perks); if (Object.keys(p).length) c.perks = p; else delete c.perks; }
    if (id === S.active && lagt > 0 && bok.kost[id] != null && lagt !== bok.kost[id]) bok.kost[id] = r2(bok.kost[id] + lagt);
    bilar.set(id, snap(c)); }
  for (const id of bilar.keys()) if (!S.cars[id]) { bilar.delete(id); delete bok.kost[id]; }
}
// saldot i minnet jämförs med boken varje gång spelet sparar (program som ändrar i webbläsarens minne)
function checkKassa() { const sum = r2(Object.values(bok.in).reduce((a, b) => a + b, bok.start) - bok.ut); if (Math.abs(sum - kassa.money) > 1) { kassa.money = sum; varna(bok, 'minne'); } }
export function save() { if (window.__rkImported) return; try { checkCars(); checkKassa(); localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(SIG, seal(core(S))); } catch (e) { } }
export function reset() { const f = fresh(), V = bok.varn; for (const k of Object.keys(S)) if (k !== 'money' && k !== 'xp' && k !== 'bok') delete S[k]; const { money, ...r } = f; Object.assign(S, r, { sealed: 1 }); kassa.money = money; kassa.xp = 0; spent = 0; bok = nyBok(S); bok.varn = V; bilar.clear(); for (const id of Object.keys(S.cars)) regCar(id); save(); }
export const activeCar = () => S.cars[S.active];
// Karosskador (skada % + bucklor) som följer bilen mellan loppen och syns i garaget och på huvudmenyn
// tills spelaren riktar plåtarna i garaget (eller lagar bilen i depån under en tävlingsdag).
export const bodyOf = cs => (cs?.body && (cs.body.dmg > 0.5 || cs.body.dents?.length) ? cs.body : null);
export function setBody(cs, dmg, dents) {
  if (!cs) return; dmg = Math.max(0, Math.min(100, +dmg || 0)); const D = (dents || []).filter(d => d && d.m > 0.004).slice(-10);
  if (dmg <= 0.5 && !D.length) { delete cs.body; return; }
  cs.body = { dmg: Math.round(dmg * 10) / 10, dents: D.map(d => ({ ux: Math.round(d.ux * 1000) / 1000, uz: Math.round(d.uz * 1000) / 1000, m: Math.round(d.m * 1000) / 1000 })) };
}
// delvis riktning: bucklorna blir grundare i samma proportion som skadan minskar
export function scaleBody(cs, dmg) { const b = cs?.body; if (!b) return; const k = b.dmg > 0 ? Math.max(0, Math.min(1, dmg / b.dmg)) : 0; setBody(cs, dmg, k > 0 ? b.dents.map(d => ({ ...d, m: d.m * k })) : []); }
