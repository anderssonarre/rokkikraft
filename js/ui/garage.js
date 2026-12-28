// Garage, begagnatmarknad, sponsorer, trimning och bilinställningar.
// (Del av menysystemet – se js/ui.js för render() och åtgärderna.)
import { byEv } from '../events.js';
import { TYRES, CARS, ENGINES, CLASSES, CLASS_RULES, BUILD, UPG, FUELS, PAINTS, DRIVERS, FAULTS, USED_ADS, USED_ADS_BUILT, USED_ADS_TRIM, USED_SELLERS, SPONSORS, GEARBOXES, COMBOS, BUILDS } from '../data.js';
import { buildSpec, engineAt, curve, carById, fuelById, defaultTune, fmt, formatCarNum, SETUP_DEF, DRV_CONV, checkInspection } from '../engine.js';
import { doneList } from '../market.js';
import { S, save, activeCar, bodyOf, setBody, nyckel, bilnyckel } from '../state.js';
import { parseGlb, saveCustomModel, deleteCustomModel, customModelInfo, customModel, materialStats, manifest } from '../../graphics/assets/ModelLoader.js';
import { hash, mulberry } from '../gl.js';
import { U, acc, currentInsp, clsChips, drvNote, carNick, dd, ddPanel, esc, eur, hex, paintOf, pick, spec, spinTo, stats, stockSpec, tabBar, toast } from './core.js';
import { xpLevel } from './tavling.js';
import { pid } from './top.js';
import { render } from '../ui.js';
// Bilar med egen dekor (egna Tripo-modeller): dekoren kan läggas på vilken annan bil som helst, som en lackfärg
let LIVS = null, LIVIDS = new Set();
manifest().then(m => { const seen = new Set(); LIVS = [];
  for (const [id, d] of Object.entries(m?.cars || {})) { if (!d?.livery || !carById(id)) continue; LIVIDS.add(id); if (!seen.has(d.file)) { seen.add(d.file); LIVS.push({ id, name: carById(id).name }); } }
  LIVS.sort((a, b) => a.name.localeCompare(b.name, 'sv')); }).catch(() => { LIVS = []; });
export const liveryOf = cs => typeof cs?.liv === 'string' && /^[a-z0-9_]{1,40}$/.test(cs.liv) ? cs.liv : null;
function liveryRow(cs) {
  const own = LIVIDS.has(S.active), cur = liveryOf(cs) || '', o = (v, t) => `<option value="${v}"${cur === v ? ' selected' : ''}>${esc(t)}</option>`;
  return `<div class="row wrap"><span class="lbl">Dekor</span><select class="txt" data-in="liv">${o('', own ? 'Bilens egen dekor' : 'Lackfärgen ovan')}${own ? o('paint', 'Bara lack (färgen ovan)') : ''}
    ${LIVS?.length ? `<optgroup label="Dekor från en annan bil">${LIVS.filter(l => l.id !== S.active).map(l => o(l.id, l.name)).join('')}</optgroup>` : ''}</select></div>`;
}
import { marketplace } from './marketplace.js';
const PAY = nyckel('sponsor', 20000), PAY_KOD = nyckel('kod', 300000), BIL = bilnyckel('garage');

