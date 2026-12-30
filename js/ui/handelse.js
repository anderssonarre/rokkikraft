// Eventsidan: pågående event (bana, uppdrag, belöningar, topplista), eventkalendern och kortet på huvudmenyn.
// Data och datum: js/events.js · tema: js/theme.js · 3D: js/event3d.js. Framsteg sparas i S.evt[key], lacker i S.evPaint, titlar i S.evTitles.
import { TRACKS, PAINTS } from '../data.js';
import { S, save, activeCar, sparrad } from '../state.js';
import { EventBoard } from '../net.js';
import { EVENTS, PT, TIERS, addRace, byEv, dayPlan, finDay, freshProg, goalVal, iso, occAt, upcoming } from '../events.js';
import { activeEvent, poster, setPeek, themeOn } from '../theme.js';
import { U, currentInsp, esc, hex, toast, TOD_EV, WEATHER } from './core.js';
import { makeOpps, startRace } from './tavling.js';
import { kid } from '../identity.js';
import { render } from '../ui.js';
// däckrök och neonljus som man har låst upp: S.evFx = { rok: { eventid: 1 }, neon: { … } }. Den som redan hade nått nivåerna får dem direkt.
const give = (id, k) => { ((S.evFx ||= {})[k] ||= {})[id] = 1; };
for (const [key, P] of Object.entries(S.evt || {})) { const id = key.replace(/-\d+$/, ''); if (byEv(id)) TIERS.forEach(([, k], i) => { if ((k === 'rok' || k === 'neon') && P?.tiers > i) give(id, k); }); }
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export const fxOf = cs => { const o = {}; for (const k of ['rok', 'neon']) { const id = cs?.fx?.[k], ev = id && S.evFx?.[k]?.[id] ? byEv(id) : null; if (ev) o[k] = rgb(ev.c.hi); } return o; };
export function fxRow() { const cs = activeCar(), R = ['rok', 'neon'].map(k => { const ids = Object.keys(S.evFx?.[k] || {}).filter(byEv); if (!ids.length) return ''; return `<div class="row wrap"><span class="lbl">${k === 'rok' ? 'Däckrök' : 'Neonljus'}</span><button class="chip s ${cs.fx?.[k] ? '' : 'on'}" data-act="fx-set" data-arg="${k}:">Av</button>${ids.map(id => `<button class="swatch ${cs.fx?.[k] === id ? 'on' : ''}" data-c="${byEv(id).c.hi}" data-act="fx-set" data-arg="${k}:${id}" title="${byEv(id).name}" aria-label="${byEv(id).name}"></button>`).join('')}</div>`; }).join('');
  return R || '<p class="dim">Däckrök och neonljus i olika färger låser du upp i eventen.</p>'; }

const DAY = 864e5, MON = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const tName = id => (TRACKS.find(t => t.id === id)?.name || id).split(/\s[–-]\s/)[0], lbl = (L, id) => (L.find(x => x[0] === id) || L[0])[1];
const dm = t => { const d = new Date(t); return `${d.getUTCDate()}.${d.getUTCMonth() + 1}`; };
const span = o => `${dm(o.from)}–${dm(o.to)}`;
const myName = () => (S.name && S.name !== 'Du' ? S.name : 'Förare').slice(0, 20);
const testP = {}; // provkörda event (?event=): framstegen finns bara tills sidan laddas om
export const prog = o => { const B = o.test ? testP : (S.evt ||= {}); return B[o.key] ||= freshProg(); };
export const paintOpen = p => !!S.evPaint?.[p.id];
const left = o => { const n = Math.round((o.to - finDay()) / DAY); return n <= 0 ? 'sista dagen i dag' : n === 1 ? '1 dag kvar' : `${n} dagar kvar`; };
const inDays = o => { const n = Math.round((o.from - finDay()) / DAY); return n === 1 ? 'börjar i morgon' : `börjar om ${n} dagar`; };
const paint = ev => PAINTS.find(p => p.id === ev.paint);
const tierTxt = (ev, i) => ({ rok: 'Färgad däckrök', neon: 'Neonljus under bilen', paint: `Lack: ${paint(ev)?.name}`, title: `Titeln ${ev.title}` })[TIERS[i][1]];
export const prizeTxt = tierTxt, evDaysLeft = o => left(o), evInDays = o => inDays(o);
const GOAL = { items: (n, ev) => `Samla ${n} ${ev.item[1]}`, wins: n => `Vinn ${n} eventheat`, races: n => `Kör ${n} eventlopp`, days: n => `Kör eventet ${n} olika dagar`, clean: n => `Vinn ${n} heat med under 10 % skador`, gold: (n, ev) => `Hitta ${ev.gold} ${n} gånger`, podium: n => `Kom topp 3 i ${n} eventheat`, weeks: n => `Kör alla ${n} veckornas bana` };

