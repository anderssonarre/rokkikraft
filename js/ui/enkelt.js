// Det enkla garaget: är bilen redo?, vad är bilen bra på?, uppgradera med vanliga ord och färdiga inställningar för underlaget.
// Alla detaljer (motorstyrning, chassi, växellådor …) finns kvar i sina egna vyer (js/ui/garage.js).
import { BUILD, UPG } from '../data.js';
import { buildSpec, carById, checkInspection, curve, fmt, SETUP_DEF } from '../engine.js';
import { S, save, activeCar } from '../state.js';
import { U, acc, currentInsp, ddPanel, dd, eur, spec, tabBar, toast } from './core.js';
import { skickState } from './garage.js';

export const BYGG = { strip: ['🧹', 'Töm och täta bilen'], cage: ['🛡️', 'Störtbur'], seat: ['💺', 'Stol, bälten och nackskydd'], net: ['🕸️', 'Nät i förardörren'], switch: ['📋', 'Besiktning och nummer'] };
// allt som behövs för att veta om bilen får och bör starta
export function readyState() {
  const cs = activeCar(); if (!cs) return { ok: false, missing: [], issues: [], cost: 0 }; const insp = currentInsp(), missing = BUILD.filter(b => !cs.build?.[b.id]), cost = missing.reduce((a, b) => a + b.price, 0), st = skickState();
  return { ok: insp.ok, insp, missing, cost, can: S.money >= cost, issues: insp.issues.filter(x => !x.startsWith('Saknar besiktningspunkt')), broken: st.body >= 15 || st.open.length > 0, fixAll: st.fixAll, st };
}
const rad = (ok, ico, t, s, btn = '') => `<div class="rd ${ok ? 'ok' : 'no'}"><i>${ok ? '✓' : ico}</i><span><b>${t}</b><small>${s}</small></span>${btn}</div>`;
const knapp = (act, arg, txt, ok = true, c = '') => `<button class="btn small ${c}" data-act="${act}" data-arg="${arg}" ${ok ? '' : 'disabled'}>${txt}</button>`;
export function readyPanel() {
  const R = readyState(), best = bestUpg(), all = R.ok && !R.broken && !R.st.body && !R.st.dents;
  return `<section class="panel redo ${all ? 'klar' : ''}"><h2>${R.ok ? 'Bilen är redo att tävla' : 'Bilen är inte redo än'}</h2>
    ${rad(!R.missing.length, '🛡️', 'Säkerhet', R.missing.length ? `${BUILD.length - R.missing.length} av ${BUILD.length} delar klara${R.can ? '' : ` · du saknar ${eur(R.cost - S.money)}`}` : 'Bur, stol, bälten och besiktning är klara', R.missing.length ? knapp('bygg-allt', '', `Fixa allt · ${eur(R.cost)}`, R.can) : '')}
    ${R.issues.map(x => rad(false, '⚠️', 'Regler', x, /ålder|kön|Inställningar/i.test(x) ? knapp('go', 'settings', 'Ändra', true, 'ghost') : '')).join('')}
    ${rad(!R.broken && !R.st.body && !R.st.dents, '🔧', 'Skick', R.st.body || R.st.dents || R.st.open.length ? [R.st.body ? `${R.st.body} % plåtskador` : '', R.st.open.length ? `${R.st.open.length} fel att laga` : ''].filter(Boolean).join(' · ') || 'Bucklor i plåten' : R.st.hidden ? 'Inga kända fel – kan ha dolda fel' : 'Bilen är hel', R.st.body || R.st.dents || R.st.open.length ? knapp('skick-all', '', R.st.fixAll ? `Laga allt · ${eur(R.st.fixAll)}` : 'Laga gratis', S.money >= R.st.fixAll) : R.st.hidden ? knapp('go', 'skick', 'Undersök', true, 'ghost') : '')}
    ${best ? rad(false, best.D[0], 'Bästa köpet nu', `<span>${best.D[1]}</span>: ${best.fx.slice(0, 2).join(' · ')}`, knapp('buy', best.u.id, `Köp · ${eur(best.L.price)}`)) : ''}
    ${R.missing.length ? dd('g-bygg', 'Visa säkerhetsdelarna', () => `<div class="bygg">${BUILD.map(b => { const cs = activeCar(), done = cs.build[b.id], lock = b.req && !cs.build[b.req]; return rad(done, BYGG[b.id][0], BYGG[b.id][1], done ? 'Klar' : lock ? `Först: ${BYGG[b.req][1]}` : eur(b.price), done || lock ? '' : knapp('build', b.id, 'Köp', S.money >= b.price)); }).join('')}</div>`) : ''}</section>`;
}
// vad bilen är bra på: fyra staplar i stället för siffror (0–100 jämfört med spelets vanliga rokkibilar)
const cl = v => Math.max(4, Math.min(100, Math.round(v)));
export function barVals(s) { const k = curve(s); return [['Fart', cl((k.hp - 60) / 2.6), `${fmt(k.hp)} hk`], ['Acceleration', cl((14 - acc(s)) / 10 * 100), `0–100 på ${fmt(acc(s), 1)} s`], ['Grepp', cl(((s.muF + s.muR) / 2 * s.mu - 0.6) / 0.75 * 100), `${fmt((s.muF + s.muR) / 2 * s.mu * 100)} %`], ['Tålighet', cl((1.5 - s.dmg) / 1.1 * 100), s.dmg < 0.6 ? 'Mycket stark' : s.dmg < 0.9 ? 'Förstärkt' : s.dmg > 1.1 ? 'Skör' : 'Vanlig']]; }
export const barsPanel = () => `<section class="panel bars">${barVals(spec()).map(([n, v, t]) => `<div><span>${n}</span><i><u data-w="${v}"></u></i><b>${t}</b></div>`).join('')}</section>`;

