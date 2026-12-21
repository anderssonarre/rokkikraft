// Sparning i webbläsaren (localStorage). Allt är inkapslat i try/catch så spelet fungerar även utan lagring.
import { defaultTune } from './engine.js';
import { CARS, PAINTS } from './data.js';
const KEY = 'rokkikraft-v2';
// 21.12.2026: alla bilar med 3D-modeller från Sketchfab togs bort; kvar finns bara Arvids egna (Tripo). Ägare får listpriset tillbaka.
const REMOVED_21_12 = [
  ['mazda626', 850, 'Mazda 626 1989'],
  ['passat_rx', 1900, 'Volkswagen Passat 3.0 V6'],
  ['mondeo_st', 2400, 'Ford Mondeo ST220'],
  ['sunny', 850, 'Volvo S40 / V40 1.8–2.0'],
  ['mazda3', 1500, 'Mazda 3 / Mazda 6 2.0–2.3'],
  ['passat_vetari', 850, 'VW Passat B5 1.8 20V / 2.8 V6'],
  ['civic', 850, 'Volvo 850 / S70 / V70 2.4–2.5 5-cyl'],
  ['mondeo', 850, 'Ford Mondeo 2.0 / 2.5 V6 / ST220 3.0 V6'],
  ['ka', 850, 'Ford Ka 1.3 Rocam 2006'],
  ['corsa_b', 850, 'Opel Corsa B 1.4 16V 1998'],
  ['racing_puma', 12000, 'Ford Racing Puma 1999'],
  ['xsara_picasso', 850, 'Citroën Xsara Picasso 1.8 16V 2000'],
  ['passat_variant', 850, 'Volkswagen Passat Variant B5.5 2.0 2001'],
  ['mazda121', 300, 'Mazda 121 1.8 16V 1993'],
  ['mini_cooper', 35000, 'Mini Cooper S 1275 1965'],
  ['lancia_fulvia', 45000, 'Lancia Fulvia Coupé HF 1.6 1969'],
  ['v343', 2500, 'Opel Kadett C / Ascona B (Kardaani)'],
  ['sierra', 850, 'Ford Sierra 2.0 OHC Pinto / DOHC'],
  ['passat_kardaani', 850, 'VW Passat B5 / Audi A4 2.8 V6 (RWD-ombyggd)'],
  ['bmw325', 1600, 'BMW 3-serie E36 / E46 (M50 / M52 / M54)'],
  ['lada2107', 850, 'Lada 2107 1.6 1995'],
  ['corolla_dx', 3500, 'Toyota Corolla DX KE70 1981'],
  ['bmw_e30', 12000, 'BMW 325i E30 1985'],
  ['bmw_e90', 4500, 'BMW 320i E90 2006'],
  ['bmw_m3_e30', 180000, 'BMW M3 E30 Gr. A 1988'],
  ['fiat_131', 160000, 'Fiat 131 Abarth Rally 1978'],
  ['escort_rs1800', 120000, 'Ford Escort RS1800 Mk2 1979'],
  ['porsche_911', 300000, 'Porsche 911 SC RS 1984'],
  ['alpine_a110', 120000, 'Alpine-Renault A110 1800 1973'],
  ['lancia_stratos', 450000, 'Lancia Stratos HF 1975'],
  ['saab9000', 7800, 'Ford Escort Mk2 Super (Motorbyte)'],
  ['sierra_super', 12500, 'BMW E36 / Sierra Super Turbo'],
  ['renault5_turbo', 350000, 'Renault 5 Maxi Turbo 1985'],
  ['audi_quattro', 600000, 'Audi Sport quattro S1 E2 1985'],
  ['lancia_s4', 600000, 'Lancia Delta S4 1986'],
  ['ford_rs200', 450000, 'Ford RS200 Evolution 1986'],
  ['lancia_delta', 80000, 'Lancia Delta HF Integrale 1992'],
  ['toyota_celica', 35000, 'Toyota Celica GT-Four ST185 1993']];
// Startbilen: en slumpad vanlig bil ur 850 €-klassen (myyntiluokka), i gatskick – inte rensad, ingen bur, inget besiktningskort, inga trimdelar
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
      const s = JSON.parse(raw), f = fresh();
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
  // Bilar som tagits bort ur spelet (Datsun 100A, Fiesta XR2i, Corolla RunX – 3D-modellernas licenser tillät inte försäljning):
  // bilen tas ur garaget och ägaren får listpriset tillbaka; annonser på Marketplace för dem stängs
  const rm = [];
  for (const [id, back, name] of [['datsun100a', 4500, 'Datsun 100A'], ['fiesta_xr2i', 3800, 'Ford Fiesta XR2i'], ['corolla_runx', 1200, 'Toyota Corolla RunX'], ...REMOVED_21_12]) {
    if (st.cars?.[id]) { delete st.cars[id]; st.money = (st.money || 0) + back; rm.push([name, back]); }
    for (const [aid, a] of Object.entries(st.mk?.ads || {})) if (a.model === id) delete st.mk.ads[aid];
    if (st.active === id) st.active = Object.keys(st.cars || {}).find(k => !st.cars[k].mkAd) || null;
  }
  if (rm.length) (st.notices ||= []).push(rm.length === 1 ? `${rm[0][0]} har tagits bort ur spelet. Du har fått tillbaka ${rm[0][1].toLocaleString('sv-SE')} €.`
    : `${rm.map(r => r[0]).join(', ')} har tagits bort ur spelet. Du har fått tillbaka ${rm.reduce((a, r) => a + r[1], 0).toLocaleString('sv-SE')} €.`);
  // utan bil i garaget (alla ens bilar var borttagna): en ny startbil
  if (!st.active || !st.cars?.[st.active]) { if (!Object.keys(st.cars || {}).length) { const [id, car] = starterCar(); st.cars = { [id]: car }; } st.active = Object.keys(st.cars).find(k => !st.cars[k].mkAd) || Object.keys(st.cars)[0]; }
  // Karstula körs sedan 16.12.2026 åt motsatt håll (norrut från mål): gamla varvrekord och spöken därifrån gäller inte längre
  if (!st.karstulaRev) { if (st.records) delete st.records.karstula; for (const k of Object.keys(st.ghosts || {})) if (k.includes('karstula')) delete st.ghosts[k]; st.karstulaRev = 1; }
  for (const c of Object.values(st.cars)) { c.tune = { ...defaultTune(), ...(c.tune || {}) }; c.tyres = c.tyres || [c.tune.tyre || 'std']; }
  return st;
}
export const S = load();
export function save() { if (window.__rkImported) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
export function reset() { const f = fresh(); for (const k of Object.keys(S)) delete S[k]; Object.assign(S, f); save(); }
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
