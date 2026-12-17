// Sparning i webbläsaren (localStorage). Allt är inkapslat i try/catch så spelet fungerar även utan lagring.
import { defaultTune } from './engine.js';
import { CARS, PAINTS } from './data.js';
const KEY = 'rokkikraft-v2';
// Startbilen: en slumpad vanlig bil ur 850 €-klassen (myyntiluokka), i gatskick – inte rensad, ingen bur, inget besiktningskort, inga trimdelar
export const STARTERS = CARS.filter(c => c.price === 850 && c.cls !== 'super').map(c => c.id);
function starterCar() {
  const id = STARTERS[Math.floor(Math.random() * STARTERS.length)] || 'mazda626', P = PAINTS.filter(p => !p.lvl);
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
  for (const [id, back, name] of [['datsun100a', 4500, 'Datsun 100A'], ['fiesta_xr2i', 3800, 'Ford Fiesta XR2i'], ['corolla_runx', 1200, 'Toyota Corolla RunX']]) {
    if (st.cars?.[id]) { delete st.cars[id]; st.money = (st.money || 0) + back; (st.notices ||= []).push(`${name} har tagits bort ur spelet. Du har fått tillbaka ${back.toLocaleString('sv-SE')} €.`); }
    for (const [aid, a] of Object.entries(st.mk?.ads || {})) if (a.model === id) delete st.mk.ads[aid];
    if (st.active === id) st.active = Object.keys(st.cars || {}).find(k => !st.cars[k].mkAd) || null;
  }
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