// ---------- topplistan ----------
const B = { b: null, key: '' };
function board(o) { if (o.test) return null; if (B.key !== o.key) { try { B.b?.close(); } catch (e) { } B.key = o.key; try { B.b = new EventBoard(o.key, () => { if (U.view === 'handelse') render(); }); } catch (e) { B.b = null; } publish(o); } return B.b; }
function publish(o) { const P = prog(o); if (!o.test && B.b && P.pts > 0 && !sparrad()) B.b.publish({ id: kid(), name: myName(), team: S.team || '', pts: P.pts, items: P.items, wins: P.wins }); }

// ---------- sidan ----------
const calendar = cur => { const L = upcoming(finDay(), EVENTS.length); return `<section class="panel"><h2>Eventkalender</h2><p class="dim">Tryck på ett event så byter hela menyn tema och du ser vad som väntar.</p><div class="ev-cal">${L.map(o => `<button class="ev-tile ${cur === o.ev.id ? 'on' : ''}" data-act="ev-peek" data-arg="${o.ev.id}"><img src="${poster(o.ev.id, 't')}" alt="" loading="lazy"><span class="et-t"><b>${o.ev.ico} <span>${o.ev.name}</span></b><small>${span(o)} · <span>${inDays(o)}</span></small></span></button>`).join('')}</div></section>`; };
const head = (ev, kick, extra) => `<section class="ev-hero"><img src="${poster(ev.id)}" alt=""><div class="eh-shade"></div><div class="eh-in"><span class="kick">${kick}</span><h1>${ev.ico} <span>${ev.name}</span></h1><p>${ev.text}</p>${extra}</div></section>`;
const rewards = (ev, P) => { const pc = hex(paint(ev)?.rgb || [1, 1, 1]); return `<div class="ev-tiers">${TIERS.map(([p, k], i) => `<div class="ev-tier ${P.tiers > i ? 'got' : ''}"><span class="t-p">${p} p</span><span class="t-i"${k === 'paint' ? ` data-c="${pc}"` : k !== 'title' ? ` data-c="${ev.c.hi}"` : ''}>${{ rok: '💨', neon: '💡', paint: '🎨', title: '👑' }[k]}</span><b>${tierTxt(ev, i)}</b>${P.tiers > i ? '<small>✓ Hämtad</small>' : ''}</div>`).join('')}</div>`; };
const badges = () => S.evTitles?.length ? `<section class="panel"><h2>Dina eventtitlar</h2><div class="ev-badges">${S.evTitles.map(t => { const e = byEv(t.id); return e ? `<span class="ev-badge" data-c="${e.c.a}">${e.ico} <b>${e.title}</b> <i>${esc(String(t.key).split('-').pop())}</i></span>` : ''; }).join('')}</div></section>` : '';

function preview(ev) {
  const o = upcoming(finDay(), EVENTS.length).find(x => x.ev === ev); if (!o) return '';
  return head(ev, `${span(o)} · ${inDays(o)}`, `<div class="row"><button class="btn ghost" data-act="ev-peek" data-arg="">‹ Tillbaka</button></div>`) + `<section class="panel"><h2>Så går det till</h2>${how(ev)}${rewards(ev, freshProg())}</section>` + calendar(ev.id); }