// ---------- garage ----------
// Hur drivlinan känns och var den är snabbast (samma effekt och vikt) – se DRV i race.js
const DRV_TXT = {
  fwd: 'Lite snabbare i kurvorna: framhjulen drar bilen genom kurvan när du gasar (för mycket gas = framhjulen spinner och bilen plogar utåt). Lite långsammare på raka.',
  rwd: 'Snabbast på raka: vikten flyttas bak när du gasar och bakhjulen trycks ner. Bakvagnen kan släppa på gas i kurvorna.',
  awd: 'Mitt emellan: snabbare än framhjulsdrift på raka och snabbare än bakhjulsdrift i kurvorna – sammanlagt lika bra som båda.',
};
export function statRows(s, k, k0) {
  const d = (a, b, dec = 0, inv) => { const x = a - b; return Math.abs(x) < 0.05 ? '' : `<em class="${(x > 0) !== !!inv ? 'up' : 'dn'}">${x > 0 ? '+' : '−'}${fmt(Math.abs(x), dec)}</em>`; };
  const e = engineAt(s, k.peakP.rpm);
  return `<table class="stats"><tr><td>Motor & Teknik</td><td><b>${s.engName}</b> (${fmt(s.Vd, 1)} L · ${s.cyl}-cyl)</td></tr>
    <tr><td>Toppeffekt</td><td>${fmt(k.hp)} hk · ${fmt(k.peakP.P, 1)} kW @ ${fmt(k.peakP.rpm)} ${k0 ? d(k.hp, k0.hp) : ''}</td></tr>
    <tr><td>Toppmoment</td><td>${fmt(k.peakT.T)} Nm @ ${fmt(k.peakT.rpm)} ${k0 ? d(k.peakT.T, k0.peakT.T) : ''}</td></tr>
    <tr><td>Vikt med förare (Reg. tjänstevikt)</td><td>${fmt(s.mass)} kg (regbevis ${fmt(s.regMass)} kg, max 1 800 kg)</td></tr>
    <tr><td>Vikt/effekt</td><td class="${k.kgHp < 5 ? 'good' : k.kgHp > 7 ? 'bad' : ''}">${fmt(k.kgHp, 1)} kg/hk ${k0 ? d(k.kgHp, k0.kgHp, 1, true) : ''}</td></tr>
    <tr><td>Ljudnivå @ 4 500 rpm (gräns 110 dB)</td><td class="${k.db4500 > 110 ? 'bad' : 'good'}">${k.db4500} dB (50 cm / 45°)</td></tr>
    <tr><td>BMEP / FMEP / PMEP</td><td>${fmt(e.bmep, 1)} / ${fmt(e.fmep, 1)} / ${fmt(e.pmep, 2)} bar</td></tr>
    <tr><td>ηV · laddtryck · Ti</td><td>${fmt(e.etaV * 100)} % · ${e.boost > 0.01 ? fmt(e.boost, 2) + ' bar (Super)' : 'Sugmotor'} · ${fmt(e.Ti)} °C</td></tr>
    <tr><td>Kylbehov / kylare</td><td class="${k.maxCool > s.cool * 1.25 ? 'bad' : ''}">${fmt(k.maxCool)} / ${fmt(s.cool)} kW</td></tr>
    <tr><td>Knackmarginal (lägsta)</td><td class="${k.minMargin < 0 ? 'bad' : ''}">${fmt(k.minMargin, 2)}${s.knockCtl ? ' · regleras' : ''}</td></tr>
    <tr><td>Drivning · diff · grepp</td><td>${s.drv === 'fwd' ? 'Fram (Etuveto)' : s.drv === 'awd' ? 'Fyrhjul (Neliveto)' : 'Bak (Takaveto)'}${s.trac ? ' · Lukkoperä' : ' · Öppen diff'} · ×${fmt(s.mu, 2)}</td></tr>
    <tr><td>Drivlinans karaktär</td><td>${DRV_TXT[s.drv] || DRV_TXT.rwd}</td></tr></table>`;
}
// Bilhandeln: alla bilmodeller med köp/välj (används i garaget och när man saknar bil)
// ---- begagnatmarknaden (Nettiauto): bilar i originalskick, färdigbyggda rokkiautos och trimmade bilar – alla med dolda fel (My Summer Car-stil) ----
// Priset: bilens pris med ett avdrag för ålder och skick, plus en del av vad bygget och trimdelarna har kostat, ± slump.
// Billiga bruksbilar dyker upp oftast; dyra samlarbilar är ovanliga (vikt ~ 1/√pris). Trimdelarna väljs så att bilen går igenom
// besiktningen i sin klass (ingen turbo i en Vetari osv.).
const USED_V = 3, USED_KIND = { orig: 'ORIGINAL', byggd: 'BYGGD', trim: 'TRIMMAD' };
const UPG_PRICE = (u, l) => u.levels.slice(0, l).reduce((a, x) => a + x.price, 0), BUILD_PRICE = () => BUILD.reduce((a, b) => a + b.price, 0);
const yearOf = c => +(c.name.match(/\b(19[5-9]\d|20[0-2]\d)\b/) || [])[1] || 0;
function usedCar(c, kind, r) {
  const P = PAINTS.filter(p => !p.lvl), cs = { build: {}, upg: {}, tyres: ['std'], paint: P[Math.floor(r() * P.length)].id, num: 1 + Math.floor(r() * 99), bw: 'wb', katsastusNo: 100 + Math.floor(r() * 890), tune: defaultTune() };
  let val = 0;
  if (kind !== 'orig') { cs.build = { strip: 1, cage: 1, seat: 1, net: 1, switch: 1 }; val += BUILD_PRICE(); if (c.cls === 'super') { cs.upg.superkit = 1; val += UPG_PRICE(UPG.find(u => u.id === 'superkit'), 1); } }
  if (kind === 'trim') {
    const drv = buildSpec(c.id, cs, cs.tune).drv, sup = c.cls === 'super'; // bara delar som passar bilen: ingen fyrlänk på framhjulsdrift, ingen turbo utanför Super …
    const cand = UPG.filter(u => u.id !== 'superkit' && u.id !== 'awd' && (!u.onlySuper || sup) && !u.needsTurbo && (u.needsDriven !== 'rear' || drv === 'rwd') && (!u.rwdOrSuper || drv === 'rwd' || sup)), n = 1 + Math.floor(r() * 4);
    for (let k = 0; k < n && cand.length; k++) {
      const u = cand.splice(Math.floor(r() * cand.length), 1)[0], l = 1 + Math.floor(r() * u.levels.length), was = checkInspection(c.id, cs).issues.length;
      cs.upg[u.id] = l; if (checkInspection(c.id, cs).issues.length > was) { delete cs.upg[u.id]; continue; } // delen är inte tillåten i bilens klass
      val += UPG_PRICE(u, l);
    }
    if (r() < 0.5) { const t = cs.tune; t.spring = 4 + Math.floor(r() * 5); t.damper = 4 + Math.floor(r() * 5); t.camber = -Math.round((1 + r() * 1.8) * 10) / 10; t.rideF = t.rideR = 10 + Math.floor(r() * 5); }
    if (r() < 0.45) { const ty = ['westlake', 'cc', 'ccplus'][Math.floor(r() * 3)]; cs.tune.tyre = ty; cs.tyres = ['std', ty]; val += TYRES[ty]?.price || 0; }
  }
  return { cs, val };
}
export function usedOffers() {
  const st = stats(), key = Math.floor((st.races || 0) / 3); // nya annonser var 3:e lopp
  if (S.used?.key === key && S.used.v === USED_V && S.used.offers) return S.used.offers;
  const pool = CARS.filter(c => !S.cars[c.id] && c.price > 0), r = mulberry(hash('nettiauto' + key + pid())), offers = [];
  for (let i = 0; i < 4 && pool.length; i++) {
    const W = pool.map(c => 1 / Math.sqrt(c.price)); let x = r() * W.reduce((a, b) => a + b, 0), j = 0; while (j < pool.length - 1 && (x -= W[j]) > 0) j++;
    const c = pool.splice(j, 1)[0], q = r(), kind = q < 0.4 ? 'orig' : q < 0.65 ? 'byggd' : 'trim', { cs, val } = usedCar(c, kind, r);
    const fk = Object.keys(FAULTS).filter(() => r() < 0.4); if (!fk.length) fk.push(Object.keys(FAULTS)[Math.floor(r() * 5)]);
    const y0 = yearOf(c), year = y0 ? y0 + Math.floor(r() * 3) : 1988 + Math.floor(r() * 20);
    const price = Math.max(100, Math.round((c.price * (0.45 + r() * 0.25) + val * (0.5 + r() * 0.2)) / 10) * 10);
    const ads = kind === 'trim' ? USED_ADS_TRIM : kind === 'byggd' ? USED_ADS_BUILT : USED_ADS;
    offers.push({ id: 'u' + key + i, car: c.id, kind, cs, price, km: Math.round(120 + r() * 300) * 1000, year, ad: ads[Math.floor(r() * ads.length)], seller: USED_SELLERS[Math.floor(r() * USED_SELLERS.length)], faults: fk, sold: false });
  }
  S.used = { key, v: USED_V, offers }; save(); return offers;
}
// innehållet i rubriken Begagnade bilar (Marknad och bilhandeln)
function usedInner() {
  const O = usedOffers();
  return `<p class="dim">Billigare än nya – i originalskick, färdigbyggda för rokkiralli eller trimmade. Men du vet inte vad som är fel förrän du kört bilen eller låtit undersöka den. Nya annonser var 3:e lopp.</p>
    <div class="cards">${O.map(o => { const c = carById(o.car), own = !!S.cars[o.car], done = [...doneList(o.car, o.cs).filter(x => !x.startsWith('Gatskick') && !/trimdel/.test(x)), ...UPG.filter(u => o.cs.upg?.[u.id] && u.id !== 'superkit').map(u => u.levels[o.cs.upg[u.id] - 1].name)];
      return `<div class="card car"><div class="c-top"><span>${o.year} · ${fmt(o.km)} km</span><b>${o.sold ? 'SÅLD' : eur(o.price)}</b></div><strong>${c.name}</strong>
        <p class="used-kind k-${o.kind}"><b>${USED_KIND[o.kind]}</b> ${o.kind === 'orig' ? 'Gatskick – måste byggas och besiktas' : o.kind === 'byggd' ? 'Bur, stol och katsastuskortti – inget trimmat' : 'Byggd och trimmad'}</p>
        ${o.kind === 'orig' ? '' : `<div class="mk-done">${done.map(x => `<span>${esc(x)}</span>`).join('')}</div>`}
        <em>”${esc(o.ad)}” – ${esc(o.seller)}</em>
        <p class="dim">Nypris ${eur(c.price)}. Okänt skick.</p>${o.sold ? '' : own ? '<p class="dim">Du äger redan en sådan.</p>' : `<button class="btn small" data-act="used-buy" data-arg="${o.id}" ${S.money >= o.price ? '' : 'disabled'}>Köp begagnad (${eur(o.price)})</button>`}</div>`; }).join('')}</div>`;
}
const usedPanel = (open = true) => { const n = usedOffers().filter(o => !o.sold).length; return ddPanel('mk-used', 'Begagnade bilar', usedInner, { open, ico: '🚗', sub: `Nettiauto · ${n} ${n === 1 ? 'annons' : 'annonser'} till salu` }); };
// Fel på bilen (begagnade bilars dolda fel, trött motor, sliten koppling …): laga på verkstad eller själv
export function conditionPanel() {
  const cs = activeCar(), F = cs?.faults || {};
  const known = Object.entries(F).filter(([k, f]) => f.found && FAULTS[k]), open = known.filter(([, f]) => !f.fixed), hidden = Object.values(F).some(f => !f.found);
  return `<section class="panel" id="fel"><h2>Fel och reparationer</h2>${!known.length && !hidden ? '<p class="okbox">Inga kända fel – motor, låda, kylare och hjulupphängning är hela.</p>' : ''}
    ${known.length ? `<table class="stats">${known.map(([k, f]) => `<tr><td><b>${f.fixed ? '✓' : '⚠'} ${FAULTS[k].name}</b><br><small class="dim">${f.fixed ? 'Lagad' : FAULTS[k].desc}</small></td><td>${f.fixed ? '' : `<button class="btn small" data-act="fault-fix" data-arg="${k}" ${S.money >= FAULTS[k].fix ? '' : 'disabled'}>Verkstad ${eur(FAULTS[k].fix)}</button> <button class="btn small ghost" data-act="fault-diy" data-arg="${k}" ${S.money >= FAULTS[k].diy ? '' : 'disabled'}>Själv ${eur(FAULTS[k].diy)}</button>`}</td></tr>`).join('')}</table>
      <p class="dim">Verkstaden lagar alltid. Laga själv är billigare (bara delar) men lyckas inte alltid – då är delarna slut och du får försöka igen.</p>` : ''}
    ${hidden ? `<p>Bilen har inte undersökts ordentligt. Fel visar sig efter första loppet – eller låt en mekaniker kolla.</p><div class="row"><button class="btn small" data-act="fault-inspect" ${S.money >= 40 ? '' : 'disabled'}>🔍 Undersök bilen (40 €)</button></div>` : !open.length && known.length ? '<p class="okbox">Alla kända fel är lagade – bilen är i fint skick.</p>' : ''}</section>`;
}
// ---- Bilens skick (egen flik i Garage): allt som är trasigt på bilen samlat – kaross, kända fel och tävlingsdagens skador ----
function skickState() {
  const cs = activeCar(), b = bodyOf(cs), F = cs?.faults || {}, ev = U.ev;
  const body = Math.round(Math.max(b?.dmg || 0, ev && !ev.cm ? ev.dmg || 0 : 0)), dents = b?.dents?.length || 0;
  const open = Object.entries(F).filter(([k, f]) => f.found && !f.fixed && FAULTS[k]).map(([k]) => k), hidden = Object.values(F).some(f => !f.found);
  const P = ev?.parts || {}, evJobs = ev ? [ev.dmg > 1 && ev.cm ? `Skador ${Math.round(ev.dmg)} %` : '', ev.radLeak ? 'Kylaren läcker' : '', ev.exhaustLoose ? 'Avgasröret har lossnat' : '',
    (P.steer || 0) > 2 ? `Styrningen ${Math.round(P.steer)} % sned` : '', (P.gear || 0) > 2 ? `Växellådan ${Math.round(P.gear)} % skadad` : '', ev.wear && ev.wear[0] + ev.wear[1] > 10 ? `Däckslitage ${Math.round(ev.wear[0])} / ${Math.round(ev.wear[1])} %` : ''].filter(Boolean) : [];
  return { cs, body, dents, open, hidden, evJobs, fixAll: open.reduce((a, k) => a + FAULTS[k].fix, 0) };
}
// kort rad på Garage-fliken när bilen behöver lagas
function skickNote() {
  const st = skickState(), bits = [st.body > 0 || st.dents ? `${st.body} % karosskador` : '', st.open.length ? `${st.open.length} ${st.open.length === 1 ? 'känt fel' : 'kända fel'}` : '', st.evJobs.length ? 'skador från tävlingsdagen' : ''].filter(Boolean);
  if (!bits.length) return '';
  return `<section class="panel"><div class="warnbox skick-note"><span>🛠️ Bilen behöver lagas: ${bits.map(b => `<b>${b}</b>`).join(' · ')}</span><button class="btn small" data-act="go" data-arg="skick">Bilens skick →</button></div></section>`;
}
export function skick() {
  const st = skickState(), car = carById(S.active), nm = esc(carNick(S.active) || car.name), ev = U.ev;
  const ok = !st.body && !st.dents && !st.open.length && !st.evJobs.length;
  const evCost = ev ? Math.ceil(ev.dmg * 1.0 + (ev.radLeak ? 20 : 0) + (ev.exhaustLoose ? 15 : 0) + (ev.parts ? Math.round((ev.parts.steer || 0) * 0.6 + (ev.parts.gear || 0) * 0.9) : 0)) : 0;
  return tabBar('garage', 'skick') + `<section class="panel"><span class="kick">GARAGE · VERKSTAD OCH PLÅTSLAGARE</span><h1>Bilens skick – ${nm}</h1>
    <div class="pills"><div class="${st.body > 50 ? 'bad' : ''}"><span>Kaross</span><b>${st.body} %</b><small>${st.body || st.dents ? `skadad${st.dents ? ` · ${st.dents} ${st.dents === 1 ? 'buckla' : 'bucklor'}` : ''}` : 'raka plåtar'}</small></div>
      <div class="${st.open.length ? 'bad' : ''}"><span>Kända fel</span><b>${st.open.length}</b><small>${st.open.length ? 'att laga' : 'inga'}</small></div>
      <div><span>Undersökt</span><b>${st.hidden ? 'Nej' : 'Ja'}</b><small>${st.hidden ? 'kan ha dolda fel' : 'inga dolda fel'}</small></div>
      ${ev ? `<div class="${st.evJobs.length ? 'bad' : ''}"><span>Tävlingsdagen</span><b>${st.evJobs.length}</b><small>${st.evJobs.length ? 'skador att laga' : 'inget trasigt'}</small></div>` : ''}</div>
    ${ok ? `<p class="okbox">✓ ${nm} är i toppskick – inget att laga.${st.hidden ? ' Låt gärna en mekaniker undersöka bilen.' : ''}</p>`
      : `<p class="dim">Skadorna följer med bilen till nästa lopp och tar grepp, styrning och effekt tills de är lagade. Plåtarna riktas gratis; fel lagas på verkstaden eller själv.</p>
    ${st.body || st.dents || st.open.length ? `<div class="row wrap"><button class="btn" data-act="skick-all" ${S.money >= st.fixAll ? '' : 'disabled'}>🔧 ${st.open.length ? 'Laga allt' : 'Rikta plåtarna'} (${st.fixAll ? eur(st.fixAll) : 'gratis'})</button><small class="dim">${[st.body || st.dents ? 'riktar plåtarna' : '', st.open.length ? `lagar ${st.open.length === 1 ? 'felet' : `alla ${st.open.length} fel`} på verkstaden` : ''].filter(Boolean).join(' och ')}</small></div>` : ''}`}</section>`
    + bodyPanel(car.name) + conditionPanel()
    + (ev ? `<section class="panel" id="tavlingsdag"><h2>Tävlingsdagens skador</h2>${st.evJobs.length ? `<table class="stats">${st.evJobs.map(j => `<tr><td>⚠ ${j}</td></tr>`).join('')}</table>
      ${ev.service ? '<p class="dim">Laga det här i depån under servicepausen mellan heaten.</p><div class="row"><button class="btn small ghost" data-act="go" data-arg="event">Till depån →</button></div>'
        : `<div class="row"><button class="btn small" data-act="ev-repair" ${S.money >= evCost ? '' : 'disabled'}>🔧 Laga bilen (${eur(evCost)})</button></div>`}` : '<p class="okbox">Inget trasigt från tävlingsdagen.</p>'}</section>` : '');
}
export function revealFaults(cs, why) { if (!cs?.faults) return; const nw = Object.entries(cs.faults).filter(([, f]) => !f.found); nw.forEach(([, f]) => f.found = true); if (nw.length) U.toast = `🔧 ${why}: ${nw.map(([k]) => FAULTS[k].name).join(', ')}`; }
// ---- sponsorer ----
export function sponsorOffers() { const st = stats(), key = Math.floor((st.races || 0) / 5); if (S.spOffers?.key === key) return S.spOffers.list; const r = mulberry(hash('sp' + key + pid())), L = [...SPONSORS].sort(() => r() - 0.5).slice(0, 3).map(x => ({ ...x, rival: DRIVERS[Math.floor(r() * DRIVERS.length)] || 'Pena Rämäkkö' })); S.spOffers = { key, list: L }; save(); return L; }
export function sponsorPanel() {
  const sp = S.sponsor;
  if (sp) return `<section class="panel"><span class="kick">SPONSOR</span><h2>${esc(sp.name)}</h2><p>${eur(sp.base)} per tävling · bonus ${eur(sp.bonus)} om du klarar: <b>${esc(sp.text)}${sp.goal === 'beat' ? ` (${esc(sp.rival)})` : ''}</b></p>
    <p class="dim">Tävlingar kvar på kontraktet: ${sp.left} · klarade mål hittills: ${sp.hits || 0}</p><div class="row"><button class="btn small ghost" data-act="sp-quit">Säg upp kontraktet</button></div></section>`;
  return `<section class="panel"><span class="kick">SPONSORER</span><h2>Sponsorerbjudanden</h2><p class="dim">En sponsor betalar för varje tävling i karriären och ger en bonus varje gång du klarar deras mål. Kontraktet gäller 3 tävlingar.</p>
    <div class="cards">${sponsorOffers().map((o, i) => `<div class="card"><strong>${esc(o.name)}</strong><p>${eur(o.base)} / tävling<br>Bonus <b>${eur(o.bonus)}</b>: ${esc(o.text)}${o.goal === 'beat' ? ` (${esc(o.rival)})` : ''}</p><button class="btn small" data-act="sp-take" data-arg="${i}">Skriv på</button></div>`).join('')}</div></section>`;
}
export function sponsorEval(ev, me) {
  const sp = S.sponsor; if (!sp) return ''; const ch = ev.ch, fin = ev.over?.final;
  const ok = { top3: me.pos <= 3, clean: (ev.maxDmg || 0) <= 25, heatwin: (ev.heatWins || 0) > 0, final: fin === 'A', finish: !ev.dnf,
    beat: (() => { const r = ch.overall.find(o => o.name === sp.rival); return !r || me.pos < r.pos; })() }[sp.goal];
  const pay = sp.base + (ok ? sp.bonus : 0); PAY(pay); sp.left--; if (ok) sp.hits = (sp.hits || 0) + 1;
  const txt = `💼 ${sp.name}: ${eur(sp.base)}${ok ? ` + bonus ${eur(sp.bonus)} (målet klarat!)` : ' (målet missat)'}`; if (sp.left <= 0) { S.sponsor = null; } return txt + (sp.left <= 0 ? ' · kontraktet är slut' : '');
}
// Alla bilmodeller (Marknad → Nya bilar), en utfällbar rubrik per klass
function carCard(c) {
  const own = S.cars[c.id], ss = own ? spec(c.id) : stockSpec(c.id), kk = curve(ss);
  return `<div class="card car ${S.active === c.id ? 'sel' : ''} ${own ? 'own' : ''}"><div class="c-top"><span>${CLASSES[c.cls].toUpperCase()} · ${fmt(ss.Vd, 1)} L ${ss.cyl}-CYL</span><b>${own ? (S.active === c.id ? 'VALD' : 'ÄGD') : eur(c.price)}</b></div>
    <strong>${c.name}</strong><em>”${c.nick}” – ${c.tag}</em><p>${c.desc}</p>${!own ? `<p class="warnbox">🔧 Levereras i gatskick utan störtbur – måste byggas och gå igenom alkukatsastus innan första start${c.cls === 'super' ? ' (Super kräver dessutom Super-luokan utrustning)' : ''}.</p>` : ''}
    <ul><li><b>${ss.engName}</b></li><li>${fmt(kk.hp)} hk · ${fmt(kk.peakT.T)} Nm</li><li>${fmt(ss.mass)} kg (reg. ${fmt(c.regMass)} kg) · ${fmt(kk.kgHp, 1)} kg/hk</li><li>Varvgräns ${fmt(ss.redline)} rpm${ss.boost ? ' · turbo ' + fmt(ss.boost, 2) + ' bar' : ' · sugmotor'}</li></ul>
    ${own ? (S.active === c.id ? '' : `<button class="btn small" data-act="car-pick" data-arg="${c.id}">Välj bil</button>`) : `<button class="btn small" data-act="car-buy" data-arg="${c.id}" ${S.money >= c.price ? '' : 'disabled'}>Köp (${eur(c.price)})</button>`}</div>`;
}
function carsInner(openAll) {
  const cls = [...new Set(CARS.map(c => c.cls))];
  return `<p class="dim">${cls.map(k => `<b>${CLASSES[k]}</b>: ${[...new Set(CARS.filter(c => c.cls === k).map(c => c.name.split(" ")[0]))].join(", ")}`).join(". ")}.</p>`
    + cls.map(k => { const C = CARS.filter(c => c.cls === k), own = C.filter(c => S.cars[c.id]).length, min = Math.min(...C.map(c => c.price).filter(x => x > 0));
      return dd('mk-cls:' + k, CLASSES[k], () => `<div class="cards cars">${C.map(carCard).join('')}</div>`, { open: openAll, sub: `${C.length} bilar${own ? ` · ${own} ägda` : ''}${isFinite(min) ? ` · från ${eur(min)}` : ''}` }); }).join('');
}
const carsPanel = (open = false) => ddPanel('mk-cars', 'Nya bilar', () => carsInner(open), { open, ico: '🚘', sub: `${CARS.length} dokumenterade Rokkirallibilar` });
// Ingen bil kvar (t.ex. såld på myyntitilaisuus): man måste köpa en ny innan man kan tävla eller trimma
export function carShop() {
  const m = U.ev?.saleMsg; return `${m ? `<section class="panel"><div class="okbox">${m}</div></section>` : ''}<section class="panel"><span class="kick">BILHANDELN</span><h1>Du har ingen bil</h1><p>Du har ingen bil att köra med just nu. Köp en ny bil nedan för att kunna tävla, trimma och besiktiga igen. Du har <b>${eur(S.money)}</b>.</p><div class="row"><button class="btn ghost" data-act="go" data-arg="mplace">🤝 Marketplace – köp av andra spelare eller se dina annonser</button></div></section>` + usedPanel(true) + carsPanel(true);
}
// ---- Rikta plåtarna: bucklorna från tävlingsdagen riktas ut – bilen ser ut som när du köpte den ----
export function bodyPanel(carName) {
  const b = bodyOf(activeCar()), d = Math.round(Math.max(b?.dmg || 0, U.ev && !U.ev.cm ? U.ev.dmg || 0 : 0)), n = b?.dents?.length || 0, dirty = d > 0 || n > 0;
  return `<section class="panel" id="kaross"><h2>Kaross</h2>
    <p class="dim">${dirty ? `Karossen har <b>${d} %</b> skador${n ? ` och <b>${n}</b> ${n === 1 ? 'buckla' : 'bucklor'}` : ''} från dina lopp (intryckt plåt, matt lack). Skadorna sitter kvar – också i garaget och på huvudmenyn – och påverkar grepp, styrning och effekt i nästa lopp tills du låter plåtslagaren rikta plåtarna.` : `Plåtarna är raka – din ${esc(carName)} ser ut som när du köpte den.`}</p>
    <div class="row"><button class="btn small" data-act="body-fix" ${dirty ? '' : 'disabled'}>🔨 Rikta plåtarna</button></div></section>`;
}
// ---- riktig 3D-modell (GLB) för den aktiva bilen: laddas upp här, sparas i webbläsaren och används i garaget och på banan ----
function glbInner(id, carName) {
  const G = U.glb || (U.glb = {}); if (!(id in G)) { G[id] = undefined; customModelInfo(id).then(async i => { if (i && !i.mats.length) { const r = await customModel(id); try { r.mats = matList(await parseGlb(r.buf)); await saveCustomModel(id, r); i.mats = r.mats; } catch (e) { } } G[id] = i || null; if (U.view === 'garage') render(); }).catch(() => { G[id] = null; }); }
  const i = G[id];
  return `
    <p class="dim">Byt den inbyggda karossen mot en riktig 3D-modell av din ${esc(carName)}. Ladda ner en bil i <b>.glb</b>-format (t.ex. från Sketchfab med "Downloadable" och en licens som tillåter användning, eller en egen från Blender) och välj filen här. Spelet passar in den automatiskt: rätt längd, på marken, och hittar hjulen och lacken själv. Modellen sparas bara i den här webbläsaren. Fysiken påverkas inte.</p>
    ${i === undefined ? '<p class="dim">Läser…</p>' : i ? `<table class="stats"><tr><td>Modell</td><td>${esc(i.name)} (${(i.size / 1048576).toFixed(1)} MB)</td></tr></table>
      <div class="row"><span class="lbl">Justera</span><button class="chip s" data-act="glb-rot">↻ Vrid 90°</button><button class="chip s" data-act="glb-flip">⇄ Vänd fram/bak</button>
        <button class="chip s ${i.paint ? 'on' : ''}" data-act="glb-paint">🎨 Spelets lack ${i.paint ? 'på' : 'av'}</button><button class="btn small ghost danger" data-act="glb-del">Ta bort modellen</button></div>
      ${i.paint && i.mats.length ? `<div class="row wrap"><span class="lbl">Vilken del är lacken?</span><button class="chip s ${!i.paintMat ? 'on' : ''}" data-act="glb-pm" data-arg="">Automatiskt</button>${i.mats.map(m => `<button class="chip s ${i.paintMat === m.name ? 'on' : ''}" data-act="glb-pm" data-arg="${esc(m.name)}">${esc(m.name)} <small>${m.pct} %</small></button>`).join('')}</div>
      <p class="dim">Om fel del blir gul (t.ex. sätena), välj karossens material här. Siffran är hur stor del av modellens yta materialet täcker.</p>` : ''}` : ''}
    <div class="row"><label class="btn small">📂 ${i ? 'Byt modell' : 'Välj GLB-fil'}<input type="file" accept=".glb,model/gltf-binary" data-glb="${esc(id)}" hidden></label></div>`;
}
export const glbPanel = (id, carName) => ddPanel('g-glb', '3D-modell (GLB)', () => glbInner(id, carName), { ico: '🧊', sub: 'Byt den inbyggda karossen mot en egen modell' });
export async function glbUpload(id, file) {
  if (!file) return; if (file.size > 60 * 1048576) { U.toast = 'Filen är för stor (max 60 MB).'; render(); return; }
  try { const buf = await file.arrayBuffer(); const sc = await parseGlb(buf); let meshes = 0; sc.traverse(m => { if (m.isMesh) meshes++; });
    if (!meshes) throw new Error('ingen 3D-modell i filen');
    await saveCustomModel(id, { name: file.name, buf, rot: 0, flip: false, paint: true, mats: matList(sc) }); (U.glb ||= {})[id] = undefined; delete U.glb[id];
    U.glbV = (U.glbV || 0) + 1; U.toast = `✓ 3D-modellen ${file.name} används nu för bilen (${meshes} delar).`;
  } catch (e) { U.toast = 'Kunde inte läsa filen som GLB: ' + (e?.message || e); }
  render();
}
export function matList(sc) { const st = materialStats(sc), tot = st.reduce((x, y) => x + y.area, 0) || 1; return st.slice(0, 10).map(x => ({ name: x.name, pct: Math.round(x.area / tot * 100) })); }
export async function glbEdit(fn) { const id = S.active, r = await customModel(id); if (!r) return; fn(r); await saveCustomModel(id, r); delete U.glb[id]; U.glbV = (U.glbV || 0) + 1; render(); }
// Ett motorkort (bilens egna motorer och drivlineregistret)
function engCard(eid, cs, curEngId, ownedEngs) {
  const eDef = ENGINES[eid], isCur = curEngId === eid, isOwn = ownedEngs.includes(eid) || eDef.price === 0, cost = eDef.price + (eDef.fee || 0);
  const sTest = buildSpec(S.active, { ...cs, eng: eid }, cs.tune), kTest = curve(sTest);
  const traits = eDef.reg ? engTraits(eDef) : [];
  const boxes = COMBOS.filter(c => c.eng === eid).map(c => GEARBOXES[c.box]?.name).filter(Boolean);
  return `<div class="card ${isOwn ? 'own' : ''} ${isCur ? 'sel' : ''}"><div class="c-top"><span>${fmt(eDef.Vd, 1)} L · ${eDef.cyl}-CYL${eDef.boost ? ' TURBO' : ' SUG'}${eDef.reg ? ' · ' + esc(eDef.cat).toUpperCase() : ''}</span><b>${isCur ? 'MONTERAD' : isOwn ? 'ÄGD' : eur(cost)}</b></div>
    <strong>${eDef.name}</strong>${eDef.tags ? `<p>${eDef.tags.map(t => `<span class="tag"><i>🏷</i> ${esc(t)}</span>`).join(' ')}</p>` : ''}
    ${eDef.reg ? `<p><small class="dim">Från: ${esc(eDef.donor)}</small></p><p><i>➕</i> ${esc(eDef.pros)}<br><i>➖</i> ${esc(eDef.cons)}</p>` : `<p>${eDef.desc}</p>`}
    <ul><li><b>${fmt(kTest.hp)} hk</b> · ${fmt(kTest.peakT.T)} Nm${eDef.reg ? ` <small class="dim">(registret: ${rng(eDef.hpRange)} hk, ${rng(eDef.nmRange)} Nm)</small>` : ''}</li><li>${fmt(eDef.Vd, 1)} L · ${eDef.cyl} cylindrar · ${eDef.valves || eDef.cyl * (eDef.Vd >= 1.8 ? 4 : 2)} ventiler${eDef.w ? ` · motorn ${fmt(eDef.w, eDef.w % 1 ? 1 : 0)} kg` : ''}</li>
      <li>Bilens vikt ${fmt(sTest.mass - 75)} kg · ${fmt(kTest.kgHp, 1)} kg/hk (${fmt(kTest.hp / (sTest.mass - 75) * 1000)} hk/ton)</li><li>0–100 km/h ≈ <b>${fmt(acc(sTest), 1)} s</b> (asfalt)</li><li>Hjulspinn upp till ≈ ${fmt(spinTo(sTest, 1.0))} km/h på grus, ${fmt(spinTo(sTest, 1.02))} km/h på asfalt</li>
      ${traits.map(t => `<li>${t}</li>`).join('')}${boxes.length ? `<li><span>Föreslagen låda:</span> <b>${boxes.map(esc).join(' / ')}</b></li>` : ''}</ul>
    <div class="row">${isCur ? '' : isOwn ? `<button class="btn small" data-act="eng-pick" data-arg="${eid}">Montera i bilen</button>` : `<button class="btn small" data-act="eng-buy" data-arg="${eid}" ${S.money >= cost ? '' : 'disabled'}>Köp & montera (${eur(cost)})</button>`}</div></div>`;
}
const rng = a => a && a[0] != null ? (a[1] != null && a[1] !== a[0] ? `${fmt(a[0])}–${fmt(a[1])}` : fmt(a[0])) : '–';
// Vad för- och nackdelarna betyder i spelet
function engTraits(e) {
  const t = [];
  if (e.boost) t.push(`🌀 Turbo ${fmt(e.boost, 2)} bar – vaknar vid ${fmt(e.bs)} rpm, fullt tryck vid ${fmt(e.bf)} rpm${/Eftermonterad/.test(e.charge) ? ' (eftermonterad, större turbo)' : ''}. Bara tillåtet i Super.`);
  if (e.vtec) t.push(`⚡ VTEC-kick: den vassa kamprofilen tar över vid ${fmt(e.vtec)} rpm – håll varvet uppe`);
  if (e.robust) t.push('🛡 Robust: tål överhettning och knack bättre (40 % mindre motorskada)');
  if (e.risk) t.push(`⚠ ${fmt(e.risk * 100, 1)} % risk per lopp att motorn blir trött (lagas i garaget)`);
  if (e.heat) t.push(`🌡 Blir varm: ${fmt((e.heat - 1) * 100)} % mer värme – kylning behövs`);
  if (e.long) t.push('📏 Lång motor: mer vikt på framaxeln (mer understyrning)');
  if (e.resp) t.push('⚡ Direkt gasrespons: gasen svarar snabbare');
  if (e.fee) t.push(`🔩 Anpassning (adapter/koppling/fästen) ${eur(e.fee)} ingår i priset`);
  if (e.v8r) t.push(`V8-betyg (av 10): hållbarhet ${e.v8r[0]}, budget ${e.v8r[1]}, installation ${e.v8r[2]}, trimpotential ${e.v8r[3]}`);
  return t;
}
// Växellådor ur drivlineregistret (bara bakhjulsdrivna bilar) – innehållet i Marknad → Växellådor
function boxInner(cs, car, s) {
  if (s.drv === 'fwd') return `<p class="dim">Framhjulsdrivna bilar har växellådan ihopbyggd med slutväxeln (transaxel). Lådbyte ur drivlineregistret går bara på bakhjulsdrivna bilar – här finns kort slutväxel och 2½-växel under Trimma motorn.</p>`;
  const cur = cs.box && GEARBOXES[cs.box] ? cs.box : '', owned = cs.ownedBoxes || [];
  const sNow = buildSpec(S.active, { ...cs, box: '' }, cs.tune), tqNow = curve(s).peakT.T;
  let h = `<p class="dim">Lådan bestämmer utväxlingarna (slutväxeln i bakaxeln är kvar), vikten, växlingstiden och hur mycket vridmoment den tål. Ger motorn mer än lådan klarar (lite marginal finns) slits den sönder under loppet och växlar försvinner. Originallådan fungerar som förut. Utväxlingarna är ungefärliga och Nm-gränserna uppskattade ur modellbeteckningarna (Tremec TKX: angiven 813 Nm).</p>
    <p><span>Motorn ger nu</span> <b>${fmt(tqNow)} Nm</b></p><p>${s.boxName ? `<span>Monterad låda:</span> <b>${esc(s.boxName)}</b>` : 'Originallådan sitter i.'}</p><div class="cards">`;
  h += `<div class="card own ${cur ? '' : 'sel'}"><div class="c-top"><span>${sNow.gears.length} VÄXLAR</span><b>${cur ? 'ÄGD' : 'MONTERAD'}</b></div><strong>Originallåda</strong><p>Bilens egen låda – som förut.</p><ul><li>${sNow.gears.map(g => fmt(g, 2)).join(' · ')}</li></ul><div class="row">${cur ? '<button class="btn small" data-act="box-pick" data-arg="">Sätt tillbaka originallådan</button>' : ''}</div></div>`;
  for (const b of Object.values(GEARBOXES)) {
    const isCur = cur === b.id, isOwn = owned.includes(b.id), cost = b.price + (b.fee || 0), ok = tqNow <= b.cap * 1.05, combo = COMBOS.find(c => c.box === b.id && c.eng === (cs.eng || car.defaultEng));
    h += `<div class="card ${isOwn ? 'own' : ''} ${isCur ? 'sel' : ''}"><div class="c-top"><span>${b.nGears} VÄXLAR · ${fmt(b.w, 1)} KG</span><b>${isCur ? 'MONTERAD' : isOwn ? 'ÄGD' : eur(cost)}</b></div>
      <strong>${esc(b.name)}</strong>${b.tags?.length ? `<p>${b.tags.map(t => `<span class="tag"><i>🏷</i> ${esc(t)}</span>`).join(' ')}</p>` : ''}${combo ? `<p><span class="tag"><i>✓</i> <span>Föreslagen kombination:</span> ${esc(combo.use)}</span></p>` : ''}
      <p><small class="dim">Från: ${esc(b.donor)}</small><br><small class="dim">Användning: ${esc(b.use)}</small><br><small class="dim">Betyg: ${esc(b.rating)}</small></p><p><i>➕</i> ${esc(b.pros)}<br><i>➖</i> ${esc(b.cons)}</p>
      <ul><li>${b.gears.map(g => fmt(g, 2)).join(' · ')}</li><li><span>Klarar ca</span> <b>${fmt(b.cap)} Nm</b> ${b.capGiven ? '(angivet)' : '(uppskattat)'}</li><li>${ok ? `✓ Räcker för motorns ${fmt(tqNow)} Nm` : `<b class="nob">⚠ För svag: motorn ger ${fmt(tqNow)} Nm – lådan slits under loppet</b>`}</li>
        <li>Växlingstid ${fmt(b.shift, 2)} s</li><li>Vikt ${b.w - 35 >= 0 ? '+' : ''}${fmt(b.w - 35, 1)} kg mot en normal låda</li>${b.pop3 ? '<li>⚠ Trean kan hoppa ur under hård belastning</li>' : ''}${b.fee ? `<li>🔩 Anpassning ${eur(b.fee)} ingår i priset</li>` : ''}</ul>
      <div class="row">${isCur ? '' : isOwn ? `<button class="btn small" data-act="box-pick" data-arg="${b.id}">Montera</button>` : `<button class="btn small" data-act="box-buy" data-arg="${b.id}" ${S.money >= cost ? '' : 'disabled'}>Köp & montera (${eur(cost)})</button>`}</div></div>`;
  }
  h += '</div>' + dd('mk-builds', 'Byggförslag ur registret', () => `<div class="cards">${BUILDS.map(bd => `<div class="card"><strong>${esc(bd.name)}</strong><p><span>${esc(bd.body)}</span> + <span>${esc(ENGINES[bd.eng]?.name || '')}</span> + <span>${esc(GEARBOXES[bd.box]?.name || '')}</span></p><ul><li>${rng(bd.hp)} hk, målvikt ${fmt(bd.kg)} kg</li><li>${fmt(bd.hp[0] / bd.kg * 1000)}–${fmt(bd.hp[1] / bd.kg * 1000)} hk/ton</li><li>${esc(bd.note)}</li></ul></div>`).join('')}</div>`, { ico: '📐', sub: `${BUILDS.length} kombinationer av kaross, motor och låda` });
  return h;
}
// Motorer (Marknad → Motorer): bilmodellens egna motoralternativ plus drivlineregistret, en utfällbar rubrik per kategori
function engInner(cs, car, insp, s) {
  const isSup = insp.cls === 'super' || insp.cls === 'supersenior' || s.superReady;
  const baseEngs = car.engines || [car.defaultEng];
  const supSwaps = isSup ? ['volvo_b230_bmwbox', 'bmw_m54b30', 'sierra_cosworth', 'volvo_v8_44', 'opel_20_16v'] : [];
  const curEngId = cs.eng || car.defaultEng, ownedEngs = cs.ownedEngs || [car.defaultEng], REG = Object.values(ENGINES).filter(e => e.reg);
  const CATS = [['bil', 'Bilens & dina motorer'], ['latt', 'Lätta'], ['klassisk', 'Klassiska'], ['super', 'Super & turbo'], ['v8', 'V8']];
  const inCat = (e, c) => c === 'latt' ? /Lätt/.test(e.cat) : c === 'klassisk' ? /Klassisk/.test(e.cat) : c === 'super' ? /Super/.test(e.cat) || !!e.boost : e.cyl === 8;
  const ids = c => c === 'bil'
    ? [...new Set([curEngId, ...baseEngs, ...supSwaps, ...ownedEngs, ...Object.values(ENGINES).filter(e => e.gen === 1 && e.id !== 'vw30_v6').map(e => e.id)])].filter(id => ENGINES[id])
    : REG.filter(e => inCat(e, c)).map(e => e.id);
  return `<p class="dim">Välj bland bilmodellens dokumenterade motoralternativ eller gör ett motor-/drivlinebyte. I <b>Super-luokka</b> (och när Super-utrustning monterats) säger karossmodellen lite om tekniken under huven – där kan du även para ihop karossen med t.ex. <b>Volvo 2,3 B230 + BMW-låda</b>, <b>BMW 3,0 M54 rak sexa</b>, <b>Cosworth-turbo</b> eller <b>4,4 V8</b>! <button class="btn small ghost" data-act="komp-open" data-arg="bilar" style="margin-left:6px">📘 Översikt: Bilar & Motorer →</button></p>
    <p class="dim"><b>Drivlineregistret:</b> ${REG.length} motorer och ${Object.keys(GEARBOXES).length} växellådor. Varje motor har effekt, vridmoment och vikt enligt registret och egenskaper efter sina för- och nackdelar (robust, värmekänslig, lång, gasrespons, VTEC, trimtak …). Värdena är uppskattningar – turbo är bara tillåtet i Super.</p>`
    + CATS.map(([k, n]) => { const I = ids(k); return dd('mk-eng:' + k, n, () => `<div class="cards">${I.map(eid => engCard(eid, cs, curEngId, ownedEngs)).join('')}</div>`, { open: k === 'bil', sub: `${I.length} motorer${I.includes(curEngId) ? ' · din motor finns här' : ''}` }); }).join('');
}
// Trimdelar (Marknad → Trimdelar): en utfällbar rubrik per del, med nivåerna som kort
function upgInner(cs, insp, s) {
  return UPG.map(u => {
    if (u.id === 'awd') { const cur = drvNow(cs, s); return dd('mk-upg:drv', 'Drivning – fram, bak eller fyrhjul', () => drvInner(cs, insp, s), { sub: `<i>✓</i> <span>${DRV_LABEL[cur]}</span>${cs.awdKit && cur !== 'awd' ? ' <span>(fyrhjulskit i förrådet)</span>' : ''}` }); }
    const lvl = cs.upg[u.id] || 0, hasTurbo = s.boost > 0, isSuperCls = insp.cls === 'super' || insp.cls === 'supersenior';
    const cards = () => `<div class="cards">${u.levels.map((L, i) => {
      const n = i + 1, own = lvl >= n, next = lvl === i, needTurbo = u.needsTurbo && !hasTurbo;
      const blockedByCls = (u.onlySuper || L.onlySuper) && !isSuperCls && !s.superReady;
      const blockedFwdDiff = u.rwdOrSuper && s.drv === 'fwd' && !isSuperCls && !s.superReady;
      const blockedFwd = u.needsDriven === 'rear' && s.drv === 'fwd';
      return `<div class="card ${own ? 'own' : ''} ${lvl === n ? 'sel' : ''}"><div class="c-top"><span>NIVÅ ${n}</span><b>${own ? 'MONTERAD' : eur(L.price)}</b></div><strong>${L.name}</strong><p>${L.desc}</p>
        <div class="row">${own ? `<button class="btn small ghost" data-act="unmount" data-arg="${u.id}">Plocka av</button>` : needTurbo ? '<span class="lock">KRÄVER TURBO</span>' : blockedFwd ? '<span class="lock">BARA BAKHJULS-/FYRHJULSDRIFT</span>' : blockedByCls ? '<span class="lock">KRÄVER SUPER-UTRUSTNING / SUPER ROCK</span>' : blockedFwdDiff ? '<span class="lock">ENDAST TAKAVETO ELLER SUPER ROCK</span>' : next ? `<button class="btn small" data-act="buy" data-arg="${u.id}" ${S.money >= L.price ? '' : 'disabled'}>Köp (${eur(L.price)})</button>` : `<span class="lock">KRÄVER NIVÅ ${i}</span>`}
        ${own ? '' : `<button class="btn small ghost" data-act="pv" data-arg="${u.id}:${n}">Förhandsvisa</button>`}<button class="btn small ghost" data-act="komp-open" data-arg="${u.komp}">Regel & teori</button></div></div>`;
    }).join('')}</div>`;
    return dd('mk-upg:' + u.id, u.name, cards, { sub: lvl ? `<i>✓</i> <span>${u.levels[lvl - 1].name}</span>${u.levels.length > 1 ? ` <span>nivå ${lvl}/${u.levels.length}</span>` : ''}` : `Ej monterad · från ${eur(u.levels[0].price)}` });
  }).join('');
}

