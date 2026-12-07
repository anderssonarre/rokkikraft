// Säsong: en vecka i verkligheten är ett år i spelet. Måndag–fredag sommarsäsong (en deltävling per dag),
// lördag–söndag vintersäsong på is. Varje deltävling körs som en tävlingsdag i karriären (kval, heat och finaler)
// och ger säsongspoäng i bilens klass. Allas poäng delas på en topplista per vecka och klass (SeasonBoard i js/net.js).
// Säsongen börjar måndag 00:00 och slutar söndag 23:59 (finsk tid). När den är slut betalas prispengarna ut
// (Super: 10 000 / 5 000 / 1 000 €, övriga klasser 10 % av det) och topp 10 får en pokal.
import { TRACKS, SURF, CLASSES, CAREER } from '../data.js';
import { S, save } from '../state.js';
import { SeasonBoard } from '../net.js';
import { U, esc, eur, toast, currentInsp, topLevel, WEATHER, tabBar } from './core.js';
import { evStart, champCfg, EV_HOOKS } from './tavling.js';
import { pid } from './top.js';
import { render } from '../ui.js';

import { DAYS, PRIZES, prizeFor, seasonNow, seasonYear, seasonCal, roundName, roundOpen, fmtLeft } from '../season.js';
export { PRIZES, prizeFor, seasonNow, seasonYear, seasonCal, roundName };
const short = id => (TRACKS.find(t => t.id === id)?.name || id).split(/\s[–-]\s/)[0];

// spelarens säsong; när veckan bytts sparas den gamla för utbetalning
// resultaten sparas per klass och deltävling: res['vetari:r1'] – samma deltävling kan köras en gång i varje klass
const rk = (cls, round) => cls + ':' + round;
const migrate = s => { if (s?.res) for (const k of Object.keys(s.res)) if (!k.includes(':')) { const r = s.res[k]; s.res[rk(r.cls || 'vetari', k)] = r; delete s.res[k]; } return s; };
export function mySeason() {
  const now = seasonNow();
  if (S.season?.id !== now.id) { if (S.season && Object.keys(S.season.pts || {}).length) (S.seasonPend ||= []).push(migrate(S.season)); S.season = { id: now.id, res: {}, pts: {}, n: {} }; save(); }
  migrate(S.season); return S.season;
}
const resOf = (s, cls, round) => s.res[rk(cls, round)];
const doneIn = (s, cls) => Object.keys(s.res).filter(k => k.startsWith(cls + ':')).length;
const myName = () => (S.name && S.name !== 'Du' ? S.name : 'Förare').slice(0, 20);
const B = { board: null, id: '', old: null, settling: false };
function board(id) {
  if (!B.board || B.id !== id) { try { B.board?.close(); } catch (e) { } B.id = id; try { B.board = new SeasonBoard(id, () => { if (U.view === 'sasong' || U.view === 'sastab') render(); }); } catch (e) { B.board = null; } }
  return B.board;
}
function publish() { const s = mySeason(), b = board(s.id); if (b && Object.keys(s.pts).length) b.publish({ id: pid(), name: myName(), pts: s.pts, n: s.n, t: Date.now() }); }

