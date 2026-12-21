// Stadskörning: menyvyn och start/slut av själva körningen (js/city.js).
import { S, save, activeCar } from '../state.js';
import { carById } from '../engine.js';
import { manifest } from '../../graphics/assets/ModelLoader.js';
import { liveryOf } from './garage.js';
import { U, app, currentInsp, esc, eur, paintOf, tabBar, toast } from './core.js';
import { render } from '../ui.js';
import { achieve } from './prestationer.js';
import { City, TILES } from '../city.js';
import { formatCarNum } from '../engine.js';

export function stadView() {
  const st = S.city || {}, car = carById(S.active), insp = currentInsp();
  return tabBar('play', 'stad') + `<section class="panel stad"><span class="kick">FRI KÖRNING</span><h1>Stadskörning</h1>
    <p>Kör fritt runt i stan med <b>${esc(car.name)}</b>. Kör in i de färgade pelarna för att starta utmaningar som ger pengar:</p>
    <div class="achs">
      ${[['🏁', 'Stadsrace', '5–7 kontrollpunkter mot klockan – följ pilen'], ['📸', 'Fartkamera', 'Passera kameran i minst den angivna farten'],
        ['🌀', 'Driftzon', 'Sladda så mycket du kan inom ringen i 30 s'], ['📦', 'Leverans', 'Kör paketet till porten i tid – skador drar av på lönen'],
        ['🧭', 'Diagonalen', 'Snett genom 2–4 stadsdelar på tid – du väljer själv vägen'], ['👑', 'Stora diagonalen', 'Från ett hörn av stan till det motsatta (över 6 km) – pelarna står i stadens fyra hörn'],
        ['💎', 'Samlarjakt', 'Samla 8 ädelstenar i valfri ordning på 75 s'], ['🅿️', 'Parkering', 'Kör till rutan och stanna rakt i den – hela bilen ska vara i rutan'],
        ['⏱️', 'Medelfart', 'Håll minst den angivna snittfarten 300–800 m längs en genomfartsväg'], ['🚕', 'Taxi', 'Tre passagerare i rad – varje körning på tid']]
        .map(([i, n, d]) => `<div class="ach on"><span class="ai">${i}</span><div><b>${n}</b><small>${d}</small></div></div>`).join('')}</div>
    <p>Staden är <b>${TILES} × ${TILES} stadsdelar</b> (ca ${((TILES * 234) / 1000).toFixed(1).replace('.', ',')} × ${((TILES * 234) / 1000).toFixed(1).replace('.', ',')} km). Genomfartsvägarna går rakt igenom hela stan.</p>
    <p class="dim">Det finns trafik i stan – krockar ger skador men inga reparationskostnader. R ställer bilen på vägen, C byter kamera, P pausar.</p>
    <div class="pills"><div><span>Tjänat i stan totalt</span><b>${eur(st.earned || 0)}</b></div><div><span>Klarade utmaningar</span><b>${st.done || 0}</b></div><div><span>Körtid i stan</span><b>${Math.round((st.sec || 0) / 60)} min</b></div><div><span>Rekord Stora diagonalen</span><b>${st.bestDiag ? `${Math.floor(st.bestDiag / 60)}:${String(Math.floor(st.bestDiag % 60)).padStart(2, '0')}` : '–'}</b></div></div>
    <div class="row"><button class="btn" data-act="city-go">🚗 Kör ut i stan</button><button class="btn ghost" data-act="go" data-arg="garage">Byt bil i garaget</button></div></section>`;
}

export async function startCity() {
  const cs = activeCar(), insp = currentInsp(), ids = Object.keys((await manifest()).cars || {});
  // trafiken använder de lättaste modellerna (små filer laddar snabbt även på mobilen)
  const LIGHT = ['kadett', 'golf_243', 'ka_kaj', 'mazda626_gd', 'v940', 'primera_p11', 'passat_manda', 'sierra_215', 'bmw116', 'starlet_super', 'omega_163', 'mazda3_v365'];
  const traffic = LIGHT.filter(i => ids.includes(i)).sort(() => Math.random() - 0.5);
  U.view = 'race'; document.body.classList.add('racing'); window.scrollTo(0, 0); render();
  const st = (S.city ||= { earned: 0, done: 0, sec: 0 });
  U.city = new City(app(), {
    spec: insp.spec, name: S.name || 'Du', paint: paintOf(cs.paint).rgb, bw: cs.bw || 'wb', num: formatCarNum(cs.num, insp.cls), model: S.active, body: insp.spec.body, liv: liveryOf(cs),
    aids: { ...S.aids }, settings: S.settings, traffic,
    onEarn: (eur_) => { S.money += eur_; st.earned += eur_; st.done++; save(); if (st.done >= 10) achieve('city10'); },
    onEvent: (k, t) => { achieve('city1'); if (k === 'speed120') achieve('cityspeed'); if (k === 'grand') { achieve('citydiag'); if (t?.took > 0 && (!st.bestDiag || t.took < st.bestDiag)) { st.bestDiag = t.took; save(); } } },
    onExit: sum => { st.sec += sum.sec; save(); U.city = null; document.body.classList.remove('racing'); U.view = 'stad'; toast(sum.earned ? `Du tjänade ${eur(sum.earned)} i stan!` : 'Välkommen tillbaka från stan.'); render(); },
  });
}
export const ACT_STAD = { 'city-go'() { startCity(); return false; } };