// ---------- garaget: flikarna Garage (bilarna du äger och delarna i dem), Marknad (allt som går att köpa) och Trimning (js/ui/core.js TABS) ----------
export function garage() { return tabBar('garage', U.gTab === 'marknad' || U.gTab === 'mplace' ? U.gTab : 'garage') + (U.gTab === 'marknad' ? market() : U.gTab === 'mplace' ? marketplace() : garageTab()); }

const DRV_NAME = { fwd: 'Fram (Etuveto)', rwd: 'Bak (Takaveto)', awd: 'Fyrhjul (Neliveto)' };
const PERK_NAME = { stage3: 'Stage 3 (dubbel effekt)', cool300: '300 kW kylare', hp3000: '3000 hk', cool250: '250 kW kylare' };
// Vilka delar en bil har: motor, låda, däck, trimdelar, det som ligger i förrådet, besiktningen och kända fel
// cs/act: Marketplace visar delarna i en annonserad bil (inte din egen), utan monteringsknappar
export function partsTable(id, s, cs = S.cars[id], act = id === S.active) {
  const c = carById(id), t = cs.tune || {}, curEng = cs.eng || c.defaultEng, R = [];
  const row = (k, v, b = '') => R.push(`<tr><td>${k}</td><td>${v}${b ? ` ${b}` : ''}</td></tr>`);
  const mBtn = (a, arg) => act ? `<button class="btn small ghost" data-act="${a}" data-arg="${arg}">Montera</button>` : '';
  row('Motor', `<b>${esc(s.engName)}</b> <small>${fmt(s.Vd, 1)} L · ${s.cyl}-cyl · ${curEng === c.defaultEng ? 'original' : 'bytt'}</small>`);
  row('Växellåda', s.boxName ? `<b>${esc(s.boxName)}</b> · ${s.gears.length} växlar` : `Originallåda · ${s.gears.length} växlar`);
  row('Drivning', `${DRV_NAME[s.drv] || DRV_NAME.rwd}${s.conv ? ' · ombyggd' : ''}${s.trac ? ' · Lukkoperä' : ' · Öppen diff'}`);
  row('Däck', `<b>${esc(TYRES[t.tyre || 'std']?.name || '')}</b>`);
  row('Bränsle', esc(fuelById(t.fuel).name));
  row('Lack · nummer', `${esc(paintOf(cs.paint).name)} · #${cs.num}`);
  const ups = UPG.filter(u => cs.upg?.[u.id]);
  for (const u of ups) { const l = cs.upg[u.id]; row(esc(u.name), `<b>${esc(u.levels[l - 1].name)}</b>${u.levels.length > 1 ? ` <small>nivå ${l}/${u.levels.length}</small>` : ''}`, act ? `<button class="btn small ghost" data-act="unmount" data-arg="${u.id}">Plocka av</button>` : ''); }
  if (!ups.length) row('Trimdelar', '<span class="dim">Inga ännu – köp delar under Marknad</span>');
  for (const e of [...new Set([c.defaultEng, ...(cs.ownedEngs || [])])].filter(e => e !== curEng && ENGINES[e])) row('I förrådet – motor', esc(ENGINES[e].name), mBtn('eng-pick', e));
  if (cs.awdKit && !cs.upg?.awd) row('I förrådet – drivning', 'Fyrhjulsdrift med mittdiff (kit)', act ? `<button class="btn small ghost" data-act="drv-set" data-arg="awd">Montera</button>` : '');
  if (cs.box && GEARBOXES[cs.box]) row('I förrådet – låda', 'Originallåda', mBtn('box-pick', ''));
  for (const b of (cs.ownedBoxes || []).filter(b => b !== cs.box && GEARBOXES[b])) row('I förrådet – låda', esc(GEARBOXES[b].name), mBtn('box-pick', b));
  const spare = (cs.tyres || []).filter(x => x !== (t.tyre || 'std') && TYRES[x]); if (spare.length) row('I förrådet – däck', spare.map(x => esc(TYRES[x].name)).join(', '));
  const nb = BUILD.filter(b => cs.build?.[b.id]).length;
  row('Alkukatsastus', nb === BUILD.length ? `✓ Alla ${BUILD.length} punkter klara` : `${nb}/${BUILD.length} klara – saknas: ${BUILD.filter(b => !cs.build?.[b.id]).map(b => esc(b.name)).join(', ')}`);
  const pk = Object.keys(cs.perks || {}).filter(k => cs.perks[k] && PERK_NAME[k]); if (pk.length) row('Specialdelar', pk.map(k => PERK_NAME[k]).join(', '));
  const open = Object.entries(cs.faults || {}).filter(([, f]) => f.found && !f.fixed); if (open.length) row('Kända fel', `⚠ ${open.map(([k]) => esc(FAULTS[k]?.name || k)).join(', ')}`);
  const bd = bodyOf(cs); if (bd?.dmg >= 1) row('Kaross', `${Math.round(bd.dmg)} % skadad`);
  return `<table class="stats parts">${R.join('')}</table>`;
}
// Garage-fliken: bilarna du äger i en hopfällbar meny (stängd från början så att garaget inte blir så långt). Rubriken visar vald bil;
// fäll ut för att byta bil eller se delarna i en bil.
function myCars() {
  const ids = Object.keys(S.cars), ac = S.cars[S.active], an = ac ? esc(ac.nick || carById(S.active).name) : '–';
  return ddPanel('g-mycars', `Mina bilar (${ids.length})`, () => `<p class="dim">Här står bilarna du äger. Fäll ut en bil för att se vilka delar den har. Nya bilar, motorer, växellådor och trimdelar köper du under Marknad.</p>
    <div class="ocars">${ids.map(id => {
      const cs = S.cars[id], c = carById(id), s = spec(id), kk = curve(s), act = id === S.active, nu = UPG.filter(u => cs.upg?.[u.id]).length;
      return `<div class="ocar ${act ? 'sel' : ''}"><div class="oc-h"><span class="oc-sw" style="--c:${hex(paintOf(cs.paint).rgb)}"></span><span class="oc-n"><b>${esc(cs.nick || c.name)}</b><small>${cs.nick ? c.name + ' · ' : ''}${CLASSES[s.cls] || CLASSES[c.cls]} · ${fmt(kk.hp)} hk · ${fmt(s.mass - 75)} kg · #${cs.num}</small></span>
        ${act ? '<span class="oc-on">VALD</span>' : cs.mkAd ? '<span class="oc-on sale">TILL SALU</span>' : `<button class="btn small" data-act="car-pick" data-arg="${id}">Välj bil</button>`}</div>
        ${dd('parts:' + id, 'Delar i bilen', () => partsTable(id, s), { ico: '🔩', sub: `${esc(s.engName)} · ${nu} ${nu === 1 ? 'trimdel' : 'trimdelar'}` })}</div>`; }).join('')}</div>`,
    { ico: '🚗', sub: `Vald bil: ${an}`, cls: 'mycars' });
}
// Drivning (Marknad → Trimdelar): här väljer man fram-, bak- eller fyrhjulsdrift. Fram ↔ bak är en ombyggnad (kostar varje gång),
// fyrhjulsdriften är ett kit som köps en gång och ligger kvar i förrådet när man byter tillbaka.
const AWD_UPG = () => UPG.find(u => u.id === 'awd');
function drvNow(cs, s) { return cs.upg?.awd ? 'awd' : (cs.drv || s.baseDrv); }
function drvCost(cs, s, d) { if (d === drvNow(cs, s)) return 0; if (d === 'awd') return cs.awdKit ? 0 : AWD_UPG().levels[0].price; return (cs.drv || s.baseDrv) === d ? 0 : DRV_CONV[d].price; }
function drvInner(cs, insp, s) {
  const car = carById(S.active), sup = car.cls !== 'vetari' && car.cls !== 'kardaani', cur = drvNow(cs, s), isSuperCls = insp.cls === 'super' || insp.cls === 'supersenior';
  const { awd: _a, ...noAwd } = cs.upg || {};
  const card = (d, name, cls, txt) => {
    const on = cur === d, orig = d === s.baseDrv, cost = drvCost(cs, s, d), c2 = buildSpec(S.active, d === 'awd' ? { ...cs, upg: { ...noAwd, awd: 1 } } : { ...cs, drv: d, upg: noAwd }, cs.tune);
    const lock = d === 'awd' && !on && !isSuperCls && !s.superReady, kit = d === 'awd' && cs.awdKit && !on;
    const tag = on ? 'MONTERAD' : kit ? 'I FÖRRÅDET' : cost ? eur(cost) : 'GRATIS';
    const btn = on ? '' : lock ? '<span class="lock">KRÄVER SUPER-UTRUSTNING / SUPER ROCK</span>'
      : `<button class="btn small" data-act="drv-set" data-arg="${d}" ${S.money >= cost ? '' : 'disabled'}>${d === 'awd' ? (kit ? 'Montera (gratis)' : `Köp och montera (${eur(cost)})`) : cost ? `${orig ? 'Bygg tillbaka' : 'Bygg om'} (${eur(cost)})` : 'Byt (gratis)'}</button>`;
    return `<div class="card ${on ? 'sel own' : ''}"><div class="c-top"><span>${{ fwd: 'ETUVETO', rwd: 'TAKAVETO', awd: 'NELIVETO' }[d]}${orig ? ' · ORIGINAL' : ''}</span><b>${tag}</b></div><strong>${name}</strong><p>${txt}</p>
      <ul><li><span>Klass:</span> <b>${d === 'awd' ? CLASSES.super : sup ? CLASSES[car.cls] : cls}</b></li><li><span>Vikt</span> ${fmt(c2.mass - 75)} kg</li><li><span>Vikt på framaxeln</span> ${fmt(c2.front * 100)} %</li></ul>
      <div class="row">${btn}<button class="btn small ghost" data-act="komp-open" data-arg="drivning">Regel & teori</button></div></div>`; };
  return `<p class="dim">Välj vilka hjul motorn driver. Med framhjulsdrift tävlar bilen i <b>${CLASSES.vetari}</b>, med bakhjulsdrift (kardanaxel och stel bakaxel) i <b>${CLASSES.kardaani}</b>${sup ? ' – Super-bilar stannar i Super-klassen' : ''}. Fyrhjulsdrift är bara tillåten i <b>${CLASSES.super}</b>. Ombyggnad fram ↔ bak kostar varje gång; fyrhjulsdriftens kit ligger kvar i förrådet om du byter tillbaka.</p>
    <div class="cards">${card('fwd', 'Framhjulsdrift', CLASSES.vetari, 'Motorn driver framhjulen via transaxeln. Bilen drar sig ur kurvorna och understyr när man överdriver.')}${card('rwd', 'Bakhjulsdrift', CLASSES.kardaani, 'Kardanaxel till en stel bakaxel. Bakvagnen släpper med gasen – sladda med gaspedalen.')}${card('awd', 'Fyrhjulsdrift med mittdiff (40/60)', CLASSES.super, AWD_UPG().levels[0].desc)}</div>`;
}
const DRV_LABEL = { fwd: 'Framhjulsdrift', rwd: 'Bakhjulsdrift', awd: 'Fyrhjulsdrift' };
// färgerna direkt under bilen: ett tryck lackar om den (låsta färger visas i lackpanelen längre ner)
function paintRow(cs) { const own = LIVIDS.has(S.active), liv = liveryOf(cs), free = PAINTS.filter(p => p.ev ? S.evPaint?.[p.id] : !p.lvl || xpLevel() >= p.lvl);
  return `<section class="panel lackrad"><span class="lbl">Färg</span>${own ? `<button class="chip s ${liv ? '' : 'on'}" data-act="liv-own">Original</button>` : ''}${free.map(p => `<button class="swatch ${cs.paint === p.id && (liv === 'paint' || !own) ? 'on' : ''}" style="--c:${hex(p.rgb)}" data-act="paint" data-arg="${p.id}" title="${p.name}" aria-label="${p.name}"></button>`).join('')}</section>`; }
