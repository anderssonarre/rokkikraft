// Säsongens tidräkning och kalender (utan DOM, testas i tests/selftest.mjs). Vyerna ligger i js/ui/sasong.js.
// En vecka i verkligheten = ett år i spelet. Säsongen börjar måndag 00:00 och slutar söndag 23:59 (finsk tid).
import { TRACKS } from './data.js';
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const DAY = 864e5;
export const DAYS = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag'];
const EPOCH = Date.UTC(2026, 11, 7), YEAR0 = 2026; // måndagen 7.12.2026 = säsongen (året) 2026, varje vecka efter det ett år till
export const PRIZES = { super: [10000, 5000, 1000], other: [1000, 500, 100] };
export const prizeFor = (cls, pos) => (cls === 'super' ? PRIZES.super : PRIZES.other)[pos - 1] || 0;

// finsk tid just nu: år, månad, dag, timme, minut
function hki(d = new Date()) {
  try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute }; } catch (e) { return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes() }; }
}
// veckans säsong: id = måndagens datum, dag 0–6 (måndag–söndag), år i spelet, veckonummer, tid kvar
export function seasonNow(d = new Date()) {
  const t = hki(d), u = Date.UTC(t.y, t.m - 1, t.d), dow = (new Date(u).getUTCDay() + 6) % 7, mon = u - dow * DAY, id = new Date(mon).toISOString().slice(0, 10);
  const th = new Date(mon + 3 * DAY), j4 = Date.UTC(th.getUTCFullYear(), 0, 4), week = 1 + Math.round(((th - j4) / DAY - 3 + ((new Date(j4).getUTCDay() + 6) % 7)) / 7);
  const left = (7 - dow) * 1440 - (t.h * 60 + t.mi); // minuter kvar till måndag 00:00
  return { id, day: dow, year: YEAR0 + Math.round((mon - EPOCH) / (7 * DAY)), week, left, winter: dow >= 5 };
}
export const seasonYear = id => YEAR0 + Math.round((Date.parse(id + 'T00:00:00Z') - EPOCH) / (7 * DAY));
export const fmtLeft = m => m >= 1440 ? `${Math.floor(m / 1440)} d ${Math.floor(m % 1440 / 60)} h` : `${Math.floor(m / 60)} h ${m % 60} min`;

// veckans kalender räknas fram ur säsongens id – samma för alla spelare utan server; en ny bana (since) är med först från veckan efter
export function seasonCal(id) {
  const r = mulberry(hash('rokkikraft-sasong-' + id)), sh = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ok = t => !t.since || t.since <= id, summer = sh(TRACKS.filter(t => t.surface !== 'is' && ok(t)).map(t => t.id)), winter = sh(TRACKS.filter(t => t.surface === 'is' && ok(t)).map(t => t.id)), pick = a => a[Math.floor(r() * a.length)];
  const R = [];
  for (let d = 0; d < 5; d++) R.push({ id: 'r' + (d + 1), day: d, track: summer[d % summer.length], winter: false, weather: pick(['sol', 'sol', 'sol', 'mulet', 'mulet', 'regn', 'regn', 'dimma']), tod: pick(['dag', 'dag', 'dag', 'morgon', 'kvall']) });
  for (let d = 5; d < 7; d++) R.push({ id: 'r' + (d + 1), day: d, track: winter[(d - 5) % winter.length], winter: true, weather: pick(['sol', 'sno', 'mulet']), tod: pick(['dag', 'dag', 'morgon']) });
  return R;
}
export const roundName = (rd, year) => `Säsongen ${year} · deltävling ${rd.id.slice(1)}/7`;
// öppen: från sin dag till sommarens slut (fredag) eller vinterns slut (söndag)
export const roundOpen = (rd, now) => now.day >= rd.day && (rd.winter || now.day <= 4);

