// Navigeringen: menyraden längst ner, "Tävla" (välj läge) och kortet "Nästa steg" på startsidan, som alltid visar vad man kan göra härnäst.
import { CAREER, BUILD, TRACKS } from '../data.js';
import { S, activeCar, save } from '../state.js';
import { U, currentInsp, esc, eur, levelPts, stats, topLevel, carNick } from './core.js';
import { carById } from '../engine.js';
import { ON } from './online.js';
import { activeEvent } from '../theme.js';
import { TIERS, upcoming, finDay } from '../events.js';
import { evDaysLeft, evInDays, prizeTxt, prog } from './handelse.js';
import { hasAch } from './prestationer.js';
import { PRIZES, mySeason, seasonNow } from './sasong.js';
import { fmtLeft } from '../season.js';
import { GIFTS, giftReady, goalOf, nextRace } from './karriarmal.js';
import { readyState } from './enkelt.js';

// ---------- menyraden ----------
const HEM = { menu: 'menu', top: 'online', prest: 'menu', name: 'settings', settings: 'settings', online: 'online', garage: 'garage', uppgradera: 'garage', trim: 'garage', setup: 'garage', dack: 'garage', skick: 'garage' };
// varifrån man kom: "Tillbaka" går alltid ett steg upp, inte hela vägen till startsidan
const UPP = { karriar: 'tavla', play: 'tavla', dag: 'tavla', nu: 'tavla', handelse: 'tavla', sasong: 'tavla', result: 'tavla', sastab: 'sasong', pokaler: 'sasong', data: 'sasong', uppgradera: 'garage', trim: 'garage', setup: 'garage', dack: 'garage', skick: 'garage', top: 'online' };
export const parentOf = v => v === 'garage' && U.gTab && U.gTab !== 'garage' ? 'garage' : UPP[v] || 'menu';
export function bottomNav() {
  if (U.view === 'event' || !activeCar()) return ''; const cur = HEM[U.view] || 'tavla', rs = readyState(), warn = rs && !rs.ok ? '<em>!</em>' : '';
  return `<nav class="bnav">${[['menu', '🏠', 'Hem'], ['tavla', '🏁', 'Tävla'], ['garage', '🔧', 'Garage'], ['online', '🌐', 'Online'], ['settings', '⚙️', 'Inställningar']].map(([a, i, n]) => `<button class="${cur === a ? 'on' : ''}" data-act="go" data-arg="${a}"${cur === a ? ' aria-current="page"' : ''}><i>${i}${a === 'garage' ? warn : ''}</i><span>${n}</span></button>`).join('')}</nav>`;
}

// ---------- nästa steg ----------
const tName = id => (TRACKS.find(t => t.id === id)?.name || id).split(/\s[–-]\s/)[0];
export function nextStep() {
  const ev = U.ev, rs = readyState(), g = giftReady(), nm = esc(carNick(S.active) || carById(S.active).name);
  if (ev && !ev.over) return { ico: '🏁', t: 'Fortsätt tävlingsdagen', s: esc(ev.e.name), b: ['go', 'event', 'Fortsätt'] };
  if (S.lippumies > 0) return { ico: '🚩', t: 'Stå flaggvakt', s: 'Du har fått tre varningar och måste stå flaggvakt en dag innan du får tävla igen.', b: ['do-lippumies', '', 'Gör flaggvakten'] };
  if (!hasAch('intro') && !stats().races && !S.introSkip) return { ico: '🪪', t: 'Lär dig köra', s: 'Ett guidat varv på två minuter: gas, broms, styrning och kameror.', b: ['intro-run', '', 'Starta övningsvarvet'], x: ['intro-skip', '', 'Hoppa över'] };
  if (g != null) return { ico: GIFTS[g].ico, t: 'Hämta din belöning', s: `Du har klarat serien ${CAREER[g].name}.`, b: ['karr-gava', g, 'Hämta'], x: ['go', 'karriar', 'Se karriären'] };
  if (rs.missing.length) return { ico: '🛡️', t: 'Gör bilen tävlingsklar', s: `${nm} saknar säkerhetsutrustning: ${rs.missing.length} av ${BUILD.length} delar.`, b: rs.can ? ['bygg-allt', '', `Fixa allt · ${eur(rs.cost)}`] : ['go', 'handelse', 'Kör event med lånebil'], x: ['go', 'garage', 'Visa i garaget'] };
  if (!rs.ok) return { ico: '⚠️', t: 'Bilen får inte starta', s: 'Något på bilen är inte tillåtet i klassen du har valt.', b: ['go', 'garage', 'Se vad som är fel'] };
  if (rs.broken) return { ico: '🔧', t: 'Laga bilen', s: `${nm} är skadad och går sämre tills den är lagad.`, b: rs.fixAll ? ['go', 'skick', 'Laga bilen'] : ['body-fix', '', 'Laga gratis'], x: ['go', 'tavla', 'Kör ändå'] };
  const n = nextRace(); return { ico: '🏆', t: n.again ? 'Ta fler poäng i karriären' : 'Kör nästa tävling', s: `${n.L.name} · ${tName(n.e.track)}`, b: ['go', 'karriar', 'Till tävlingen'], x: ['go', 'tavla', 'Annat läge'] };
}
export function nextCard() { const n = nextStep(), B = ([a, arg, l], c) => `<button class="btn ${c}" data-act="${a}" data-arg="${arg}">${l}</button>`;
  return `<section class="next"><span class="nx-i">${n.ico}</span><div class="nx-t"><small>Nästa steg</small><b>${n.t}</b><p>${n.s}</p></div><div class="nx-b">${B(n.b, '')}${n.x ? B(n.x, 'small ghost') : ''}</div></section>`; }