function garageTab() {
  const cs = activeCar(), car = carById(S.active), insp = currentInsp(), s = insp.spec, k = curve(s), ok = insp.ok;
  const numStr = formatCarNum(cs.num, insp.cls);
  let pv = null;
  if (U.preview) {
    const [uid, lvl] = U.preview;
    const c2 = { ...cs, upg: { ...cs.upg, [uid]: lvl } };
    const s2 = buildSpec(S.active, c2, cs.tune);
    pv = { s: s2, k: curve(s2), u: UPG.find(u => u.id === uid), lvl };
  }
  let h = `<section class="panel showroom"><div id="showroom"></div><div class="sr-label"><b>${esc(carNick(S.active) || car.name)}</b><span>${carNick(S.active) ? car.name + ' · ' : ''}#${numStr} · ${insp.rules.name}</span></div></section>${paintRow(cs)}` + myCars() + `
  ${ddPanel('g-card', `Katsastuskortti #${cs.katsastusNo || 104} – ${esc(carNick(S.active) || car.name)}`, () => `<div class="g-top"><div class="g-info"><span class="kick">${insp.rules.name.toUpperCase()} · #${numStr} · KATSASTUSKORTTI #${cs.katsastusNo || 104}</span><h1>${esc(carNick(S.active) || car.name)}</h1>${carNick(S.active) ? `<p class="dim" style="margin-top:-6px">${car.name}</p>` : ''}
      <div class="row"><span class="lbl">Bilens namn</span><input class="txt" type="text" maxlength="24" value="${esc(cs.nick || '')}" placeholder="${car.name}" data-in="nick"><span class="dim">Varje bil har ett eget namn${S.team ? ` · Team ${esc(S.team)}` : ''}</span></div>
      <p class="dim">${car.tag}. ${ok ? '<b class="okb">✓ KATSASTETTU & GODKÄND FÖR ' + insp.rules.short.toUpperCase() + '</b>' : '<b class="nob">✗ EJ GODKÄND I BESIKTNINGEN</b>'}</p>
      ${!ok ? `<div class="warnbox" style="margin:8px 0">${insp.issues.map(x => `• ${x}`).join('<br>')}</div>` : ''}
      ${pv ? `<div class="pvbox">Förhandsvisar <b>${pv.u.levels[pv.lvl - 1].name}</b> <button class="btn small ghost" data-act="pv-off">Stäng</button></div>` : ''}
      ${statRows(pv ? pv.s : s, pv ? pv.k : k, pv ? k : null)}
      <div class="row"><button class="btn" data-act="go" data-arg="setup">⚙️ Bilinställningar →</button><button class="btn ghost" data-act="go" data-arg="dack">🛞 Däck →</button><button class="btn ghost" data-act="go" data-arg="trim">Trimma motorn →</button><button class="btn ghost" data-act="komp-open" data-arg="kaaret">Ritning: Turvakaaret →</button></div></div>
    <div class="g-curve"><canvas id="curve" width="640" height="380" data-pv="${pv ? '1' : ''}"></canvas><div class="legend"><span><i class="l1"></i>Moment (Nm)</span><span><i class="l2"></i>Effekt (kW)</span><span><i class="l3"></i>${pv ? 'Före' : 'Original'}</span></div></div></div>`,
    { ico: '🪪', sub: `${insp.rules.name} · #${numStr} · ${fmt(k.hp)} hk · ${ok ? '✓ Godkänd i besiktningen' : '✗ Ej godkänd – fäll ut för att se vad som saknas'}`, cls: 'gcard' })}`;

  // Klassväljare
  h += `<section class="panel"><h2>Tävlingsklass (Luokka)</h2>
    <div class="chips">${clsChips(`Bilens standardklass (${CLASSES[s.cls] || CLASSES[car.cls]})`)}</div>${drvNote()}
    <p class="dim" style="margin-top:8px">${insp.rules.desc}</p></section>`;
  h += skickNote();
  // Bygget (Alkukatsastus) – utfällt tills alla punkter är klara
  const nb = BUILD.filter(b => cs.build[b.id]).length;
  h += ddPanel('g-build', 'Alkukatsastus – obligatoriska punkter (Sääntökirja 2026)', () => `<div class="cards">${BUILD.map(b => {
    const done = cs.build[b.id], lock = b.req && !cs.build[b.req];
    return `<div class="card ${done ? 'own' : ''}"><div class="c-top"><span>KATSASTUS</span><b>${done ? 'GODKÄND ✓' : b.price ? eur(b.price) : 'GRATIS'}</b></div><strong>${b.name}</strong><p>${b.desc}</p><small>${b.kg ? (b.kg > 0 ? '+' : '−') + Math.abs(b.kg) + ' kg' : ''}</small>
      ${done ? '' : lock ? `<span class="lock">KRÄVER ${BUILD.find(x => x.id === b.req).name.toUpperCase()}</span>` : `<button class="btn small" data-act="build" data-arg="${b.id}" ${S.money >= b.price ? '' : 'disabled'}>${b.price ? 'Köp & svetsa/montera' : 'Utför i garaget'}</button>`}</div>`;
  }).join('')}</div>`, { open: nb < BUILD.length, ico: '📋', sub: nb === BUILD.length ? `✓ Alla ${BUILD.length} punkter godkända` : `${nb}/${BUILD.length} punkter klara` });
  // Lack & Tävlingsnummer (Kilpailunumerot s. 8)
  h += ddPanel('g-paint', 'Lack & Kilpailunumerot (Takasivulasi ≥ 20 cm, fram-/bakruta ≥ 10 cm)', () => `<p class="dim">Enligt Sääntökirja s. 8 måste siffrorna vara <b>svarta på vit botten</b> eller <b>vita på svart botten</b> (inga undantag!) och placeras i <b>bakre sidorutorna</b> (nummer på dörren är förbjudet!). Super har <b>S</b>, Junior <b>J</b> och Lady <b>L</b> framför numret. På tävlingskontoret kostar stora siffror 2 €/st och små 1 €/st.</p>
    <p class="dim">Tryck på en färg så lackas hela bilen om. Ränder och tryck i andra färger blir kvar.</p>
    <div class="row wrap">${LIVIDS.has(S.active) ? `<button class="chip s ${liveryOf(cs) ? '' : 'on'}" data-act="liv-own">Originalfärg</button>` : ''}${PAINTS.map(p => (p.ev ? !S.evPaint?.[p.id] : p.lvl && xpLevel() < p.lvl) ? `<button class="swatch locked" style="--c:${hex(p.rgb)}" disabled title="${p.name} – ${p.ev ? `låses upp i ${byEv(p.ev).name}` : `låses upp på nivå ${p.lvl}`}">🔒</button>` : `<button class="swatch ${cs.paint === p.id && (liveryOf(cs) === 'paint' || !LIVIDS.has(S.active)) ? 'on' : ''}" style="--c:${hex(p.rgb)}" data-act="paint" data-arg="${p.id}" title="${p.name}${p.ev ? ' (event)' : p.lvl ? ' (nivå ' + p.lvl + ')' : ''}"></button>`).join('')}
    <span class="lbl">Nummer (${ CLASS_RULES[insp.cls]?.prefix || '1–999' })</span><input class="num" type="number" min="1" max="999" value="${cs.num}" data-in="num">
    <button class="chip s ${cs.bw !== 'bw' ? 'on' : ''}" data-act="num-bw" data-arg="wb">Svart på vit botten</button>
    <button class="chip s ${cs.bw === 'bw' ? 'on' : ''}" data-act="num-bw" data-arg="bw">Vit på svart botten</button></div>${liveryRow(cs)}`, { ico: '🎨', sub: `${esc(paintOf(cs.paint).name)} · #${numStr}` });
  h += glbPanel(S.active, car.name);
  return h;
}
// Marknad-fliken: allt som går att köpa. Motorer, lådor och trimdelar monteras i den valda bilen (går att byta här uppe).
function market() {
  const cs = activeCar(), car = carById(S.active), insp = currentInsp(), s = insp.spec, ids = Object.keys(S.cars);
  const nu = UPG.filter(u => cs.upg[u.id]).length, REG = Object.values(ENGINES).filter(e => e.reg).length, fwd = s.drv === 'fwd';
  return `<section class="panel mk-top"><span class="kick">MARKNAD</span><h1>Marknad</h1><p class="dim">Allt som går att köpa: bilar, motorer, växellådor och trimdelar. Fäll ut en rubrik för att se utbudet. Motorer, lådor och trimdelar monteras i bilen du har valt.</p>
      <div class="row wrap"><span class="lbl">Monteras i</span>${ids.map(id => `<button class="chip s ${id === S.active ? 'on' : ''}" data-act="car-pick" data-arg="${id}">${esc(carById(id).name)}</button>`).join('')}</div></section>`
    + usedPanel(true) + carsPanel(false)
    + ddPanel('mk-eng', 'Motorer', () => engInner(cs, car, insp, s), { ico: '⚙️', sub: `${REG} motorer i registret + bilmodellens egna · monteras i ${car.name}` })
    + ddPanel('mk-box', 'Växellådor', () => boxInner(cs, car, s), { ico: '🔩', sub: fwd ? `Bara för bakhjulsdrivna bilar – ${car.name} är framhjulsdriven` : `${Object.keys(GEARBOXES).length} lådor · monteras i ${car.name}` })
    + ddPanel('mk-upg', 'Trimdelar', () => upgInner(cs, insp, s), { ico: '🔧', sub: `${UPG.length} delar · ${nu} monterade i ${car.name}` });
}
export function drawCurve(cv) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, cs = activeCar(), s = spec(), k = curve(s);
  let ref, cur, sC;
  if (U.view === 'garage' && U.preview) {
    ref = k; const [uid, lvl] = U.preview;
    const s2 = buildSpec(S.active, { ...cs, upg: { ...cs.upg, [uid]: lvl } }, cs.tune);
    cur = curve(s2); sC = s2;
  } else { ref = curve(stockSpec(S.active)); cur = k; sC = s; }
  const maxR = Math.max(sC.redline, 6500), maxT = Math.max(cur.peakT.T, ref.peakT.T) * 1.15, maxP = Math.max(cur.peakP.P, ref.peakP.P) * 1.15;
  const L = 52, Rr = 52, T = 16, B = 34, x = r => L + (r - 1000) / (maxR - 1000) * (W - L - Rr), yT = t => H - B - t / maxT * (H - T - B), yP = p => H - B - p / maxP * (H - T - B);
  g.clearRect(0, 0, W, H); g.font = '12px ui-monospace, Menlo, monospace'; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = H - B - i / 4 * (H - T - B); g.strokeStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(L, y); g.lineTo(W - Rr, y); g.stroke();
    g.fillStyle = '#ffd400'; g.textAlign = 'right'; g.fillText(Math.round(maxT * i / 4), L - 8, y + 4); g.fillStyle = '#ff6a3d'; g.textAlign = 'left'; g.fillText(Math.round(maxP * i / 4), W - Rr + 8, y + 4);
  }
  g.fillStyle = '#8b939c'; g.textAlign = 'center'; for (let r = 2000; r <= maxR; r += 1000) g.fillText(r, x(r), H - 12);
  const line = (pts, f, col, w, dash) => { g.beginPath(); pts.forEach((p, i) => { const X = x(p.rpm), Y = f(p); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
  line(ref.pts, p => yT(Math.max(0, p.T)), 'rgba(255,255,255,.35)', 1.5, [5, 5]); line(ref.pts, p => yP(Math.max(0, p.P)), 'rgba(255,255,255,.35)', 1.5, [5, 5]);
  line(cur.pts, p => yT(Math.max(0, p.T)), '#ffd400', 3); line(cur.pts, p => yP(Math.max(0, p.P)), '#ff6a3d', 3);
}
// ---------- trimning ----------
export function trim() {
  const cs = activeCar(), t = cs.tune, s = spec(), k = curve(s), rpm = k.peakP.rpm, e = engineAt(s, rpm), f = s.fuel, hasBias = (cs.upg.broms || 0) > 0;
  const bar = (name, v, tot, cls) => `<div class="mep"><span>${name}</span><div><i class="${cls}" style="width:${Math.max(1, Math.abs(v) / tot * 100)}%"></i></div><b>${fmt(v, 2)} bar · ${fmt(v / tot * 100, 1)} %</b></div>`;
  const topV = () => s.redline / (s.gears[s.gears.length - 1] * s.final) / 9.5493 * s.rw * 3.6;
  return tabBar('garage', 'trim') + `<section class="panel"><span class="kick">MOTORSTYRNING</span><h1>Trimningsbänken</h1><p class="dim">Värdena nedan gäller vid effekttoppen ${fmt(rpm)} rpm. Ändringarna sparas direkt på ${carById(S.active).name}.</p>
    <div class="row wrap"><button class="btn small nocaps" data-act="preset" data-arg="power">🔥 Max effekt (λ 0,90 · +3°)</button><button class="btn small ghost nocaps" data-act="preset" data-arg="race">🏁 Balanserad (λ 0,95 · 0°)</button>
      <button class="btn small ghost nocaps" data-act="preset" data-arg="eco">🌱 Snål (λ 1,08 · +2°)</button><button class="btn small ghost nocaps" data-act="preset" data-arg="safe">🛡 Knacksäker (λ 0,86 · −5°)</button></div>
    <div class="sliders">
      <label><span>Luft/bränsle-tal λ <b>${fmt(t.lambda, 2)}</b></span><input type="range" min="0.75" max="1.3" step="0.01" value="${t.lambda}" data-in="lambda"><small>0,75 fet · 0,90 max effekt · 1,00 stökiometrisk · 1,10 bäst ηb</small></label>
      <label><span>Tändläge relativt MBT <b>${t.ign > 0 ? '+' : ''}${fmt(Math.min(t.ign, s.ignMax))}°</b></span><input type="range" min="-15" max="${s.ignMax}" step="1" value="${Math.min(t.ign, s.ignMax)}" data-in="ign"><small>−15° sen och säker · 0° MBT · +${s.ignMax}° tidig${s.ignMax < 10 ? ' (justerbar tändning ger +10°)' : ''}${s.knockCtl && e.ign < t.ign ? ` · knackregleringen backar till ${fmt(e.ign, 1)}°` : ''}</small></label>
      <label><span>Slutväxel <b>${fmt(t.finalScale, 2)}× (${fmt(s.final, 2)})</b></span><input type="range" min="0.85" max="1.2" step="0.01" value="${t.finalScale}" data-in="finalScale"><small>0,85 lång (toppfart) · 1,20 kort (acceleration) · utväxlad toppfart på högsta växeln ${fmt(topV())} km/h</small></label>
      <label class="${hasBias ? '' : 'off'}"><span>Bromsbalans fram <b>${fmt(t.bias * 100)} %</b></span><input type="range" min="0.5" max="0.75" step="0.01" value="${t.bias}" data-in="bias" ${hasBias ? '' : 'disabled'}><small>${hasBias ? 'Mer bak hjälper bilen att svänga in, men bakhjulen låser tidigare.' : 'Kräver Bromsar nivå 1 i Garaget.'}</small></label></div></section>
  <section class="panel"><h2>Bränsle</h2><div class="cards">${FUELS.map(x => { const own = S.fuels.includes(x.id);
    return `<div class="card ${t.fuel === x.id ? 'sel own' : own ? 'own' : ''}"><div class="c-top"><span>${x.short}</span><b>${t.fuel === x.id ? 'AKTIV' : own ? 'ÄGD' : eur(x.price)}</b></div><strong>${x.name}</strong><p>${x.desc}</p>
      <ul><li>Knackgräns ${fmt(x.knock, 1)}</li><li>LHV ${fmt(x.lhv, 1)} MJ/kg · (A/F)s ${fmt(x.afs, 1)}</li><li>Förångningskylning −${x.cool} K</li></ul>
      ${t.fuel === x.id ? '' : own ? `<button class="btn small" data-act="fuel" data-arg="${x.id}">Tanka</button>` : `<button class="btn small" data-act="fuel-buy" data-arg="${x.id}" ${S.money >= x.price ? '' : 'disabled'}>Lås upp (${eur(x.price)})</button>`}</div>`; }).join('')}</div></section>
  <section class="panel g-top"><div class="g-info"><h2>Telemetri vid ${fmt(rpm)} rpm</h2>
      <div class="tiles"><div><span>Effekt</span><b>${fmt(e.P, 1)} kW</b><small>${fmt(e.P * 1.36)} hk</small></div><div><span>Moment</span><b>${fmt(e.T)} Nm</b></div>
        <div><span class="nocaps">Verkningsgrad ηb</span><b>${fmt(e.etab * 100, 1)} %</b></div><div class="${e.margin < 0 ? 'bad' : ''}"><span>Knackmarginal</span><b>${fmt(e.margin, 2)}</b><small>lägsta ${fmt(k.minMargin, 2)}</small></div>
        <div><span>BSFC</span><b>${fmt(e.bsfc)} g/kWh</b></div><div><span>Faktisk A/F</span><b>${fmt(e.af, 1)}</b><small>stök. ${fmt(f.afs, 1)}</small></div>
        <div><span>Laddtryck · Ti</span><b>${e.boost > 0.01 ? fmt(e.boost, 2) + ' bar' : 'Sug'}</b><small>${fmt(e.Ti)} °C · ηV ${fmt(e.etaV * 100)} %</small></div>
        <div class="${k.maxCool > s.cool * 1.25 ? 'bad' : ''}"><span>Kylbehov</span><b>${fmt(k.maxCool)} kW</b><small>kylare ${fmt(s.cool)} kW</small></div></div>
      <p class="${k.minMargin < 0 ? 'warnbox' : 'okbox'}">${f.name} (knackgräns ${fmt(f.knock, 1)}): ${k.minMargin < 0 ? (s.knockCtl ? '⚠ Knackregleringen får backa tändningen – du tappar effekt.' : '⚠ Motorn knackar. Den tappar effekt och tar skada under heatet. Kör fetare, senare tändning eller bättre bränsle.') : '✓ Ingen knack i hela registret.'}</p></div>
    <div class="g-curve"><canvas id="curve" width="640" height="380"></canvas><div class="legend"><span><i class="l1"></i>Moment (Nm)</span><span><i class="l2"></i>Effekt (kW)</span><span><i class="l3"></i>Original</span></div></div></section>
  <section class="panel"><h2>Energiflödet (MEP-kedjan)</h2>
    ${bar('Bränsle (FUELMEP)', e.fuelmep, e.fuelmep, 'f1')}${bar('Förbränt (QMEP)', e.qmep, e.fuelmep, 'f2')}${bar('Oförbränt (CLMEP)', e.clmep, e.fuelmep, 'f6')}${bar('Avgas (ExMEP)', e.exmep, e.fuelmep, 'f3')}${bar('Kylvatten (HTMEP)', e.htmep, e.fuelmep, 'f4')}
    ${bar('Indikerat (IMEPg)', e.imep, e.fuelmep, 'f2')}${bar('Pumpning (PMEP)', e.pmep, e.fuelmep, 'f6')}${bar('Friktion (FMEP)', e.fmep, e.fuelmep, 'f6')}${bar('Broms (BMEP)', e.bmep, e.fuelmep, 'f5')}
    <p class="dim">FUELMEP ${fmt(e.fuelmep, 1)} → QMEP ${fmt(e.qmep, 1)} → IMEPg ${fmt(e.imep, 1)} → BMEP ${fmt(e.bmep, 1)} bar</p></section>`;
}
// ---------- bilinställningar (justeringar gratis; däck och fälgar kostar) ----------
export const TYRE_KEYS = ['press', 'rim', 'width']; // visas under fliken Däck
export const SETUP_UI = [
  ['Kraftfördelning fyrhjulsdrift', 'awdSplit', 25, 65, 1, v => `${v} / ${100 - v}`, 'Andel fram / bak i mittdiffen. Mer bak = bilen svänger in med gasen, mer fram = stabil men understyrd. Bara fyrhjulsdrivna bilar.', 'awd'],
  ['Fjädring', 'spring', 1, 10, 1, v => v <= 3 ? 'mjuk' : v >= 8 ? 'styv' : 'medel', 'Mjukt är bäst på grus och is, styvt på asfalt.'],
  ['Dämpare', 'damper', 1, 10, 1, v => v <= 3 ? 'mjuk' : v >= 8 ? 'hård' : 'medel', 'Hårda dämpare håller bilen stilla på asfalt men studsar på gupp.'],
  ['Däcktryck', 'press', 1.0, 3.0, 0.05, v => fmt(v, 2) + ' bar', '2,0 bar är neutralt. Lägre tryck ger mer grepp på grus men slarvigare styrning, mer slitage och lite mer rullmotstånd. Högre tryck ger skarpare styrning men mindre grepp.'],
  ['Camber', 'camber', -5, 1, 0.1, v => fmt(v, 1) + '°', 'Runt −2° ger mest grepp i kurvorna.'],
  ['Toe fram', 'toeF', -1, 1, 0.05, v => (v > 0 ? '+' : '') + fmt(v, 2) + '° ' + (v > 0 ? 'toe-in' : v < 0 ? 'toe-out' : ''), 'Toe-out ger skarpare instyrning, toe-in stabilitet.'],
  ['Toe bak', 'toeR', -1, 1, 0.05, v => (v > 0 ? '+' : '') + fmt(v, 2) + '°', 'Lite toe-in bak gör bilen stabil; toe-out gör den lös.'],
  ['Markfrigång fram', 'rideF', 5, 30, 1, v => fmt(v) + ' cm', 'Lågt = lägre tyngdpunkt, men skrapar på grus under ca 9 cm.'],
  ['Markfrigång bak', 'rideR', 5, 30, 1, v => fmt(v) + ' cm', ''],
  ['Bakvagnens höjd (rake)', 'rake', -5, 10, 0.5, v => (v > 0 ? '+' : '') + fmt(v, 1) + ' cm', 'Högre bakvagn flyttar grepp framåt → mer överstyrning.'],
  ['Växellåda – spridning', 'gearSpread', 0.8, 1.2, 0.01, v => fmt(v, 2) + '×', '<1 tätare växlar, >1 glesare.'],
  ['Slutväxel', 'finalScale', 0.85, 1.2, 0.01, v => fmt(v, 2) + '×', 'Kort = acceleration, lång = toppfart.'],
  ['Bromskraft', 'brakeF', 0.6, 1.3, 0.01, v => fmt(v * 100) + ' %', ''],
  ['Bromsbalans fram', 'bias', 0.5, 0.75, 0.01, v => fmt(v * 100) + ' %', 'Mer bak gör att bilen svänger in vid inbromsning.'],
  ['Fälgdiameter', 'rim', 20, 60, 1, v => fmt(v) + ' cm', 'Påverkar hjulradien och därmed utväxlingen. Nya fälgar 220 €.'],
  ['Däckbredd', 'width', 5, 60, 1, v => fmt(v) + ' cm', 'Bredare = mer grepp men mer vikt och luftmotstånd. Kräver en ny däcksats.'],
];
export function setup() {
  const cs = activeCar(), t = cs.tune, s = spec(), k = curve(s), car = carById(S.active), chip = (cs.upg.chip || 0) > 0;
  const top = s.redline / (s.gears[s.gears.length - 1] * s.final) / 9.5493 * s.rw * 3.6;
  return tabBar('garage', 'setup') + `<section class="panel"><span class="kick">GARAGE · JUSTERINGARNA ÄR GRATIS</span><h1>Bilinställningar – ${car.name}</h1>
    <div class="pills"><div><span>Effekt</span><b>${fmt(k.hp)} hk</b><small>${s.engName}</small></div><div><span>Vikt</span><b>${fmt(s.mass - 75)} kg</b><small>${fmt(k.kgHp, 1)} kg/hk</small></div>
      <div><span>0–100 km/h</span><b>${fmt(acc(s), 1)} s</b><small>asfalt</small></div><div><span>Greppbegränsad till</span><b>${fmt(spinTo(s, 1.0))} km/h</b><small>på grus – därefter avgör effekten</small></div><div><span>Fart vid varvstopp i högsta</span><b>${fmt(top)} km/h</b></div><div><span>Grepp fram / bak</span><b>${fmt(s.muF * 100)} / ${fmt(s.muR * 100)} %</b><small>${s.tyre}</small></div></div>
    <p class="dim">Fart vid varvstopp per växel (i utväxlingsordning): ${s.gears.map((g, i) => `<b>${s.gearLabels?.[i] ?? i + 1}${s.gearLabels?.[i] === '5' && s.halfGear ? ' (2½)' : ''}:</b> ${fmt(s.redline / (g * s.final) / 9.5493 * s.rw * 3.6)} km/h`).join(' · ')}. Maxeffekt vid ca ${fmt(k.peakP ? k.peakP.rpm : s.redline * 0.85)} rpm.
      ${s.halfGear ? '' : s.cls === 'super' ? '' : ' Tips: 2½-växel på femmans plats (Garage → Utväxling) håller en klen motor på maxeffekt på rakorna.'}</p>
    <div class="row wrap"><button class="btn small ghost" data-act="setup-reset">Återställ standard</button><button class="btn small ghost" data-act="go" data-arg="dack">Däck och fälgar →</button></div></section>
  <section class="panel"><h2>Chassi, växellåda & bromsar</h2><div class="sliders">${SETUP_UI.filter(r => (!r[7] || r[7] === s.drv) && !TYRE_KEYS.includes(r[1])).map(([n, key, lo, hi, st, f, d]) => `<label><span>${n} <b>${f(t[key] ?? (key === 'awdSplit' ? 45 : lo))}</b></span><input type="range" min="${lo}" max="${hi}" step="${st}" value="${t[key] ?? (key === 'awdSplit' ? 45 : lo)}" data-in="su:${key}"><small>${d}</small></label>`).join('')}</div></section>
  <section class="panel"><h2>Chiptrimning</h2><p>${chip ? '✓ Chiptrimmad (+12 % vridmoment).' : 'Omprogrammerad motorstyrning ger ca +12 % vridmoment och effekt.'}</p>
    <div class="row">${chip ? '<button class="btn small ghost" data-act="unmount" data-arg="chip">Återställ originalprogram</button>' : `<button class="btn" data-act="buy" data-arg="chip" ${S.money >= 329 ? '' : 'disabled'}>Chiptrimma (329 €)</button>`}</div></section>`;
}
// Däck och fälgar: däcksatserna (kostar), tryck, fälgdiameter och däckbredd
export function dack() {
  const cs = activeCar(), t = cs.tune, s = spec(), car = carById(S.active);
  return tabBar('garage', 'dack') + `<section class="panel"><span class="kick">GARAGE · DÄCKSATSER OCH FÄLGAR KOSTAR, TRYCKET ÄR GRATIS</span><h1>Däck – ${car.name}</h1>
    <p class="dim">Monterade: <b>${esc(TYRES[t.tyre || 'std']?.name || '')}</b>. Köpta satser ligger kvar i förrådet och kan bytas gratis.</p></section>
  <section class="panel"><h2>Däck</h2><div class="cards">${Object.values(TYRES).map(x => `<div class="card ${t.tyre === x.id ? 'sel own' : ''}"><div class="c-top"><span>GREPP ${fmt(x.grip * 100)} %</span><b>${t.tyre === x.id ? 'MONTERADE' : (cs.tyres || []).includes(x.id) ? 'I FÖRRÅDET' : eur(x.price) + '/sats'}</b></div><strong>${x.name}</strong><p>${x.desc}</p>${t.tyre === x.id ? '' : `<button class="btn small" data-act="tyre" data-arg="${x.id}">Montera</button>`}</div>`).join('')}</div></section>
  <section class="panel"><h2>Tryck, fälgar och däckbredd</h2><div class="sliders">${SETUP_UI.filter(r => (!r[7] || r[7] === s.drv) && TYRE_KEYS.includes(r[1])).map(([n, key, lo, hi, st, f, d]) => `<label><span>${n} <b>${f(t[key] ?? (key === 'awdSplit' ? 45 : lo))}</b></span><input type="range" min="${lo}" max="${hi}" step="${st}" value="${t[key] ?? (key === 'awdSplit' ? 45 : lo)}" data-in="su:${key}"><small>${d}</small></label>`).join('')}</div></section>`;
}
export const ACT_GARAGE = {
  'body-fix'() { const cs = activeCar(); if (cs) { delete cs.look; setBody(cs, 0); } if (U.ev && !U.ev.cm) U.ev.dmg = 0; save(); toast('🔨 Plåtarna är riktade – bilen ser ut som när du köpte den.'); },
  build(a) {
    const b = BUILD.find(x => x.id === a), cs = activeCar();
    if (S.money >= b.price && !cs.build[a]) {
      S.money -= b.price; cs.build[a] = 1; save();
      toast(currentInsp().ok ? '✓ Bilen går nu igenom alkukatsastus!' : `${b.name} klar.`);
    }
  },
  'used-buy'(a) { const o = (S.used?.offers || []).find(x => x.id === a); if (!o || o.sold || !o.cs || S.cars[o.car] || S.money < o.price) return; const c = carById(o.car);
    S.money -= o.price; o.sold = true;
    S.cars[o.car] = { ...JSON.parse(JSON.stringify(o.cs)), used: { year: o.year, km: o.km }, faults: Object.fromEntries(o.faults.map(k => [k, { found: false, fixed: false, sign: Math.random() < 0.5 ? -1 : 1 }])) };
    S.active = o.car; BIL(o.car); save(); toast(`${c.name} (${o.year}) köpt begagnad för ${eur(o.price)}. Kör ett lopp eller låt undersöka den för att se vad som är fel.`); window.scrollTo(0, 0); },
  'skick-all'() { const st = skickState(), dent = st.body > 0 || st.dents > 0; if ((!st.open.length && !dent) || S.money < st.fixAll) return;
    if (dent) ACT_GARAGE['body-fix'](); S.money -= st.fixAll; for (const k of st.open) st.cs.faults[k].fixed = true; save();
    const n = st.open.length; toast(dent && n ? `✓ Plåtarna är riktade och verkstaden lagade ${n} fel (${eur(st.fixAll)}) – bilen är i toppskick.` : n ? `✓ Verkstaden lagade ${n} fel (${eur(st.fixAll)}) – bilen är i toppskick.` : '✓ Plåtarna är riktade – bilen är i toppskick.'); },
  'fault-inspect'() { const cs = activeCar(); if (S.money < 40) return; S.money -= 40; revealFaults(cs, 'Mekanikern hittade'); if (!U.toast) U.toast = 'Mekanikern hittade inga fler fel.'; save(); },
  'fault-fix'(a) { const cs = activeCar(), f = cs?.faults?.[a], F = FAULTS[a]; if (!f || f.fixed || S.money < F.fix) return; S.money -= F.fix; f.fixed = true; save(); toast(`✓ ${F.name} lagat på verkstaden (${eur(F.fix)}).`); },
  'fault-diy'(a) { const cs = activeCar(), f = cs?.faults?.[a], F = FAULTS[a]; if (!f || f.fixed || S.money < F.diy) return; S.money -= F.diy;
    if (Math.random() < F.diyOk) { f.fixed = true; toast(`🔧 Du lagade det själv! ${F.name} är fixat för ${eur(F.diy)}.`); } else toast(`😬 Det gick inte – ${F.name.toLowerCase()} är kvar och delarna (${eur(F.diy)}) är förbrukade. Försök igen eller ta den till verkstaden.`); save(); },
  'sp-take'(a) { const o = sponsorOffers()[+a]; if (!o || S.sponsor) return; S.sponsor = { ...o, left: 3, hits: 0 }; save(); toast(`💼 Kontrakt med ${o.name} – 3 tävlingar.`); },
  'sp-quit'() { S.sponsor = null; save(); },
  'car-buy'(a) {
    const c = carById(a);
    if (S.money >= c.price && !S.cars[a]) {
      S.money -= c.price;
      // Nya bilar levereras alltid i gatskick: ingen störtbur, inget bygge, inga trimdelar. De måste byggas och gå igenom
      // alkukatsastus i garaget (Super-bilar behöver dessutom Super-luokan utrustning) innan första start.
      S.cars[a] = { build: {}, tyres: ['std'], upg: {}, paint: pick(PAINTS.filter(p => !p.lvl)).id, num: 1 + Math.floor(Math.random() * 99), bw: 'wb', katsastusNo: 100 + Math.floor(Math.random() * 890), tune: defaultTune() };
      S.active = a; U.preview = null; BIL(a); save();
      toast(`${c.name} köpt för ${eur(c.price)} i gatskick utan störtbur – bygg den och gå igenom alkukatsastus i garaget innan första start.`);
      window.scrollTo(0, 0);
    }
  },
  // Personliga engångskoder: bara SHA-256-summorna finns i koden, själva koderna vet bara ägaren. Varje kod ger sin summa en gång per sparfil.
  async redeem() { const el = document.getElementById('redeemCode'), v = (el?.value || '').trim().toUpperCase(); if (!v) return;
    let h = ''; try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)); h = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { }
    const amt = { '81afbefeea7f5c78f397572e3cbe5ae098074b53899f6610335cb547e92dfdfb': 20000, '96b73c55ac1fef46e5181e7cad3e7b45b64e61a848f66879f31572350fb6940d': 50000, '37fc61d348006100a72d0db722a1fa6bfdc1c4ad931bdd20a3e39cb6a5042c3d': 10000, '69d6890c77565c4f7c859c5930bf9813f22b88a0b86c6d965e638a7272c3631e': 200000, 'f0241ad2e6d48770c08e94fb6bafd774617739289acec7edd97809e5a22138be': 5000, '64010c57f52f4a850b06022f9b744d1bf379ef2d9687a0e876789caa439e7dbe': 300000 }[h];
    const CARCODE = { '9079674645377aee3ffd02df647575691a6782f06d6163097459355538113d05': { car: 'volvo_v8_super', perks: ['hp3000', 'cool250'] } }[h], PERK = { '483641c3e82bcc15d1fde47f16bbe507dd91ca85953194f017e0cc4fc6418740': ['stage3', 'cool300'] }[h], PERKNAME = { stage3: 'Stage 3 (dubbel effekt)', cool300: '300 kW kylare' };
    if (CARCODE) { S.redeemed = S.redeemed || []; if (S.redeemed.includes(h)) { toast('Koden är redan inlöst.'); render(); return; }
      const id = CARCODE.car, c = carById(id); if (!S.cars[id]) S.cars[id] = { build: { strip: 1, cage: 1, seat: 1, net: 1, switch: 1 }, tyres: ['std', 'ccplus'], upg: { superkit: 1 }, paint: pick(PAINTS).id, num: 1 + Math.floor(Math.random() * 99), bw: 'wb', katsastusNo: 100 + Math.floor(Math.random() * 890), tune: { ...defaultTune(), tyre: 'ccplus' } };
      const cs = S.cars[id]; cs.perks = { ...(cs.perks || {}) }; for (const k of CARCODE.perks) cs.perks[k] = 1; S.active = id; S.redeemed.push(h); BIL(id); save();
      toast(`🎁 ${c.name}: 3000 hk och 250 kW kylare – står i garaget som aktiv bil!`); render(); return; }
    if (PERK) { const cs = activeCar(); if (!cs) { toast('Köp en bil först – koden läggs på den aktiva bilen.'); render(); return; }
      S.redeemed = S.redeemed || []; if (S.redeemed.includes(h)) { toast('Koden är redan inlöst.'); render(); return; }
      S.redeemed.push(h); cs.perks = { ...(cs.perks || {}) }; for (const k of PERK) cs.perks[k] = 1; BIL(S.active); save(); toast(`${PERK.map(k => PERKNAME[k]).join(' och ')} monterat på ${carById(S.active).name}!`); render(); return; }
    if (!amt) { toast('Ogiltig kod.'); render(); return; }
    S.redeemed = S.redeemed || []; if (S.redeemed.includes(h)) { toast('Koden är redan inlöst.'); render(); return; }
    S.redeemed.push(h); PAY_KOD(amt); save(); toast(`+${eur(amt)} insatt!`); render(); },
  'drv-set'(a) { const cs = activeCar(), s = buildSpec(S.active, cs, cs.tune), cur = drvNow(cs, s), cost = drvCost(cs, s, a); if (!DRV_LABEL[a] || a === cur || S.money < cost) return;
    if (a === 'awd' && !cs.awdKit && !(currentInsp().cls === 'super' || currentInsp().cls === 'supersenior' || s.superReady)) return;
    S.money -= cost; if (a === 'awd') { cs.upg.awd = 1; delete cs.awdKit; } else { if (cs.upg.awd) { delete cs.upg.awd; cs.awdKit = 1; } if ((cs.drv || s.baseDrv) !== a) { if (a === s.baseDrv) delete cs.drv; else cs.drv = a; } }
    U.preview = null; save(); toast({ fwd: '🔧 Framhjulsdrift – bilen tävlar i Vetari (Super-bilar stannar i Super).', rwd: '🔧 Bakhjulsdrift med kardanaxel – bilen tävlar i Kardaani (Super-bilar stannar i Super).', awd: '🔧 Fyrhjulsdrift monterad – bara tillåten i Super.' }[a]); },
  'drv-conv'(a) { const cs = activeCar(), s = buildSpec(S.active, cs, cs.tune), cv = DRV_CONV[a]; if (!cv || (cs.drv || s.baseDrv) === a || S.money < cv.price) return;
    S.money -= cv.price; if (a === s.baseDrv) delete cs.drv; else cs.drv = a; save(); toast(a === 'fwd' ? '🔧 Ombyggd till framhjulsdrift – bilen tävlar nu i Vetari.' : '🔧 Ombyggd till bakhjulsdrift med kardanaxel – bilen tävlar nu i Kardaani.'); },
  'car-pick'(a) { if (S.cars[a]?.mkAd) { toast('Bilen ligger ute på Marketplace – ta bort annonsen först om du vill köra med den.'); return; } if (S.cars[a]) { S.active = a; U.preview = null; if (U.dd) U.dd['g-mycars'] = false; save(); window.scrollTo(0, 0); } }, // Mina bilar fälls ihop som en rullgardin
  'eng-pick'(a) {
    const cs = activeCar();
    if (ENGINES[a]) { cs.eng = a; save(); toast(`Monterade ${ENGINES[a].name}!`); }
  },
  'box-pick'(a) { const cs = activeCar(); if (!a || (cs.ownedBoxes || []).includes(a)) { cs.box = a || ''; save(); toast(a ? `Monterade ${GEARBOXES[a].name}!` : 'Originallådan sitter i igen.'); } },
  'box-buy'(a) { const cs = activeCar(), b = GEARBOXES[a]; if (!b) return; const cost = b.price + (b.fee || 0); if (S.money < cost) return;
    S.money -= cost; cs.ownedBoxes = [...new Set([...(cs.ownedBoxes || []), a])]; cs.box = a; save(); toast(`🔧 ${b.name} är monterad!`); },
  'eng-buy'(a) {
    const cs = activeCar(), eDef = ENGINES[a], cost = (eDef?.price || 0) + (eDef?.fee || 0);
    if (eDef && S.money >= cost) {
      S.money -= cost;
      cs.ownedEngs = cs.ownedEngs || [carById(S.active).defaultEng];
      if (!cs.ownedEngs.includes(a)) cs.ownedEngs.push(a);
      cs.eng = a;
      save();
      toast(`🔧 Motorbyte klart: ${eDef.name} sitter nu under huven!`);
    }
  },
  paint(a) { const cs = activeCar(); cs.paint = a; cs.liv = LIVIDS.has(S.active) ? 'paint' : null; save(); }, // en vald färg lackar alltid om bilen
  'liv-own'() { activeCar().liv = null; save(); }, // tillbaka till bilens egen dekor
  'glb-rot'() { glbEdit(r => { r.rot = ((r.rot || 0) + 1) % 4; }); return false; },
  'glb-flip'() { glbEdit(r => { r.flip = !r.flip; }); return false; },
  'glb-pm'(a) { glbEdit(r => { r.paintMat = a || ''; r.paint = true; }); return false; },
  'glb-paint'() { glbEdit(r => { r.paint = r.paint === false; }); return false; },
  'glb-del'() { deleteCustomModel(S.active).then(() => { delete U.glb[S.active]; U.glbV = (U.glbV || 0) + 1; U.toast = 'Modellen är borttagen – den inbyggda karossen används igen.'; render(); }); return false; },
  tyre(a) { const cs = activeCar(), ty = TYRES[a]; cs.tyres = cs.tyres || ['std'];
    if (!cs.tyres.includes(a)) { if (S.money < ty.price) { toast(`En sats ${ty.name} kostar ${eur(ty.price)}.`); return; } S.money -= ty.price; cs.tyres.push(a); toast(`Ny sats ${ty.name} monterad (${eur(ty.price)}).`); }
    cs.tune.tyre = a; save(); },
  'setup-reset'() { const t = activeCar().tune; Object.assign(t, SETUP_DEF, { finalScale: 1, bias: 0.70, rim: t.rim, width: t.width, tyre: t.tyre }); save(); },
  'num-bw'(a) { activeCar().bw = a; save(); },
  buy(a) {
    const u = UPG.find(x => x.id === a), cs = activeCar(), lvl = cs.upg[a] || 0, L = u.levels[lvl];
    if (u.needsDriven === 'rear' && spec().drv === 'fwd') { toast('4-link passar bara bakhjuls- eller fyrhjulsdrivna bilar.'); return; }
    if (L && S.money >= L.price) { S.money -= L.price; cs.upg[a] = lvl + 1; U.preview = null; save(); toast(`${L.name} monterad.`); }
  },
  unmount(a) {
    const cs = activeCar();
    if (cs.upg[a]) { delete cs.upg[a]; if (a === 'awd') cs.awdKit = 1; save(); toast(a === 'awd' ? 'Fyrhjulsdriften är avmonterad och ligger i förrådet.' : 'Delen har plockats av.'); }
  },
  pv(a) { const [u, l] = a.split(':'); U.preview = [u, +l]; U.gTab = 'garage'; (U.dd ||= {})['g-card'] = true; setTimeout(() => document.querySelector('.pvbox')?.scrollIntoView({ block: 'center' }), 0); }, // förhandsvisningen syns i Garage-fliken
 'pv-off'() { U.preview = null; },
  preset(a) { const t = activeCar().tune, P = { power: [0.90, 3], race: [0.95, 0], eco: [1.08, 2], safe: [0.86, -5] }[a]; t.lambda = P[0]; t.ign = P[1]; save(); },
  fuel(a) { if (S.fuels.includes(a)) { activeCar().tune.fuel = a; save(); } },
  'fuel-buy'(a) { const f = fuelById(a); if (S.money >= f.price && !S.fuels.includes(a)) { S.money -= f.price; S.fuels.push(a); activeCar().tune.fuel = a; save(); } },
};