const how = ev => `<ul class="ev-how"><li>${ev.item[2]} <span>Kör genom föremålen på banan: ${PT.item} poäng styck. De kommer tillbaka varje varv.</span></li><li>⭐ <span>${ev.gold} dyker upp en gång per lopp och ger ${PT.gold} poäng.</span></li><li>🏁 <span>Placeringen ger upp till ${PT.place[0]} poäng.</span></li><li>✖️ <span>Dagens första eventlopp ger dubbla poäng.</span></li></ul>`;
export function handelseView() {
  const pk = U.evPeek && byEv(U.evPeek), o = activeEvent(); if (pk && pk !== o?.ev) return preview(pk);
  if (!o) { const n = upcoming(finDay(), 1)[0]; return `<section class="panel"><span class="kick">EVENT</span><h1>Inget event just nu</h1><p>Nästa event är <b>${n.ev.name}</b> – ${inDays(n)}.</p></section>` + badges() + calendar(); }
  const ev = o.ev, P = prog(o), d = o.test ? o.from : finDay(), pl = dayPlan(o, d), b = board(o), L = b ? b.sorted() : [], max = TIERS[TIERS.length - 1][0], first = !P.days.includes(iso(finDay()));
  const R = U.evRes?.key === o.key ? U.evRes : null; let h = '';
  if (R) h += `<section class="panel ev-res"><h2>Senaste loppet</h2><div class="pills"><div><span>Samlat</span><b>${R.r.items} ${ev.item[2]}</b><small>${R.r.gold ? `⭐ <span>${ev.gold}</span>` : `${ev.gold} hittades inte`}</small></div><div><span>Placering</span><b>${R.r.solo ? 'Ensam på banan' : R.r.finished ? `Plats ${R.r.pos}` : 'Inte i mål'}</b><small>${R.r.solo || !R.r.finished ? '0' : PT.place[R.r.pos - 1] || 0} p</small></div><div class="good"><span>Eventpoäng</span><b>+${R.out.pts} p</b><small>${R.out.dbl ? 'dubbelt – dagens första' : ''}</small></div></div>
    ${R.out.goals.map(i => `<div class="okbox">🎯 <span>Uppdrag klart:</span> <b>${GOAL[ev.goal[i][0]](ev.goal[i][1], ev)}</b> · +${PT.goal} p</div>`).join('')}${R.out.tiers.map(i => `<div class="okbox">🎁 <span>Belöning:</span> <b>${tierTxt(ev, i)}</b></div>`).join('')}</section>`;
  h = head(ev, o.test ? `PROVKÖRNING · ${span(o)}` : `${ev.kick} · ${left(o)}`, `<div class="row"><button class="btn" data-act="event-run">${ev.item[2]} <span>Kör eventheat</span></button><button class="btn ghost" data-act="event-run" data-arg="solo">Samla ensam</button></div>`) + h;
  h += `<section class="panel"><h2>${ev.weeks ? 'Veckans bana' : 'Dagens bana'}</h2><div class="pills"><div><span>Bana</span><b>${esc(tName(pl.track))}</b><small>${pl.week ? `vecka ${pl.week}` : 'ny bana i morgon'}</small></div><div><span>Väder</span><b>${pl.tod === 'natt' && pl.weather === 'sol' ? '✨ Stjärnklart' : lbl(WEATHER, pl.weather)}</b><small>${lbl(TOD_EV, pl.tod)}</small></div><div><span>Format</span><b>3 varv</b><small>du och 5 motståndare</small></div><div class="${first ? 'good' : ''}"><span>Dagens bonus</span><b>${first ? 'Dubbla poäng' : 'Använd'}</b><small>${first ? 'på ditt första lopp i dag' : 'ny i morgon'}</small></div></div>${how(ev)}</section>`;
  h += `<section class="panel"><div class="lv-head"><h2>Belöningar</h2><span><b>${P.pts} p</b></span></div><div class="ev-prog"><i data-w="${Math.min(100, P.pts / max * 100).toFixed(1)}"></i>${TIERS.map(([p]) => `<u data-l="${p / max * 100}"></u>`).join('')}</div>${rewards(ev, P)}</section>`;
  h += `<section class="panel"><h2>Uppdrag</h2><div class="ev-goals">${ev.goal.map(([t, n], i) => { const v = Math.min(n, goalVal(P, t)), ok = P.goals.includes(i); return `<div class="ev-goal ${ok ? 'got' : ''}"><b>${ok ? '✓ ' : ''}<span>${GOAL[t](n, ev)}</span></b><span class="eg-bar"><i data-w="${v / n * 100}"></i></span><small>${v} / ${n} · +${PT.goal} p</small></div>`; }).join('')}</div></section>`;
  h += `<section class="panel"><div class="lv-head"><h2>Eventets topplista</h2><span>${o.test ? 'visas inte vid provkörning' : b?.connected ? `● ansluten · ${L.length} förare` : '○ ansluter…'}</span></div>${L.length ? `<table class="res"><tr><th>#</th><th>Förare</th><th>Poäng</th><th>${ev.item[2]}</th><th>Segrar</th></tr>${L.slice(0, 50).map((e, i) => `<tr class="${e.id === kid() ? 'me' : ''}"><td>${i + 1}${['🥇', '🥈', '🥉'][i] || ''}</td><td>${esc(e.name)}</td><td>${e.pts}</td><td>${e.items}</td><td>${e.wins}</td></tr>`).join('')}</table>` : '<p class="dim">Ingen har kört eventet ännu – bli först!</p>'}</section>`;
  return h + badges() + calendar() + `<section class="panel"><div class="row"><span class="lbl">Eventtema i menyn och på banan</span><button class="chip s ${themeOn() ? 'on' : ''}" data-act="ev-theme">${themeOn() ? 'På' : 'Av'}</button></div></section>`;
}
// bredder och färger sätts efter att sidan har ritats
export function evAfter() { for (const e of document.querySelectorAll('[data-w]')) e.style.width = e.dataset.w + '%'; for (const e of document.querySelectorAll('.ev-prog u')) e.style.left = e.dataset.l + '%'; for (const e of document.querySelectorAll('[data-c]')) e.style.setProperty('--c', e.dataset.c); if (U.view !== 'handelse' && U.evPeek) { U.evPeek = null; setPeek(null); } }

