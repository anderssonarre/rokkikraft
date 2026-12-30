// Gemensamma hjälpfunktioner och UI-tillstånd (U) som alla vyer delar.
// (Del av menysystemet – se js/ui.js för render() och åtgärderna.)
import { PAINTS, CAREER, CLASSES, clsReq } from '../data.js';
import { buildSpec, curve, defaultTune, fmt, checkInspection } from '../engine.js';
import { S, activeCar } from '../state.js';
import { accel0100, DRV } from '../race.js';

export const app = () => document.getElementById('app');
// Valutan heter rokkiraha och skrivs med ett litet r. Tecknet är U+1D5CB (inte bokstaven r), så att det förblir litet också på knappar och
// rubriker som visas med versaler; formen kommer ur assets/font/rokkiraha.woff2.
export const eur = v => fmt(Math.round(v)) + ' 𝗋';
export const paintOf = id => (PAINTS.find(p => p.id === id) || PAINTS[0]);
export const hex = rgb => '#' + rgb.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const U = { view: 'menu', quick: { track: 'tammisaari', laps: 3, opp: 5, ai: 75, joker: 1 }, ev: null, preview: null, race: null, toast: '' };
// Hastighet upp till vilken drivhjulen spinner (greppbegränsat) – över den begränsas accelerationen av effekten: v = P·η / (μ·Fz_drivaxel)
export const spinTo = (sp, mu) => { const k = curve(sp), d = DRV[sp.drv] || DRV.rwd, axle = (sp.drv === 'awd' ? 1 : sp.drv === 'fwd' ? sp.front : 1 - sp.front) * d.trac, g = (sp.drv === 'awd' ? Math.min(sp.muF, sp.muR) : sp.drv === 'fwd' ? sp.muF : sp.muR) || 1;
  return Math.round(k.hp * 735.5 * 0.88 * d.drive / (mu * g * sp.mass * 9.81 * axle * 0.9) * 3.6); };
export const accC = {};
export const acc = sp => { const k = JSON.stringify([sp.id, sp.engId, sp.mass, sp.tqS, sp.muF, sp.rw, sp.gears, sp.final, sp.drv]); return accC[k] ??= accel0100(sp); };
export const spec = (id = S.active) => buildSpec(id, S.cars[id], S.cars[id]?.tune);
export const stockSpec = id => buildSpec(id, { build: { strip: 1, cage: 1, seat: 1, net: 1, switch: 1 }, upg: {} }, defaultTune());
// Bilens eget namn (Garage) och modellnamnet
export const carNick = id => (S.cars[id]?.nick || '').trim();
export const drvAge = () => S.settings.age ?? null, drvSex = () => S.settings.sex || null;
export const clsBlock = cls => clsReq(cls, drvAge(), drvSex()); // null = får köras
// Besiktning + förarkrav: en klass som föraren inte uppfyller (ålder/kön) gör att bilen inte får starta.
export const currentInsp = () => { const i = checkInspection(S.active, activeCar(), S.driverCls), why = clsBlock(i.cls); if (why) { i.issues = [why, ...i.issues]; i.ok = false; i.drvBlock = why; } return i; };
// Klassknapparna (Karriär och Garage): klasser som föraren inte uppfyller visas låsta med orsaken.
export function clsChips(autoLbl) {
  const autoCls = checkInspection(S.active, activeCar(), 'auto').cls;
  return ['auto', 'super', 'junior', 'lady', 'senior', 'supersenior'].map(c => { const why = clsBlock(c === 'auto' ? autoCls : c), lbl = c === 'auto' ? autoLbl : CLASSES[c];
    return why ? `<button class="chip locked" disabled title="${why}">🔒 ${lbl}</button>` : `<button class="chip ${S.driverCls === c ? 'on' : ''}" data-act="drv-cls" data-arg="${c}">${lbl}</button>`; }).join('');
}
export const drvNote = () => { const a = drvAge(), x = drvSex(); return a == null && !x ? `<div class="row" style="margin-top:6px"><span class="dim">Ställ in ålder och kön så visas bara de klasser du får köra.</span><button class="btn small ghost" data-act="go" data-arg="settings">⚙ Inställningar</button></div>` : ''; };
// Väljer första tillåtna klassen om den valda inte längre passar föraren (efter ändrad ålder/kön).
export function fixDrvCls() { if (!activeCar()) return; const cur = checkInspection(S.active, activeCar(), S.driverCls).cls; if (!clsBlock(cur)) return;
  const auto = checkInspection(S.active, activeCar(), 'auto').cls; if (!clsBlock(auto)) { S.driverCls = 'auto'; return; }
  const ok = ['junior', 'lady', 'senior', 'super', 'supersenior'].find(c => !clsBlock(c)); if (ok) S.driverCls = ok; }