// en deltävling är klar: säsongspoängen (mästerskapspoängen från tävlingsdagen) läggs till i bilens klass
EV_HOOKS.end.push((ev, me) => {
  const cur = mySeason(), s = ev.season.id === cur.id ? cur : migrate((S.seasonPend || []).find(x => x.id === ev.season.id)), cls = ev.cls; if (!s || resOf(s, cls, ev.season.round)) return; // tävlingen började före måndag 00:00: räknas till den säsongen om den inte är avgjord än
  const pts = Math.max(0, Math.min(30, me.pts || 0)), of = Object.keys(ev.ch?.E || {}).length || null;
  s.res[rk(cls, ev.season.round)] = { pos: me.pos, pts, cls, final: ev.over?.final || 'out', of }; s.pts[cls] = (s.pts[cls] || 0) + pts; s.n[cls] = (s.n[cls] || 0) + 1;
  // pokal för deltävlingen: topp 10 i dagens slutresultat
  if (me.pos >= 1 && me.pos <= 10) { const rd = seasonCal(s.id).find(r => r.id === ev.season.round); (S.trophies ||= []).push({ kind: 'round', season: s.id, year: seasonYear(s.id), cls, pos: me.pos, of, pts, round: ev.season.round, day: rd?.day ?? 0, track: rd?.track || ev.e?.track || '', t: Date.now() }); }
  save(); if (s === cur) publish(); else { const b = new SeasonBoard(s.id, () => { }); b.publish({ id: pid(), name: myName(), pts: s.pts, n: s.n, t: Date.now() }); setTimeout(() => b.close(), 15000); }
  toast(`📆 Säsongen: +${pts} p i ${CLASSES[cls] || cls} (totalt ${s.pts[cls]} p)`);
});

// slutställningen för en avslutad säsong: prispengar och pokaler (standings(cls) = topplistan i klassen)
export function payout(s, standings) {
  const year = seasonYear(s.id), msg = []; let money = 0;
  for (const cls of Object.keys(s.pts)) { const L = standings(cls), pos = L.findIndex(e => e.id === pid()) + 1; if (!pos || !s.pts[cls]) continue; // 0 poäng: varken pris eller pokal
    const prize = prizeFor(cls, pos); money += prize;
    if (pos <= 10) (S.trophies ||= []).push({ kind: 'season', season: s.id, year, cls, pos, of: L.length, pts: s.pts[cls], prize, t: Date.now() });
    msg.push(`${CLASSES[cls] || cls}: plats ${pos} av ${L.length}${prize ? `, ${eur(prize)}` : ''}${pos <= 10 ? ' 🏆' : ''}`); }
  S.money += money; S.seasonLast = { id: s.id, year, msg, money }; save();
  toast(`🏁 Säsongen ${year} är slut! ${msg.length ? msg.join(' · ') : 'Ingen placering med poäng.'}`);
  return { money, msg };
}
// säsongen är slut: slutställningen hämtas från topplistan, prispengar och pokaler delas ut (kräver anslutning)
export function settleSeasons() {
  mySeason(); const P = S.seasonPend; if (!P?.length || B.settling) return; B.settling = true;
  const s = P[0], ob = new SeasonBoard(s.id, () => { }), t0 = Date.now();
  const tick = () => {
    if (!ob.connected || !ob.t0 || Date.now() - ob.t0 < 5000) { if (Date.now() - t0 < 30000) return setTimeout(tick, 1000); ob.close(); B.settling = false; return; } // försöker igen nästa gång
    ob.recv({ id: pid(), name: myName(), season: s.id, pts: s.pts, n: s.n, t: 1 }); // egen rad om den saknas
    payout(s, cls => ob.standings(cls)); P.shift(); save(); ob.close(); B.settling = false; if (U.view !== 'race') render();
    if (P.length) setTimeout(settleSeasons, 500);
  };
  setTimeout(tick, 1000);
}

// ---------- vyer ----------
const tabs = cur => tabBar('sasong', cur);