function done(o, r, solo, day) {
  if (r) { const P = prog(o), res = { items: r.ev?.items || 0, gold: r.ev?.gold || 0, pos: r.pos, finished: !!(r.finished && !r.flag), solo, dmg: r.dmg || 0 }, out = addRace(o, P, res, day);
    for (const i of out.tiers) { const k = TIERS[i][1]; if (o.test) continue; if (k === 'rok' || k === 'neon') { give(o.ev.id, k); const cs = activeCar(); if (cs) (cs.fx ||= {})[k] = o.ev.id; } if (k === 'paint') (S.evPaint ||= {})[o.ev.paint] = 1; if (k === 'title') (S.evTitles ||= []).push({ id: o.ev.id, key: o.key, t: Date.now() }); }
    U.evRes = { key: o.key, r: res, out }; save(); publish(o); toast(out.tiers.length ? `🎁 Ny belöning i ${o.ev.name}!` : `${o.ev.ico} +${out.pts} eventpoäng`); }
  U.view = 'handelse'; window.scrollTo(0, 0); render();
}
export const ACT_EVENT = {
  'fx-set'(a) { const [k, id] = a.split(':'), cs = activeCar(); if (!cs || (id && !S.evFx?.[k]?.[id])) return; (cs.fx ||= {})[k] = id || null; save(); },
  'ev-open'() { U.evPeek = null; setPeek(null); U.view = 'handelse'; window.scrollTo(0, 0); },
  'ev-peek'(a) { U.evPeek = a || null; setPeek(a || null); U.view = 'handelse'; window.scrollTo(0, 0); },
  'ev-theme'() { S.settings.evTheme = !themeOn(); save(); },
  'event-run'(a) { const o = activeEvent(); if (!o) return; const solo = a === 'solo', insp = currentInsp(), day = finDay(), pl = dayPlan(o, o.test ? o.from : day), cm = insp.ok && !insp.drvBlock ? 0 : 2, ai = U.quick.ai, li = Math.min(3, Math.max(0, Math.round((ai - 75) / 10)));
    if (cm) toast('Din bil är inte besiktad – du kör en spec-bil i eventet.');
    startRace({ trackId: pl.track, laps: 3, opps: solo ? [] : makeOpps(5, li, ai / 100, insp.cls, undefined, cm), specLvl: cm, grid: solo ? 0 : 5, gridRows: solo ? 1 : insp.rules.gridRows, useJoker: false, sideContact: insp.rules.sideContact, title: o.ev.name, mode: solo ? 'time' : 'heat', weather: pl.weather, tod: pl.tod,
      event: { id: o.ev.id, items: true }, onDone: r => done(o, r, solo, day) }); return false; },
};