// ---------- uppgradera ----------
const DEL = {
  chip: ['💻', 'Motorprogram', 'Ny motorstyrning ger mer kraft i alla varv.', 0], insug: ['🌬️', 'Luftintag', 'Motorn andas lättare och orkar mer.', 0], kam: ['⚙️', 'Kamaxel', 'Mer kraft på höga varv.', 0], avgas: ['💨', 'Avgassystem', 'Avgaserna kommer ut lättare och motorn orkar mer.', 0],
  turbo: ['🌀', 'Turbo', 'Trycker in mer luft och ger mycket mer kraft.', 0], ic: ['❄️', 'Laddluftkylare', 'Kyler luften från turbon så att motorn orkar mer.', 0], vaxel: ['🔩', 'Kortare växlar', 'Snabbare ut ur kurvorna, lite lägre toppfart.', 0], rokkivaxel: ['🔗', 'Extra växel för grus', 'En växel mellan tvåan och trean håller motorn på rätt varv.', 0], vikt: ['🪶', 'Lättare kaross', 'En lättare bil är snabbare överallt.', 0],
  dack: ['🛞', 'Bättre gummi', 'Mer grepp i kurvorna. Gör ofta mest nytta.', 1], fjad: ['🪜', 'Fjädring', 'Håller däcken i marken på guppiga banor.', 1], broms: ['🛑', 'Bromsar', 'Du kan bromsa senare inför kurvorna.', 1], diff: ['🔄', 'Diffspärr', 'Båda drivhjulen drar, så du kommer snabbare ur kurvorna.', 1], fourlink: ['🧷', 'Stabil bakaxel', 'Bakaxeln hålls på plats när du gasar.', 1],
  kyl: ['💧', 'Kylning', 'Motorn blir inte för varm i långa lopp.', 2], skydd: ['🛡️', 'Krockskydd', 'Bilen tar mindre skada i smällar.', 2], styr: ['🎛️', 'Motorskydd', 'Motorn kan ställas hårdare utan att ta skada.', 2], superkit: ['🅂', 'Super-utrustning', 'Behövs för att tävla i Super-klassen.', 2],
};
const GRP = [['🚀 Snabbare', 'Mer kraft och mindre vikt'], ['🧲 Bättre grepp', 'Snabbare genom kurvorna'], ['🛡️ Håller längre', 'Mindre skador och svalare motor']];
let MEM = { key: '', L: [] };
// alla uppgraderingar för den valda bilen: nästa steg, vad det ger och om det är tillåtet
export function upgList() {
  const cs = activeCar(); if (!cs) return []; const key = JSON.stringify([S.active, cs, S.driverCls]); if (MEM.key === key) return MEM.L;
  const insp = checkInspection(S.active, cs, S.driverCls), s = insp.spec, k = curve(s), a0 = acc(s), n0 = insp.issues.length, L = [];
  for (const u of UPG) { const D = DEL[u.id]; if (!D) continue; const lvl = cs.upg[u.id] || 0, N = u.levels[lvl]; if (!N) { L.push({ u, D, lvl, max: 1, fx: [], score: 0 }); continue; }
    if (u.needsTurbo && !(s.boost > 0)) { L.push({ u, D, lvl, L: N, no: 'Kräver turbo', fx: [], score: 0 }); continue; } if (u.needsDriven === 'rear' && s.drv === 'fwd') { L.push({ u, D, lvl, L: N, no: 'Bara för bakhjulsdrivna bilar', fx: [], score: 0 }); continue; }
    const c2 = { ...cs, upg: { ...cs.upg, [u.id]: lvl + 1 } }, i2 = checkInspection(S.active, c2, S.driverCls); if (i2.issues.length > n0 || (i2.spec.cls !== s.cls && u.id !== 'superkit')) { L.push({ u, D, lvl, L: N, no: 'Inte tillåten i din klass', fx: [], score: 0 }); continue; }
    const s2 = i2.spec, k2 = curve(s2), fx = [], d = (v, t, dec = 0) => { if (Math.abs(v) >= (dec ? 0.05 : 0.5)) fx.push(`${v > 0 ? '+' : '−'}${fmt(Math.abs(v), dec)} ${t}`); };
    const mu = v => (v.muF + v.muR) / 2 * v.mu, da = a0 - acc(s2), dm = (mu(s2) / mu(s) - 1) * 100; d(k2.hp - k.hp, 'hk'); d(s2.mass - s.mass, 'kg'); d(dm, '% grepp'); d((s2.brake / s.brake - 1) * 100, '% bromsar'); d(s2.cool - s.cool, 'kW kylning'); d((s2.dmg / s.dmg - 1) * 100, '% skador'); if (da > 0.05) fx.push(`0–100 ${fmt(da, 1)} s snabbare`); if (!fx.length) fx.push(u.id === 'fjad' ? 'Stadigare på gupp' : u.id === 'diff' ? 'Bättre fäste ur kurvorna' : u.id === 'fourlink' ? 'Stadigare på gasen' : u.id === 'superkit' ? 'Öppnar Super-klassen' : u.id === 'rokkivaxel' ? 'Rätt varv på rakorna' : 'Säkrare motor');
    const hot = k.maxCool > s.cool * 1.1, gain = Math.max(0, da) * 10 + Math.max(0, dm) * 1.1 + ({ diff: 5, fjad: 5, fourlink: 5, broms: 3, rokkivaxel: 2, skydd: 3 }[u.id] || 0) + (u.id === 'kyl' && hot ? 9 : 0);
    L.push({ u, D, lvl, L: N, fx, score: gain / Math.sqrt(N.price + 60) }); }
  MEM = { key, L }; return L;
}
export function bestUpg() { return upgList().filter(x => x.L && !x.no && x.score > 0 && x.L.price <= S.money).sort((a, b) => b.score - a.score)[0] || null; }
const dots = (n, m) => `<span class="dots" aria-label="${n}/${m}">${Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
function upCard(x, best) { const ok = S.money >= (x.L?.price || 0);
  return `<div class="upc ${x.max ? 'max' : ''} ${best ? 'best' : ''}">${best ? '<em>Bäst för pengarna</em>' : ''}<i>${x.D[0]}</i><div><b>${x.D[1]}</b>${dots(x.lvl, x.u.levels.length)}<p>${x.D[2]}</p>${x.fx.length ? `<span class="fx">${x.fx.map(f => `<u>${f}</u>`).join('')}</span>` : ''}</div>${x.max ? '<span class="lock">Klar</span>' : `<button class="btn small" data-act="buy" data-arg="${x.u.id}" ${ok ? '' : 'disabled'}>${eur(x.L.price)}</button>`}</div>`; }
export function uppgradera() {
  const L = upgList(), best = bestUpg(), no = L.filter(x => x.no), nm = carById(S.active).name;
  return tabBar('garage', 'uppgradera') + `<section class="panel upph"><h1>Uppgradera</h1><p class="dim">Tryck på priset så köps delen och monteras direkt på ${nm}. Prickarna visar hur långt du har kommit.</p></section>${barsPanel()}`
    + GRP.map(([t, s], g) => { const G = L.filter(x => x.D[3] === g && !x.no).sort((a, b) => !!a.max - !!b.max || b.score - a.score); return G.length ? `<section class="panel upg"><h2>${t}</h2><p class="dim">${s}</p>${G.map(x => upCard(x, x === best)).join('')}</section>` : ''; }).join('')
    + (no.length ? ddPanel('u-no', 'Passar inte bilen eller klassen', () => no.map(x => `<div class="upc no"><i>${x.D[0]}</i><div><b>${x.D[1]}</b><p>${x.no}</p></div></div>`).join(''), { ico: '🚫', sub: `${no.length} delar` }) : '')
    + `<section class="panel"><div class="tiles2"><button class="tile" data-act="go" data-arg="marknad"><i>🏎️</i><span><b>Byt motor eller låda</b><small>I butiken, med alla detaljer</small></span></button><button class="tile" data-act="go" data-arg="dack"><i>🛞</i><span><b>Däcksatser</b><small>Olika däck för olika banor</small></span></button></div></section>`;
}

// ---------- färdiga inställningar för underlaget ----------
const SNABB = { grus: { spring: 4, damper: 4, press: 1.7, rideF: 10, rideR: 10, camber: -2 }, asfalt: { spring: 7, damper: 7, press: 1.9, rideF: 9, rideR: 9, camber: -2 }, is: { spring: 3, damper: 4, press: 1.6, rideF: 10, rideR: 10, camber: -2 } };
export const snabbNu = () => { const t = activeCar()?.tune || {}; return Object.keys(SNABB).find(k => Object.entries(SNABB[k]).every(([a, v]) => Math.abs((t[a] ?? 0) - v) < 0.001)) || (Object.keys(SNABB.grus).every(a => t[a] === SETUP_DEF[a]) ? 'std' : ''); };
export const snabbRad = () => { const n = snabbNu(); return `<section class="panel snabb"><h2>Ställ in bilen för</h2><div class="seg">${[['grus', '🟤 Grus'], ['asfalt', '⚫ Asfalt'], ['is', '❄️ Is'], ['std', 'Standard']].map(([k, t]) => `<button class="${n === k ? 'on' : ''}" data-act="snabb-set" data-arg="${k}">${t}</button>`).join('')}</div><p class="dim">${n && n !== 'std' ? 'Fjädring, höjd och däcktryck är inställda för underlaget. Det är gratis att byta.' : 'Gratis. Fjädring, höjd och däcktryck ställs in åt dig.'}</p></section>`; };

export const ACT_ENKELT = {
  'bygg-allt'() { const cs = activeCar(), R = readyState(); if (!cs || !R.missing.length || !R.can) return; for (const b of R.missing) { S.money -= b.price; cs.build[b.id] = 1; } save(); toast(currentInsp().ok ? '✓ Klart! Bilen är besiktad och får tävla.' : '✓ Säkerhetsdelarna är monterade.'); },
  'snabb-set'(a) { const t = activeCar().tune, P = SNABB[a] || Object.fromEntries(Object.keys(SNABB.grus).map(k => [k, SETUP_DEF[k]])); Object.assign(t, P); save(); toast({ grus: '🟤 Bilen är inställd för grus.', asfalt: '⚫ Bilen är inställd för asfalt.', is: '❄️ Bilen är inställd för is.' }[a] || 'Originalinställningarna är tillbaka.'); },
  proffs() { S.settings.proffs = !S.settings.proffs; save(); },
};