export function sasongView() {
  settleSeasons(); const now = seasonNow(), s = mySeason(), cal = seasonCal(s.id), insp = currentInsp(), rules = insp.rules, ok = !insp.drvBlock && (insp.ok || !!champCfg().cm); publish();
  const total = Object.entries(s.pts).map(([c, p]) => `${CLASSES[c] || c}: <b>${p} p</b>`).join(' · ') || 'inga poäng än', cls = insp.cls, clsN = CLASSES[cls] || cls;
  const last = S.seasonLast ? `<div class="okbox" style="margin-top:10px">Förra säsongen (${S.seasonLast.year}): ${S.seasonLast.msg.length ? S.seasonLast.msg.join(' · ') : 'ingen placering med poäng'}</div>` : '';
  let h = tabs('sasong') + `<section class="panel"><span class="kick">SÄSONGEN ${now.year} · VECKA ${now.week} · ${now.winter ? '❄ VINTERSÄSONG' : '☀ SOMMARSÄSONG'}</span><h1>Säsongen ${now.year}</h1>
    <p>En vecka i verkligheten är ett år i spelet: måndag–fredag körs sommarsäsongen med en deltävling per dag och lördag–söndag vintersäsongen på is.</p>
    <p>Varje deltävling är en hel tävlingsdag med kval, heat och finaler. Mästerskapspoängen går till säsongen i bilens klass, och varje deltävling kan köras en gång i varje klass – byt bil eller förarklass i garaget för att köra i en annan klass.</p>
    <p class="dim">Säsongen slutar söndag 23:59 – om ${fmtLeft(now.left)}.</p>
    <div class="pills"><div><span>Dina poäng</span><b>${Object.values(s.pts).reduce((a, b) => a + b, 0)} p</b><small>${total}</small></div>
      <div><span>Körda i ${esc(clsN)}</span><b>${doneIn(s, cls)} / 7</b><small>en gång per deltävling och klass</small></div>
      <div><span>Prispengar Super Rock</span><b>${eur(PRIZES.super[0])}</b><small>Tvåa ${eur(PRIZES.super[1])} · trea ${eur(PRIZES.super[2])}</small></div>
      <div><span>Övriga klasser</span><b>${eur(PRIZES.other[0])}</b><small>Tvåa ${eur(PRIZES.other[1])} · trea ${eur(PRIZES.other[2])} · pokal för topp 10 i varje deltävling och i säsongen</small></div></div>${last}</section>
    <section class="panel"><div class="lv-head"><h2>Veckans deltävlingar</h2><span>Du kör nu i <b>${esc(clsN)}</b></span></div><div class="evs">${cal.map(rd => {
      const t = TRACKS.find(x => x.id === rd.track), r = resOf(s, cls, rd.id), others = Object.keys(CLASSES).filter(c => c !== cls && resOf(s, c, rd.id)).map(c => `✓ ${CLASSES[c].replace(' Rock', '')} ${resOf(s, c, rd.id).pts} p`).join(' · '), open = roundOpen(rd, now), today = rd.day === now.day, w = (WEATHER.find(x => x[0] === rd.weather) || WEATHER[0])[1];
      const state = r ? `${r.final === 'out' ? 'Utslagen' : `${r.final}-final, plats ${r.pos}`} · ${r.pts} p${r.pos <= 10 ? ' 🏆' : ''}` : open ? (today ? 'Kör i dag' : 'Öppen') : now.day < rd.day ? `Öppnar ${DAYS[rd.day].toLowerCase()}` : 'Stängd';
      return `<div class="ev ${today ? 'today' : ''}"><div><b>${DAYS[rd.day]} · ${esc(short(rd.track))}${rd.winter ? ' ❄' : ''}</b><small>${esc(t.name)} · ${SURF[t.surface].name.split(' ')[0]} · ${w} · ${rules.name} · Avgift ${S.vouchers > 0 ? '0 € (kuitti)' : eur(rules.fee)}</small>${others ? `<small class="dim" style="display:block;margin-top:2px">Andra klasser: ${others}</small>` : ''}</div>
        <span class="ev-res ${r ? 'done' : ''}">${state}</span>
        ${!r && open ? `<button class="btn small" data-act="sas-start" data-arg="${rd.id}" ${ok && !S.lippumies && (S.money >= rules.fee || S.vouchers > 0) ? '' : 'disabled'}>Anmäl (${S.vouchers > 0 ? 'Kuitti' : eur(rules.fee)})</button>` : `<span class="lock">${r ? '✓' : open ? '' : now.day < rd.day ? '🔒' : '–'}</span>`}</div>`; }).join('')}</div>
    ${!ok ? '<p class="warnbox">Bilen måste vara godkänd i besiktningen (katsastus) för att få starta.</p>' : ''}${S.lippumies ? '<p class="warnbox">Du har lippumiespesti och får inte starta förrän den är avtjänad.</p>' : ''}</section>`;
  return h;
}