export const levelPts = li => CAREER[li].events.reduce((a, e) => a + (S.career.res[e.id]?.pts || 0), 0);
export const levelOpen = li => li === 0 || levelPts(li - 1) >= CAREER[li].need;
export const topLevel = () => { let t = 0; CAREER.forEach((l, i) => { if (levelOpen(i)) t = i; }); return t; };
export const toast = t => { U.toast = t; };
export const TOD = [['morgon', '🌅 Morgon'], ['dag', '☀️ Dag'], ['kvall', '🌇 Kväll'], ['skymning', '🌆 Skymning']];
export const TOD_EV = [...TOD, ['natt', '🌙 Natt']]; // natt finns bara i eventen
export const WEATHER = [['sol', '☀️ Sol'], ['mulet', '☁️ Mulet'], ['regn', '🌧 Regn'], ['dimma', '🌫 Dimma'], ['sno', '🌨 Snöfall']];
// Sääntökirja s. 8: "Kilpailunumerot sijoitetaan takasivulaseihin (ovessa olevat numerot eivät ole sallittu)...
// Kilpailunumerot oltava mustat valkoisella pohjalla tai valkoiset mustalla pohjalla."
export const plate = (numStr, col, bw = 'wb') => {
  const bg = bw === 'bw' ? '#111315' : '#f6f5f0';
  const fg = bw === 'bw' ? '#f6f5f0' : '#111315';
  return `<svg viewBox="0 0 220 155" class="plate" aria-hidden="true">
    <rect x="8" y="10" width="204" height="135" rx="14" fill="${col}"/>
    <path d="M24 22 L196 22 L204 128 L16 128 Z" fill="#18222c" stroke="#0d1318" stroke-width="3"/>
    <rect x="42" y="32" width="136" height="84" rx="6" fill="${bg}"/>
    <text x="110" y="96" text-anchor="middle" font-size="60" font-weight="900" font-family="Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif" fill="${fg}">${numStr}</text>
    <text x="110" y="140" text-anchor="middle" font-size="10" font-weight="700" fill="#111" opacity="0.85">TAKASIVULASI ≥ 20 CM (EJ PÅ DÖRR)</text>
  </svg>`;
};
export function stats() { if (!S.stats) S.stats = { sec: 0, races: 0, wins: 0, tracks: {} }; return S.stats; }
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const netName = () => (S.name && S.name !== 'Du' ? S.name : 'Förare').slice(0, 20);
// Utfällbara rubriker (dropdown-flikar) för menyer med mycket innehåll. Öppet/stängt sparas i U.dd så att läget står kvar när sidan
// ritas om, och innehållet byggs bara när rubriken är öppen (body kan vara en funktion). Knappen växlar via åtgärden 'dd' i js/ui.js.
export function dd(key, title, body, { open = false, sub = '', ico = '' } = {}) {
  const o = U.dd?.[key] ?? open;
  return `<div class="dd ${o ? 'open' : ''}"><button class="dd-h" data-act="dd" data-arg="${key}" aria-expanded="${o}">${ico ? `<span class="dd-i">${ico}</span>` : ''}<span class="dd-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><i class="dd-c" aria-hidden="true"></i></button>${o ? `<div class="dd-b">${typeof body === 'function' ? body() : body}</div>` : ''}</div>`;
}
export const ddPanel = (key, title, body, o = {}) => `<section class="panel ddp ${o.cls || ''}"${o.id ? ` id="${o.id}"` : ''}>${dd(key, title, body, o)}</section>`;
// Flikar överst i vyer som hör ihop (Garage, Säsong, Online). Varje flik är en egen vy, så knapparna navigerar med 'go'.
export const TABS = {
  garage: () => { const n = Object.keys(S.cars).length; return [['garage', '🚗', 'Min bil', `${n} ${n === 1 ? 'bil' : 'bilar'} i garaget`], ['uppgradera', '⬆️', 'Uppgradera', 'Gör bilen snabbare'], ['skick', '🔧', 'Laga', 'Skador och fel'], ['marknad', '🛒', 'Butik', 'Bilar, motorer och lådor']]; },
  sasong: () => [['sasong', '📆', 'Säsongen', 'Lördag 12–18 · söndag 18–24 varje dag'], ['sastab', '📊', 'Poängställning', 'Alla spelares poäng per klass'], ['pokaler', '🏆', 'Pokaler', `${(S.trophies || []).length} st i hyllan`]],
  online: () => [['online', '🌐', 'Rum', 'Kör mot kompisar'], ['top', '🌍', 'Topplista', 'Speltid, segrar och banrekord för alla']],
};
// garagets finjusteringar ligger i en mindre rad under huvudflikarna
const SUB = { garage: [['dack', 'Däck'], ['setup', 'Chassi'], ['trim', 'Motor'], ['mplace', 'Spelarmarknad']] };
export const tabBar = (group, cur) => { const T = TABS[group](), S2 = SUB[group]; return `<nav class="gtabs n${T.length}">${T.map(([arg, ico, nm, sub]) => `<button class="gtab ${cur === arg ? 'on' : ''}" data-act="go" data-arg="${arg}"><span class="gt-i">${ico}</span><span class="gt-t"><b>${nm}</b><small>${sub}</small></span></button>`).join('')}</nav>${S2 ? `<nav class="subtabs"><span>Finjustera</span>${S2.map(([a, n]) => `<button class="${cur === a ? 'on' : ''}" data-act="go" data-arg="${a}">${n}</button>`).join('')}</nav>` : ''}`; };

export const SPARRTXT = 'Rokkivakten har stoppat tre fuskförsök. Online, topplistor och Marketplace är stängda på den här enheten i ett dygn.';