// ---------- de tre tävlingslägena: eget mål, eget pris, egen stil ----------
export function modes() {
  const li = topLevel(), pts = levelPts(li), goal = goalOf(li), o = activeEvent(), nx = o ? null : upcoming(finDay(), 1)[0], ev = o?.ev || nx?.ev, P = o ? prog(o) : null, ti = P ? Math.min(P.tiers, TIERS.length - 1) : 0, now = seasonNow(), s = mySeason(), sp = Object.values(s.pts).reduce((a, b) => a + b, 0);
  return [
    { id: 'karriar', act: 'go', arg: 'karriar', cls: 'm-kar', ico: '🏆', nm: 'Karriär', tag: 'Bygg upp bilen', goal: 'Klättra genom fyra serier och bli Rokkimästare', prize: 'Bildelar och pengar till bilen', vs: 'Datorförare – du väljer hur svårt', st: `${CAREER[li].name}: ${Math.min(pts, goal)} / ${goal} p`, pc: Math.min(100, pts / goal * 100), go: 'Fortsätt karriären' },
    { id: 'handelse', act: 'ev-open', arg: '', cls: 'm-ev', ico: ev?.ico || '🎉', nm: 'Event', tag: o ? evDaysLeft(o) : nx ? evInDays(nx) : '', goal: ev ? `${ev.name}: samla ${ev.item[1]} på banan` : 'Samla föremål på banan', prize: 'Däckrök, neonljus, lack och titel som bara finns här', vs: 'Alla kan vara med – du får låna en bil', st: o ? (P.tiers >= TIERS.length ? 'Alla belöningar hämtade 🎉' : `${P.pts} / ${TIERS[ti][0]} p · ${prizeTxt(ev, ti)}`) : 'Öppnar snart', pc: o ? Math.min(100, P.pts / TIERS[ti][0] * 100) : 0, go: o ? 'Till eventet' : 'Se kalendern' },
    { id: 'sasong', act: 'go', arg: 'sasong', cls: 'm-sas', ico: '📆', nm: 'Säsong', tag: `slutar om ${fmtLeft(now.left)}`, goal: 'Ta flest poäng i din klass den här veckan', prize: `Pokaler och upp till ${eur(PRIZES.super[0])}`, vs: 'Riktiga spelare på samma topplista – svårast', st: `Dina poäng: ${sp} p`, pc: Math.max(0, Math.min(100, 100 - now.left / 10080 * 100)), go: 'Till säsongen' }];
}
const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
export const modeCards = () => `<div class="modes">${modes().map(m => `<button class="mode ${m.cls}" data-act="${m.act}" data-arg="${m.arg}"><span class="md-h"><i>${m.ico}</i><b>${m.nm}</b>${m.tag ? `<em>${m.tag}</em>` : ''}</span><dl>${row('Mål', m.goal)}${row('Pris', m.prize)}${row('Mot', m.vs)}</dl><span class="md-p"><span class="md-bar"><i data-w="${m.pc.toFixed(1)}"></i></span><small>${m.st}</small></span><span class="md-go">${m.go} ›</span></button>`).join('')}</div>`;
export const modeRows = () => `<div class="mrows">${modes().map(m => `<button class="mrow ${m.cls}" data-act="${m.act}" data-arg="${m.arg}"><i>${m.ico}</i><span><b>${m.nm}</b><small>${m.st}</small><span class="md-bar"><i data-w="${m.pc.toFixed(1)}"></i></span></span><u>›</u></button>`).join('')}</div>`;
export const tile = (arg, ico, nm, sub) => `<button class="tile" data-act="go" data-arg="${arg}"><i>${ico}</i><span><b>${nm}</b><small>${sub}</small></span></button>`;
export function tavlaView() {
  return `<h1 class="vh">Vad vill du köra?</h1>${modeCards()}<h2 class="vh2">Kör utan press</h2><div class="tiles2">${tile('play', '⚡', 'Snabbstart', 'Välj bana och kör direkt')}${tile('dag', '📅', 'Dagens utmaning', 'Samma bil för alla, bästa tiden vinner')}${tile('online', '🌐', 'Online', ON.room ? `Rum ${ON.room.code}` : 'Kör mot kompisar i ett rum')}${tile('nu', '📡', 'Titta live', 'Se andras lopp just nu')}</div>`;
}
export const ACT_HUB = { 'intro-skip'() { S.introSkip = 1; save(); } };