export function sastabView() {
  settleSeasons(); const now = seasonNow(), s = mySeason(), b = board(s.id); publish();
  const mineCls = currentInsp().cls, cls = U.sasCls || mineCls, L = b ? b.standings(cls) : [], me = pid(), myPos = L.findIndex(e => e.id === me) + 1;
  const counts = Object.fromEntries(Object.keys(CLASSES).map(c => [c, b ? b.standings(c).length : 0]));
  return tabs('sastab') + `<section class="panel"><div class="lv-head"><h2>Poängställning – säsongen ${now.year}</h2><span>${b && b.connected ? `● ansluten · ${L.length} förare i klassen` : '○ ansluter…'}</span></div>
    <div class="row" style="flex-wrap:wrap;gap:6px;margin:8px 0">${Object.entries(CLASSES).map(([k, n]) => `<button class="chip s ${k === cls ? 'on' : ''}" data-act="sas-cls" data-arg="${k}">${n}${counts[k] ? ` (${counts[k]})` : ''}${k === mineCls ? ' ★' : ''}</button>`).join('')}</div>
    <p class="dim">Säsongen slutar söndag 23:59 – om ${fmtLeft(now.left)}.</p><p class="dim">Topp 3 med poäng får prispengar: ${(cls === 'super' ? PRIZES.super : PRIZES.other).map(eur).join(' / ')}. Topp 10 får en pokal.</p>
    <p>${myPos ? `Din placering: ${myPos} av ${L.length}` : 'Du har inga poäng i den här klassen än.'}</p>
    ${L.length ? `<table class="res"><tr><th>#</th><th>Förare</th><th>Poäng</th><th>Deltävlingar</th><th>Pris</th></tr>${L.slice(0, 100).map((e, i) => `<tr class="${e.id === me ? 'me' : ''}"><td>${i + 1}${e.pts[cls] > 0 ? (i < 3 ? [' 🥇', ' 🥈', ' 🥉'][i] : i < 10 ? ' 🏆' : '') : ''}</td><td>${esc(e.name)}</td><td><b>${e.pts[cls]}</b></td><td>${e.n[cls]}</td><td>${prizeFor(cls, i + 1) && e.pts[cls] > 0 ? eur(prizeFor(cls, i + 1)) : '–'}</td></tr>`).join('')}</table>`
      : '<p class="dim">Ingen har poäng i den här klassen ännu den här säsongen.</p>'}</section>`;
}

// pokal: guld, silver, brons eller tenn med placeringen
const CUP = ['#f2c14e', '#c9d1d9', '#cd7f45'], cup = pos => { const c = CUP[pos - 1] || '#8f979f', d = '#00000070';
  return `<svg viewBox="0 0 64 72" width="64" height="72" aria-hidden="true"><path d="M14 6h36v14c0 13-8 22-18 22S14 33 14 20z" fill="${c}"/><path d="M14 10H5c0 10 5 16 12 17M50 10h9c0 10-5 16-12 17" fill="none" stroke="${c}" stroke-width="4"/>
    <path d="M28 42h8v10h-8z" fill="${c}"/><path d="M18 52h28l3 8H15z" fill="${c}"/><rect x="12" y="60" width="40" height="9" rx="2" fill="#3a3027"/><path d="M20 10h4v14c0 5 2 9 5 11-6-1-9-6-9-11z" fill="#ffffff55"/>
    <text x="32" y="29" text-anchor="middle" font-size="14" font-weight="800" fill="${d}" font-family="sans-serif">${pos}</text></svg>`; };
// pokal för en deltävling: mindre pokal på sockel med dagens bana
const plaque = pos => { const c = CUP[pos - 1] || '#8f979f';
  return `<svg viewBox="0 0 64 72" width="52" height="58" aria-hidden="true"><path d="M20 10h24v10c0 9-5 15-12 15s-12-6-12-15z" fill="${c}"/><path d="M20 13h-6c0 7 3 11 8 12M44 13h6c0 7-3 11-8 12" fill="none" stroke="${c}" stroke-width="3"/>
    <path d="M29 35h6v8h-6z" fill="${c}"/><rect x="16" y="43" width="32" height="22" rx="3" fill="#3a3027"/><rect x="20" y="47" width="24" height="10" rx="2" fill="${c}"/><text x="32" y="56" text-anchor="middle" font-size="9" font-weight="800" fill="#00000080" font-family="sans-serif">${pos}</text></svg>`; };
export function pokalerView() {
  const T = (S.trophies || []).slice().sort((a, b) => b.t - a.t), SZ = T.filter(t => t.kind !== 'round'), RD = T.filter(t => t.kind === 'round');
  const tname = id => (TRACKS.find(t => t.id === id)?.name || id).split(/\s[–-]\s/)[0];
  return tabs('pokaler') + `<section class="panel"><span class="kick">POKALSKÅPET</span><h1>Pokaler</h1><p class="dim">Topp 10 i en deltävling ger en pokal direkt efter tävlingsdagen. Topp 10 i en klass när säsongen tar slut ger en stor säsongspokal. Guld, silver och brons för pallplatserna.</p>
    <h2>Säsongspokaler <small class="dim">(${SZ.length})</small></h2>
    ${SZ.length ? `<div class="trophies">${SZ.map(t => `<div class="trophy p${Math.min(4, t.pos)}">${cup(t.pos)}<b>${esc(CLASSES[t.cls] || t.cls)}</b><small>Plats ${t.pos}${t.of ? ` av ${t.of}` : ""}</small><small>Säsongen ${t.year} · ${t.pts} p</small>${t.prize ? `<small class="good">${eur(t.prize)}</small>` : ''}</div>`).join('')}</div>`
      : '<p class="dim">Inga säsongspokaler än – sluta topp 10 i en klass när veckan tar slut.</p>'}
    <h2 style="margin-top:18px">Deltävlingspokaler <small class="dim">(${RD.length})</small></h2>
    ${RD.length ? `<div class="trophies">${RD.map(t => `<div class="trophy small p${Math.min(4, t.pos)}">${plaque(t.pos)}<b>${esc(tname(t.track))}</b><small>${esc(CLASSES[t.cls] || t.cls)} · plats ${t.pos}${t.of ? ` av ${t.of}` : ''}</small><small>${DAYS[t.day] || ''} · säsongen ${t.year} · ${t.pts} p</small></div>`).join('')}</div>`
      : '<p class="dim">Inga deltävlingspokaler än – sluta topp 10 på en tävlingsdag i säsongen.</p>'}</section>`;
}
// huvudmenyns kort
export function seasonCard() { const now = seasonNow(), s = mySeason(); return { tag: `${now.winter ? '❄' : '☀'} ${Object.values(s.pts).reduce((a, b) => a + b, 0)} p · ${doneIn(s, currentInsp().cls)}/7`, sub: `Säsongen ${now.year}: ${now.winter ? 'vintersäsong på is' : 'sommarsäsong'} · slutar om ${fmtLeft(now.left)}` }; }

export const ACT_SASONG = {
  'sas-start'(a) {
    const now = seasonNow(), s = mySeason(), rd = seasonCal(s.id).find(r => r.id === a); if (!rd || resOf(s, currentInsp().cls, rd.id) || !roundOpen(rd, now)) return;
    const li = Math.min(3, topLevel()), L = { id: 'sasong', name: `Säsongen ${now.year}`, sub: '', ai: CAREER[li].ai, prize: CAREER[li].prize, need: 0, events: [] };
    const e = { id: `s${s.id}-${rd.id}`, track: rd.track, name: roundName(rd, now.year) };
    evStart(null, { li, L, e, season: { id: s.id, round: rd.id }, weather: rd.weather, tod: rd.tod });
    if (U.view === 'event') window.scrollTo(0, 0); else toast('Kunde inte anmäla – kontrollera besiktning, pengar och lippumiespesti.');
  },
  'sas-cls'(a) { if (CLASSES[a]) U.sasCls = a; },
};
